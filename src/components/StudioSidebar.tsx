import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Cloud,
  Copy,
  Download,
  Loader2,
  LogIn,
  LogOut,
  Mic,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import { CUSTOM_THEME_PRESETS, generateRandomHarmonyPalette } from "../engine/themePalette";
import {
  BACKGROUND_PATTERN_OPTIONS,
  CAPTION_STYLE_OPTIONS,
  CARD_STYLE_OPTIONS,
  FONT_PRESET_OPTIONS,
  PROGRESS_STYLE_OPTIONS,
  STAGE_MOTION_OPTIONS,
  TRANSITION_OPTIONS,
  buildBrandPatchForPresentationPack,
  generateUniqueVisualLook,
  stepPresentationStylePack,
  type PresentationStyleCategory,
} from "../engine/visualDirector";
import { EXTRA_PRESETS } from "../presets";
import { MUSIC_PRESET_OPTIONS } from "../engine/audioEngine";
import type {
  CameraMotionMode,
  CaptionHighlightStyle,
  MathProject,
  MusicPreset,
  NotationMode,
  PipOverlaySettings,
  ProgressBarStyle,
  SlideTransitionType,
  StageMotionPreset,
  TemplateCategory,
  VoiceName,
} from "../types";
import { BrandLogoStudio } from "./BrandLogoStudio";
import { PresentationStyleGallery } from "./PresentationStyleGallery";

export type SidebarSection = "presets" | "saved" | "brand";
type CategoryFilter = "all" | TemplateCategory;

interface StudioSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  project: MathProject;
  savedProjects: MathProject[];
  onLoadPreset: (preset: MathProject) => void;
  onLoadSaved: (saved: MathProject) => void;
  onDeleteSaved: (id: string) => void;
  onSaveCurrent: () => void;
  onStartNewBlank?: () => void;
  onUpdateBrand: (patch: Partial<MathProject["brand"]>) => void;
  onUpdateProjectMeta: (patch: Partial<Pick<MathProject, "title" | "hashtags" | "description">>) => void;
  onAvatarUpload: (file: File | undefined) => void;
  onCopyYoutubeMeta: () => void;
  onSetNotationMode: (mode: NotationMode) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File | undefined) => void;
  hasSavedBrandKit?: boolean;
  onSaveBrandKit?: () => void;
  onLoadBrandKit?: () => void;
  onBalancePacing?: () => void;
  onCopyPublishingPack?: () => void;
  cloudUser?: { email: string | null; displayName: string | null; photoURL: string | null } | null;
  authReady?: boolean;
  isSigningInGoogle?: boolean;
  isSyncingCloud?: boolean;
  lastSyncedAt?: string | null;
  authFeedback?: { kind: "success" | "error" | "info"; text: string } | null;
  onSignInGoogle?: () => void;
  onSignOutGoogle?: () => void;
  onSyncAllToCloud?: () => void;
  requestedSection?: SidebarSection | null;
  sectionNonce?: number;
}

const CATEGORY_TABS: { value: CategoryFilter; label: string }[] = [
  { value: "all", label: "الكل" },
  { value: "algebra", label: "جبر" },
  { value: "geometry", label: "هندسة" },
  { value: "tricks", label: "حيل" },
  { value: "mistakes_compare", label: "مقارنات" },
];

const VOICE_OPTIONS: { value: VoiceName; label: string; desc: string }[] = [
  { value: "Kore", label: "Kore — متوازن", desc: "واضح للشروحات التعليمية" },
  { value: "Puck", label: "Puck — حماسي", desc: "سريع وجذاب لـ Shorts" },
  { value: "Charon", label: "Charon — رخيم", desc: "عميق للقصص الرياضية" },
  { value: "Fenrir", label: "Fenrir — حازم", desc: "مباشر للتحديات" },
  { value: "Zephyr", label: "Zephyr — هادئ", desc: "مناسب للمراحل التمهيدية" },
];

const INLINE_MATH_SEGMENT_RE =
  /(\((?:[^()\u0600-\u06FF]|\([^()\u0600-\u06FF]*\))*\)(?:\s*[²³^+\-−×÷*/=<>0-9A-Za-z√()](?:[0-9A-Za-z√²³^+\-−×÷*/=.<>\s()]*[0-9A-Za-z²³)])?)?|[A-Za-z0-9√][A-Za-z0-9√²³^+\-−×÷*/=.<>,%\s]*[+\-−×÷*/=^²³√][A-Za-z0-9√²³^+\-−×÷*/=.<>,%\s]*[0-9A-Za-z²³]|√\d+(?:\.\d+)?)/g;

