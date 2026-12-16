import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import type {
  ChannelBrand,
  ChannelBrandKit,
  ExportQuality,
  GradeLevel,
  MathAccuracyMode,
  MathDomain,
  MathProject,
  MathSlide,
  SlideTheme,
  VideoAspectRatio,
  VideoFormatStyle,
} from "../types";

export interface StudioPreferencesPayload {
  topicInput: string;
  slideCountMode: string;
  customSlideCount: number;
  styleMode: "smart_unique" | "alternating" | "light" | "dark" | "navy" | "chalkboard" | "paper";
  formatStyle: VideoFormatStyle;
  mathDomain?: MathDomain;
  gradeLevel: GradeLevel;
  accuracyMode: MathAccuracyMode;
  includeVisualDiagrams: boolean;
  includeChallengeOutro: boolean;
  startFromZero?: boolean;
  seriesCount: number;
  aspectRatio: VideoAspectRatio;
  exportQuality: ExportQuality;
}

export type CloudSettingKind = "brand_kit" | "active_draft" | "studio_prefs";

const MAX_MEDIA_BASE64_LEN = 740000;
const MAX_INLINE_SETTINGS_MEDIA_LEN = 180000;

function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function sanitizeId(raw: string, prefix = "item"): string {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const suffix = cleaned ? cleaned : `${prefix}_${shortHash(String(raw || Date.now()))}`;
  if (suffix.length <= 120) return suffix;
  return `${suffix.slice(0, 108)}_${shortHash(raw)}`;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((v) => v !== undefined)
      .map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === "object" && "toDate" in (val as Record<string, unknown>)) {
    try {
      return ((val as { toDate: () => Date }).toDate()).toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof val === "string" && val.trim()) return val;
  return new Date().toISOString();
}

