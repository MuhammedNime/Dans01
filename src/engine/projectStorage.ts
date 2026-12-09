import type { ChannelBrand, ChannelBrandKit, MathProject, SlideTheme } from "../types";
import { saveOrDownloadBlob } from "./nativeExport";

const DB_NAME = "math_shorts_studio_db";
const DB_VERSION = 2;
const STORE_NAME = "projects";
const DRAFT_STORE_NAME = "drafts";
const DRAFT_KEY = "active_draft";
const LEGACY_LOCALSTORAGE_KEY = "math_shorts_studio_projects_v1";
const DRAFT_LOCALSTORAGE_KEY = "math_shorts_studio_autodraft_v1";
const BRAND_KIT_LOCALSTORAGE_KEY = "math_shorts_studio_brand_kit_v1";
const STUDIO_PREFS_LOCALSTORAGE_KEY = "math_shorts_studio_prefs_v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(DRAFT_STORE_NAME)) {
        db.createObjectStore(DRAFT_STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB"));
  });
}

function readLegacyLocalStorage(): MathProject[] {
  try {
    const raw = localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MathProject[]) : [];
  } catch {
    return [];
  }
}

export async function loadSavedProjects(): Promise<MathProject[]> {
  try {
    const db = await openDb();
    const projects = await new Promise<MathProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as MathProject[]) : []);
      req.onerror = () => reject(req.error);
    });

    if (projects.length === 0) {
      const legacy = readLegacyLocalStorage();
      if (legacy.length > 0) {
        await saveAllProjects(legacy);
        try {
          localStorage.removeItem(LEGACY_LOCALSTORAGE_KEY);
        } catch {
          // ignore
        }
        return legacy.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      }
    }

    return projects.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  } catch {
    return readLegacyLocalStorage();
  }
}

export async function saveProjectToDb(project: MathProject): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback to lightweight localStorage if IndexedDB fails
    try {
      const existing = readLegacyLocalStorage().filter((p) => p.id !== project.id);
      const lightweight = [project, ...existing].map((p) => ({
        ...p,
        slides: p.slides.map(({ audioBase64: _d, audioDurationSec: _dd, ...rest }) => rest),
      }));
      localStorage.setItem(LEGACY_LOCALSTORAGE_KEY, JSON.stringify(lightweight));
    } catch {
      // ignore quota error
    }
  }
}

export async function saveAllProjects(projects: MathProject[]): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const p of projects) {
      store.put(p);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = readLegacyLocalStorage().filter((p) => p.id !== id);
      localStorage.setItem(LEGACY_LOCALSTORAGE_KEY, JSON.stringify(existing));
    } catch {
      // ignore
    }
  }
}

export async function saveAutoDraft(project: MathProject): Promise<void> {
  const record = { key: DRAFT_KEY, project, updatedAt: Date.now() };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE_NAME, "readwrite");
      tx.objectStore(DRAFT_STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const lightProject: MathProject = {
        ...project,
        slides: project.slides.map(({ audioBase64: _a, audioDurationSec: _d, ...rest }) => rest),
      };
      localStorage.setItem(
        DRAFT_LOCALSTORAGE_KEY,
        JSON.stringify({ project: lightProject, updatedAt: record.updatedAt })
      );
    } catch {
      // ignore quota error
    }
  }
}