function renderBidiText(text: string) {
  const parts: Array<{ text: string; isMath: boolean }> = [];
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_MATH_SEGMENT_RE)) {
    const idx = match.index ?? 0;
    const raw = match[0];
    if (idx > lastIndex) {
      parts.push({ text: text.slice(lastIndex, idx), isMath: false });
    }
    parts.push({ text: raw, isMath: true });
    lastIndex = idx + raw.length;
  }
  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), isMath: false });
  }
  if (parts.length === 0) return text;
  return parts.map((part, i) =>
    part.isMath ? (
      <bdi key={i} dir="ltr" className="inline-block">
        {part.text}
      </bdi>
    ) : (
      <span key={i}>{part.text}</span>
    )
  );
}

export function StudioSidebar({
  isOpen,
  onClose,
  project,
  savedProjects,
  onLoadPreset,
  onLoadSaved,
  onDeleteSaved,
  onSaveCurrent,
  onStartNewBlank,
  onUpdateBrand,
  onUpdateProjectMeta,
  onAvatarUpload,
  onCopyYoutubeMeta,
  onSetNotationMode,
  onExportBackup,
  onImportBackup,
  hasSavedBrandKit,
  onSaveBrandKit,
  onLoadBrandKit,
  onBalancePacing,
  onCopyPublishingPack,
  cloudUser,
  authReady,
  isSigningInGoogle = false,
  isSyncingCloud,
  lastSyncedAt,
  authFeedback,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncAllToCloud,
  requestedSection,
  sectionNonce,
}: StudioSidebarProps) {
  const [section, setSection] = useState<SidebarSection>("presets");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [lastLookSummary, setLastLookSummary] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen && requestedSection) {
      setSection(requestedSection);
    }
  }, [isOpen, requestedSection, sectionNonce]);

  const filteredPresets =
    categoryFilter === "all"
      ? EXTRA_PRESETS
      : EXTRA_PRESETS.filter((p) => p.category === categoryFilter);

  const sidebarBody = (
    <div className="flex flex-col h-full bg-white">
      {/* Sidebar Header */}
      <div className="flex items-center justify-between px-4 h-12 border-b border-slate-200 shrink-0">
        <span className="text-sm font-display font-bold text-slate-900 whitespace-nowrap">
          مكتبة الاستوديو والهوية
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق القائمة الجانبية"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Start Blank + Save + Notation Mode */}
      <div className="px-4 py-3 border-b border-slate-100 flex flex-col gap-2.5 shrink-0">
        <div className="grid grid-cols-1 gap-1.5">
          {onStartNewBlank && (
            <button
              type="button"
              onClick={onStartNewBlank}
              className="w-full min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold hover:bg-red-700 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>فيديو جديد من الصفر</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSaveCurrent}
            className="w-full min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>حفظ المشروع الحالي</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => onSetNotationMode("latin")}
            className={`min-h-[42px] sm:min-h-[36px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              project.brand.notationMode === "latin"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            رموز (x, 1)
          </button>
          <button
            type="button"
            onClick={() => onSetNotationMode("arabic")}
            className={`min-h-[42px] sm:min-h-[36px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              project.brand.notationMode === "arabic"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            رموز (س، ١)
          </button>
        </div>

        {/* Cloud Account & Email Sync Card */}
        {authReady && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 flex flex-col gap-2">
            {cloudUser ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-[#0F172A] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {(cloudUser.displayName || cloudUser.email || "U").slice(0, 1).toUpperCase()}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-bold text-slate-900 truncate">
                        {cloudUser.displayName || "حساب Google"}
                      </span>
                      <span dir="ltr" className="text-[10px] text-slate-500 truncate text-right">
                        {cloudUser.email}
                      </span>
                    </div>
                  </div>
                  {onSignOutGoogle && (
                    <button
                      type="button"
                      onClick={onSignOutGoogle}
                      title="تسجيل الخروج"
                      aria-label="تسجيل الخروج"
                      className="min-h-[40px] min-w-[40px] sm:min-h-[30px] sm:min-w-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1 truncate">
                    <Cloud className="w-3 h-3 shrink-0" />
                    <span>
                      {isSyncingCloud
                        ? "جارٍ الحفظ بالسحابة..."
                        : lastSyncedAt
                          ? `محفوظ بالإيميل (${new Date(lastSyncedAt).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })})`
                          : "الحفظ التلقائي بالإيميل مفعّل"}
                    </span>
                  </span>
                  {onSyncAllToCloud && (
                    <button
                      type="button"
                      disabled={isSyncingCloud}
                      onClick={onSyncAllToCloud}
                      className="min-h-[38px] sm:min-h-[28px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50 flex items-center gap-1 shrink-0"
                    >
                      <RefreshCw className={`w-3 h-3 ${isSyncingCloud ? "animate-spin" : ""}`} />
                      <span>مزامنة الكل</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-slate-700 leading-snug">
                  اربط بريدك الإلكتروني لحفظ كل المشاريع والصوت والهوية بالسحابة تلقائياً
                </span>
                {onSignInGoogle && (
                  <button
                    type="button"
                    disabled={isSigningInGoogle}
                    onClick={onSignInGoogle}
                    className="w-full min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0284C7] text-white text-xs font-bold hover:bg-sky-700 disabled:opacity-60 transition-colors"
                  >
                    {isSigningInGoogle ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LogIn className="w-3.5 h-3.5" />
                    )}
                    <span>{isSigningInGoogle ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول بحساب Google"}</span>
                  </button>
                )}
              </div>
            )}
            {authFeedback && (
              <div
                className={`mt-1 px-2.5 py-2 rounded-lg text-[11px] font-medium leading-relaxed border ${
                  authFeedback.kind === "error"
                    ? "bg-red-50 border-red-200 text-red-800"
                    : authFeedback.kind === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                {authFeedback.text}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sidebar Section Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-200 px-2 pt-2 gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setSection("presets")}
          className={`min-h-[40px] flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
            section === "presets"
              ? "border-[#DC2626] text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>القوالب ({EXTRA_PRESETS.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection("saved")}
          className={`min-h-[40px] flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
            section === "saved"
              ? "border-[#DC2626] text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Save className="w-3.5 h-3.5" />
          <span>المحفوظات ({savedProjects.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection("brand")}
          className={`min-h-[40px] flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
            section === "brand"
              ? "border-[#DC2626] text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          <span>القناة والصوت</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3">
        {section === "presets" && (
          <>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0 pb-1">
              {CATEGORY_TABS.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategoryFilter(cat.value)}
                  className={`min-h-[40px] sm:min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === cat.value
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col divide-y divide-slate-100">
              {filteredPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onLoadPreset(preset);
                    onClose();
                  }}
                  className="py-3 px-2 text-right hover:bg-slate-50 rounded-lg transition-colors flex flex-col gap-1"
                >
                  <div className="text-xs font-bold text-slate-900 leading-snug">
                    {renderBidiText(preset.title)}
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 min-w-0">
                    <span className="font-mono-num whitespace-nowrap shrink-0">
                      {preset.slides.length} مشاهد
                    </span>
                    <span aria-hidden="true" className="shrink-0">·</span>
                    <span className="line-clamp-1 min-w-0">{preset.description}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {section === "saved" && (
          <div className="flex flex-col gap-3">
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                onImportBackup(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="min-h-[44px] sm:min-h-[38px] flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير نسخة JSON</span>
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="min-h-[44px] sm:min-h-[38px] flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>استيراد JSON</span>
              </button>
            </div>

            {savedProjects.length === 0 ? (
              <div className="py-8 text-center flex flex-col items-center gap-2 text-slate-500">
                <p className="text-xs font-medium">لا توجد مشاريع محفوظة بعد.</p>
                <p className="text-[11px] text-slate-400">
                  اضغط «حفظ المشروع الحالي» بالأعلى أو صدّر نسخة احتياطية JSON.
                </p>
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-slate-100">
                {savedProjects.map((sp) => (
                  <div key={sp.id} className="py-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadSaved(sp);
                        onClose();
                      }}
                      className="flex-1 text-right min-h-[44px] flex flex-col justify-center gap-0.5 hover:opacity-80"
                    >
                      <span className="text-xs font-bold text-slate-900 line-clamp-1">
                        {renderBidiText(sp.title)}
                      </span>
                      <span className="text-[11px] text-slate-500 whitespace-nowrap">
                        {sp.slides.length} مشاهد · {new Date(sp.createdAt).toLocaleDateString("ar")}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSaved(sp.id)}
                      aria-label="حذف المشروع"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === "brand" && (
          <div className="flex flex-col gap-4">
            <BrandLogoStudio
              brand={project.brand}
              onUpdateBrand={onUpdateBrand}
              onAvatarUpload={onAvatarUpload}
            />

            <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
              {/* Visual Diversity Lab Header + 1-Click Randomizer */}
              <div className="rounded-xl border border-slate-200 bg-gradient-to-br from-slate-900 to-slate-800 p-3 text-white flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>مختبر المظهر (منع تكرار يوتيوب)</span>
                  </span>
                </div>
                <p className="text-[10px] text-slate-300 leading-relaxed">
                  بدّل الألوان والخلفيات والخطوط والبطاقات بضغطة واحدة ليظهر كل فيديو بهوية بصرية جديدة تماماً.
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const bundle = generateUniqueVisualLook(project.brand);
                      onUpdateBrand({
                        customTheme: bundle.customTheme,
                        visualStyle: bundle.visualStyle,
                        overlaySettings: {
                          ...project.brand.overlaySettings,
                          ...bundle.overlayPatch,
                        },
                      });
                      setLastLookSummary(bundle.labelSummary);
                    }}
                    className="min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-bold hover:bg-amber-300 transition-colors flex items-center justify-center gap-1"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>مظهر فريد الآن 🎲</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const harmony = generateRandomHarmonyPalette();
                      onUpdateBrand({ customTheme: harmony });
                      setLastLookSummary(`باليت متناسق (${harmony.bg})`);
                    }}
                    className="min-h-[44px] sm:min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/10 text-white border border-white/20 text-[11px] font-semibold hover:bg-white/20 transition-colors flex items-center justify-center gap-1"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>خلطة ألوان 🎨</span>
                  </button>
                </div>
                {lastLookSummary && (
                  <div className="text-[10px] text-amber-200 font-semibold truncate">
                    المظهر الحالي: {lastLookSummary}
                  </div>
                )}
              </div>

              <PresentationStyleGallery
                brand={project.brand}
                compact
                onSelectPack={(packId) => {
                  const res = buildBrandPatchForPresentationPack(project.brand, packId);
                  if (res) {
                    onUpdateBrand(res.brandPatch);
                    setLastLookSummary(res.pack.name);
                  }
                }}
                onStepPack={(delta: 1 | -1, category: PresentationStyleCategory) => {
                  const res = stepPresentationStylePack(project.brand, delta, category);
                  onUpdateBrand(res.brandPatch);
                  setLastLookSummary(res.pack.name);
                }}
                onRandomLook={() => {
                  const bundle = generateUniqueVisualLook(project.brand);
                  onUpdateBrand({
                    customTheme: bundle.customTheme,
                    visualStyle: bundle.visualStyle,
                    overlaySettings: {
                      ...project.brand.overlaySettings,
                      ...bundle.overlayPatch,
                    },
                  });
                  setLastLookSummary(bundle.labelSummary);
                }}
                onChangeMotionStyle={(motionStyle: StageMotionPreset) => {
                  onUpdateBrand({
                    visualStyle: {
                      ...project.brand.visualStyle,
                      presentationPackId: undefined,
                      motionStyle,
                    },
                  });
                  setLastLookSummary(
                    STAGE_MOTION_OPTIONS.find((m) => m.id === motionStyle)?.label || "حركة مخصّصة"
                  );
                }}
                onChangeCameraMotion={(cameraMotion: CameraMotionMode) => {
                  onUpdateBrand({
                    visualStyle: {
                      ...project.brand.visualStyle,
                      cameraMotion,
                    },
                  });
                }}
              />

              {/* 16 Palettes + Custom Color Toggle */}
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5" />
                  <span>باليتات الألوان الجاهزة (16 لوحة)</span>
                </label>
                <input
                  type="checkbox"
                  checked={Boolean(project.brand.customTheme?.enabled)}
                  onChange={(e) => {
                    const current = project.brand.customTheme || CUSTOM_THEME_PRESETS[0].palette;
                    onUpdateBrand({
                      customTheme: { ...current, enabled: e.target.checked },
                    });
                  }}
                  aria-label="تفعيل الألوان المخصصة"
                  className="accent-[#0F172A] w-4 h-4 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {CUSTOM_THEME_PRESETS.map((preset) => {
                  const isActive =
                    Boolean(project.brand.customTheme?.enabled) &&
                    project.brand.customTheme?.paletteId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateBrand({ customTheme: { ...preset.palette, enabled: true } })}
                      className={`min-h-[40px] sm:min-h-[34px] px-2 py-1 rounded-lg border flex items-center gap-1.5 text-right transition-colors ${
                        isActive
                          ? "border-slate-900 bg-slate-100"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex items-center -space-x-1 shrink-0">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: preset.palette.bg }}
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/80"
                          style={{ backgroundColor: preset.palette.accent }}
                        />
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700 truncate">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {project.brand.customTheme?.enabled && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700">
                    <span>الخلفية</span>
                    <input
                      type="color"
                      value={project.brand.customTheme.bg}
                      onChange={(e) =>
                        onUpdateBrand({
                          customTheme: { ...project.brand.customTheme!, bg: e.target.value },
                        })
                      }
                      className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700">
                    <span>النص</span>
                    <input
                      type="color"
                      value={project.brand.customTheme.ink}
                      onChange={(e) =>
                        onUpdateBrand({
                          customTheme: { ...project.brand.customTheme!, ink: e.target.value },
                        })
                      }
                      className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700">
                    <span>التمييز</span>
                    <input
                      type="color"
                      value={project.brand.customTheme.accent}
                      onChange={(e) =>
                        onUpdateBrand({
                          customTheme: { ...project.brand.customTheme!, accent: e.target.value },
                        })
                      }
                      className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700">
                    <span>الثانوي</span>
                    <input
                      type="color"
                      value={project.brand.customTheme.secondaryAccent || "#38BDF8"}
                      onChange={(e) =>
                        onUpdateBrand({
                          customTheme: {
                            ...project.brand.customTheme!,
                            secondaryAccent: e.target.value,
                          },
                        })
                      }
                      className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                    />
                  </label>
                </div>
              )}

              {/* 10 Background Patterns */}
              <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    نمط خلفية الفيديو (10 خلفيات)
                  </span>
                  <span className="text-[10px] font-mono-num text-slate-400">
                    {Math.round((project.brand.visualStyle?.patternOpacity ?? 1) * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {BACKGROUND_PATTERN_OPTIONS.map((pat) => {
                    const selected = (project.brand.visualStyle?.backgroundPattern || "auto") === pat.id;
                    return (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() =>
                          onUpdateBrand({
                            visualStyle: {
                              ...project.brand.visualStyle,
                              backgroundPattern: pat.id,
                            },
                          })
                        }
                        className={`min-h-[42px] px-2.5 py-1.5 rounded-lg border text-right transition-colors flex flex-col justify-center ${
                          selected
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="text-[11px] font-bold leading-tight truncate">{pat.label}</span>
                        <span
                          className={`text-[9px] truncate ${
                            selected ? "text-slate-300" : "text-slate-400"
                          }`}
                        >
                          {pat.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-600 pt-0.5">
                  <span className="whitespace-nowrap">وضوح الخلفية</span>
                  <input
                    type="range"
                    min={0.4}
                    max={1.6}
                    step={0.1}
                    value={project.brand.visualStyle?.patternOpacity ?? 1}
                    onChange={(e) =>
                      onUpdateBrand({
                        visualStyle: {
                          ...project.brand.visualStyle,
                          patternOpacity: Number(e.target.value),
                        },
                      })
                    }
                    className="flex-1 accent-[#0F172A] h-1.5"
                  />
                </label>
              </div>

              {/* 6 Arabic Fonts */}
              <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5" />
                  <span>الخط العربي للعناوين والشرح (6 خطوط)</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {FONT_PRESET_OPTIONS.map((f) => {
                    const selected = (project.brand.visualStyle?.fontPreset || "cairo") === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          onUpdateBrand({
                            visualStyle: {
                              ...project.brand.visualStyle,
                              fontPreset: f.id,
                            },
                          })
                        }
                        style={{ fontFamily: f.displayCss }}
                        className={`min-h-[42px] px-2.5 py-1.5 rounded-lg border text-right transition-colors flex flex-col justify-center ${
                          selected
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <span className="text-xs font-bold leading-tight">{f.previewName}</span>
                        <span
                          className={`text-[9px] truncate ${
                            selected ? "text-slate-300" : "text-slate-500"
                          }`}
                        >
                          {f.label.split("—")[1]?.trim() || f.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6 Card Frame Styles */}
              <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
                <span className="text-xs font-semibold text-slate-700">إطار البطاقات والمسرح</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {CARD_STYLE_OPTIONS.map((cs) => {
                    const selected = (project.brand.visualStyle?.cardStyle || "auto") === cs.id;
                    return (
                      <button
                        key={cs.id}
                        type="button"
                        onClick={() =>
                          onUpdateBrand({
                            visualStyle: {
                              ...project.brand.visualStyle,
                              cardStyle: cs.id,
                            },
                          })
                        }
                        className={`min-h-[34px] px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors ${
                          selected
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {cs.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stage Motion & Animation Personalities */}
              <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  شخصية الحركة والأنيميشن ({STAGE_MOTION_OPTIONS.length} أنماط)
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {STAGE_MOTION_OPTIONS.map((m) => {
                    const selected = (project.brand.visualStyle?.motionStyle || "smooth_glide") === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          onUpdateBrand({
                            visualStyle: {
                              ...project.brand.visualStyle,
                              presentationPackId: undefined,
                              motionStyle: m.id,
                            },
                          })
                        }
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-lg border text-right transition-colors flex flex-col justify-center ${
                          selected
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="text-[11px] font-bold leading-tight truncate">{m.label}</span>
                        <span
                          className={`text-[9px] truncate ${
                            selected ? "text-slate-300" : "text-slate-400"
                          }`}
                        >
                          {m.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Smart Camera Pan & Zoom Mode */}
                <div className="pt-2 flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    تتبع الكاميرا الذكي (Pan & Zoom)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "auto", label: "تلقائي" },
                        { id: "on", label: "مفعّل دائماً" },
                        { id: "off", label: "إيقاف" },
                      ] as const
                    ).map((camOpt) => {
                      const activeCam = (project.brand.visualStyle?.cameraMotion || "auto") === camOpt.id;
                      return (
                        <button
                          key={camOpt.id}
                          type="button"
                          onClick={() =>
                            onUpdateBrand({
                              visualStyle: {
                                ...project.brand.visualStyle,
                                cameraMotion: camOpt.id,
                              },
                            })
                          }
                          className={`min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap ${
                            activeCam
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {camOpt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Audio-Reactive Spectrum Bars Toggle */}
                <div className="pt-2 flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    مطياف الصوت التفاعلي (Audio Bars)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "auto", value: undefined, label: "تلقائي" },
                        { id: "on", value: true, label: "مفعّل دائماً" },
                        { id: "off", value: false, label: "إيقاف" },
                      ] as const
                    ).map((audioOpt) => {
                      const currentVal = project.brand.visualStyle?.audioVisualizer;
                      const activeAudio =
                        audioOpt.value === undefined
                          ? currentVal === undefined
                          : currentVal === audioOpt.value;
                      return (
                        <button
                          key={audioOpt.id}
                          type="button"
                          onClick={() =>
                            onUpdateBrand({
                              visualStyle: {
                                ...project.brand.visualStyle,
                                audioVisualizer: audioOpt.value,
                              },
                            })
                          }
                          className={`min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap ${
                            activeAudio
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {audioOpt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Transitions, Caption Style & Progress Style */}
              <div className="border-t border-slate-100 pt-3 grid grid-cols-1 gap-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-slate-600">حركة الانتقال بين المشاهد</label>
                  <select
                    value={project.brand.overlaySettings?.transition || "none"}
                    onChange={(e) =>
                      onUpdateBrand({
                        overlaySettings: {
                          ...project.brand.overlaySettings,
                          transition: e.target.value as SlideTransitionType,
                        },
                      })
                    }
                    className="w-full min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
                  >
                    {TRANSITION_OPTIONS.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-semibold text-slate-600">تمييز الكلمة الناطقة</label>
                    <select
                      value={project.brand.overlaySettings?.captionHighlightStyle || "pill"}
                      onChange={(e) =>
                        onUpdateBrand({
                          overlaySettings: {
                            ...project.brand.overlaySettings,
                            captionHighlightStyle: e.target.value as CaptionHighlightStyle,
                          },
                        })
                      }
                      className="w-full min-h-[36px] px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white"
                    >
                      {CAPTION_STYLE_OPTIONS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-semibold text-slate-600">شريط التقدم</label>
                    <select
                      value={project.brand.overlaySettings?.progressBarStyle || "continuous"}
                      onChange={(e) =>
                        onUpdateBrand({
                          overlaySettings: {
                            ...project.brand.overlaySettings,
                            progressBarStyle: e.target.value as ProgressBarStyle,
                          },
                        })
                      }
                      className="w-full min-h-[36px] px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white"
                    >
                      {PROGRESS_STYLE_OPTIONS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="min-h-[36px] flex items-center gap-2 pt-1 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(project.brand.visualStyle?.seamlessLoop)}
                    onChange={(e) =>
                      onUpdateBrand({
                        visualStyle: {
                          ...project.brand.visualStyle,
                          seamlessLoop: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span className="font-semibold">تكرار دائري متصل (Seamless Loop لـ Shorts/Reels)</span>
                </label>

                <label className="min-h-[36px] flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.brand.visualStyle?.semanticColorCoding !== false}
                    onChange={(e) =>
                      onUpdateBrand({
                        visualStyle: {
                          ...project.brand.visualStyle,
                          semanticColorCoding: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#0284C7] w-4 h-4"
                  />
                  <span className="font-semibold">تلوين المتغيرات دلالياً (أسلوب 3B1B: س، ص، θ)</span>
                </label>

                <label className="min-h-[36px] flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.brand.visualStyle?.spotlightActiveStep !== false}
                    onChange={(e) =>
                      onUpdateBrand({
                        visualStyle: {
                          ...project.brand.visualStyle,
                          spotlightActiveStep: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#0284C7] w-4 h-4"
                  />
                  <span className="font-semibold">تركيز المخرج (تعتيم الخطوات غير النشطة أثناء الشرح)</span>
                </label>
              </div>
            </div>

            {/* Teacher Picture-in-Picture (PiP) Corner Bubble */}
            {(() => {
              const pip: PipOverlaySettings = project.brand.visualStyle?.pipOverlay || {
                enabled: false,
                position: "bottom_left",
                sizePct: 18,
                shape: "circle",
                borderGlow: true,
              };
              const setPip = (patch: Partial<PipOverlaySettings>) =>
                onUpdateBrand({
                  visualStyle: {
                    ...project.brand.visualStyle,
                    pipOverlay: { ...pip, ...patch },
                  },
                });
              return (
                <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
                  <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <span>نافذة المعلم العائمة (PiP: صورة أو فيديو)</span>
                    <input
                      type="checkbox"
                      checked={pip.enabled}
                      onChange={(e) => setPip({ enabled: e.target.checked })}
                      className="accent-[#DC2626] w-4 h-4"
                    />
                  </label>
                  {pip.enabled && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-2 text-xs">
                      <label className="min-h-[38px] flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 font-semibold hover:bg-slate-100 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{pip.mediaDataUrl ? "تغيير صورة/فيديو المعلم" : "رفع صورة أو فيديو قصير للمعلم"}</span>
                        <input
                          type="file"
                          accept="image/*,video/mp4,video/webm"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const isVid = file.type.startsWith("video/");
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === "string") {
                                setPip({
                                  enabled: true,
                                  mediaDataUrl: reader.result,
                                  mediaType: isVid ? "video" : "image",
                                });
                              }
                            };
                            reader.readAsDataURL(file);
                            e.currentTarget.value = "";
                          }}
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: "top_right", label: "أعلى يمين" },
                            { id: "top_left", label: "أعلى يسار" },
                            { id: "bottom_right", label: "أسفل يمين" },
                            { id: "bottom_left", label: "أسفل يسار" },
                          ] as const
                        ).map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => setPip({ position: pos.id })}
                            className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-bold ${
                              pip.position === pos.id
                                ? "bg-slate-900 border-slate-900 text-white"
                                : "bg-white border-slate-200 text-slate-700"
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2 items-center">
                        <div className="flex items-center gap-1">
                          {(["circle", "rounded"] as const).map((sh) => (
                            <button
                              key={sh}
                              type="button"
                              onClick={() => setPip({ shape: sh })}
                              className={`flex-1 min-h-[28px] rounded border text-[11px] font-bold ${
                                (pip.shape || "circle") === sh
                                  ? "bg-slate-900 border-slate-900 text-white"
                                  : "bg-white border-slate-200 text-slate-600"
                              }`}
                            >
                              {sh === "circle" ? "دائري" : "مربع"}
                            </button>
                          ))}
                        </div>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[10px] font-mono-num text-slate-500">
                            الحجم: {pip.sizePct ?? 18}%
                          </span>
                          <input
                            type="range"
                            min={14}
                            max={28}
                            step={1}
                            value={pip.sizePct ?? 18}
                            onChange={(e) => setPip({ sizePct: Number(e.target.value) })}
                            className="accent-[#0F172A]"
                          />
                        </label>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                        <input
                          type="checkbox"
                          checked={pip.borderGlow !== false}
                          onChange={(e) => setPip({ borderGlow: e.target.checked })}
                          className="accent-[#0F172A] w-3.5 h-3.5"
                        />
                        <span>إطار مضيء متناغم مع ألوان القناة</span>
                      </label>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5" />
                <span>صوت المعلّق الذكي</span>
              </label>
              <div className="flex flex-col gap-1.5">
                {VOICE_OPTIONS.map((v) => {
                  const selected = project.brand.voiceName === v.value;
                  return (
                    <button
                      key={v.value}
                      type="button"
                      onClick={() => onUpdateBrand({ voiceName: v.value })}
                      className={`min-h-[44px] px-3 py-2 rounded-lg border text-right transition-colors ${
                        selected
                          ? "border-slate-900 bg-slate-50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">{v.label}</div>
                      <div className="text-[11px] text-slate-500">{v.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 flex flex-col gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">طابع الموسيقى التلقائية</span>
                  <select
                    value={project.brand.audioSettings?.musicPreset || "lofi"}
                    onChange={(e) =>
                      onUpdateBrand({
                        audioSettings: {
                          ...project.brand.audioSettings,
                          musicPreset: e.target.value as MusicPreset,
                        },
                      })
                    }
                    className="min-h-[34px] px-2 rounded-lg border border-slate-200 bg-white font-semibold"
                  >
                    {MUSIC_PRESET_OPTIONS.map((mp) => (
                      <option key={mp.value} value={mp.value}>
                        {mp.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                    صوت المؤثرات (SFX): {Math.round((project.brand.audioSettings?.sfxVolume ?? 1) * 100)}%
                  </span>
                  <input
                    type="range"
                    min={0.2}
                    max={1.5}
                    step={0.1}
                    value={project.brand.audioSettings?.sfxVolume ?? 1}
                    onChange={(e) =>
                      onUpdateBrand({
                        audioSettings: {
                          ...project.brand.audioSettings,
                          sfxVolume: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-[#0F172A]"
                  />
                </div>
                {project.brand.audioSettings?.customMusicBase64 && (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                      نقطة بداية الموسيقى المرفوعة: {project.brand.audioSettings?.musicStartOffsetSec ?? 0}ث
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={120}
                      step={1}
                      value={project.brand.audioSettings?.musicStartOffsetSec ?? 0}
                      onChange={(e) =>
                        onUpdateBrand({
                          audioSettings: {
                            ...project.brand.audioSettings,
                            musicStartOffsetSec: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[#0F172A]"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
              <span className="text-xs font-semibold text-slate-700">الهوية الدائمة وإيقاع الدرس</span>
              <div className="grid grid-cols-2 gap-2">
                {onSaveBrandKit && (
                  <button
                    type="button"
                    onClick={onSaveBrandKit}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 whitespace-nowrap"
                  >
                    حفظ كهوية القناة الدائمة
                  </button>
                )}
                {onLoadBrandKit && (
                  <button
                    type="button"
                    onClick={onLoadBrandKit}
                    disabled={!hasSavedBrandKit}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-[11px] font-semibold hover:bg-slate-100 disabled:opacity-45 whitespace-nowrap"
                  >
                    استرجاع هوية القناة
                  </button>
                )}
              </div>
              {onBalancePacing && (
                <button
                  type="button"
                  onClick={onBalancePacing}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
                >
                  موازنة إيقاع ومدد كل المشاهد تلقائياً
                </button>
              )}
            </div>

            <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">بيانات نشر يوتيوب</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onCopyYoutubeMeta}
                    className="flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:underline whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ</span>
                  </button>
                  {onCopyPublishingPack && (
                    <button
                      type="button"
                      onClick={onCopyPublishingPack}
                      className="flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>وصف بالفصول</span>
                    </button>
                  )}
                </div>
              </div>
              <input
                type="text"
                value={project.title}
                onChange={(e) => onUpdateProjectMeta({ title: e.target.value })}
                placeholder="عنوان الفيديو"
                className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
              <input
                type="text"
                value={project.hashtags}
                onChange={(e) => onUpdateProjectMeta({ hashtags: e.target.value })}
                placeholder="الوسوم"
                className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile / Overlay Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside
            aria-label="القائمة الجانبية للاستوديو"
            className="relative z-10 w-[86vw] max-w-[330px] h-full shadow-2xl border-l border-slate-200 bg-white overflow-hidden"
          >
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