function clampString(val: unknown, maxLen: number, fallback = ""): string {
  const s = typeof val === "string" ? val : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function sanitizeBrandForCloud(
  brand: ChannelBrand,
  keepInlineSmallMedia: boolean
): {
  cleanBrand: ChannelBrand;
  customMusicAsset?: { base64: string; name: string };
  avatarAsset?: { base64: string; mimeType: string };
} {
  const rawMusic = brand.audioSettings?.customMusicBase64;
  const rawAvatar = brand.avatarDataUrl;

  const musicFitsInline =
    keepInlineSmallMedia && typeof rawMusic === "string" && rawMusic.length <= MAX_INLINE_SETTINGS_MEDIA_LEN;
  const avatarFitsInline =
    keepInlineSmallMedia && typeof rawAvatar === "string" && rawAvatar.length <= MAX_INLINE_SETTINGS_MEDIA_LEN;

  const cleanBrand = stripUndefinedDeep({
    ...brand,
    avatarDataUrl: avatarFitsInline ? rawAvatar : undefined,
    audioSettings: {
      ...brand.audioSettings,
      customMusicBase64: musicFitsInline ? rawMusic : undefined,
    },
  });

  const customMusicAsset =
    typeof rawMusic === "string" && rawMusic.length > 0 && rawMusic.length <= MAX_MEDIA_BASE64_LEN
      ? { base64: rawMusic, name: clampString(brand.audioSettings?.customMusicName || "background_music", 160) }
      : undefined;

  let avatarAsset: { base64: string; mimeType: string } | undefined;
  if (typeof rawAvatar === "string" && rawAvatar.startsWith("data:") && rawAvatar.includes(",")) {
    const [head, body] = rawAvatar.split(",", 2);
    const mimeMatch = head.match(/^data:([^;]+);base64$/i);
    if (body && body.length <= MAX_MEDIA_BASE64_LEN) {
      avatarAsset = {
        base64: body,
        mimeType: clampString(mimeMatch?.[1] || "image/png", 60),
      };
    }
  }

  return { cleanBrand, customMusicAsset, avatarAsset };
}

export function sanitizeProjectForCloud(
  project: MathProject,
  ownerUid: string
): {
  docId: string;
  projectPayload: Record<string, unknown>;
  mediaAssets: Array<{
    mediaId: string;
    kind: "slide_audio" | "custom_music" | "avatar";
    mimeType: string;
    dataBase64: string;
    durationSec?: number;
    fileName?: string;
  }>;
  skippedOversizedCount: number;
} {
  const docId = sanitizeId(project.id, "proj");
  const safeOwnerId = sanitizeId(ownerUid, "user");
  const limitedSlides = project.slides.slice(0, 150);
  const mediaAssets: Array<{
    mediaId: string;
    kind: "slide_audio" | "custom_music" | "avatar";
    mimeType: string;
    dataBase64: string;
    durationSec?: number;
    fileName?: string;
  }> = [];
  let skippedOversizedCount = 0;

  const slimSlides: MathSlide[] = limitedSlides.map((s, idx) => {
    const slideId = typeof s.id === "string" && s.id.trim() ? s.id : `slide_${idx}`;
    if (typeof s.audioBase64 === "string" && s.audioBase64.length > 0) {
      if (s.audioBase64.length <= MAX_MEDIA_BASE64_LEN) {
        mediaAssets.push({
          mediaId: sanitizeId(`aud_${idx}_${shortHash(slideId)}`, "aud"),
          kind: "slide_audio",
          mimeType: clampString(s.audioMimeType || "audio/wav", 60, "audio/wav"),
          dataBase64: s.audioBase64,
          durationSec:
            typeof s.audioDurationSec === "number" && Number.isFinite(s.audioDurationSec)
              ? Math.max(0, Math.min(600, s.audioDurationSec))
              : undefined,
          fileName: clampString(slideId, 160),
        });
      } else {
        skippedOversizedCount++;
      }
    }
    const { audioBase64: _strippedAudio, ...rest } = s;
    return stripUndefinedDeep({
      ...rest,
      id: slideId,
    });
  });

  const { cleanBrand, customMusicAsset, avatarAsset } = sanitizeBrandForCloud(project.brand, false);

  if (customMusicAsset) {
    mediaAssets.push({
      mediaId: "brand_custom_music",
      kind: "custom_music",
      mimeType: "audio/mpeg",
      dataBase64: customMusicAsset.base64,
      fileName: customMusicAsset.name,
    });
  } else if (project.brand.audioSettings?.customMusicBase64) {
    skippedOversizedCount++;
  }

  if (avatarAsset) {
    mediaAssets.push({
      mediaId: "brand_avatar",
      kind: "avatar",
      mimeType: avatarAsset.mimeType,
      dataBase64: avatarAsset.base64,
      fileName: "avatar",
    });
  }

  const aspectRatio =
    project.aspectRatio === "16:9" ||
    project.aspectRatio === "1:1" ||
    project.aspectRatio === "4:5" ||
    project.aspectRatio === "9:16"
      ? project.aspectRatio
      : "9:16";
  const exportQuality = project.exportQuality === "720p" ? "720p" : "1080p";
  const safeTitle = clampString(project.title?.trim() || "مشروع رياضيات", 300, "مشروع رياضيات");
  const safeDescription = clampString(project.description || "", 4000, "");
  const safeHashtags = clampString(project.hashtags || "", 500, "");
  const safeCategory =
    typeof project.category === "string" && project.category.trim()
      ? clampString(project.category.trim(), 40)
      : undefined;

  const projectPayload: Record<string, unknown> = stripUndefinedDeep({
    id: docId,
    ownerId: safeOwnerId,
    title: safeTitle,
    description: safeDescription,
    hashtags: safeHashtags,
    aspectRatio,
    exportQuality,
    ...(safeCategory ? { category: safeCategory } : {}),
    slides: slimSlides,
    brand: cleanBrand,
  });

  return { docId, projectPayload, mediaAssets, skippedOversizedCount };
}

export async function upsertUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.email) return;
  const uid = sanitizeId(user.uid, "user");
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  const displayName = clampString(
    user.displayName?.trim() || user.email.split("@")[0] || "صانع محتوى",
    120,
    "صانع محتوى"
  );
  const photoUrl = user.photoURL ? clampString(user.photoURL, 600) : undefined;
  const email = clampString(user.email, 256);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        stripUndefinedDeep({
          uid,
          email,
          displayName,
          ...(photoUrl ? { photoUrl } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await updateDoc(
        ref,
        stripUndefinedDeep({
          email,
          displayName,
          ...(photoUrl ? { photoUrl } : {}),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveProjectToCloud(
  userUid: string,
  project: MathProject
): Promise<{ cloudId: string; skippedOversizedCount: number }> {
  const uid = sanitizeId(userUid, "user");
  const { docId, projectPayload, mediaAssets, skippedOversizedCount } = sanitizeProjectForCloud(
    project,
    uid
  );
  const projectPath = `users/${uid}/projects/${docId}`;
  const projectRef = doc(db, "users", uid, "projects", docId);

  try {
    const existingSnap = await getDoc(projectRef);
    if (!existingSnap.exists()) {
      await setDoc(projectRef, {
        ...projectPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, ownerId: _owner, ...updatableFields } = projectPayload;
      await updateDoc(projectRef, {
        ...updatableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, projectPath);
  }

  for (const asset of mediaAssets) {
    const mediaPath = `${projectPath}/media/${asset.mediaId}`;
    const mediaRef = doc(db, "users", uid, "projects", docId, "media", asset.mediaId);
    try {
      const existingMedia = await getDoc(mediaRef);
      const baseData = stripUndefinedDeep({
        id: asset.mediaId,
        ownerId: uid,
        projectId: docId,
        kind: asset.kind,
        mimeType: asset.mimeType,
        dataBase64: asset.dataBase64,
        ...(asset.durationSec !== undefined ? { durationSec: asset.durationSec } : {}),
        ...(asset.fileName ? { fileName: asset.fileName } : {}),
      });
      if (!existingMedia.exists()) {
        await setDoc(mediaRef, {
          ...baseData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const { id: _id, ownerId: _o, projectId: _p, ...updatable } = baseData;
        await updateDoc(mediaRef, {
          ...updatable,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, mediaPath);
    }
  }

  return { cloudId: docId, skippedOversizedCount };
}

export async function loadCloudProjects(userUid: string): Promise<MathProject[]> {
  const uid = sanitizeId(userUid, "user");
  const path = `users/${uid}/projects`;
  try {
    const q = query(collection(db, "users", uid, "projects"), where("ownerId", "==", uid), limit(100));
    const snap = await getDocs(q);
    const results: MathProject[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        title: String(data.title || "مشروع محفوظ"),
        description: String(data.description || ""),
        hashtags: String(data.hashtags || ""),
        aspectRatio:
          data.aspectRatio === "16:9" ||
          data.aspectRatio === "1:1" ||
          data.aspectRatio === "4:5" ||
          data.aspectRatio === "9:16"
            ? data.aspectRatio
            : "9:16",
        exportQuality: data.exportQuality === "720p" ? "720p" : "1080p",
        category: typeof data.category === "string" ? (data.category as MathProject["category"]) : undefined,
        createdAt: timestampToIso(data.updatedAt || data.createdAt),
        brand: data.brand as ChannelBrand,
        slides: Array.isArray(data.slides) ? (data.slides as MathSlide[]) : [],
      };
    });
    return results.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function hydrateProjectMediaFromCloud(
  userUid: string,
  project: MathProject
): Promise<MathProject> {
  const uid = sanitizeId(userUid, "user");
  const docId = sanitizeId(project.id, "proj");
  const path = `users/${uid}/projects/${docId}/media`;

  try {
    const q = query(
      collection(db, "users", uid, "projects", docId, "media"),
      where("ownerId", "==", uid),
      where("projectId", "==", docId),
      limit(160)
    );
    const snap = await getDocs(q);
    if (snap.empty) return project;

    const slideAudioByFileName = new Map<string, { dataBase64: string; mimeType: string; durationSec?: number }>();
    let customMusic: { dataBase64: string; name?: string } | null = null;
    let avatarDataUrl: string | null = null;

    for (const d of snap.docs) {
      const m = d.data() as Record<string, unknown>;
      const kind = String(m.kind || "");
      const dataBase64 = typeof m.dataBase64 === "string" ? m.dataBase64 : "";
      const mimeType = typeof m.mimeType === "string" ? m.mimeType : "audio/wav";
      const fileName = typeof m.fileName === "string" ? m.fileName : "";
      if (!dataBase64) continue;

      if (kind === "slide_audio" && fileName) {
        slideAudioByFileName.set(fileName, {
          dataBase64,
          mimeType,
          durationSec: typeof m.durationSec === "number" ? m.durationSec : undefined,
        });
      } else if (kind === "custom_music") {
        customMusic = { dataBase64, name: fileName || undefined };
      } else if (kind === "avatar") {
        avatarDataUrl = `data:${mimeType};base64,${dataBase64}`;
      }
    }

    const hydratedSlides = project.slides.map((s) => {
      if (s.audioBase64) return s;
      const found = slideAudioByFileName.get(s.id);
      if (!found) return s;
      return {
        ...s,
        audioBase64: found.dataBase64,
        audioMimeType: found.mimeType,
        ...(found.durationSec ? { audioDurationSec: found.durationSec } : {}),
      };
    });

    return {
      ...project,
      slides: hydratedSlides,
      brand: {
        ...project.brand,
        ...(avatarDataUrl && !project.brand.avatarDataUrl ? { avatarDataUrl } : {}),
        audioSettings: {
          ...project.brand.audioSettings,
          ...(customMusic && !project.brand.audioSettings?.customMusicBase64
            ? {
                customMusicBase64: customMusic.dataBase64,
                ...(customMusic.name ? { customMusicName: customMusic.name } : {}),
              }
            : {}),
        },
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteProjectFromCloud(userUid: string, projectId: string): Promise<void> {
  const uid = sanitizeId(userUid, "user");
  const docId = sanitizeId(projectId, "proj");
  const projectPath = `users/${uid}/projects/${docId}`;

  try {
    const mediaQuery = query(
      collection(db, "users", uid, "projects", docId, "media"),
      where("ownerId", "==", uid),
      where("projectId", "==", docId),
      limit(160)
    );
    const mediaSnap = await getDocs(mediaQuery);
    for (const mDoc of mediaSnap.docs) {
      await deleteDoc(mDoc.ref);
    }
    await deleteDoc(doc(db, "users", uid, "projects", docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, projectPath);
  }
}

export async function saveUserSettingToCloud(
  userUid: string,
  kind: CloudSettingKind,
  rawPayload: Record<string, unknown>
): Promise<void> {
  const uid = sanitizeId(userUid, "user");
  const settingPath = `users/${uid}/settings/${kind}`;
  const ref = doc(db, "users", uid, "settings", kind);
  const payload = stripUndefinedDeep(rawPayload);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: kind,
        ownerId: uid,
        kind,
        payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, settingPath);
  }
}

export async function loadUserSettingFromCloud<T extends Record<string, unknown>>(
  userUid: string,
  kind: CloudSettingKind
): Promise<{ payload: T; updatedAtIso: string } | null> {
  const uid = sanitizeId(userUid, "user");
  const settingPath = `users/${uid}/settings/${kind}`;
  try {
    const snap = await getDoc(doc(db, "users", uid, "settings", kind));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (!data?.payload || typeof data.payload !== "object") return null;
    return {
      payload: data.payload as T,
      updatedAtIso: timestampToIso(data.updatedAt || data.createdAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, settingPath);
  }
}

export function buildBrandKitCloudPayload(
  brand: ChannelBrand,
  defaultTheme?: SlideTheme
): Record<string, unknown> {
  const { cleanBrand } = sanitizeBrandForCloud(brand, true);
  return stripUndefinedDeep({
    brand: cleanBrand,
    ...(defaultTheme ? { defaultTheme } : {}),
    savedAt: new Date().toISOString(),
  });
}

export function buildActiveDraftCloudPayload(project: MathProject): Record<string, unknown> {
  const { projectPayload } = sanitizeProjectForCloud(project, "draft_owner");
  const { ownerId: _o, ...draftProject } = projectPayload;
  return stripUndefinedDeep({
    project: {
      ...draftProject,
      id: project.id,
      createdAt: project.createdAt,
    },
    updatedAtMs: Date.now(),
  });
}

export function parseCloudBrandKit(raw: Record<string, unknown>): ChannelBrandKit | null {
  if (!raw?.brand || typeof raw.brand !== "object") return null;
  return {
    brand: raw.brand as ChannelBrand,
    defaultTheme: typeof raw.defaultTheme === "string" ? (raw.defaultTheme as SlideTheme) : undefined,
    savedAt: typeof raw.savedAt === "string" ? raw.savedAt : new Date().toISOString(),
  };
}
