import { useEffect, useRef, useState } from "react";
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  Layers,
  Menu,
  Music,
  Play,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { SlideEditor, type SlideImproveMode } from "./components/SlideEditor";
import { type PreviewSeekSignal, StagePreview } from "./components/StagePreview";
import { StudioSidebar } from "./components/StudioSidebar";
import { playSfxDing } from "./engine/audioEngine";
import { decodeWavDuration, exportProjectVideo } from "./engine/videoExporter";
import { EXTRA_PRESETS, FORMAT_STYLE_OPTIONS, INITIAL_PROJECT, PRESET_TOPICS } from "./presets";
import type {
  AudioSettings,
  MathProject,
  MathSlide,
  NotationMode,
  OverlaySettings,
  VideoFormatStyle,
} from "./types";

type ActiveScreen = "generate" | "editor" | "preview" | "export";
type StyleMode = "alternating" | "light" | "dark" | "navy";

const STORAGE_KEY = "math_shorts_studio_projects_v1";
const MAX_HISTORY = 25;

export default function App() {
  const [project, setProject] = useState<MathProject>(INITIAL_PROJECT);
  const [savedProjects, setSavedProjects] = useState<MathProject[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore localStorage read error
    }
    return [];
  });

  const [activeScreen, setActiveScreen] = useState<ActiveScreen>("generate");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showMobileMiniPreview, setShowMobileMiniPreview] = useState(true);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  const [undoStack, setUndoStack] = useState<MathSlide[][]>([]);
  const [redoStack, setRedoStack] = useState<MathSlide[][]>([]);
  const lastHistoryPushRef = useRef<number>(0);

  const [seekSignal, setSeekSignal] = useState<PreviewSeekSignal | null>(null);
  const [isImprovingSlide, setIsImprovingSlide] = useState(false);

  const [topicInput, setTopicInput] = useState("");
  const [slideCountInput, setSlideCountInput] = useState(10);
  const [styleMode, setStyleMode] = useState<StyleMode>("alternating");
  const [formatStyle, setFormatStyle] = useState<VideoFormatStyle>("visual_proof");
  const [includeVisualDiagrams, setIncludeVisualDiagrams] = useState(true);
  const [includeChallengeOutro, setIncludeChallengeOutro] = useState(true);
  const [isGeneratingLesson, setIsGeneratingLesson] = useState(false);

  const [ttsLoadingIdx, setTtsLoadingIdx] = useState<number | "all" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState("");
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedFilename, setExportedFilename] = useState("math-short.webm");

  useEffect(() => {
    return () => {
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
    };
  }, [exportedUrl]);

  const applySlidesWithHistory = (
    updater: (prevSlides: MathSlide[]) => MathSlide[],
    coalesceKeystrokes = false
  ) => {
    setProject((prev) => {
      const nextSlides = updater(prev.slides);
      const now = Date.now();
      const shouldCoalesce = coalesceKeystrokes && now - lastHistoryPushRef.current < 1200;
      if (!shouldCoalesce) {
        setUndoStack((hist) => [...hist.slice(-(MAX_HISTORY - 1)), prev.slides]);
        lastHistoryPushRef.current = now;
      }
      setRedoStack([]);
      return { ...prev, slides: nextSlides };
    });
  };

  const resetHistory = () => {
    setUndoStack([]);
    setRedoStack([]);
    lastHistoryPushRef.current = 0;
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setUndoStack((hist) => hist.slice(0, -1));
    setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), project.slides]);
    setProject((prev) => ({ ...prev, slides: prevSnapshot }));
    setActiveSlideIndex((idx) => Math.max(0, Math.min(idx, prevSnapshot.length - 1)));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((hist) => [...hist.slice(-(MAX_HISTORY - 1)), project.slides]);
    setProject((prev) => ({ ...prev, slides: nextSnapshot }));
    setActiveSlideIndex((idx) => Math.max(0, Math.min(idx, nextSnapshot.length - 1)));
  };

  const persistProjects = (list: MathProject[]) => {
    setSavedProjects(list);
    try {
      const lightweight = list.map((p) => ({
        ...p,
        slides: p.slides.map(({ audioBase64: _drop, audioDurationSec: _dropD, ...rest }) => rest),
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweight));
    } catch {
      // ignore quota error
    }
  };

  const handleGenerateLesson = async (customTopic?: string, customFormat?: VideoFormatStyle) => {
    const query = (customTopic ?? topicInput).trim();
    const chosenFormat = customFormat ?? formatStyle;
    if (!query) {
      setErrorMsg("اكتب مسألة أو فكرة رياضيات أولاً ليتم إنشاء الفيديو.");
      return;
    }

    setErrorMsg(null);
    setNoticeMsg(null);
    setIsGeneratingLesson(true);
    try {
      const res = await fetch("/api/generate-lesson", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: query,
          slideCount: slideCountInput,
          styleMode,
          formatStyle: chosenFormat,
          includeVisualDiagrams,
          includeChallengeOutro,
        }),
      });
      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error("استجابة غير صالحة من الخادم. حاول مجدداً.");
      }
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "تعذّر توليد السيناريو.");
      }

      const generatedSlides = Array.isArray(data.slides) ? (data.slides as MathSlide[]) : [];
      if (generatedSlides.length === 0) {
        throw new Error("لم يتم استلام أي مشاهد من النموذج. اضغط إعادة المحاولة.");
      }

      const nextTitle = String(data.title || query);
      const nextProject: MathProject = {
        id: `proj-${Date.now()}`,
        title: nextTitle,
        hashtags: String(data.hashtags || ""),
        description: String(data.description || ""),
        createdAt: new Date().toISOString(),
        brand: project.brand,
        slides: generatedSlides,
      };
      setProject(nextProject);
      resetHistory();
      setActiveSlideIndex(0);
      setExportedUrl(null);
      setNoticeMsg(`تم توليد ${generatedSlides.length} مشهداً بعنوان «${nextTitle}».`);
      setActiveScreen(window.innerWidth < 1024 ? "preview" : "editor");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء التوليد.");
    } finally {
      setIsGeneratingLesson(false);
    }
  };

  const handleImproveSlide = async (idx: number, mode: SlideImproveMode) => {
    const targetSlide = project.slides[idx];
    if (!targetSlide) return;

    setErrorMsg(null);
    setNoticeMsg(null);
    setIsImprovingSlide(true);
    try {
      const res = await fetch("/api/improve-slide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slide: targetSlide,
          projectTitle: project.title,
          mode,
        }),
      });
      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error("استجابة غير صالحة من خدمة التحسين.");
      }
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "تعذّر تحسين المشهد.");
      }
      const improved = data.slide as MathSlide | undefined;
      if (!improved) {
        throw new Error("لم تُستلم بيانات المشهد المحسّن.");
      }
      applySlidesWithHistory(
        (prevSlides) =>
          prevSlides.map((s, i) =>
            i === idx
              ? {
                  ...improved,
                  id: s.id,
                  audioBase64: mode === "rewrite_narration" ? undefined : s.audioBase64,
                  audioDurationSec: mode === "rewrite_narration" ? undefined : s.audioDurationSec,
                }
              : s
          ),
        false
      );
      setNoticeMsg("تم تحسين المشهد بالذكاء الاصطناعي بنجاح.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر تحسين المشهد.");
    } finally {
      setIsImprovingSlide(false);
    }
  };

  const generateTtsForSlide = async (idx: number, slidesSnapshot?: MathSlide[]): Promise<MathSlide | null> => {
    const targetSlides = slidesSnapshot || project.slides;
    const slide = targetSlides[idx];
    if (!slide || !slide.narration.trim()) return null;

    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: slide.narration,
        voiceName: project.brand.voiceName,
      }),
    });
    const rawText = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error("استجابة غير صالحة من خدمة الصوت. حاول مجدداً.");
    }
    if (!res.ok) {
      throw new Error(typeof data.error === "string" ? data.error : "فشل توليد الصوت.");
    }

    const audioBase64 = String(data.audioBase64 || "");
    const wavDuration = await decodeWavDuration(audioBase64);
    return {
      ...slide,
      audioBase64,
      audioDurationSec: Math.max(2.0, wavDuration + 0.35),
    };
  };

  const handleGenerateSlideTts = async (idx: number) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setTtsLoadingIdx(idx);
    try {
      const updated = await generateTtsForSlide(idx);
      if (updated) {
        setProject((prev) => ({
          ...prev,
          slides: prev.slides.map((s, i) => (i === idx ? updated : s)),
        }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء توليد الصوت.");
    } finally {
      setTtsLoadingIdx(null);
    }
  };

  const handleGenerateAllTts = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setTtsLoadingIdx("all");
    try {
      const working = [...project.slides];
      for (let i = 0; i < working.length; i++) {
        const updated = await generateTtsForSlide(i, working);
        if (updated) {
          working[i] = updated;
          setProject((prev) => ({
            ...prev,
            slides: prev.slides.map((s, idx) => (idx === i ? updated : s)),
          }));
        }
      }
      setNoticeMsg("اكتمل توليد التعليق الصوتي لجميع المشاهد.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "توقف توليد الصوت بسبب خطأ.");
    } finally {
      setTtsLoadingIdx(null);
    }
  };

  const handleUpdateSlide = (idx: number, patch: Partial<MathSlide>) => {
    applySlidesWithHistory(
      (prevSlides) => prevSlides.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
      true
    );
  };

  const handleAddSlide = () => {
    const newSlide: MathSlide = {
      id: `slide-${Date.now()}`,
      layout: "step_equation",
      theme: project.slides[activeSlideIndex]?.theme === "light" ? "dark" : "light",
      kicker: `الخطوة ${project.slides.length + 1}`,
      title: "خطوة جديدة",
      mainExpression: "x + 2 = 6",
      secondaryExpression: "x = 4",
      accentPart: "4",
      badgeText: "",
      narration: "نطرح اثنين من الطرفين فنحصل على النتيجة.",
      durationSec: 3.6,
    };
    const nextLength = project.slides.length + 1;
    applySlidesWithHistory((prevSlides) => [...prevSlides, newSlide], false);
    setActiveSlideIndex(nextLength - 1);
  };

  const handleDuplicateSlide = (idx: number) => {
    const src = project.slides[idx];
    if (!src) return;
    const cloned: MathSlide = {
      ...src,
      id: `slide-${Date.now()}-copy`,
      title: src.title ? `${src.title} (نسخة)` : "نسخة مشهد",
      steps: src.steps ? src.steps.map((st) => ({ ...st })) : undefined,
      stripItems: src.stripItems ? src.stripItems.map((it) => ({ ...it })) : undefined,
      visualData: src.visualData
        ? {
            ...src.visualData,
            traditionalLines: src.visualData.traditionalLines
              ? [...src.visualData.traditionalLines]
              : undefined,
            morphStages: src.visualData.morphStages
              ? src.visualData.morphStages.map((ms) => ({ ...ms }))
              : undefined,
          }
        : undefined,
    };
    applySlidesWithHistory((prevSlides) => {
      const next = [...prevSlides];
      next.splice(idx + 1, 0, cloned);
      return next;
    }, false);
    setActiveSlideIndex(idx + 1);
    setNoticeMsg("تم تكرار المشهد بنجاح.");
  };

  const handleDeleteSlide = (idx: number) => {
    if (project.slides.length <= 2) return;
    const remainingCount = project.slides.length - 1;
    applySlidesWithHistory((prevSlides) => prevSlides.filter((_, i) => i !== idx), false);
    setActiveSlideIndex(Math.max(0, Math.min(idx, remainingCount - 1)));
  };

  const handleMoveSlide = (from: number, to: number) => {
    if (to < 0 || to >= project.slides.length) return;
    applySlidesWithHistory((prevSlides) => {
      const next = [...prevSlides];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    }, false);
    setActiveSlideIndex(to);
  };

  const handleSeekMorphRow = (stageIndex: number, totalStages: number) => {
    const activeSlide = project.slides[activeSlideIndex];
    if (!activeSlide) return;
    const duration = Math.max(1.5, activeSlide.audioDurationSec || activeSlide.durationSec || 4);
    const transitions = Math.max(1, totalStages - 1);
    const targetProgress =
      stageIndex <= 0 ? 0.08 : Math.min(0.96, (stageIndex - 1 + 0.84) / transitions);
    setSeekSignal({
      slideIndex: activeSlideIndex,
      timeSec: targetProgress * duration,
      nonce: Date.now() + Math.random(),
    });
  };

  const handleUpdateAudioSettings = (patch: Partial<AudioSettings>) => {
    setProject((prev) => ({
      ...prev,
      brand: {
        ...prev.brand,
        audioSettings: { ...prev.brand.audioSettings, ...patch },
      },
    }));
  };

  const handleUpdateOverlaySettings = (patch: Partial<OverlaySettings>) => {
    setProject((prev) => ({
      ...prev,
      brand: {
        ...prev.brand,
        overlaySettings: { ...prev.brand.overlaySettings, ...patch },
      },
    }));
  };

  const handleExportVideo = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus("تحضير لوحة التصيير...");
    if (window.innerWidth < 1024) {
      setActiveScreen("export");
    }
    try {
      const result = await exportProjectVideo(project, (pct, msg) => {
        setExportProgress(pct);
        setExportStatus(msg);
      });
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      const url = URL.createObjectURL(result.blob);
      const safeName = (project.title || "math-short").replace(/[^\w\u0600-\u06FF-]+/g, "_").slice(0, 40);
      const filename = `${safeName}.${result.extension}`;
      setExportedUrl(url);
      setExportedFilename(filename);

      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      setNoticeMsg("تم تصدير الفيديو بالخيارات التي حددتها بنجاح.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل تصدير الفيديو.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveToLibrary = () => {
    const existingIdx = savedProjects.findIndex((p) => p.id === project.id);
    const updated =
      existingIdx >= 0
        ? savedProjects.map((p, i) => (i === existingIdx ? project : p))
        : [project, ...savedProjects];
    persistProjects(updated);
    setNoticeMsg("تم حفظ المشروع في مكتبتك المحلية.");
  };

  const handleAvatarUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProject((prev) => ({
          ...prev,
          brand: { ...prev.brand, avatarDataUrl: reader.result as string },
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const copyYoutubeMeta = () => {
    const text = `${project.title}\n\n${project.description}\n\n${project.hashtags}`;
    navigator.clipboard.writeText(text).then(() => {
      setNoticeMsg("تم نسخ عنوان ووصف ووسوم اليوتيوب.");
    });
  };

  const setNotationMode = (mode: NotationMode) => {
    setProject((prev) => ({
      ...prev,
      brand: { ...prev.brand, notationMode: mode },
    }));
  };

  const testSfx = () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    playSfxDing(ctx, ctx.destination, ctx.currentTime + 0.02, 0.22);
    setTimeout(() => ctx.close().catch(() => {}), 800);
  };

  const audioSettings = project.brand.audioSettings || {
    includeTts: true,
    sfxEnabled: false,
    musicEnabled: false,
    musicVolume: 0.12,
  };

  const overlaySettings = project.brand.overlaySettings || {
    showHeader: true,
    showCounter: true,
    showCaptions: true,
    showProgressBar: true,
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Sticky Top App Bar (48px mobile / 56px desktop) */}
      <header className="sticky top-0 z-30 h-12 lg:h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 shrink-0">
        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between gap-3 lg:gap-8">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="فتح القائمة الجانبية"
              className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveScreen("generate");
              }}
              className="text-base sm:text-lg font-display font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
            >
              مسار الرياضيات
            </a>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveScreen("generate")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                activeScreen === "generate" ? "text-slate-900 border-b-2 border-[#DC2626] font-semibold" : ""
              }`}
            >
              توليد بالذكاء
            </button>
            <button
              type="button"
              onClick={() => setActiveScreen("editor")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                activeScreen === "editor" ? "text-slate-900 border-b-2 border-[#DC2626] font-semibold" : ""
              }`}
            >
              محرر المشاهد ({project.slides.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveScreen("preview")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                activeScreen === "preview" ? "text-slate-900 border-b-2 border-[#DC2626] font-semibold" : ""
              }`}
            >
              المعاينة
            </button>
            <button
              type="button"
              onClick={() => setActiveScreen("export")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                activeScreen === "export" ? "text-slate-900 border-b-2 border-[#DC2626] font-semibold" : ""
              }`}
            >
              الدمج والتصدير
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportVideo}
              disabled={isExporting}
              className="min-h-[38px] lg:min-h-[40px] flex items-center gap-1.5 px-3.5 sm:px-4 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExporting ? `${exportProgress}%` : "تصدير"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Collapsible Studio Sidebar Drawer */}
      <StudioSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        project={project}
        savedProjects={savedProjects}
        onLoadPreset={(preset) => {
          setProject({ ...preset, brand: project.brand });
          resetHistory();
          setActiveSlideIndex(0);
          setExportedUrl(null);
          setActiveScreen("editor");
          setNoticeMsg(`تم فتح القالب «${preset.title}».`);
        }}
        onLoadSaved={(sp) => {
          setProject({
            ...sp,
            brand: {
              ...project.brand,
              ...sp.brand,
              audioSettings: sp.brand?.audioSettings || project.brand.audioSettings,
              overlaySettings: sp.brand?.overlaySettings || project.brand.overlaySettings,
              notationMode: sp.brand?.notationMode || project.brand.notationMode,
            },
          });
          resetHistory();
          setActiveSlideIndex(0);
          setExportedUrl(null);
          setActiveScreen("editor");
          setNoticeMsg(`تم تحميل المشروع «${sp.title}».`);
        }}
        onDeleteSaved={(id) => persistProjects(savedProjects.filter((x) => x.id !== id))}
        onSaveCurrent={handleSaveToLibrary}
        onUpdateBrand={(patch) =>
          setProject((prev) => ({ ...prev, brand: { ...prev.brand, ...patch } }))
        }
        onUpdateProjectMeta={(patch) => setProject((prev) => ({ ...prev, ...patch }))}
        onAvatarUpload={handleAvatarUpload}
        onCopyYoutubeMeta={copyYoutubeMeta}
        onSetNotationMode={setNotationMode}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 pt-4 pb-20 lg:py-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-800 truncate max-w-[200px] sm:max-w-md">
              {project.title}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num shrink-0">{project.slides.length} مشاهد</span>
          </div>
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="text-xs font-semibold text-[#0284C7] hover:underline whitespace-nowrap shrink-0"
          >
            القوالب ({EXTRA_PRESETS.length}) وإعدادات القناة
          </button>
        </div>

        {errorMsg && (
          <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
            <span>{errorMsg}</span>
            {topicInput.trim() && (
              <button
                type="button"
                onClick={() => handleGenerateLesson()}
                disabled={isGeneratingLesson}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                إعادة المحاولة
              </button>
            )}
          </div>
        )}

        {noticeMsg && (
          <div className="px-4 py-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
            <span>{noticeMsg}</span>
            <button
              type="button"
              onClick={() => setNoticeMsg(null)}
              className="text-sky-700 font-semibold hover:underline shrink-0"
            >
              إخفاء
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div
            className={`${
              activeScreen === "preview" ? "lg:col-span-12" : "lg:col-span-7"
            } flex flex-col gap-4`}
          >
            {/* SCREEN 1: AI GENERATOR */}
            {activeScreen === "generate" && (
              <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <h1 className="text-lg sm:text-xl font-display font-bold text-[#0F172A]">
                    أنشئ درس رياضيات متكامل بالذكاء الاصطناعي
                  </h1>
                  <p className="text-xs text-slate-500">
                    شرح متدرّج من الصفر للاحتراف سطراً تلو الآخر مع تحكم كامل بكل شريحة
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-slate-700">موضوع الدرس أو المسألة</label>
                    <textarea
                      rows={2}
                      value={topicInput}
                      onChange={(e) => setTopicInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleGenerateLesson();
                        }
                      }}
                      placeholder="مثلاً: شرح نظرية فيثاغورس من الصفر، أو حل معادلة (x+3)² = 25، أو لوغاريتمات..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-600">أسلوب الفيديو</label>
                      <select
                        value={formatStyle}
                        onChange={(e) => setFormatStyle(e.target.value as VideoFormatStyle)}
                        className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                      >
                        {FORMAT_STYLE_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-600">الألوان</label>
                      <select
                        value={styleMode}
                        onChange={(e) => setStyleMode(e.target.value as StyleMode)}
                        className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                      >
                        <option value="alternating">متناوب (فاتح + داكن)</option>
                        <option value="light">فاتح بالكامل</option>
                        <option value="dark">داكن بالكامل</option>
                        <option value="navy">كحلي بالكامل</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-600">عدد المشاهد</label>
                      <select
                        value={slideCountInput}
                        onChange={(e) => setSlideCountInput(Number(e.target.value))}
                        className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-mono-num"
                      >
                        <option value={6}>6 مشاهد</option>
                        <option value={8}>8 مشاهد</option>
                        <option value={10}>10 مشاهد</option>
                        <option value={12}>12 مشهداً</option>
                        <option value={15}>15 مشهداً</option>
                        <option value={20}>20 مشهداً</option>
                        <option value={25}>25 مشهداً</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-1">
                    <label className="flex items-center gap-2 min-h-[36px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeVisualDiagrams}
                        onChange={(e) => setIncludeVisualDiagrams(e.target.checked)}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span>إدراج رسوم هندسية وبيانية</span>
                    </label>
                    <label className="flex items-center gap-2 min-h-[36px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeChallengeOutro}
                        onChange={(e) => setIncludeChallengeOutro(e.target.checked)}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span>إضافة مشهد تحدي ختامي</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleGenerateLesson()}
                    disabled={isGeneratingLesson}
                    className="w-full min-h-[48px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#DC2626] text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{isGeneratingLesson ? "جارٍ بناء الدرس..." : "توليد المشاهد الآن"}</span>
                  </button>
                </div>

                <div className="border-t border-slate-100 pt-4 flex flex-col gap-2.5">
                  <span className="text-xs font-semibold text-slate-500">أفكار جاهزة بضغطة واحدة:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {PRESET_TOPICS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setTopicInput(preset.prompt);
                          setFormatStyle(preset.format);
                          handleGenerateLesson(preset.prompt, preset.format);
                        }}
                        disabled={isGeneratingLesson}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-right text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors truncate"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* SCREEN 2: SLIDE EDITOR */}
            {activeScreen === "editor" && (
              <div className="flex flex-col gap-3">
                <div className="lg:hidden flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setShowMobileMiniPreview((v) => !v)}
                      className="min-h-[38px] flex items-center gap-2 text-xs font-semibold text-slate-800"
                    >
                      {showMobileMiniPreview ? (
                        <EyeOff className="w-4 h-4 text-slate-500" />
                      ) : (
                        <Eye className="w-4 h-4 text-[#0284C7]" />
                      )}
                      <span>{showMobileMiniPreview ? "إخفاء المعاينة المصغّرة" : "إظهار المعاينة المصغّرة"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveScreen("preview")}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200 whitespace-nowrap"
                    >
                      شاشة كاملة
                    </button>
                  </div>

                  {showMobileMiniPreview && (
                    <StagePreview
                      slides={project.slides}
                      brand={project.brand}
                      activeSlideIndex={activeSlideIndex}
                      onSelectSlide={setActiveSlideIndex}
                      onUpdateAudioSettings={handleUpdateAudioSettings}
                      onUpdateOverlaySettings={handleUpdateOverlaySettings}
                      onExportVideo={handleExportVideo}
                      isExporting={isExporting}
                      exportProgress={exportProgress}
                      exportStatus={exportStatus}
                      exportedUrl={exportedUrl}
                      exportedFilename={exportedFilename}
                      compact
                      seekSignal={seekSignal}
                      onOpenFullPreview={() => setActiveScreen("preview")}
                    />
                  )}
                </div>

                <SlideEditor
                  slides={project.slides}
                  activeSlideIndex={activeSlideIndex}
                  onSelectSlide={setActiveSlideIndex}
                  onUpdateSlide={handleUpdateSlide}
                  onAddSlide={handleAddSlide}
                  onDuplicateSlide={handleDuplicateSlide}
                  onDeleteSlide={handleDeleteSlide}
                  onMoveSlide={handleMoveSlide}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  canUndo={undoStack.length > 0}
                  canRedo={redoStack.length > 0}
                  onSeekMorphRow={handleSeekMorphRow}
                  onImproveSlide={handleImproveSlide}
                  isImprovingSlide={isImprovingSlide}
                  onGenerateSlideTts={handleGenerateSlideTts}
                  onGenerateAllTts={handleGenerateAllTts}
                  ttsLoadingIdx={ttsLoadingIdx}
                />
              </div>
            )}

            {/* SCREEN 3: DEDICATED PREVIEW */}
            {activeScreen === "preview" && (
              <div className="flex flex-col items-center">
                <div className="w-full max-w-[440px]">
                  <StagePreview
                    slides={project.slides}
                    brand={project.brand}
                    activeSlideIndex={activeSlideIndex}
                    onSelectSlide={setActiveSlideIndex}
                    onUpdateAudioSettings={handleUpdateAudioSettings}
                    onUpdateOverlaySettings={handleUpdateOverlaySettings}
                    onExportVideo={handleExportVideo}
                    isExporting={isExporting}
                    exportProgress={exportProgress}
                    exportStatus={exportStatus}
                    exportedUrl={exportedUrl}
                    exportedFilename={exportedFilename}
                    showMergePanel={false}
                    seekSignal={seekSignal}
                  />
                </div>
              </div>
            )}

            {/* SCREEN 4: MERGE & EXPORT */}
            {activeScreen === "export" && (
              <div className="flex flex-col gap-4">
                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                      <Music className="w-4 h-4 text-slate-700" />
                      <span>هندسة الصوت والدمج (كل شيء اختياري)</span>
                    </h2>
                    <button
                      type="button"
                      onClick={testSfx}
                      className="text-xs font-semibold text-[#0284C7] hover:underline whitespace-nowrap"
                    >
                      تجربة النغمة
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={audioSettings.includeTts}
                        onChange={(e) => handleUpdateAudioSettings({ includeTts: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-semibold text-slate-800">دمج التعليق الصوتي (TTS)</span>
                    </label>

                    <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={audioSettings.sfxEnabled}
                        onChange={(e) => handleUpdateAudioSettings({ sfxEnabled: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-semibold text-slate-800">دمج المؤثرات الصوتية (SFX)</span>
                    </label>

                    <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={audioSettings.musicEnabled}
                        onChange={(e) => handleUpdateAudioSettings({ musicEnabled: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-semibold text-slate-800">دمج موسيقى خلفية هادئة</span>
                    </label>

                    <div className="min-h-[44px] flex flex-col justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                        مستوى الموسيقى: {Math.round((audioSettings.musicVolume ?? 0.12) * 100)}%
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={0.35}
                        step={0.02}
                        value={audioSettings.musicVolume ?? 0.12}
                        onChange={(e) => handleUpdateAudioSettings({ musicVolume: Number(e.target.value) })}
                        className="w-full accent-[#0F172A]"
                      />
                    </div>
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-display font-bold text-slate-900">عناصر الشاشة الظاهرة</h2>
                    <button
                      type="button"
                      onClick={() => setIsSidebarOpen(true)}
                      className="text-xs font-semibold text-[#0284C7] hover:underline whitespace-nowrap"
                    >
                      تعديل شعار القناة والصوت
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showCaptions}
                        onChange={(e) => handleUpdateOverlaySettings({ showCaptions: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">الترجمة السفلية</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showHeader}
                        onChange={(e) => handleUpdateOverlaySettings({ showHeader: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">شعار القناة</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showCounter}
                        onChange={(e) => handleUpdateOverlaySettings({ showCounter: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">عداد المشاهد</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showProgressBar}
                        onChange={(e) => handleUpdateOverlaySettings({ showProgressBar: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">شريط التقدم</span>
                    </label>
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
                  {isExporting ? (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs text-slate-700 font-medium">
                        <span>{exportStatus}</span>
                        <span className="font-mono-num">{exportProgress}%</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#DC2626] transition-all duration-150"
                          style={{ width: `${exportProgress}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleExportVideo}
                      className="w-full min-h-[48px] flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#DC2626] text-white text-sm font-bold hover:bg-red-700 transition-colors whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      <span>تصدير الفيديو بالخيارات المختارة</span>
                    </button>
                  )}

                  {exportedUrl && !isExporting && (
                    <a
                      href={exportedUrl}
                      download={exportedFilename}
                      className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>تحميل الملف الجاهز ({exportedFilename})</span>
                    </a>
                  )}

                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">جاهز للنشر على YouTube Shorts؟</span>
                    <button
                      type="button"
                      onClick={copyYoutubeMeta}
                      className="min-h-[38px] flex items-center gap-1.5 px-3 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200 whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ العنوان والوسوم</span>
                    </button>
                  </div>
                </section>
              </div>
            )}
          </div>

          {/* Desktop Right Live Preview Column */}
          {activeScreen !== "preview" && (
            <div className="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
              <StagePreview
                slides={project.slides}
                brand={project.brand}
                activeSlideIndex={activeSlideIndex}
                onSelectSlide={setActiveSlideIndex}
                onUpdateAudioSettings={handleUpdateAudioSettings}
                onUpdateOverlaySettings={handleUpdateOverlaySettings}
                onExportVideo={handleExportVideo}
                isExporting={isExporting}
                exportProgress={exportProgress}
                exportStatus={exportStatus}
                exportedUrl={exportedUrl}
                exportedFilename={exportedFilename}
                showMergePanel={activeScreen !== "export"}
                seekSignal={seekSignal}
              />
            </div>
          )}
        </div>
      </main>

      {/* Fixed Bottom Thumb Navigation Bar (Mobile < lg) */}
      <nav
        aria-label="التنقل السفلي للاستوديو"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center"
      >
        <button
          type="button"
          onClick={() => setActiveScreen("generate")}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeScreen === "generate" ? "text-[#DC2626]" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <Sparkles className="w-5 h-5" />
          <span className="text-[10px] font-semibold whitespace-nowrap">توليد</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen("editor")}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeScreen === "editor" ? "text-[#DC2626]" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <Layers className="w-5 h-5" />
          <span className="text-[10px] font-semibold whitespace-nowrap">المشاهد</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen("preview")}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeScreen === "preview" ? "text-[#DC2626]" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <Play className="w-5 h-5" />
          <span className="text-[10px] font-semibold whitespace-nowrap">المعاينة</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen("export")}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeScreen === "export" ? "text-[#DC2626]" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span className="text-[10px] font-semibold whitespace-nowrap">التصدير</span>
        </button>
      </nav>
    </div>
  );
}