export async function loadAutoDraft(): Promise<{ project: MathProject; updatedAt: number } | null> {
  try {
    const db = await openDb();
    const rec = await new Promise<{ key: string; project: MathProject; updatedAt: number } | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(DRAFT_STORE_NAME, "readonly");
        const req = tx.objectStore(DRAFT_STORE_NAME).get(DRAFT_KEY);
        req.onsuccess = () =>
          resolve(req.result as { key: string; project: MathProject; updatedAt: number } | undefined);
        req.onerror = () => reject(req.error);
      }
    );
    if (rec?.project && Array.isArray(rec.project.slides) && rec.project.slides.length > 0) {
      return { project: rec.project, updatedAt: rec.updatedAt || Date.now() };
    }
  } catch {
    // fallback below
  }
  try {
    const raw = localStorage.getItem(DRAFT_LOCALSTORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { project?: MathProject; updatedAt?: number };
    if (parsed?.project && Array.isArray(parsed.project.slides) && parsed.project.slides.length > 0) {
      return { project: parsed.project, updatedAt: parsed.updatedAt || Date.now() };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function clearAutoDraft(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE_NAME, "readwrite");
      tx.objectStore(DRAFT_STORE_NAME).delete(DRAFT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(DRAFT_LOCALSTORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function exportProjectAsJson(project: MathProject): Promise<void> {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    project,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const safeName = (project.title || "math-project")
    .replace(/[^\w\u0600-\u06FF-]+/g, "_")
    .slice(0, 40);
  await saveOrDownloadBlob(blob, `${safeName}.mathshort.json`, project.title || "نسخة احتياطية للمشروع");
}

export function parseImportedProjectJson(rawText: string, fallbackBrand: MathProject["brand"]): MathProject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("ملف النسخة الاحتياطية ليس بصيغة JSON صالحة.");
  }

  const root =
    parsed && typeof parsed === "object" && "project" in (parsed as Record<string, unknown>)
      ? (parsed as { project: unknown }).project
      : parsed;

  if (!root || typeof root !== "object") {
    throw new Error("بيانات المشروع داخل الملف غير مكتملة.");
  }

  const candidate = root as Partial<MathProject>;
  if (!Array.isArray(candidate.slides) || candidate.slides.length === 0) {
    throw new Error("لم يتم العثور على مشاهد صالحة داخل ملف المشروع.");
  }

  const validSlides = candidate.slides.filter(
    (s) => s && typeof s === "object" && typeof s.layout === "string"
  );
  if (validSlides.length === 0) {
    throw new Error("بنية المشاهد في الملف غير متوافقة.");
  }

  const brand = candidate.brand
    ? {
        ...fallbackBrand,
        ...candidate.brand,
        audioSettings: {
          ...fallbackBrand.audioSettings,
          ...(candidate.brand.audioSettings || {}),
        },
        overlaySettings: {
          ...fallbackBrand.overlaySettings,
          ...(candidate.brand.overlaySettings || {}),
        },
        logoSettings: candidate.brand.logoSettings || fallbackBrand.logoSettings,
        customTheme: candidate.brand.customTheme || fallbackBrand.customTheme,
      }
    : fallbackBrand;

  return {
    id: typeof candidate.id === "string" && candidate.id.trim() ? candidate.id : `proj-${Date.now()}`,
    title: typeof candidate.title === "string" && candidate.title.trim() ? candidate.title : "مشروع مستورد",
    category: candidate.category,
    aspectRatio:
      candidate.aspectRatio === "16:9" || candidate.aspectRatio === "1:1" || candidate.aspectRatio === "9:16"
        ? candidate.aspectRatio
        : "9:16",
    exportQuality: candidate.exportQuality === "720p" ? "720p" : "1080p",
    hashtags: typeof candidate.hashtags === "string" ? candidate.hashtags : "",
    description: typeof candidate.description === "string" ? candidate.description : "",
    createdAt: typeof candidate.createdAt === "string" ? candidate.createdAt : new Date().toISOString(),
    brand,
    slides: validSlides.map((s, idx) => ({
      ...s,
      id: typeof s.id === "string" && s.id.trim() ? s.id : `slide-${Date.now()}-${idx}`,
      theme: s.theme || "light",
      kicker: typeof s.kicker === "string" ? s.kicker : `الخطوة ${idx + 1}`,
      title: typeof s.title === "string" ? s.title : "",
      mainExpression: typeof s.mainExpression === "string" ? s.mainExpression : "",
      narration: typeof s.narration === "string" ? s.narration : "",
      durationSec: Number(s.durationSec) > 0 ? Number(s.durationSec) : 4,
    })),
  };
}

export function saveChannelBrandKit(brand: ChannelBrand, defaultTheme?: SlideTheme): boolean {
  const payload: ChannelBrandKit = {
    brand: {
      ...brand,
      audioSettings: { ...brand.audioSettings },
      overlaySettings: { ...brand.overlaySettings },
      ...(brand.logoSettings ? { logoSettings: { ...brand.logoSettings } } : {}),
      ...(brand.customTheme ? { customTheme: { ...brand.customTheme } } : {}),
    },
    ...(defaultTheme ? { defaultTheme } : {}),
    savedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(BRAND_KIT_LOCALSTORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    try {
      // Retry without oversized customMusicBase64 if quota exceeded
      const slim: ChannelBrandKit = {
        ...payload,
        brand: {
          ...payload.brand,
          audioSettings: {
            ...payload.brand.audioSettings,
            customMusicBase64: undefined,
            customMusicName: undefined,
          },
        },
      };
      localStorage.setItem(BRAND_KIT_LOCALSTORAGE_KEY, JSON.stringify(slim));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadChannelBrandKit(): ChannelBrandKit | null {
  try {
    const raw = localStorage.getItem(BRAND_KIT_LOCALSTORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChannelBrandKit>;
    if (!parsed || !parsed.brand || typeof parsed.brand !== "object") return null;
    return {
      brand: parsed.brand,
      defaultTheme: parsed.defaultTheme,
      savedAt: parsed.savedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearChannelBrandKit(): void {
  try {
    localStorage.removeItem(BRAND_KIT_LOCALSTORAGE_KEY);
  } catch {
    // ignore
  }
}

export function saveStudioPrefsLocal<T extends Record<string, unknown>>(prefs: T): void {
  try {
    localStorage.setItem(STUDIO_PREFS_LOCALSTORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export function loadStudioPrefsLocal<T extends Record<string, unknown>>(): T | null {
  try {
    const raw = localStorage.getItem(STUDIO_PREFS_LOCALSTORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as T) : null;
  } catch {
    return null;
  }
}
