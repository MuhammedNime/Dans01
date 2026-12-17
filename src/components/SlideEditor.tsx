import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  CopyPlus,
  Crosshair,
  Eye,
  Mic,
  Plus,
  Redo2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import { ANIMATED_DIAGRAM_PRESETS, createDefaultAnimatedElement } from "../engine/animatedDiagram";
import { blobToAudioPayload, pickSupportedAudioRecorderMime } from "../engine/audioFileUtils";
import { analyzeAndPolishSlideAudio } from "../engine/audioPolish";
import {
  HOOK_STYLE_OPTIONS,
  isOrbitalRingCompatible,
  resolveHookStyle,
} from "../engine/hookVariants";
import {
  buildLongDivisionDataObject,
  computeExactLongDivision,
  extractDivisionOperandsFromExpr,
} from "../engine/longDivisionTimeline";
import { validateSlide, autoFixSlide } from "../engine/mathValidator";
import {
  buildSticksMathDataObject,
  extractSticksOperandsFromExpr,
  resolveSticksMathInput,
} from "../engine/sticksMathTimeline";
import {
  buildVerticalArithmeticDataObject,
  computeExactVerticalArithmetic,
  extractVerticalOperands,
  resolveVerticalArithmeticData,
} from "../engine/verticalArithmeticTimeline";
import {
  resolvePauseChallengeData,
  resolveStatsChartData,
  resolveViralPuzzleData,
  resolveVisual3DSolidData,
  resolveVisualProofData,
} from "../engine/visual3dAndProofs";
import type {
  AnimatedDiagramData,
  AnimatedFunctionCurve,
  AnimatedParameterSlider,
  AnimatedShapeElement,
  AnimatedShapeKind,
  CalloutStyle,
  DiagramColorRole,
  HookVisualStyle,
  LiveSolveStep,
  MathSlide,
  MorphMotionType,
  MorphStage,
  QuadraticCrossMode,
  QuestionAnalysisSummary,
  SlideCallout,
  SlideLayout,
  SlideTheme,
  SlideVisualData,
  StatsChartMode,
  SticksMathMode,
  VerticalArithmeticOp,
  ViralPuzzleMode,
  Visual3DSolidKind,
  VisualProofMode,
  VoiceName,
} from "../types";
import { MathLiveInput } from "./MathLiveInput";

export type SlideImproveMode =
  | "expand_steps"
  | "animate_diagram"
  | "live_solve"
  | "long_division"
  | "vertical_arithmetic"
  | "sticks_math"
  | "term_breakdown"
  | "quadratic_cross"
  | "visual_3d_solid"
  | "visual_proof"
  | "stats_chart"
  | "pause_challenge"
  | "simplify"
  | "rewrite_narration";

interface SlideEditorProps {
  slides: MathSlide[];
  activeSlideIndex: number;
  onSelectSlide: (idx: number) => void;
  onUpdateSlide: (idx: number, patch: Partial<MathSlide>) => void;
  onAddSlide: () => void;
  onDuplicateSlide: (idx: number) => void;
  onDeleteSlide: (idx: number) => void;
  onMoveSlide: (from: number, to: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onSeekMorphRow: (stageIndex: number, totalStages: number) => void;
  onImproveSlide: (idx: number, mode: SlideImproveMode) => void;
  isImprovingSlide: boolean;
  onGenerateSlideTts: (idx: number) => void;
  onGenerateMissingTts: () => void;
  onGenerateAllTts: () => void;
  ttsLoadingIdx: number | "all" | "missing" | null;
  ttsBatchProgress?: { done: number; total: number } | null;
  onCancelTtsBatch?: () => void;
  showCaptionsGlobal: boolean;
  onToggleCaptionsGlobal: (show: boolean) => void;
  onAutoFixAllSlides?: () => void;
  onUnifyTheme?: (theme: SlideTheme) => void;
  onBalancePacing?: () => void;
  onExtendLesson?: (extraCount: number) => void;
  isExtendingLesson?: boolean;
  onVerifyLesson?: () => void;
  isVerifyingLesson?: boolean;
  questionAnalysis?: QuestionAnalysisSummary;
}

const LAYOUT_OPTIONS: { value: SlideLayout; label: string }[] = [
  { value: "hero_hook", label: "بداية مشوّقة (Hook)" },
  { value: "live_solve", label: "كتابة وحل مباشر بالقلم (Live Solve)" },
  { value: "long_division", label: "القسمة الطويلة على الكرسي (خطوة بخطوة)" },
  { value: "vertical_arithmetic", label: "حساب عمودي: جمع بالحمل / طرح بالاستلاف / ضرب" },
  { value: "sticks_math", label: "أسلوب العصي (الضرب الياباني / عدّ وشطب)" },
  { value: "equation_morph", label: "حل متتابع داخل نفس الشريحة (Morph)" },
  { value: "step_equation", label: "معادلة ونتيجة + شطب" },
  { value: "steps_list", label: "خطوات متتالية (List)" },
  { value: "radial_answer", label: "جواب إشعاعي (Radial)" },
  { value: "number_strip", label: "شريط أرقام (Strip)" },
  { value: "fraction_circle", label: "دائرة الكسور والنسب" },
  { value: "area_model", label: "نموذج المساحة (2×2)" },
  { value: "number_line", label: "خط الأعداد المتحرك" },
  { value: "right_triangle", label: "مثلث فيثاغورس القائم" },
  { value: "geometry_angles", label: "الهندسة والزوايا والدائرة" },
  { value: "venn_sets", label: "أشكال فن والمجموعات (Venn)" },
  { value: "sequence_pattern", label: "المتتاليات والأنماط العددية" },
  { value: "term_breakdown", label: "تفكيك الحدود والفرق بين مربعين" },
  { value: "quadratic_cross", label: "تحليل العبارة التربيعية (مقص / علّق·اضرب·حلّل·اقسم)" },
  { value: "visual_3d_solid", label: "مجسم ثلاثي الأبعاد (3D)" },
  { value: "visual_proof", label: "إثبات بصري متحرك (بدون كلام)" },
  { value: "stats_chart", label: "إحصاء / شجرة احتمالات / مصفوفات" },
  { value: "viral_puzzle", label: "ألغاز السوشيال وترتيب العمليات" },
  { value: "pause_challenge", label: "تجميد وتحدي: أوقف الفيديو واحسبها!" },
  { value: "balance_scale", label: "ميزان المعادلات" },
  { value: "find_mistake", label: "أين الخطأ؟ (تفاعلي)" },
  { value: "split_compare", label: "مقارنة: التقليدي vs الذكي" },
  { value: "challenge_outro", label: "تحدّي النهاية + عداد 3-2-1" },
  { value: "animated_diagram", label: "رسم متحرك (منحنى / هندسة)" },
];

const MORPH_MOTION_OPTIONS: { value: MorphMotionType; label: string }[] = [
  { value: "to_exponent", label: "رفع للدرجة/الأس (مثل 2 ← ²)" },
  { value: "cross_equals", label: "نقل عبر =" },
  { value: "flip_sign", label: "نقل مع عكس الإشارة" },
  { value: "arc_up", label: "قوس تحول علوي" },
  { value: "cancel_merge", label: "اختصار وشطب" },
];

const THEME_OPTIONS: { value: SlideTheme; label: string }[] = [
  { value: "light", label: "فاتح" },
  { value: "dark", label: "داكن" },
  { value: "navy", label: "كحلي" },
  { value: "chalkboard", label: "سبورة" },
  { value: "paper", label: "ورقي" },
];

const CALLOUT_STYLE_OPTIONS: { value: CalloutStyle; label: string }[] = [
  { value: "badge", label: "بطاقة بارزة" },
  { value: "arrow_down", label: "سهم للأسفل" },
  { value: "arrow_up", label: "سهم للأعلى" },
  { value: "ring", label: "حلقة تركيز" },
];

export function SlideEditor({
  slides,
  activeSlideIndex,
  onSelectSlide,
  onUpdateSlide,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onMoveSlide,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onSeekMorphRow,
  onImproveSlide,
  isImprovingSlide,
  onGenerateSlideTts,
  onGenerateMissingTts,
  onGenerateAllTts,
  ttsLoadingIdx,
  ttsBatchProgress,
  onCancelTtsBatch,
  showCaptionsGlobal,
  onToggleCaptionsGlobal,
  onAutoFixAllSlides,
  onUnifyTheme,
  onBalancePacing,
  onExtendLesson,
  isExtendingLesson,
  onVerifyLesson,
  isVerifyingLesson,
  questionAnalysis,
}: SlideEditorProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showQuestionAnalysis, setShowQuestionAnalysis] = useState(false);
  const [showCalloutEditor, setShowCalloutEditor] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isProcessingAudio, setIsProcessingAudio] = useState(false);
  const [audioInputError, setAudioInputError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const cancelRecordingRef = useRef(false);
  const recordingSlideIdxRef = useRef<number>(activeSlideIndex);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  const stopStreamAndTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    setAudioInputError(null);
  }, [activeSlideIndex]);

  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup stop error
        }
      }
      stopStreamAndTimer();
    };
  }, []);

  const slide = slides[activeSlideIndex];
  if (!slide) return null;
  const missingTtsCount = slides.filter((s) => s.narration.trim() && !s.audioBase64).length;
  const slideIssues = validateSlide(slide);
  const hasFixableIssue = slideIssues.some((iss) => iss.fixable);
  const allSlideIssues = slides.map((s) => validateSlide(s));
  const totalLessonIssues = allSlideIssues.reduce((sum, list) => sum + list.length, 0);
  const hasAnyLessonFixable = allSlideIssues.some((list) => list.some((iss) => iss.fixable));

  const updateVisual = (patch: Partial<SlideVisualData>) => {
    onUpdateSlide(activeSlideIndex, {
      visualData: { ...(slide.visualData || {}), ...patch },
    });
  };

  const playSingleAudio = () => {
    if (!slide.audioBase64) return;
    const mime = slide.audioMimeType || "audio/wav";
    const audio = new Audio(`data:${mime};base64,${slide.audioBase64}`);
    audio.play().catch(() => {});
  };

  const handleStartRecording = async () => {
    setAudioInputError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setAudioInputError("المتصفح لا يدعم التسجيل من الميكروفون في هذه النافذة.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickSupportedAudioRecorderMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      cancelRecordingRef.current = false;
      recordingSlideIdxRef.current = activeSlideIndex;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stopStreamAndTimer();
        setIsRecording(false);
        const targetIdx = recordingSlideIdxRef.current;
        if (cancelRecordingRef.current || chunksRef.current.length === 0) {
          chunksRef.current = [];
          return;
        }
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || mimeType || "audio/webm",
        });
        chunksRef.current = [];
        setIsProcessingAudio(true);
        try {
          const payload = await blobToAudioPayload(blob);
          const analyzed = await analyzeAndPolishSlideAudio(
            payload.base64,
            payload.mimeType,
            { trimSilence: false }
          );
          onUpdateSlide(targetIdx, {
            audioBase64: analyzed.base64,
            audioMimeType: analyzed.mimeType,
            audioSource: "custom",
            audioDurationSec: Math.max(2.0, analyzed.durationSec + 0.35),
            audioEnergyProfile: analyzed.energyProfile,
            audioSpeechRange: analyzed.speechRange,
          });
        } catch {
          setAudioInputError("تعذّر حفظ التسجيل الصوتي. جرّب التسجيل مرة أخرى.");
        } finally {
          setIsProcessingAudio(false);
        }
      };

      recorder.start(250);
      setRecordingSec(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      stopStreamAndTimer();
      setIsRecording(false);
      setAudioInputError("تعذّر الوصول إلى الميكروفون. تأكد من منح الإذن.");
    }
  };

  const handleStopRecording = () => {
    cancelRecordingRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const handleCancelRecording = () => {
    cancelRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else {
      stopStreamAndTimer();
      setIsRecording(false);
    }
  };

  const handleUploadSlideAudio = async (file: File | undefined) => {
    if (!file) return;
    setAudioInputError(null);
    setIsProcessingAudio(true);
    try {
      const payload = await blobToAudioPayload(file);
      const rawMime = file.type || payload.mimeType;
      const analyzed = await analyzeAndPolishSlideAudio(payload.base64, rawMime, {
        trimSilence: false,
      });
      onUpdateSlide(activeSlideIndex, {
        audioBase64: analyzed.base64,
        audioMimeType: analyzed.mimeType,
        audioSource: "custom",
        audioDurationSec: Math.max(2.0, analyzed.durationSec + 0.35),
        audioEnergyProfile: analyzed.energyProfile,
        audioSpeechRange: analyzed.speechRange,
      });
    } catch {
      setAudioInputError("تعذّر قراءة الملف الصوتي. جرّب صيغة MP3 أو WAV أو M4A.");
    } finally {
      setIsProcessingAudio(false);
    }
  };

  const handleClearSlideAudio = () => {
    setAudioInputError(null);
    onUpdateSlide(activeSlideIndex, {
      audioBase64: undefined,
      audioMimeType: undefined,
      audioSource: undefined,
      audioDurationSec: undefined,
      audioEnergyProfile: undefined,
      audioSpeechRange: undefined,
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
      {/* Single-Row Horizontal Storyboard Slide Strip */}
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar">
          {slides.map((s, idx) => {
            const isActive = idx === activeSlideIndex;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSlide(idx)}
                className={`min-h-[46px] px-2.5 py-1.5 rounded-xl text-right transition-colors shrink-0 flex flex-col items-start justify-center gap-0.5 border ${
                  isActive
                    ? "bg-[#0F172A] text-white border-[#0F172A]"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <span className="text-[11px] font-mono-num font-bold leading-none whitespace-nowrap">
                  {String(idx + 1).padStart(2, "0")}
                  {s.audioBase64 ? " ♪" : ""}
                </span>
                <span
                  className={`text-[10px] max-w-[76px] truncate leading-tight ${
                    isActive ? "text-slate-300" : "text-slate-500"
                  }`}
                >
                  {s.title || "مشهد"}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onAddSlide}
          title="إضافة مشهد جديد"
          className="min-h-[46px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>جديد</span>
        </button>

        {onExtendLesson && (
          <button
            type="button"
            disabled={isExtendingLesson}
            onClick={() => onExtendLesson(4)}
            title="تمديد الدرس تلقائياً بإضافة مشاهد شرح وأمثلة متصلة"
            className="min-h-[46px] px-3 rounded-xl border border-sky-200 bg-sky-50 text-xs font-bold text-[#0284C7] hover:bg-sky-100 disabled:opacity-50 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isExtendingLesson ? "جارٍ التمديد..." : "تمديد (+4 مشاهد)"}</span>
          </button>
        )}
      </div>

      {/* Active Slide Header & Undo / Redo / Duplicate / Reorder Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2 text-sm font-semibold text-slate-900">
          <span className="font-mono-num whitespace-nowrap shrink-0">
            {String(activeSlideIndex + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
          </span>
          <span className="text-slate-300 shrink-0" aria-hidden="true">·</span>
          <span className="text-slate-600 font-normal truncate">{slide.title || "بدون عنوان"}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="تراجع"
            aria-label="تراجع"
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="إعادة"
            aria-label="إعادة"
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDuplicateSlide(activeSlideIndex)}
            title="تكرار المشهد"
            aria-label="تكرار المشهد"
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <CopyPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMoveSlide(activeSlideIndex, activeSlideIndex - 1)}
            disabled={activeSlideIndex === 0}
            title="تحريك للأعلى"
            aria-label="تحريك للأعلى"
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMoveSlide(activeSlideIndex, activeSlideIndex + 1)}
            disabled={activeSlideIndex >= slides.length - 1}
            title="تحريك للأسفل"
            aria-label="تحريك للأسفل"
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteSlide(activeSlideIndex)}
            disabled={slides.length <= 1}
            title="حذف المشهد"
            aria-label="حذف المشهد"
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 disabled:opacity-35"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Single-Slide AI Improve Bar */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
        <span className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5 shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-[#DC2626]" />
          <span>تحسين هذا المشهد بالذكاء:</span>
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={isImprovingSlide}
            onClick={() => onImproveSlide(activeSlideIndex, "expand_steps")}
            className="min-h-[38px] sm:min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
          >
            {isImprovingSlide ? "جارٍ التحسين..." : "تفصيل الحل خطوة بخطوة"}
          </button>
          <button
            type="button"
            disabled={isImprovingSlide}
            onClick={() => onImproveSlide(activeSlideIndex, "simplify")}
            className="min-h-[38px] sm:min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
          >
            تبسيط الشرح
          </button>
          <button
            type="button"
            disabled={isImprovingSlide}
            onClick={() => onImproveSlide(activeSlideIndex, "rewrite_narration")}
            className="min-h-[38px] sm:min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
          >
            تحسين النص الصوتي
          </button>
          <button
            type="button"
            disabled={isImprovingSlide}
            onClick={() => onImproveSlide(activeSlideIndex, "live_solve")}
            className="min-h-[38px] sm:min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-[#DC2626] hover:bg-red-50 disabled:opacity-50 whitespace-nowrap"
          >
            كتابة وحل مباشر
          </button>
          <select
            value=""
            disabled={isImprovingSlide}
            aria-label="تحويل التخطيط البصري للمشهد"
            onChange={(e) => {
              const mode = e.target.value as SlideImproveMode;
              if (!mode) return;
              onImproveSlide(activeSlideIndex, mode);
            }}
            className="min-h-[38px] sm:min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-300 text-[11px] font-semibold text-[#0284C7] focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:opacity-50 cursor-pointer"
          >
            <option value="" disabled>
              تحويل التخطيط البصري ▾
            </option>
            <option value="animate_diagram">رسم هندسي/بياني متحرك</option>
            <option value="visual_proof">إثبات بصري تفاعلي</option>
            <option value="visual_3d_solid">مجسم ثلاثي الأبعاد 3D</option>
            <option value="long_division">قسمة طويلة بالكرسي</option>
            <option value="vertical_arithmetic">حساب عمودي (جمع/طرح/ضرب)</option>
            <option value="sticks_math">حساب بأسلوب العصي</option>
            <option value="term_breakdown">تفكيك الحدود والأقواس</option>
            <option value="quadratic_cross">مقص / تحليل تربيعي</option>
            <option value="stats_chart">شجرة احتمالات / مصفوفة / إحصاء</option>
            <option value="pause_challenge">تحدي أوقف الفيديو الآن</option>
          </select>
        </div>
      </div>

      {/* Collapsible Question Analysis & Math Verification Card */}
      {(questionAnalysis || onVerifyLesson) && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowQuestionAnalysis((v) => !v)}
              className="flex-1 min-w-0 flex items-center justify-between gap-2 text-right font-bold min-h-[28px]"
            >
              <span className="flex flex-wrap items-center gap-1.5 min-w-0">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">تحليل المسألة والتحقق الرياضي</span>
                {questionAnalysis?.mathDomain && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[10px] font-semibold text-emerald-800 shrink-0">
                    {questionAnalysis.mathDomain}
                  </span>
                )}
                {questionAnalysis?.verificationBadges?.mathVerified && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-[10px] font-bold text-emerald-900">
                    ✓ الرياضيات مدقّقة
                  </span>
                )}
                {questionAnalysis?.verificationBadges?.fromZeroVerified && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-[10px] font-bold text-emerald-900">
                    ✓ من الصفر
                  </span>
                )}
                {questionAnalysis?.verificationBadges?.examplesVerified && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-[10px] font-bold text-emerald-900">
                    ✓ الأمثلة محقّقة
                  </span>
                )}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-emerald-700 shrink-0 transition-transform ${
                  showQuestionAnalysis ? "rotate-180" : ""
                }`}
              />
            </button>

            {onVerifyLesson && slides.length > 0 && (
              <button
                type="button"
                disabled={Boolean(isVerifyingLesson)}
                onClick={onVerifyLesson}
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100/70 disabled:opacity-50 flex items-center gap-1 shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>{isVerifyingLesson ? "جارٍ التدقيق..." : "تدقيق المعلومات والأمثلة بالذكاء"}</span>
              </button>
            )}
          </div>

          {showQuestionAnalysis && (
            <div className="pt-2 border-t border-emerald-200/80 flex flex-col gap-1.5 text-[11px] leading-relaxed">
              {questionAnalysis?.coreQuestion && (
                <div>
                  <span className="font-bold text-emerald-900">المسألة الجوهرية: </span>
                  <span className="text-emerald-950">{questionAnalysis.coreQuestion}</span>
                </div>
              )}
              {questionAnalysis?.foundationalRule && (
                <div>
                  <span className="font-bold text-emerald-900">القاعدة التأسيسية من الصفر: </span>
                  <span className="text-emerald-950">{questionAnalysis.foundationalRule}</span>
                </div>
              )}
              {questionAnalysis?.exactFinalAnswer && (
                <div>
                  <span className="font-bold text-emerald-900">الناتج النهائي المعتمد: </span>
                  <span className="font-mono-num font-bold text-emerald-950" dir="auto">
                    {questionAnalysis.exactFinalAnswer}
                  </span>
                </div>
              )}
              {questionAnalysis?.solvedStepsCheck && (
                <div>
                  <span className="font-bold text-emerald-900">التحقق الرياضي: </span>
                  <span className="text-emerald-900/90 whitespace-pre-line">
                    {questionAnalysis.solvedStepsCheck}
                  </span>
                </div>
              )}
              {questionAnalysis?.workedExamples && questionAnalysis.workedExamples.length > 0 && (
                <div className="rounded-lg bg-white/80 border border-emerald-200 px-2.5 py-1.5 flex flex-col gap-0.5">
                  <span className="font-bold text-emerald-900">الأمثلة التطبيقية المحلولة:</span>
                  {questionAnalysis.workedExamples.map((ex, i) => (
                    <span key={i} dir="auto" className="text-emerald-950">
                      {i + 1}. {ex}
                    </span>
                  ))}
                </div>
              )}
              {questionAnalysis?.verificationNotes && questionAnalysis.verificationNotes.length > 0 && (
                <div className="rounded-lg bg-white/80 border border-emerald-200 px-2.5 py-1.5 flex flex-col gap-0.5">
                  <span className="font-bold text-emerald-900">ملاحظات الفحص الذكي:</span>
                  {questionAnalysis.verificationNotes.map((note, i) => (
                    <span key={i} className="text-emerald-900/90">
                      • {note}
                    </span>
                  ))}
                </div>
              )}
              {questionAnalysis?.strictScopeRule && (
                <div>
                  <span className="font-bold text-emerald-900">نطاق الدرس: </span>
                  <span className="text-emerald-900/90">{questionAnalysis.strictScopeRule}</span>
                </div>
              )}
              {!questionAnalysis && (
                <p className="text-emerald-900/80">
                  اضغط «تدقيق المعلومات والأمثلة بالذكاء» لفحص جميع المعادلات والصوت والتسلسل من الصفر وإصلاح أي خطأ تلقائياً.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Auto Math & Layout Validation Banner */}
      {(slideIssues.length > 0 || (onAutoFixAllSlides && hasAnyLessonFixable)) && (
        <div
          className={`rounded-xl border px-3 py-2.5 text-xs flex flex-col gap-1.5 ${
            slideIssues.some((i) => i.severity === "error")
              ? "bg-red-50 border-red-200 text-red-900"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {slideIssues.length > 0
                  ? `فحص المشهد (${slideIssues.length} ملاحظة${totalLessonIssues > slideIssues.length ? ` · ${totalLessonIssues} في الدرس` : ""})`
                  : `فحص الدرس (${totalLessonIssues} ملاحظة قابلة للإصلاح)`}
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {hasFixableIssue && (
                <button
                  type="button"
                  onClick={() => onUpdateSlide(activeSlideIndex, autoFixSlide(slide))}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-current/25 text-[11px] font-bold hover:bg-white/80 flex items-center gap-1 whitespace-nowrap"
                >
                  <Wrench className="w-3 h-3" />
                  <span>إصلاح تلقائي</span>
                </button>
              )}
              {onAutoFixAllSlides && hasAnyLessonFixable && totalLessonIssues > (hasFixableIssue ? slideIssues.length : 0) && (
                <button
                  type="button"
                  onClick={onAutoFixAllSlides}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-current/25 text-[11px] font-bold hover:bg-white/80 flex items-center gap-1 whitespace-nowrap"
                >
                  <Wrench className="w-3 h-3" />
                  <span>إصلاح كل الدرس</span>
                </button>
              )}
            </div>
          </div>
          {slideIssues.length > 0 && (
            <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90">
              {slideIssues.map((iss, i) => (
                <li key={i}>{iss.message}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Essential Group 1: Layout + Theme */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-600">تخطيط المشهد</label>
          <select
            value={slide.layout}
            onChange={(e) => {
              const nextLayout = e.target.value as SlideLayout;
              if (
                nextLayout === "equation_morph" &&
                (!slide.visualData?.morphStages || slide.visualData.morphStages.length < 2)
              ) {
                const seeded: MorphStage[] = [
                  {
                    expr: slide.mainExpression || "c^2 = 25",
                    movingToken: slide.accentPart || "^2",
                    toToken: "√",
                    motionType: "cross_equals",
                    note: "نأخذ الجذر التربيعي للطرفين",
                  },
                  {
                    expr: slide.secondaryExpression || "\\sqrt{c^2} = \\sqrt{25}",
                    movingToken: "\\sqrt{25}",
                    toToken: "5",
                    motionType: "cancel_merge",
                    note: "نختصر الجذر مع التربيع",
                  },
                  {
                    expr: "c = 5",
                    note: slide.badgeText || "النتيجة النهائية",
                  },
                ];
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 7.0),
                  visualData: { ...(slide.visualData || {}), morphStages: seeded },
                });
              } else if (
                nextLayout === "live_solve" &&
                (!slide.visualData?.liveSolveSteps || slide.visualData.liveSolveSteps.length < 2)
              ) {
                const seededLive: LiveSolveStep[] =
                  slide.visualData?.morphStages && slide.visualData.morphStages.length >= 2
                    ? slide.visualData.morphStages.map((ms, i, arr) => ({
                        expr: ms.expr,
                        propertyLabel: ms.note || "",
                        note: ms.note || "",
                        accentPart: ms.toToken || ms.movingToken || "",
                        crossOutPart: ms.motionType === "cancel_merge" ? ms.movingToken || "" : "",
                        isFinalAnswer: i === arr.length - 1,
                      }))
                    : [
                        {
                          expr: slide.mainExpression || "2(x + 3) = 14",
                          propertyLabel: "المعادلة المعطاة",
                          note: "نبدأ بتطبيق خاصية التوزيع",
                        },
                        {
                          expr: "2x + 6 = 14",
                          propertyLabel: "خاصية التوزيع: ٢×س + ٢×٣",
                          accentPart: "+ 6",
                          note: "نطرح ٦ من الطرفين",
                        },
                        {
                          expr: slide.secondaryExpression || "x = 4",
                          propertyLabel: "نقسم الطرفين على ٢",
                          note: slide.badgeText || "قيمة المتغير س = ٤",
                          isFinalAnswer: true,
                        },
                      ];
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 7.5),
                  visualData: {
                    ...(slide.visualData || {}),
                    liveSolveQuestion:
                      slide.visualData?.liveSolveQuestion || slide.mainExpression || "2(x + 3) = 14",
                    liveSolveSteps: seededLive,
                  },
                });
              } else if (
                nextLayout === "long_division" &&
                !slide.visualData?.longDivision
              ) {
                const parsedDiv = extractDivisionOperandsFromExpr(slide.mainExpression);
                const ldObj = buildLongDivisionDataObject(
                  parsedDiv?.dividend || "852",
                  parsedDiv?.divisor || "4"
                );
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  mainExpression: `${ldObj.dividend} ÷ ${ldObj.divisor}`,
                  durationSec: Math.max(slide.durationSec, (ldObj.steps?.length || 3) * 2.8 + 2.2),
                  visualData: {
                    ...(slide.visualData || {}),
                    longDivision: ldObj,
                  },
                });
              } else if (
                nextLayout === "vertical_arithmetic" &&
                !slide.visualData?.verticalArithmetic
              ) {
                const parsedVa = extractVerticalOperands(slide.mainExpression);
                const vaObj = buildVerticalArithmeticDataObject(
                  parsedVa?.op || "sub",
                  parsedVa?.operandA || "502",
                  parsedVa?.operandB || "187"
                );
                const sym = vaObj.op === "add" ? "+" : vaObj.op === "sub" ? "−" : "×";
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  mainExpression: `${vaObj.operandA} ${sym} ${vaObj.operandB}`,
                  durationSec: Math.max(slide.durationSec, 8.8),
                  visualData: {
                    ...(slide.visualData || {}),
                    verticalArithmetic: vaObj,
                  },
                });
              } else if (
                nextLayout === "sticks_math" &&
                !slide.visualData?.sticksMath
              ) {
                const parsedSm = extractSticksOperandsFromExpr(slide.mainExpression);
                const mode: SticksMathMode =
                  parsedSm?.op === "add" || parsedSm?.op === "sub" ? "counting_ops" : "japanese_multiply";
                const smObj = buildSticksMathDataObject(
                  mode,
                  parsedSm?.operandA || (mode === "counting_ops" ? "5" : "21"),
                  parsedSm?.operandB || (mode === "counting_ops" ? "3" : "13"),
                  parsedSm?.op || "mul"
                );
                const sym = smObj.op === "add" ? "+" : smObj.op === "sub" ? "−" : "×";
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  mainExpression: `${smObj.operandA} ${sym} ${smObj.operandB}`,
                  durationSec: Math.max(slide.durationSec, 8.4),
                  visualData: {
                    ...(slide.visualData || {}),
                    sticksMath: smObj,
                  },
                });
              } else if (
                nextLayout === "geometry_angles" &&
                !slide.visualData?.geometryAngles
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 5.5),
                  visualData: {
                    ...(slide.visualData || {}),
                    geometryAngles: {
                      mode: "triangle_angles",
                      angleA: "65°",
                      angleB: "45°",
                      angleC: "70°",
                      labelA: "أ",
                      labelB: "ب",
                      labelC: "ج",
                      highlightIndex: 2,
                      ruleNote: "مجموع زوايا المثلث = 180°",
                    },
                  },
                });
              } else if (
                nextLayout === "venn_sets" &&
                !slide.visualData?.vennSets
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 5.5),
                  visualData: {
                    ...(slide.visualData || {}),
                    vennSets: {
                      labelA: "الرياضيات (A)",
                      labelB: "الفيزياء (B)",
                      onlyA: "12",
                      intersection: "5",
                      onlyB: "8",
                      outside: "3",
                      universalLabel: "الفصل",
                      highlightZone: "intersection",
                    },
                  },
                });
              } else if (
                nextLayout === "sequence_pattern" &&
                !slide.visualData?.sequencePattern
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 6.0),
                  visualData: {
                    ...(slide.visualData || {}),
                    sequencePattern: {
                      terms: ["3", "7", "13", "21", "31", "?"],
                      stepRules: ["+4", "+6", "+8", "+10", "+12"],
                      revealedLast: "43",
                      ruleSummary: "الفرق يزيد +2 في كل قفزة",
                    },
                  },
                });
              } else if (
                nextLayout === "term_breakdown" &&
                !slide.visualData?.termBreakdown
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 5.8),
                  visualData: {
                    ...(slide.visualData || {}),
                    termBreakdown: {
                      leftTerm: "9x^2",
                      operator: "−",
                      rightTerm: "25",
                      leftRootLabel: "3x × 3x",
                      rightRootLabel: "5 × 5",
                      leftSubNote: "√(9x²) = 3x",
                      rightSubNote: "√25 = 5",
                      factoredExpr: "(3x - 5)(3x + 5)",
                      finalValue: "",
                      mnemonicNote: "فرق مربعين: (الجذر الأول − الثاني)(الجذر الأول + الثاني)",
                    },
                  },
                });
              } else if (
                nextLayout === "quadratic_cross" &&
                !slide.visualData?.quadraticCross
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 6.2),
                  visualData: {
                    ...(slide.visualData || {}),
                    quadraticCross: {
                      mode: "scissors",
                      expression: slide.mainExpression || "2x^2 + 7x + 3",
                      topLeft: "2x",
                      bottomLeft: "x",
                      topRight: "+1",
                      bottomRight: "+3",
                      middleCheck: "6x + x = 7x ✓",
                      factoredExpr: slide.secondaryExpression || "(2x + 1)(x + 3)",
                      mnemonicSteps: ["علّق", "اضرب", "حلّل", "اقسم"],
                    },
                  },
                });
              } else if (
                nextLayout === "animated_diagram" &&
                !slide.visualData?.animatedDiagram
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 5.0),
                  visualData: {
                    ...(slide.visualData || {}),
                    animatedDiagram: JSON.parse(JSON.stringify(ANIMATED_DIAGRAM_PRESETS[0].data)),
                  },
                });
              } else if (
                nextLayout === "visual_3d_solid" &&
                !slide.visualData?.visual3dSolid
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 5.5),
                  visualData: {
                    ...(slide.visualData || {}),
                    visual3dSolid: resolveVisual3DSolidData(slide),
                  },
                });
              } else if (
                nextLayout === "visual_proof" &&
                !slide.visualData?.visualProof
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 6.0),
                  visualData: {
                    ...(slide.visualData || {}),
                    visualProof: resolveVisualProofData(slide),
                  },
                });
              } else if (
                nextLayout === "stats_chart" &&
                !slide.visualData?.statsChart
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 5.5),
                  visualData: {
                    ...(slide.visualData || {}),
                    statsChart: resolveStatsChartData(slide),
                  },
                });
              } else if (
                nextLayout === "viral_puzzle" &&
                !slide.visualData?.viralPuzzle
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 6.0),
                  visualData: {
                    ...(slide.visualData || {}),
                    viralPuzzle: resolveViralPuzzleData(slide),
                  },
                });
              } else if (
                nextLayout === "pause_challenge" &&
                !slide.visualData?.pauseChallenge
              ) {
                onUpdateSlide(activeSlideIndex, {
                  layout: nextLayout,
                  durationSec: Math.max(slide.durationSec, 6.5),
                  visualData: {
                    ...(slide.visualData || {}),
                    pauseChallenge: resolvePauseChallengeData(slide),
                  },
                });
              } else {
                onUpdateSlide(activeSlideIndex, { layout: nextLayout });
              }
            }}
            className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          >
            {LAYOUT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-600">سمة الخلفية</label>
            {onUnifyTheme && (
              <button
                type="button"
                onClick={() => onUnifyTheme(slide.theme)}
                className="text-[11px] font-semibold text-[#0284C7] hover:underline whitespace-nowrap shrink-0"
              >
                تطبيق على كل المشاهد
              </button>
            )}
          </div>
          <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-xl min-h-[42px]">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdateSlide(activeSlideIndex, { theme: opt.value })}
                className={`text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  slide.theme === opt.value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Essential Group 2: Title & Core Math (MathLive) */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-600">عنوان المشهد</label>
          <input
            type="text"
            value={slide.title}
            onChange={(e) => onUpdateSlide(activeSlideIndex, { title: e.target.value })}
            className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
        </div>

        {slide.layout !== "equation_morph" &&
          slide.layout !== "live_solve" &&
          slide.layout !== "long_division" &&
          slide.layout !== "vertical_arithmetic" &&
          slide.layout !== "sticks_math" &&
          slide.layout !== "term_breakdown" &&
          slide.layout !== "quadratic_cross" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-600">
                المعادلة الأساسية (محرر MathLive الكامل)
              </label>
              <MathLiveInput
                value={slide.mainExpression}
                onChange={(val) => onUpdateSlide(activeSlideIndex, { mainExpression: val })}
                ariaLabel="المعادلة الأساسية"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-600">
                {slide.layout === "radial_answer" ? "الرقم الكبير داخل الحلقة" : "المعادلة أو النص الثانوي"}
              </label>
              <MathLiveInput
                value={slide.secondaryExpression || ""}
                onChange={(val) => onUpdateSlide(activeSlideIndex, { secondaryExpression: val })}
                ariaLabel="المعادلة الثانوية"
              />
            </div>
          </div>
        )}

        {slide.layout === "hero_hook" && (() => {
          const activeHookStyle = resolveHookStyle(slide, activeSlideIndex);
          const ringCompatible = isOrbitalRingCompatible(slide);
          return (
            <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">قالب وتصميم البداية (Hook)</span>
                {!ringCompatible && (
                  <span className="text-[11px] text-slate-500">
                    تم تكييف التصميم تلقائياً مع طول المعادلة لمنع التداخل
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {HOOK_STYLE_OPTIONS.map((opt) => {
                  const selected = activeHookStyle === opt.value;
                  const disabledOrbital = opt.value === "orbital_ring" && !ringCompatible;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={disabledOrbital}
                      title={disabledOrbital ? "الحلقة الدائرية متاحة فقط للمعادلات القصيرة لمنع التداخل" : opt.desc}
                      onClick={() => updateVisual({ hookStyle: opt.value as HookVisualStyle })}
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-colors text-center ${
                        selected
                          ? "bg-[#0F172A] border-[#0F172A] text-white"
                          : disabledOrbital
                            ? "bg-slate-50 border-slate-200 text-slate-300 cursor-not-allowed"
                            : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Within-Slide Morph Stages Editor (MathLive + Click-to-Seek Preview) */}
      {slide.layout === "equation_morph" && (() => {
        const morphStages: MorphStage[] = slide.visualData?.morphStages || [
          {
            expr: slide.mainExpression || "c^2 = 25",
            movingToken: slide.accentPart || "^2",
            toToken: "√",
            motionType: "cross_equals",
            note: "بأخذ الجذر التربيعي للطرفين",
          },
          {
            expr: slide.secondaryExpression || "c = 5",
            note: slide.badgeText || "النتيجة النهائية",
          },
        ];

        const setMorphStages = (next: MorphStage[]) => {
          updateVisual({ morphStages: next });
        };

        return (
          <div className="border-t border-slate-100 pt-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                خطوات الحل المتتالية داخل الشريحة ({morphStages.length}/5)
              </span>
              <button
                type="button"
                onClick={() => {
                  if (morphStages.length >= 5) return;
                  const lastExpr = morphStages[morphStages.length - 1]?.expr || "x = 5";
                  setMorphStages([
                    ...morphStages,
                    {
                      expr: lastExpr,
                      movingToken: "",
                      toToken: "",
                      motionType: "cross_equals",
                      note: "خطوة تالية",
                    },
                  ]);
                }}
                disabled={morphStages.length >= 5}
                className="min-h-[36px] px-2.5 text-xs font-semibold text-[#0284C7] hover:bg-sky-50 rounded-lg disabled:opacity-40 whitespace-nowrap"
              >
                + إضافة سطر حل
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={Boolean(slide.visualData?.stepQuizMode)}
                onChange={(e) => updateVisual({ stepQuizMode: e.target.checked })}
                className="accent-[#0F172A] w-4 h-4"
              />
              <span>وضع اختبار تفاعلي: إخفاء النتيجة النهائية بعلامة «؟» حتى 70% من المشهد</span>
            </label>

            <div className="flex flex-col gap-2.5">
              {morphStages.map((st, stIdx) => {
                const isLast = stIdx === morphStages.length - 1;
                return (
                  <div
                    key={stIdx}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-600 font-mono-num">
                        السطر {stIdx + 1} {isLast ? "(النتيجة النهائية)" : "↓ انتقال للسطر التالي"}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSeekMorphRow(stIdx, morphStages.length)}
                          title="عرض هذا السطر في المعاينة"
                          className="min-h-[40px] sm:min-h-[32px] px-2.5 flex items-center gap-1 text-[11px] font-semibold text-[#0284C7] hover:bg-sky-50 rounded-lg whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>معاينة</span>
                        </button>
                        {morphStages.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setMorphStages(morphStages.filter((_, i) => i !== stIdx))}
                            className="min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg"
                            title="حذف السطر"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <div className="sm:col-span-6">
                        <MathLiveInput
                          compact
                          value={st.expr}
                          onFocus={() => onSeekMorphRow(stIdx, morphStages.length)}
                          onChange={(val) => {
                            const next = [...morphStages];
                            next[stIdx] = { ...next[stIdx], expr: val };
                            setMorphStages(next);
                          }}
                          placeholder="المعادلة..."
                          ariaLabel={`معادلة السطر ${stIdx + 1}`}
                        />
                      </div>
                      <input
                        type="text"
                        value={st.note || ""}
                        onFocus={() => onSeekMorphRow(stIdx, morphStages.length)}
                        onChange={(e) => {
                          const next = [...morphStages];
                          next[stIdx] = { ...next[stIdx], note: e.target.value };
                          setMorphStages(next);
                        }}
                        placeholder="سبب الخطوة بالعربية"
                        className="sm:col-span-6 min-h-[38px] px-2.5 py-1.5 text-sm rounded-xl border border-slate-200 bg-white"
                      />
                    </div>

                    {!isLast && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <MathLiveInput
                          compact
                          value={st.movingToken || ""}
                          onFocus={() => onSeekMorphRow(stIdx, morphStages.length)}
                          onChange={(val) => {
                            const next = [...morphStages];
                            next[stIdx] = { ...next[stIdx], movingToken: val };
                            setMorphStages(next);
                          }}
                          placeholder="الجزء المتحرك"
                          ariaLabel={`الجزء المتحرك سطر ${stIdx + 1}`}
                        />
                        <MathLiveInput
                          compact
                          value={st.toToken || ""}
                          onFocus={() => onSeekMorphRow(stIdx, morphStages.length)}
                          onChange={(val) => {
                            const next = [...morphStages];
                            next[stIdx] = { ...next[stIdx], toToken: val };
                            setMorphStages(next);
                          }}
                          placeholder="عند الوصول"
                          ariaLabel={`عند الوصول سطر ${stIdx + 1}`}
                        />
                        <select
                          value={st.motionType || "arc_up"}
                          onChange={(e) => {
                            const next = [...morphStages];
                            next[stIdx] = {
                              ...next[stIdx],
                              motionType: e.target.value as MorphMotionType,
                            };
                            setMorphStages(next);
                          }}
                          className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
                        >
                          {MORPH_MOTION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {slide.layout === "live_solve" && (() => {
        const liveSteps: LiveSolveStep[] =
          slide.visualData?.liveSolveSteps && slide.visualData.liveSolveSteps.length >= 2
            ? slide.visualData.liveSolveSteps
            : [
                {
                  expr: slide.mainExpression || "2(x + 3) = 14",
                  propertyLabel: "توزيع الضرب على الجمع",
                  note: "نفك الأقواس أولاً",
                },
                {
                  expr: "2x + 6 = 14",
                  propertyLabel: "طرح ٦ من الطرفين",
                  accentPart: "+ 6",
                },
                {
                  expr: slide.secondaryExpression || "x = 4",
                  propertyLabel: "القسمة على ٢",
                  isFinalAnswer: true,
                },
              ];

        const setLiveSteps = (next: LiveSolveStep[]) => {
          updateVisual({ liveSolveSteps: next });
        };

        return (
          <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700">
                السؤال المثبّت أعلى الورقة (يظهر طوال الحل)
              </label>
              <MathLiveInput
                value={slide.visualData?.liveSolveQuestion ?? slide.mainExpression ?? ""}
                onChange={(val) =>
                  updateVisual({ liveSolveQuestion: val })
                }
                ariaLabel="السؤال المثبت"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                أسطر الكتابة والحل بالقلم ({liveSteps.length}/7)
              </span>
              <button
                type="button"
                onClick={() => {
                  if (liveSteps.length >= 7) return;
                  const lastExpr = liveSteps[liveSteps.length - 1]?.expr || "x = 4";
                  setLiveSteps([
                    ...liveSteps,
                    {
                      expr: lastExpr,
                      propertyLabel: "تطبيق خاصية التبسيط",
                      note: "",
                      isFinalAnswer: false,
                    },
                  ]);
                }}
                disabled={liveSteps.length >= 7}
                className="min-h-[36px] px-2.5 text-xs font-semibold text-[#0284C7] hover:bg-sky-50 rounded-lg disabled:opacity-40 whitespace-nowrap"
              >
                + إضافة سطر حل
              </button>
            </div>

            <div className="flex flex-col gap-2.5">
              {liveSteps.map((st, stIdx) => (
                <div
                  key={stIdx}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 font-mono-num">
                      السطر {stIdx + 1} {st.isFinalAnswer ? "(الإجابة النهائية المؤطّرة)" : ""}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSeekMorphRow(stIdx, liveSteps.length)}
                        className="min-h-[30px] px-2 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                      >
                        معاينة
                      </button>
                      {liveSteps.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setLiveSteps(liveSteps.filter((_, i) => i !== stIdx))}
                          className="min-h-[30px] px-2 text-[11px] font-semibold rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 whitespace-nowrap"
                        >
                          حذف
                        </button>
                      )}
                    </div>
                  </div>

                  <MathLiveInput
                    value={st.expr}
                    onFocus={() => onSeekMorphRow(stIdx, liveSteps.length)}
                    onChange={(val) => {
                      const next = [...liveSteps];
                      next[stIdx] = { ...next[stIdx], expr: val };
                      setLiveSteps(next);
                    }}
                    ariaLabel={`معادلة سطر ${stIdx + 1}`}
                  />

                  <input
                    type="text"
                    value={st.propertyLabel || ""}
                    onFocus={() => onSeekMorphRow(stIdx, liveSteps.length)}
                    onChange={(e) => {
                      const next = [...liveSteps];
                      next[stIdx] = {
                        ...next[stIdx],
                        propertyLabel: e.target.value,
                        note: e.target.value,
                      };
                      setLiveSteps(next);
                    }}
                    placeholder="الخاصية أو القاعدة المطبّقة (مثال: خاصية التوزيع)"
                    className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                    <input
                      type="text"
                      dir="ltr"
                      value={st.accentPart || ""}
                      onChange={(e) => {
                        const next = [...liveSteps];
                        next[stIdx] = { ...next[stIdx], accentPart: e.target.value };
                        setLiveSteps(next);
                      }}
                      placeholder="تمييز بلون (اختياري)"
                      className="min-h-[36px] px-2.5 py-1 text-xs font-mono-num rounded-xl border border-slate-200 bg-white"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={st.crossOutPart || ""}
                      onChange={(e) => {
                        const next = [...liveSteps];
                        next[stIdx] = { ...next[stIdx], crossOutPart: e.target.value };
                        setLiveSteps(next);
                      }}
                      placeholder="شطب اختصار (اختياري)"
                      className="min-h-[36px] px-2.5 py-1 text-xs font-mono-num rounded-xl border border-slate-200 bg-white"
                    />
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer px-1">
                      <input
                        type="checkbox"
                        checked={Boolean(st.isFinalAnswer)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const next = liveSteps.map((rowItem, i) => ({
                            ...rowItem,
                            isFinalAnswer: checked ? i === stIdx : false,
                          }));
                          setLiveSteps(next);
                        }}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span>إطار النتيجة النهائية</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {slide.layout === "long_division" && (() => {
        const curLd = slide.visualData?.longDivision;
        const computed = computeExactLongDivision(
          curLd?.dividend || "852",
          curLd?.divisor || "4"
        );

        const applyOperands = (nextDividend: string, nextDivisor: string) => {
          const built = buildLongDivisionDataObject(nextDividend, nextDivisor);
          onUpdateSlide(activeSlideIndex, {
            mainExpression: `${built.dividend} ÷ ${built.divisor}`,
            visualData: {
              ...(slide.visualData || {}),
              longDivision: built,
            },
          });
        };

        return (
          <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">المقسوم (Dividend)</label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  value={curLd?.dividend ?? computed.dividend}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9٠-٩]/g, "").slice(0, 5);
                    updateVisual({
                      longDivision: {
                        ...(curLd || {}),
                        dividend: clean,
                        divisor: curLd?.divisor ?? computed.divisor,
                      },
                    });
                  }}
                  onBlur={() =>
                    applyOperands(
                      curLd?.dividend || computed.dividend,
                      curLd?.divisor || computed.divisor
                    )
                  }
                  placeholder="مثال: 852"
                  className="min-h-[42px] px-3 py-2 text-sm font-mono-num font-bold rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">المقسوم عليه (Divisor)</label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  value={curLd?.divisor ?? computed.divisor}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9٠-٩]/g, "").slice(0, 3);
                    updateVisual({
                      longDivision: {
                        ...(curLd || {}),
                        dividend: curLd?.dividend ?? computed.dividend,
                        divisor: clean,
                      },
                    });
                  }}
                  onBlur={() =>
                    applyOperands(
                      curLd?.dividend || computed.dividend,
                      curLd?.divisor || computed.divisor
                    )
                  }
                  placeholder="مثال: 4"
                  className="min-h-[42px] px-3 py-2 text-sm font-mono-num font-bold rounded-xl border border-slate-200 bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
              <span className="font-bold text-slate-800 font-mono-num">
                الناتج المحسوب تلقائياً: {computed.dividend} ÷ {computed.divisor} = {computed.quotient}
                {Number(computed.finalRemainder) > 0 ? ` (الباقي ${computed.finalRemainder})` : ""}
              </span>
              <button
                type="button"
                onClick={() =>
                  applyOperands(
                    curLd?.dividend || computed.dividend,
                    curLd?.divisor || computed.divisor
                  )
                }
                className="min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-[#0284C7] hover:bg-sky-50 whitespace-nowrap"
              >
                تحديث الخطوات
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-slate-700">
                دورات الحل على الكرسي ({computed.cycles.length} دورات)
              </span>
              {computed.cycles.map((cyc, cycIdx) => (
                <div
                  key={cyc.index}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                >
                  <span className="text-slate-700 font-semibold truncate">{cyc.note}</span>
                  <button
                    type="button"
                    onClick={() => onSeekMorphRow(cycIdx, computed.cycles.length)}
                    className="min-h-[40px] sm:min-h-[28px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    معاينة
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {slide.layout === "vertical_arithmetic" && (() => {
        const curVa = slide.visualData?.verticalArithmetic;
        const computed = resolveVerticalArithmeticData(slide);
        const curOp: VerticalArithmeticOp = curVa?.op || computed.op;
        const curA = curVa?.operandA ?? computed.operandA;
        const curB = curVa?.operandB ?? computed.operandB;

        const applyVa = (nextOp: VerticalArithmeticOp, nextA: string, nextB: string) => {
          const built = buildVerticalArithmeticDataObject(nextOp, nextA, nextB);
          const sym = built.op === "add" ? "+" : built.op === "sub" ? "−" : "×";
          onUpdateSlide(activeSlideIndex, {
            mainExpression: `${built.operandA} ${sym} ${built.operandB}`,
            visualData: {
              ...(slide.visualData || {}),
              verticalArithmetic: built,
            },
          });
        };

        const stepsList =
          computed.op === "mul"
            ? computed.mulPartialRows.map((r) => r.note)
            : computed.addSubSteps.map((s) => s.note);

        return (
          <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: "add", label: "جمع بالحمل (+)" },
                  { id: "sub", label: "طرح بالاستلاف (−)" },
                  { id: "mul", label: "ضرب عمودي (×)" },
                ] as { id: VerticalArithmeticOp; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyVa(opt.id, curA, curB)}
                  className={`min-h-[36px] px-2 text-xs font-bold rounded-lg transition-colors ${
                    curOp === opt.id
                      ? "bg-[#0F172A] text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">العدد العلوي</label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  value={curA}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9٠-٩]/g, "").slice(0, 5);
                    updateVisual({
                      verticalArithmetic: {
                        op: curOp,
                        operandA: clean,
                        operandB: curB,
                      },
                    });
                  }}
                  onBlur={() => applyVa(curOp, curA, curB)}
                  className="min-h-[42px] px-3 py-2 text-sm font-mono-num font-bold rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">العدد السفلي</label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  value={curB}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9٠-٩]/g, "").slice(0, 5);
                    updateVisual({
                      verticalArithmetic: {
                        op: curOp,
                        operandA: curA,
                        operandB: clean,
                      },
                    });
                  }}
                  onBlur={() => applyVa(curOp, curA, curB)}
                  className="min-h-[42px] px-3 py-2 text-sm font-mono-num font-bold rounded-xl border border-slate-200 bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
              <span className="font-bold text-slate-800 font-mono-num">
                الناتج المحسوب: {computed.operandA} {computed.opSymbol} {computed.operandB} = {computed.result}
              </span>
              <button
                type="button"
                onClick={() => applyVa(curOp, curA, curB)}
                className="min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-[#0284C7] hover:bg-sky-50"
              >
                تحديث الخانات
              </button>
            </div>

            {stepsList.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-slate-700">خطوات الأعمدة ({stepsList.length})</span>
                {stepsList.map((noteText, stIdx) => (
                  <div
                    key={stIdx}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    <span className="text-slate-700 font-semibold truncate">{noteText}</span>
                    <button
                      type="button"
                      onClick={() => onSeekMorphRow(stIdx, stepsList.length)}
                      className="min-h-[40px] sm:min-h-[28px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      معاينة
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {slide.layout === "sticks_math" && (() => {
        const resolved = resolveSticksMathInput(slide);
        const curSm = slide.visualData?.sticksMath;
        const curMode: SticksMathMode = curSm?.mode || resolved.mode;
        const curOp: VerticalArithmeticOp = curSm?.op || resolved.op;
        const curA = curSm?.operandA ?? String(resolved.a);
        const curB = curSm?.operandB ?? String(resolved.b);

        const applySm = (
          nextMode: SticksMathMode,
          nextA: string,
          nextB: string,
          nextOp: VerticalArithmeticOp
        ) => {
          const built = buildSticksMathDataObject(nextMode, nextA, nextB, nextOp);
          const sym = built.op === "add" ? "+" : built.op === "sub" ? "−" : "×";
          onUpdateSlide(activeSlideIndex, {
            mainExpression: `${built.operandA} ${sym} ${built.operandB}`,
            visualData: {
              ...(slide.visualData || {}),
              sticksMath: built,
            },
          });
        };

        const previewResult =
          resolved.op === "add"
            ? resolved.a + resolved.b
            : resolved.op === "sub"
              ? resolved.a - resolved.b
              : resolved.a * resolved.b;
        const opSym = resolved.op === "add" ? "+" : resolved.op === "sub" ? "−" : "×";

        return (
          <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => applySm("japanese_multiply", curA, curB, "mul")}
                className={`min-h-[36px] px-2 text-xs font-bold rounded-lg transition-colors ${
                  curMode === "japanese_multiply"
                    ? "bg-[#0F172A] text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                الضرب بالخطوط اليابانية
              </button>
              <button
                type="button"
                onClick={() =>
                  applySm("counting_ops", curA, curB, curOp === "mul" ? "add" : curOp)
                }
                className={`min-h-[36px] px-2 text-xs font-bold rounded-lg transition-colors ${
                  curMode === "counting_ops"
                    ? "bg-[#0F172A] text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                عدّ وشطب بالعصي الملوّنة
              </button>
            </div>

            {curMode === "counting_ops" && (
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-50 border border-slate-200 rounded-xl">
                {(
                  [
                    { id: "add", label: "جمع (+)" },
                    { id: "sub", label: "طرح بالشطب (−)" },
                    { id: "mul", label: "حزم ضرب (×)" },
                  ] as { id: VerticalArithmeticOp; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applySm("counting_ops", curA, curB, opt.id)}
                    className={`min-h-[34px] px-2 text-xs font-bold rounded-lg transition-colors ${
                      curOp === opt.id
                        ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  {curMode === "japanese_multiply" ? "العدد الأول (1–99)" : "عدد العصي الأولى"}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  value={curA}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9٠-٩]/g, "").slice(0, 2);
                    updateVisual({
                      sticksMath: {
                        mode: curMode,
                        op: curMode === "japanese_multiply" ? "mul" : curOp,
                        operandA: clean,
                        operandB: curB,
                      },
                    });
                  }}
                  onBlur={() => applySm(curMode, curA, curB, curOp)}
                  className="min-h-[42px] px-3 py-2 text-sm font-mono-num font-bold rounded-xl border border-slate-200 bg-white"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  {curMode === "japanese_multiply" ? "العدد الثاني (1–99)" : "عدد العصي الثانية"}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  value={curB}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9٠-٩]/g, "").slice(0, 2);
                    updateVisual({
                      sticksMath: {
                        mode: curMode,
                        op: curMode === "japanese_multiply" ? "mul" : curOp,
                        operandA: curA,
                        operandB: clean,
                      },
                    });
                  }}
                  onBlur={() => applySm(curMode, curA, curB, curOp)}
                  className="min-h-[42px] px-3 py-2 text-sm font-mono-num font-bold rounded-xl border border-slate-200 bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
              <span className="font-bold text-slate-800 font-mono-num">
                المعاينة المحسوبة: {resolved.a} {opSym} {resolved.b} = {previewResult}
              </span>
              <button
                type="button"
                onClick={() => applySm(curMode, curA, curB, curOp)}
                className="min-h-[30px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-[#0284C7] hover:bg-sky-50"
              >
                تحديث العصي
              </button>
            </div>
          </div>
        );
      })()}

      {/* Visual Geometry Specific Inputs */}
      {slide.layout === "fraction_circle" && (
        <div className="border-t border-slate-100 pt-3 grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-600">البسط (الأجزاء الملوّنة)</label>
            <input
              type="number"
              min={0}
              max={24}
              value={slide.visualData?.numerator ?? 3}
              onChange={(e) => updateVisual({ numerator: Number(e.target.value) })}
              className="min-h-[40px] px-3 py-2 text-sm font-mono-num rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-600">المقام (مجموع الأجزاء)</label>
            <input
              type="number"
              min={1}
              max={24}
              value={slide.visualData?.denominator ?? 4}
              onChange={(e) => updateVisual({ denominator: Math.max(1, Number(e.target.value)) })}
              className="min-h-[40px] px-3 py-2 text-sm font-mono-num rounded-xl border border-slate-200"
            />
          </div>
        </div>
      )}

      {slide.layout === "number_line" && (
        <div className="border-t border-slate-100 pt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-600">بداية الخط</label>
            <input
              type="number"
              value={slide.visualData?.lineMin ?? 9}
              onChange={(e) => updateVisual({ lineMin: Number(e.target.value) })}
              className="min-h-[38px] px-2.5 py-1.5 text-sm font-mono-num rounded-lg border border-slate-200"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-600">نهاية الخط</label>
            <input
              type="number"
              value={slide.visualData?.lineMax ?? 10}
              onChange={(e) => updateVisual({ lineMax: Number(e.target.value) })}
              className="min-h-[38px] px-2.5 py-1.5 text-sm font-mono-num rounded-lg border border-slate-200"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-600">موقع المؤشر</label>
            <input
              type="number"
              step={0.01}
              value={slide.visualData?.markerValue ?? 9.33}
              onChange={(e) => updateVisual({ markerValue: Number(e.target.value) })}
              className="min-h-[38px] px-2.5 py-1.5 text-sm font-mono-num rounded-lg border border-slate-200"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-600">تسمية المؤشر</label>
            <input
              type="text"
              dir="ltr"
              value={slide.visualData?.markerLabel ?? "√87 ≈ 9.33"}
              onChange={(e) => updateVisual({ markerLabel: e.target.value })}
              className="min-h-[38px] px-2.5 py-1.5 text-sm font-mono-num rounded-lg border border-slate-200"
            />
          </div>
        </div>
      )}

      {slide.layout === "right_triangle" && (
        <div className="border-t border-slate-100 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-600">الضلع (a)</label>
            <MathLiveInput
              compact
              value={slide.visualData?.sideA ?? "6"}
              onChange={(val) => updateVisual({ sideA: val })}
              ariaLabel="الضلع العمودي"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-600">القاعدة (b)</label>
            <MathLiveInput
              compact
              value={slide.visualData?.sideB ?? "8"}
              onChange={(val) => updateVisual({ sideB: val })}
              ariaLabel="القاعدة"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-600">الوتر (c)</label>
            <MathLiveInput
              compact
              value={slide.visualData?.sideC ?? "?"}
              onChange={(val) => updateVisual({ sideC: val })}
              ariaLabel="الوتر"
            />
          </div>
        </div>
      )}

      {slide.layout === "balance_scale" && (
        <div className="border-t border-slate-100 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-600">الكفة اليسرى</label>
            <MathLiveInput
              compact
              value={slide.visualData?.leftPan ?? "2x + 4"}
              onChange={(val) => updateVisual({ leftPan: val })}
              ariaLabel="الكفة اليسرى"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-slate-600">الكفة اليمنى</label>
            <MathLiveInput
              compact
              value={slide.visualData?.rightPan ?? "14"}
              onChange={(val) => updateVisual({ rightPan: val })}
              ariaLabel="الكفة اليمنى"
            />
          </div>
        </div>
      )}

      {slide.layout === "area_model" && (
        <div className="border-t border-slate-100 pt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input
            type="text"
            dir="ltr"
            placeholder="عرض 1"
            value={slide.visualData?.topLabelA ?? "10"}
            onChange={(e) => updateVisual({ topLabelA: e.target.value })}
            className="min-h-[36px] px-2.5 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200"
          />
          <input
            type="text"
            dir="ltr"
            placeholder="عرض 2"
            value={slide.visualData?.topLabelB ?? "4"}
            onChange={(e) => updateVisual({ topLabelB: e.target.value })}
            className="min-h-[36px] px-2.5 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200"
          />
          <input
            type="text"
            dir="ltr"
            placeholder="طول 1"
            value={slide.visualData?.sideLabelA ?? "10"}
            onChange={(e) => updateVisual({ sideLabelA: e.target.value })}
            className="min-h-[36px] px-2.5 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200"
          />
          <input
            type="text"
            dir="ltr"
            placeholder="طول 2"
            value={slide.visualData?.sideLabelB ?? "2"}
            onChange={(e) => updateVisual({ sideLabelB: e.target.value })}
            className="min-h-[36px] px-2.5 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200"
          />
          <input
            type="text"
            dir="ltr"
            placeholder="مربع أعلى يسار"
            value={slide.visualData?.topLeft ?? "100"}
            onChange={(e) => updateVisual({ topLeft: e.target.value })}
            className="min-h-[36px] px-2.5 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200"
          />
          <input
            type="text"
            dir="ltr"
            placeholder="مربع أعلى يمين"
            value={slide.visualData?.topRight ?? "40"}
            onChange={(e) => updateVisual({ topRight: e.target.value })}
            className="min-h-[36px] px-2.5 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200"
          />
          <input
            type="text"
            dir="ltr"
            placeholder="مربع أسفل يسار"
            value={slide.visualData?.bottomLeft ?? "20"}
            onChange={(e) => updateVisual({ bottomLeft: e.target.value })}
            className="min-h-[36px] px-2.5 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200"
          />
          <input
            type="text"
            dir="ltr"
            placeholder="مربع أسفل يمين"
            value={slide.visualData?.bottomRight ?? "8"}
            onChange={(e) => updateVisual({ bottomRight: e.target.value })}
            className="min-h-[36px] px-2.5 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200"
          />
        </div>
      )}

      {slide.layout === "split_compare" && (
        <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-slate-600">عنوان الطريقة التقليدية</label>
              <input
                type="text"
                value={slide.visualData?.traditionalLabel ?? "الطريقة التقليدية"}
                onChange={(e) => updateVisual({ traditionalLabel: e.target.value })}
                className="min-h-[38px] px-3 py-1.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-slate-600">عنوان الطريقة الذكية</label>
              <input
                type="text"
                value={slide.visualData?.shortcutLabel ?? "الطريقة الذهنية السريعة"}
                onChange={(e) => updateVisual({ shortcutLabel: e.target.value })}
                className="min-h-[38px] px-3 py-1.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-slate-600">أسطر التقليدية</label>
              <textarea
                rows={3}
                dir="ltr"
                value={(slide.visualData?.traditionalLines || []).join("\n")}
                onChange={(e) => updateVisual({ traditionalLines: e.target.value.split("\n") })}
                className="px-3 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-slate-600">معادلة الطريقة الذكية</label>
              <MathLiveInput
                compact
                value={slide.visualData?.shortcutLine ?? ""}
                onChange={(val) => updateVisual({ shortcutLine: val })}
                ariaLabel="معادلة الطريقة الذكية"
              />
            </div>
          </div>
        </div>
      )}

      {slide.layout === "challenge_outro" && (() => {
        const opts = slide.visualData?.challengeOptions || [];
        const countdownVal = Math.max(2, Math.min(6, Math.round(slide.visualData?.challengeCountdownSec || 3)));
        return (
          <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">
                  الإجابة المخفية للتحدّي (تظهر بعد انتهاء العدّاد — اختياري)
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={slide.visualData?.challengeAnswer ?? ""}
                  onChange={(e) => updateVisual({ challengeAnswer: e.target.value })}
                  placeholder="مثل: x = 5 (اتركه فارغاً ليبقى مفتوحاً)"
                  className="min-h-[44px] sm:min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">مدة العدّ التنازلي</label>
                <select
                  value={countdownVal}
                  onChange={(e) => updateVisual({ challengeCountdownSec: Number(e.target.value) })}
                  className="min-h-[44px] sm:min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white font-mono-num"
                >
                  <option value={2}>ثانيتان (2 ث)</option>
                  <option value={3}>3 ثوانٍ (افتراضي)</option>
                  <option value={4}>4 ثوانٍ</option>
                  <option value={5}>5 ثوانٍ</option>
                  <option value={6}>6 ثوانٍ</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  خيارات الاختيار من متعدد ({opts.length}/4 — اختياري)
                </span>
                <button
                  type="button"
                  disabled={opts.length >= 4}
                  onClick={() => {
                    const seed =
                      opts.length === 0
                        ? [slide.visualData?.challengeAnswer?.trim() || "5", "8", "3", "10"]
                        : [...opts, ""];
                    updateVisual({
                      challengeOptions: seed.slice(0, 4),
                      challengeAnswer: slide.visualData?.challengeAnswer?.trim() || seed[0],
                    });
                  }}
                  className="min-h-[40px] sm:min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold text-[#0284C7] hover:bg-sky-50 disabled:opacity-40 whitespace-nowrap"
                >
                  {opts.length === 0 ? "+ تفعيل سؤال بخيارات (أ/ب/ج/د)" : "+ إضافة خيار"}
                </button>
              </div>

              {opts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {opts.map((optVal, oIdx) => {
                    const isAns =
                      Boolean(slide.visualData?.challengeAnswer?.trim()) &&
                      optVal.trim() !== "" &&
                      slide.visualData?.challengeAnswer?.trim() === optVal.trim();
                    return (
                      <div key={oIdx} className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          title="تعيين هذا الخيار كإجابة صحيحة"
                          onClick={() => {
                            if (optVal.trim()) {
                              updateVisual({ challengeAnswer: optVal.trim() });
                            }
                          }}
                          className={`min-h-[44px] sm:min-h-[38px] min-w-[44px] sm:min-w-[38px] px-2 rounded-lg text-xs font-extrabold border shrink-0 transition-colors ${
                            isAns
                              ? "bg-[#DC2626] border-[#DC2626] text-white"
                              : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {isAns ? "✓" : String.fromCharCode(65 + oIdx)}
                        </button>
                        <input
                          type="text"
                          dir="auto"
                          value={optVal}
                          onChange={(e) => {
                            const next = [...opts];
                            next[oIdx] = e.target.value;
                            updateVisual({ challengeOptions: next });
                          }}
                          placeholder={`خيار ${oIdx + 1}`}
                          className="flex-1 min-w-0 min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 bg-white font-mono-num"
                        />
                        <button
                          type="button"
                          aria-label="حذف الخيار"
                          onClick={() => {
                            const next = opts.filter((_, i) => i !== oIdx);
                            updateVisual({ challengeOptions: next });
                          }}
                          className="min-h-[44px] sm:min-h-[38px] min-w-[44px] sm:min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {(slide.layout === "steps_list" || slide.layout === "find_mistake") && (
        <div className="border-t border-slate-100 pt-3 flex flex-col gap-2.5">
          {slide.layout === "find_mistake" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-1">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">السطر الذي يحتوي الخطأ</label>
                <select
                  value={slide.visualData?.mistakeLineIndex ?? 1}
                  onChange={(e) => updateVisual({ mistakeLineIndex: Number(e.target.value) })}
                  className="min-h-[38px] px-3 py-1.5 text-sm rounded-lg border border-slate-200 bg-white"
                >
                  {(slide.steps || []).map((_, i) => (
                    <option key={i} value={i}>
                      السطر رقم {i + 1}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600">نص التصحيح</label>
                <input
                  type="text"
                  value={slide.visualData?.correctionText ?? ""}
                  onChange={(e) => updateVisual({ correctionText: e.target.value })}
                  className="min-h-[38px] px-3 py-1.5 text-sm rounded-lg border border-slate-200"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">الخطوات المعروضة</span>
            <button
              type="button"
              onClick={() => {
                const current = slide.steps || [];
                if (current.length >= 4) return;
                onUpdateSlide(activeSlideIndex, {
                  steps: [...current, { expr: "1 + 1 = 2", note: "خطوة جديدة" }],
                });
              }}
              className="text-xs font-semibold text-[#0284C7] hover:underline"
            >
              + إضافة خطوة
            </button>
          </div>
          {slide.layout === "steps_list" && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={Boolean(slide.visualData?.stepQuizMode)}
                onChange={(e) => updateVisual({ stepQuizMode: e.target.checked })}
                className="accent-[#0F172A] w-4 h-4"
              />
              <span>وضع اختبار تفاعلي: إخفاء الخطوة الأخيرة بعلامة «؟» حتى 70% من المشهد</span>
            </label>
          )}
          {(slide.steps || []).map((st, stIdx) => (
            <div key={stIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <div className="sm:col-span-5">
                <MathLiveInput
                  compact
                  value={st.expr}
                  onChange={(val) => {
                    const next = [...(slide.steps || [])];
                    next[stIdx] = { ...next[stIdx], expr: val };
                    onUpdateSlide(activeSlideIndex, { steps: next });
                  }}
                  ariaLabel={`معادلة خطوة ${stIdx + 1}`}
                />
              </div>
              <input
                type="text"
                value={st.note}
                onChange={(e) => {
                  const next = [...(slide.steps || [])];
                  next[stIdx] = { ...next[stIdx], note: e.target.value };
                  onUpdateSlide(activeSlideIndex, { steps: next });
                }}
                className="sm:col-span-6 min-h-[38px] px-3 py-1.5 text-sm rounded-lg border border-slate-200"
                placeholder="الشرح العربي"
              />
              <button
                type="button"
                onClick={() => {
                  const next = (slide.steps || []).filter((_, i) => i !== stIdx);
                  onUpdateSlide(activeSlideIndex, { steps: next });
                }}
                className="sm:col-span-1 min-h-[36px] min-w-[36px] flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg justify-self-end sm:justify-self-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {slide.layout === "number_strip" && (
        <div className="border-t border-slate-100 pt-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">شريط الدوائر السفلي</span>
            <button
              type="button"
              onClick={() => {
                const cur = slide.stripItems || [];
                if (cur.length >= 8) return;
                onUpdateSlide(activeSlideIndex, {
                  stripItems: [...cur, { label: String(cur.length + 1), sub: "0", active: false }],
                });
              }}
              className="text-xs font-semibold text-[#0284C7] hover:underline"
            >
              + إضافة دائرة
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(slide.stripItems || []).map((item, itIdx) => (
              <div
                key={itIdx}
                className="p-2 rounded-lg border border-slate-200 flex flex-col gap-1.5 bg-slate-50/60"
              >
                <div className="flex items-center justify-between gap-1">
                  <input
                    type="text"
                    dir="ltr"
                    value={item.label}
                    onChange={(e) => {
                      const next = [...(slide.stripItems || [])];
                      next[itIdx] = { ...next[itIdx], label: e.target.value };
                      onUpdateSlide(activeSlideIndex, { stripItems: next });
                    }}
                    className="w-full px-2 py-1 text-xs font-mono-num rounded border border-slate-200 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (slide.stripItems || []).map((x, idx) => ({
                        ...x,
                        active: idx === itIdx,
                      }));
                      onUpdateSlide(activeSlideIndex, { stripItems: next });
                    }}
                    className={`px-2 py-1 text-[11px] rounded font-semibold whitespace-nowrap ${
                      item.active ? "bg-[#DC2626] text-white" : "bg-white border border-slate-200 text-slate-600"
                    }`}
                  >
                    نشط
                  </button>
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={item.sub}
                  onChange={(e) => {
                    const next = [...(slide.stripItems || [])];
                    next[itIdx] = { ...next[itIdx], sub: e.target.value };
                    onUpdateSlide(activeSlideIndex, { stripItems: next });
                  }}
                  className="w-full px-2 py-1 text-xs font-mono-num rounded border border-slate-200 bg-white"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {slide.layout === "animated_diagram" && (() => {
        const diag: AnimatedDiagramData =
          slide.visualData?.animatedDiagram || ANIMATED_DIAGRAM_PRESETS[0].data;
        const setDiag = (patch: Partial<AnimatedDiagramData>) => {
          updateVisual({
            animatedDiagram: { ...diag, ...patch },
          });
        };
        const curves: AnimatedFunctionCurve[] = diag.functions || [];
        const elements: AnimatedShapeElement[] = diag.elements || [];

        const SHAPE_KIND_LABELS: { value: AnimatedShapeKind; label: string }[] = [
          { value: "arrow", label: "سهم / متجه" },
          { value: "line", label: "خط مستقيم" },
          { value: "point", label: "نقطة متحركة" },
          { value: "circle", label: "دائرة" },
          { value: "arc", label: "قوس / زاوية" },
          { value: "rect", label: "مستطيل دوّار" },
          { value: "polygon", label: "مضلع / مثلث" },
          { value: "right_angle", label: "زاوية قائمة ٩٠°" },
        ];

        const COLOR_OPTIONS: { value: DiagramColorRole; label: string }[] = [
          { value: "accent", label: "رئيسي (أحمر)" },
          { value: "secondary", label: "ثانوي (أزرق/أخضر)" },
          { value: "ink", label: "داكن/أبيض" },
          { value: "muted", label: "رمادي" },
        ];

        return (
          <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">قوالب الرسم المتحرك الجاهزة</span>
              <div className="flex items-center gap-3 text-xs text-slate-700">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={diag.showGrid !== false}
                    onChange={(e) => setDiag({ showGrid: e.target.checked })}
                    className="accent-[#0F172A] w-3.5 h-3.5"
                  />
                  <span>شبكة</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={diag.showAxes !== false}
                    onChange={(e) => setDiag({ showAxes: e.target.checked })}
                    className="accent-[#0F172A] w-3.5 h-3.5"
                  />
                  <span>محاور X/Y</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ANIMATED_DIAGRAM_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    updateVisual({
                      animatedDiagram: JSON.parse(JSON.stringify(preset.data)),
                    })
                  }
                  className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Coordinate Bounds */}
            <div className="grid grid-cols-4 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-slate-500">أدنى X</label>
                <input
                  type="number"
                  step={0.5}
                  value={diag.xMin ?? -4}
                  onChange={(e) => setDiag({ xMin: Number(e.target.value) })}
                  className="min-h-[34px] px-2 text-xs font-mono-num rounded-lg border border-slate-200"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-slate-500">أعلى X</label>
                <input
                  type="number"
                  step={0.5}
                  value={diag.xMax ?? 4}
                  onChange={(e) => setDiag({ xMax: Number(e.target.value) })}
                  className="min-h-[34px] px-2 text-xs font-mono-num rounded-lg border border-slate-200"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-slate-500">أدنى Y</label>
                <input
                  type="number"
                  step={0.5}
                  value={diag.yMin ?? -2}
                  onChange={(e) => setDiag({ yMin: Number(e.target.value) })}
                  className="min-h-[34px] px-2 text-xs font-mono-num rounded-lg border border-slate-200"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-slate-500">أعلى Y</label>
                <input
                  type="number"
                  step={0.5}
                  value={diag.yMax ?? 8}
                  onChange={(e) => setDiag({ yMax: Number(e.target.value) })}
                  className="min-h-[34px] px-2 text-xs font-mono-num rounded-lg border border-slate-200"
                />
              </div>
            </div>

            {/* Animated Parameter Sliders (a, b, k) */}
            <div className="flex flex-col gap-2 p-2.5 rounded-xl bg-sky-50/70 border border-sky-200/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  المتغيرات الحية المتحركة (Sliders: a, k)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextParams: AnimatedParameterSlider[] = [
                        ...(diag.parameters || []),
                        {
                          name: (diag.parameters || []).some((p) => p.name === "a") ? "k" : "a",
                          label: "تأثير المعامل",
                          from: -2,
                          to: 2,
                          startAt: 0.12,
                          endAt: 0.88,
                        },
                      ];
                      const nextCurves =
                        curves.length > 0 && !/\ba\b/.test(curves[0].expr)
                          ? [
                              { ...curves[0], expr: "a*x^2", label: "y = a·x²" },
                              ...curves.slice(1),
                            ]
                          : curves;
                      setDiag({ parameters: nextParams.slice(0, 2), functions: nextCurves });
                    }}
                    disabled={(diag.parameters || []).length >= 2}
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#0284C7] text-white text-[11px] font-semibold hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap"
                  >
                    + إضافة متغير حي (a أو k)
                  </button>
                </div>
              </div>
              {(diag.parameters || []).length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  {(diag.parameters || []).map((param, pIdx) => (
                    <div
                      key={pIdx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-lg border border-sky-100 text-xs"
                    >
                      <input
                        type="text"
                        dir="ltr"
                        value={param.name}
                        onChange={(e) => {
                          const next = [...(diag.parameters || [])];
                          next[pIdx] = { ...next[pIdx], name: e.target.value.slice(0, 3) || "a" };
                          setDiag({ parameters: next });
                        }}
                        placeholder="a"
                        className="sm:col-span-2 min-h-[32px] px-2 rounded border border-slate-200 font-mono-num text-center"
                      />
                      <input
                        type="text"
                        value={param.label || ""}
                        onChange={(e) => {
                          const next = [...(diag.parameters || [])];
                          next[pIdx] = { ...next[pIdx], label: e.target.value };
                          setDiag({ parameters: next });
                        }}
                        placeholder="تسمية (تقعّر القطع)"
                        className="sm:col-span-4 min-h-[32px] px-2 rounded border border-slate-200"
                      />
                      <label className="sm:col-span-2 flex items-center gap-1 font-mono-num" dir="ltr">
                        <span className="text-[10px] text-slate-400">من</span>
                        <input
                          type="number"
                          step={0.5}
                          value={param.from}
                          onChange={(e) => {
                            const next = [...(diag.parameters || [])];
                            next[pIdx] = { ...next[pIdx], from: Number(e.target.value) };
                            setDiag({ parameters: next });
                          }}
                          className="w-full min-h-[32px] px-1.5 rounded border border-slate-200"
                        />
                      </label>
                      <label className="sm:col-span-2 flex items-center gap-1 font-mono-num" dir="ltr">
                        <span className="text-[10px] text-slate-400">إلى</span>
                        <input
                          type="number"
                          step={0.5}
                          value={param.to}
                          onChange={(e) => {
                            const next = [...(diag.parameters || [])];
                            next[pIdx] = { ...next[pIdx], to: Number(e.target.value) };
                            setDiag({ parameters: next });
                          }}
                          className="w-full min-h-[32px] px-1.5 rounded border border-slate-200"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setDiag({
                            parameters: (diag.parameters || []).filter((_, i) => i !== pIdx),
                          })
                        }
                        title="حذف المتغير"
                        className="sm:col-span-2 min-h-[32px] flex items-center justify-center text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <span className="text-[10px] text-sky-900">
                    استخدم اسم المتغير (مثل <code dir="ltr">a*x^2 + k</code>) داخل معادلة المنحنى بالأسفل ليتحرك مباشرة.
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-slate-500">
                  أضف متغيراً مثل a أو k لرؤية المنحنى يتغير حياً أثناء الشرح (مثل استوديو GeoGebra / Desmos).
                </span>
              )}
            </div>

            {/* Function Curves */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  المنحنيات والدوال ({curves.length}/4)
                </span>
                <button
                  type="button"
                  disabled={curves.length >= 4}
                  onClick={() =>
                    setDiag({
                      functions: [
                        ...curves,
                        {
                          expr: "x^2",
                          label: "y = x²",
                          color: curves.length === 0 ? "accent" : "secondary",
                          drawStart: 0.05,
                          drawEnd: 0.5,
                          trackDot: true,
                          trackFromX: (diag.xMin ?? -4) + 1,
                          trackToX: (diag.xMax ?? 4) - 1,
                          trackStart: 0.4,
                          trackEnd: 0.92,
                        },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-[#0284C7] hover:underline disabled:opacity-40"
                >
                  + إضافة منحنى دالة
                </button>
              </div>

              {curves.map((fn, fIdx) => (
                <div
                  key={fIdx}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col gap-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      dir="ltr"
                      value={fn.expr}
                      onChange={(e) => {
                        const next = [...curves];
                        next[fIdx] = { ...next[fIdx], expr: e.target.value };
                        setDiag({ functions: next });
                      }}
                      placeholder="مثل: x^2 أو sin(x) أو 2*x+1"
                      className="sm:col-span-5 min-h-[34px] px-2.5 text-xs font-mono-num rounded-lg border border-slate-200 bg-white"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={fn.label || ""}
                      onChange={(e) => {
                        const next = [...curves];
                        next[fIdx] = { ...next[fIdx], label: e.target.value };
                        setDiag({ functions: next });
                      }}
                      placeholder="تسمية (y=x²)"
                      className="sm:col-span-3 min-h-[34px] px-2.5 text-xs font-mono-num rounded-lg border border-slate-200 bg-white"
                    />
                    <select
                      value={fn.color || "accent"}
                      onChange={(e) => {
                        const next = [...curves];
                        next[fIdx] = { ...next[fIdx], color: e.target.value as DiagramColorRole };
                        setDiag({ functions: next });
                      }}
                      className="sm:col-span-3 min-h-[34px] px-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      {COLOR_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setDiag({ functions: curves.filter((_, i) => i !== fIdx) })}
                      title="حذف المنحنى"
                      className="sm:col-span-1 min-h-[32px] min-w-[32px] flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg justify-self-end"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(fn.trackDot)}
                        onChange={(e) => {
                          const next = [...curves];
                          next[fIdx] = {
                            ...next[fIdx],
                            trackDot: e.target.checked,
                            tangentDot: e.target.checked ? next[fIdx].tangentDot : false,
                          };
                          setDiag({ functions: next });
                        }}
                        className="accent-[#DC2626] w-3.5 h-3.5"
                      />
                      <span>نقطة متحركة تتبع المنحنى</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(fn.tangentDot)}
                        onChange={(e) => {
                          const next = [...curves];
                          next[fIdx] = {
                            ...next[fIdx],
                            tangentDot: e.target.checked,
                            trackDot: e.target.checked ? true : next[fIdx].trackDot,
                          };
                          setDiag({ functions: next });
                        }}
                        className="accent-[#0F172A] w-3.5 h-3.5"
                      />
                      <span>رسم المماس وحساب الميل</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(fn.fillUnderCurve)}
                        onChange={(e) => {
                          const next = [...curves];
                          next[fIdx] = {
                            ...next[fIdx],
                            fillUnderCurve: e.target.checked,
                            areaFromX: next[fIdx].areaFromX ?? 0,
                            areaToX: next[fIdx].areaToX ?? 2.5,
                          };
                          setDiag({ functions: next });
                        }}
                        className="accent-[#0284C7] w-3.5 h-3.5"
                      />
                      <span>تظليل المساحة (تكامل)</span>
                    </label>
                    {fn.trackDot && (
                      <div className="flex items-center gap-1.5 font-mono-num" dir="ltr">
                        <span>X:</span>
                        <input
                          type="number"
                          step={0.5}
                          value={fn.trackFromX ?? -2}
                          onChange={(e) => {
                            const next = [...curves];
                            next[fIdx] = { ...next[fIdx], trackFromX: Number(e.target.value) };
                            setDiag({ functions: next });
                          }}
                          className="w-16 px-1.5 py-0.5 text-xs rounded border border-slate-200 bg-white"
                        />
                        <span>→</span>
                        <input
                          type="number"
                          step={0.5}
                          value={fn.trackToX ?? 2}
                          onChange={(e) => {
                            const next = [...curves];
                            next[fIdx] = { ...next[fIdx], trackToX: Number(e.target.value) };
                            setDiag({ functions: next });
                          }}
                          className="w-16 px-1.5 py-0.5 text-xs rounded border border-slate-200 bg-white"
                        />
                      </div>
                    )}
                    {fn.fillUnderCurve && (
                      <div className="flex flex-wrap items-center gap-1.5 font-mono-num" dir="ltr">
                        <span>∫:</span>
                        <input
                          type="number"
                          step={0.5}
                          value={fn.areaFromX ?? 0}
                          onChange={(e) => {
                            const next = [...curves];
                            next[fIdx] = { ...next[fIdx], areaFromX: Number(e.target.value) };
                            setDiag({ functions: next });
                          }}
                          className="w-16 px-1.5 py-0.5 text-xs rounded border border-slate-200 bg-white"
                        />
                        <span>→</span>
                        <input
                          type="number"
                          step={0.5}
                          value={fn.areaToX ?? 2.5}
                          onChange={(e) => {
                            const next = [...curves];
                            next[fIdx] = { ...next[fIdx], areaToX: Number(e.target.value) };
                            setDiag({ functions: next });
                          }}
                          className="w-16 px-1.5 py-0.5 text-xs rounded border border-slate-200 bg-white"
                        />
                        <input
                          type="text"
                          value={fn.areaToExpr ?? ""}
                          onChange={(e) => {
                            const next = [...curves];
                            next[fIdx] = { ...next[fIdx], areaToExpr: e.target.value };
                            setDiag({ functions: next });
                          }}
                          placeholder="منحنى سفلي: مثل x^2"
                          className="w-32 px-1.5 py-0.5 text-xs rounded border border-slate-200 bg-white"
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Geometric Animated Elements */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  الأشكال والعناصر الهندسية المتحركة ({elements.length}/10)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["arrow", "circle", "arc", "polygon", "right_angle"] as AnimatedShapeKind[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      disabled={elements.length >= 10}
                      onClick={() =>
                        setDiag({ elements: [...elements, createDefaultAnimatedElement(k)] })
                      }
                      className="min-h-[28px] px-2 rounded-lg bg-sky-50 text-[#0284C7] hover:bg-sky-100 text-[11px] font-semibold disabled:opacity-40"
                    >
                      + {SHAPE_KIND_LABELS.find((x) => x.value === k)?.label.split(" ")[0]}
                    </button>
                  ))}
                </div>
              </div>

              {elements.map((el, eIdx) => (
                <div
                  key={eIdx}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col gap-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <select
                      value={el.kind}
                      onChange={(e) => {
                        const nextKind = e.target.value as AnimatedShapeKind;
                        const fresh = createDefaultAnimatedElement(nextKind);
                        const next = [...elements];
                        next[eIdx] = { ...fresh, label: el.label, color: el.color };
                        setDiag({ elements: next });
                      }}
                      className="sm:col-span-4 min-h-[34px] px-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      {SHAPE_KIND_LABELS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={el.color || "accent"}
                      onChange={(e) => {
                        const next = [...elements];
                        next[eIdx] = { ...next[eIdx], color: e.target.value as DiagramColorRole };
                        setDiag({ elements: next });
                      }}
                      className="sm:col-span-4 min-h-[34px] px-2 text-xs rounded-lg border border-slate-200 bg-white"
                    >
                      {COLOR_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      dir="ltr"
                      value={el.label || ""}
                      onChange={(e) => {
                        const next = [...elements];
                        next[eIdx] = { ...next[eIdx], label: e.target.value };
                        setDiag({ elements: next });
                      }}
                      placeholder="تسمية (θ / r)"
                      className="sm:col-span-3 min-h-[34px] px-2 text-xs font-mono-num rounded-lg border border-slate-200 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setDiag({ elements: elements.filter((_, i) => i !== eIdx) })}
                      title="حذف الشكل"
                      className="sm:col-span-1 min-h-[32px] min-w-[32px] flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg justify-self-end"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-[11px]" dir="ltr">
                    <label className="flex flex-col gap-0.5 text-slate-500">
                      <span>X₀</span>
                      <input
                        type="number"
                        step={0.25}
                        value={el.x}
                        onChange={(e) => {
                          const next = [...elements];
                          next[eIdx] = { ...next[eIdx], x: Number(e.target.value) };
                          setDiag({ elements: next });
                        }}
                        className="px-1.5 py-1 rounded border border-slate-200 bg-white font-mono-num text-slate-800"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-slate-500">
                      <span>Y₀</span>
                      <input
                        type="number"
                        step={0.25}
                        value={el.y}
                        onChange={(e) => {
                          const next = [...elements];
                          next[eIdx] = { ...next[eIdx], y: Number(e.target.value) };
                          setDiag({ elements: next });
                        }}
                        className="px-1.5 py-1 rounded border border-slate-200 bg-white font-mono-num text-slate-800"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-slate-500">
                      <span>{el.kind === "line" || el.kind === "arrow" ? "إلى X₂" : "حركة X→"}</span>
                      <input
                        type="number"
                        step={0.25}
                        value={
                          el.kind === "line" || el.kind === "arrow"
                            ? el.toX2 ?? el.x2 ?? el.x
                            : el.toX ?? el.x
                        }
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          const next = [...elements];
                          if (el.kind === "line" || el.kind === "arrow") {
                            next[eIdx] = { ...next[eIdx], toX2: v };
                          } else {
                            next[eIdx] = { ...next[eIdx], toX: v };
                          }
                          setDiag({ elements: next });
                        }}
                        className="px-1.5 py-1 rounded border border-slate-200 bg-white font-mono-num text-slate-800"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-slate-500">
                      <span>{el.kind === "line" || el.kind === "arrow" ? "إلى Y₂" : "حركة Y→"}</span>
                      <input
                        type="number"
                        step={0.25}
                        value={
                          el.kind === "line" || el.kind === "arrow"
                            ? el.toY2 ?? el.y2 ?? el.y
                            : el.toY ?? el.y
                        }
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          const next = [...elements];
                          if (el.kind === "line" || el.kind === "arrow") {
                            next[eIdx] = { ...next[eIdx], toY2: v };
                          } else {
                            next[eIdx] = { ...next[eIdx], toY: v };
                          }
                          setDiag({ elements: next });
                        }}
                        className="px-1.5 py-1 rounded border border-slate-200 bg-white font-mono-num text-slate-800"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                    {(el.kind === "arc" || el.kind === "rect" || el.kind === "polygon" || el.kind === "right_angle") && (
                      <label className="flex items-center gap-1" dir="ltr">
                        <span>{el.kind === "arc" || el.kind === "right_angle" ? "زاوية→°" : "دوران→°"}</span>
                        <input
                          type="number"
                          step={15}
                          value={
                            el.kind === "arc"
                              ? el.toEndAngleDeg ?? el.endAngleDeg ?? 90
                              : el.toRotationDeg ?? el.rotationDeg ?? 0
                          }
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            const next = [...elements];
                            if (el.kind === "arc") {
                              next[eIdx] = { ...next[eIdx], toEndAngleDeg: v };
                            } else {
                              next[eIdx] = { ...next[eIdx], toRotationDeg: v };
                            }
                            setDiag({ elements: next });
                          }}
                          className="w-16 px-1.5 py-0.5 rounded border border-slate-200 bg-white font-mono-num"
                        />
                      </label>
                    )}
                    {el.kind === "point" && (
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(el.openDot)}
                          onChange={(e) => {
                            const next = [...elements];
                            next[eIdx] = { ...next[eIdx], openDot: e.target.checked };
                            setDiag({ elements: next });
                          }}
                          className="accent-[#0F172A] w-3.5 h-3.5"
                        />
                        <span>نقطة مفرّغة ○</span>
                      </label>
                    )}
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(el.drawProgress)}
                        onChange={(e) => {
                          const next = [...elements];
                          next[eIdx] = { ...next[eIdx], drawProgress: e.target.checked };
                          setDiag({ elements: next });
                        }}
                        className="accent-[#0F172A] w-3.5 h-3.5"
                      />
                      <span>رسم تدريجي</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(el.fill)}
                        onChange={(e) => {
                          const next = [...elements];
                          next[eIdx] = { ...next[eIdx], fill: e.target.checked };
                          setDiag({ elements: next });
                        }}
                        className="accent-[#0F172A] w-3.5 h-3.5"
                      />
                      <span>تعبئة</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(el.loopOscillate)}
                        onChange={(e) => {
                          const next = [...elements];
                          next[eIdx] = { ...next[eIdx], loopOscillate: e.target.checked };
                          setDiag({ elements: next });
                        }}
                        className="accent-[#0F172A] w-3.5 h-3.5"
                      />
                      <span>ذهاب وعودة</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {slide.layout === "geometry_angles" && (() => {
        const ga = slide.visualData?.geometryAngles || {
          mode: "triangle_angles" as const,
          angleA: "65°",
          angleB: "45°",
          angleC: "70°",
          labelA: "أ",
          labelB: "ب",
          labelC: "ج",
          highlightIndex: 2,
          ruleNote: "مجموع زوايا المثلث = 180°",
        };
        const setGa = (patch: Partial<NonNullable<SlideVisualData["geometryAngles"]>>) =>
          updateVisual({ geometryAngles: { ...ga, ...patch } });
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">إعدادات الشكل الهندسي والزوايا</span>
              <select
                value={ga.mode}
                onChange={(e) => {
                  const mode = e.target.value as NonNullable<SlideVisualData["geometryAngles"]>["mode"];
                  if (mode === "parallel_transversal") {
                    setGa({
                      mode,
                      angleA: ga.angleA || "115°",
                      angleB: ga.angleB || "65°",
                      angleC: ga.angleC || "115°",
                      ruleNote: ga.ruleNote || "الزوايا المتناظرة والمتبادلة متساوية",
                    });
                  } else if (mode === "circle_metrics") {
                    setGa({
                      mode,
                      angleA: ga.angleA || "5 سم",
                      angleB: ga.angleB || "10π",
                      angleC: ga.angleC || "25π",
                      radiusLabel: ga.radiusLabel || "r = 5",
                      ruleNote: ga.ruleNote || "المحيط = 2πr والمساحة = πr²",
                    });
                  } else {
                    setGa({
                      mode,
                      angleA: ga.angleA || "65°",
                      angleB: ga.angleB || "45°",
                      angleC: ga.angleC || "70°",
                      ruleNote: ga.ruleNote || "مجموع زوايا المثلث = 180°",
                    });
                  }
                }}
                className="min-h-[36px] px-2.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
              >
                <option value="triangle_angles">مثلث ومجموع الزوايا (180°)</option>
                <option value="parallel_transversal">مستقيمان متوازيان وقاطع</option>
                <option value="circle_metrics">قياسات الدائرة (نصف القطر والمحيط والمساحة)</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">
                  {ga.mode === "circle_metrics" ? "نصف القطر" : "الزاوية الأولى"}
                </span>
                <input
                  type="text"
                  value={ga.angleA || ""}
                  onChange={(e) => setGa({ angleA: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">
                  {ga.mode === "circle_metrics" ? "المحيط (C)" : "الزاوية الثانية"}
                </span>
                <input
                  type="text"
                  value={ga.angleB || ""}
                  onChange={(e) => setGa({ angleB: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">
                  {ga.mode === "circle_metrics" ? "المساحة (A)" : "الزاوية الثالثة / المجهولة"}
                </span>
                <input
                  type="text"
                  value={ga.angleC || ""}
                  onChange={(e) => setGa({ angleC: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>

            {ga.mode === "triangle_angles" && (
              <div className="grid grid-cols-4 gap-2 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600">رأس 1</span>
                  <input
                    type="text"
                    value={ga.labelA || ""}
                    onChange={(e) => setGa({ labelA: e.target.value })}
                    className="min-h-[36px] px-2 rounded-lg border border-slate-200 bg-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600">رأس 2</span>
                  <input
                    type="text"
                    value={ga.labelB || ""}
                    onChange={(e) => setGa({ labelB: e.target.value })}
                    className="min-h-[36px] px-2 rounded-lg border border-slate-200 bg-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600">رأس 3</span>
                  <input
                    type="text"
                    value={ga.labelC || ""}
                    onChange={(e) => setGa({ labelC: e.target.value })}
                    className="min-h-[36px] px-2 rounded-lg border border-slate-200 bg-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600">تركيز</span>
                  <select
                    value={ga.highlightIndex ?? 2}
                    onChange={(e) => setGa({ highlightIndex: Number(e.target.value) })}
                    className="min-h-[36px] px-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value={0}>الأولى</option>
                    <option value={1}>الثانية</option>
                    <option value={2}>الثالثة</option>
                  </select>
                </label>
              </div>
            )}

            {ga.mode === "circle_metrics" && (
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold text-slate-600">تسمية نصف القطر على الرسم</span>
                <input
                  type="text"
                  value={ga.radiusLabel || ""}
                  onChange={(e) => setGa({ radiusLabel: e.target.value })}
                  placeholder="مثال: r = 5"
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            )}

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-600">ملاحظة القاعدة أسفل الشكل</span>
              <input
                type="text"
                value={ga.ruleNote || ""}
                onChange={(e) => setGa({ ruleNote: e.target.value })}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white"
              />
            </label>
          </div>
        );
      })()}

      {slide.layout === "venn_sets" && (() => {
        const venn = slide.visualData?.vennSets || {
          labelA: "المجموعة A",
          labelB: "المجموعة B",
          onlyA: "12",
          intersection: "5",
          onlyB: "8",
          outside: "3",
          universalLabel: "المجموعة الشاملة",
          highlightZone: "intersection" as const,
        };
        const setVenn = (patch: Partial<NonNullable<SlideVisualData["vennSets"]>>) =>
          updateVisual({ vennSets: { ...venn, ...patch } });
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <span className="text-xs font-bold text-slate-800">بيانات أشكال فن والمجموعات (Venn)</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">اسم المجموعة A</span>
                <input
                  type="text"
                  value={venn.labelA}
                  onChange={(e) => setVenn({ labelA: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">اسم المجموعة B</span>
                <input
                  type="text"
                  value={venn.labelB}
                  onChange={(e) => setVenn({ labelB: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">المجموعة الشاملة</span>
                <input
                  type="text"
                  value={venn.universalLabel || ""}
                  onChange={(e) => setVenn({ universalLabel: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">A فقط</span>
                <input
                  type="text"
                  value={venn.onlyA}
                  onChange={(e) => setVenn({ onlyA: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">التقاطع (A ∩ B)</span>
                <input
                  type="text"
                  value={venn.intersection}
                  onChange={(e) => setVenn({ intersection: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">B فقط</span>
                <input
                  type="text"
                  value={venn.onlyB}
                  onChange={(e) => setVenn({ onlyB: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">خارج الدائرتين</span>
                <input
                  type="text"
                  value={venn.outside || ""}
                  onChange={(e) => setVenn({ outside: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-600">المنطقة المظللة بالتركيز</span>
              <select
                value={venn.highlightZone || "intersection"}
                onChange={(e) =>
                  setVenn({
                    highlightZone: e.target.value as NonNullable<SlideVisualData["vennSets"]>["highlightZone"],
                  })
                }
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-semibold"
              >
                <option value="intersection">التقاطع المشترك (A ∩ B)</option>
                <option value="union">الاتحاد الكامل (A ∪ B)</option>
                <option value="onlyA">المجموعة A فقط (A − B)</option>
                <option value="onlyB">المجموعة B فقط (B − A)</option>
                <option value="all">إظهار جميع المناطق متساوية</option>
              </select>
            </label>
          </div>
        );
      })()}

      {slide.layout === "sequence_pattern" && (() => {
        const seq = slide.visualData?.sequencePattern || {
          terms: ["3", "7", "13", "21", "31", "?"],
          stepRules: ["+4", "+6", "+8", "+10", "+12"],
          revealedLast: "43",
          ruleSummary: "الفرق يزيد +2 في كل خطوة",
        };
        const setSeq = (patch: Partial<NonNullable<SlideVisualData["sequencePattern"]>>) =>
          updateVisual({ sequencePattern: { ...seq, ...patch } });
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <span className="text-xs font-bold text-slate-800">بيانات المتتالية والنمط العددي</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">حدود المتتالية (افصل بفاصلة ، أو ,)</span>
                <input
                  type="text"
                  value={seq.terms.join(", ")}
                  onChange={(e) => {
                    const list = e.target.value
                      .split(/[،,]/)
                      .map((v) => v.trim())
                      .filter(Boolean);
                    setSeq({ terms: list.length > 0 ? list : ["1", "2", "?"] });
                  }}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">قواعد القفزات (افصل بفاصلة)</span>
                <input
                  type="text"
                  value={(seq.stepRules || []).join(", ")}
                  onChange={(e) => {
                    const rules = e.target.value
                      .split(/[،,]/)
                      .map((v) => v.trim())
                      .filter(Boolean);
                    setSeq({ stepRules: rules });
                  }}
                  placeholder="+4, +6, +8, +10"
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">النتيجة المكشوفة مكان «?»</span>
                <input
                  type="text"
                  value={seq.revealedLast || ""}
                  onChange={(e) => setSeq({ revealedLast: e.target.value })}
                  placeholder="مثال: 43"
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">ملخص القاعدة المكتشفة</span>
                <input
                  type="text"
                  value={seq.ruleSummary || ""}
                  onChange={(e) => setSeq({ ruleSummary: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
            </div>
          </div>
        );
      })()}

      {slide.layout === "term_breakdown" && (() => {
        const tb = slide.visualData?.termBreakdown || {
          leftTerm: "9x^2",
          operator: "−",
          rightTerm: "25",
          leftRootLabel: "3x × 3x",
          rightRootLabel: "5 × 5",
          leftSubNote: "√(9x²) = 3x",
          rightSubNote: "√25 = 5",
          factoredExpr: "(3x - 5)(3x + 5)",
          finalValue: "",
          mnemonicNote: "فرق مربعين: (الجذر الأول − الثاني)(الجذر الأول + الثاني)",
        };
        const setTb = (patch: Partial<NonNullable<SlideVisualData["termBreakdown"]>>) => {
          const nextTb = { ...tb, ...patch };
          onUpdateSlide(activeSlideIndex, {
            mainExpression: `${nextTb.leftTerm} ${nextTb.operator} ${nextTb.rightTerm}`,
            secondaryExpression: nextTb.finalValue || nextTb.factoredExpr,
            visualData: { ...(slide.visualData || {}), termBreakdown: nextTb },
          });
        };
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <span className="text-xs font-bold text-slate-800">بيانات تفكيك الحدود والفرق بين مربعين</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">الحد الأول (الأيسر)</span>
                <input
                  type="text"
                  value={tb.leftTerm}
                  onChange={(e) => setTb({ leftTerm: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">الإشارة الوسطى (داخل الدائرة)</span>
                <input
                  type="text"
                  value={tb.operator}
                  onChange={(e) => setTb({ operator: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num text-center"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">الحد الثاني (الأيمن)</span>
                <input
                  type="text"
                  value={tb.rightTerm}
                  onChange={(e) => setTb({ rightTerm: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">تفكيك الجذر الأول</span>
                <input
                  type="text"
                  value={tb.leftRootLabel}
                  onChange={(e) => setTb({ leftRootLabel: e.target.value })}
                  placeholder="مثال: 3x × 3x"
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">تفكيك الجذر الثاني</span>
                <input
                  type="text"
                  value={tb.rightRootLabel}
                  onChange={(e) => setTb({ rightRootLabel: e.target.value })}
                  placeholder="مثال: 5 × 5"
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">توضيح الجذر الأول (اختياري)</span>
                <input
                  type="text"
                  value={tb.leftSubNote || ""}
                  onChange={(e) => setTb({ leftSubNote: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">توضيح الجذر الثاني (اختياري)</span>
                <input
                  type="text"
                  value={tb.rightSubNote || ""}
                  onChange={(e) => setTb({ rightSubNote: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">القوسان / صيغة التحليل</span>
                <input
                  type="text"
                  value={tb.factoredExpr}
                  onChange={(e) => setTb({ factoredExpr: e.target.value })}
                  placeholder="مثال: (3x - 5)(3x + 5)"
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">الناتج الذهني النهائي (اختياري)</span>
                <input
                  type="text"
                  value={tb.finalValue || ""}
                  onChange={(e) => setTb({ finalValue: e.target.value })}
                  placeholder="مثال: 4 × 200 = 800"
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-600">ملخص القاعدة السفلية (اختياري)</span>
              <input
                type="text"
                value={tb.mnemonicNote || ""}
                onChange={(e) => setTb({ mnemonicNote: e.target.value })}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white"
              />
            </label>
          </div>
        );
      })()}

      {slide.layout === "quadratic_cross" && (() => {
        const qc = slide.visualData?.quadraticCross || {
          mode: "scissors" as QuadraticCrossMode,
          expression: "2x^2 + 7x + 3",
          topLeft: "2x",
          bottomLeft: "x",
          topRight: "+1",
          bottomRight: "+3",
          middleCheck: "6x + x = 7x ✓",
          factoredExpr: "(2x + 1)(x + 3)",
          mnemonicSteps: ["علّق", "اضرب", "حلّل", "اقسم"],
        };
        const setQc = (patch: Partial<NonNullable<SlideVisualData["quadraticCross"]>>) => {
          const nextQc = { ...qc, ...patch };
          onUpdateSlide(activeSlideIndex, {
            mainExpression: nextQc.expression,
            secondaryExpression: nextQc.factoredExpr,
            visualData: { ...(slide.visualData || {}), quadraticCross: nextQc },
          });
        };
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">بيانات تحليل العبارة التربيعية</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setQc({ mode: "scissors" })}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                    (qc.mode || "scissors") === "scissors"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  طريقة المقص (X)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setQc({
                      mode: "slide_divide",
                      mnemonicSteps:
                        qc.mnemonicSteps && qc.mnemonicSteps.length > 0
                          ? qc.mnemonicSteps
                          : ["علّق", "اضرب", "حلّل", "اقسم"],
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                    qc.mode === "slide_divide"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  بدون مقص (علّق·اضرب·حلّل·اقسم)
                </button>
              </div>
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-600">العبارة التربيعية الأصلية</span>
              <input
                type="text"
                value={qc.expression}
                onChange={(e) => setQc({ expression: e.target.value })}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
              />
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">
                  {qc.mode === "slide_divide" ? "الخطوة 1 (اضرب a×c)" : "أعلى اليسار"}
                </span>
                <input
                  type="text"
                  value={qc.topLeft}
                  onChange={(e) => setQc({ topLeft: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">
                  {qc.mode === "slide_divide" ? "الخطوة 2 (حلّل قوسين)" : "أعلى اليمين"}
                </span>
                <input
                  type="text"
                  value={qc.topRight}
                  onChange={(e) => setQc({ topRight: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">
                  {qc.mode === "slide_divide" ? "الخطوة 3 (اقسم على a)" : "أسفل اليسار"}
                </span>
                <input
                  type="text"
                  value={qc.bottomLeft}
                  onChange={(e) => setQc({ bottomLeft: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">
                  {qc.mode === "slide_divide" ? "الخطوة 4 (ارفع المقام)" : "أسفل اليمين"}
                </span>
                <input
                  type="text"
                  value={qc.bottomRight}
                  onChange={(e) => setQc({ bottomRight: e.target.value })}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">التحقق من الحد الأوسط</span>
                <input
                  type="text"
                  value={qc.middleCheck || ""}
                  onChange={(e) => setQc({ middleCheck: e.target.value })}
                  placeholder="مثال: 6x + x = 7x ✓"
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">القوسان النهائيان (الناتج)</span>
                <input
                  type="text"
                  value={qc.factoredExpr}
                  onChange={(e) => setQc({ factoredExpr: e.target.value })}
                  placeholder="مثال: (2x + 1)(x + 3)"
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>

            {qc.mode === "slide_divide" && (
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold text-slate-600">كلمات التذكير الأربع (افصل بفاصلة)</span>
                <input
                  type="text"
                  value={(qc.mnemonicSteps || ["علّق", "اضرب", "حلّل", "اقسم"]).join(", ")}
                  onChange={(e) =>
                    setQc({
                      mnemonicSteps: e.target.value
                        .split(/[،,]/)
                        .map((v) => v.trim())
                        .filter(Boolean)
                        .slice(0, 4),
                    })
                  }
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
            )}
          </div>
        );
      })()}

      {slide.layout === "visual_3d_solid" && (() => {
        const s3d = resolveVisual3DSolidData(slide);
        const setS3d = (patch: Partial<NonNullable<SlideVisualData["visual3dSolid"]>>) =>
          updateVisual({ visual3dSolid: { ...s3d, ...patch } });
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">إعدادات المجسم ثلاثي الأبعاد (3D)</span>
              <select
                value={s3d.solid}
                onChange={(e) => setS3d({ solid: e.target.value as Visual3DSolidKind })}
                className="min-h-[36px] px-2.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
              >
                <option value="cone">مخروط (Cone)</option>
                <option value="cylinder">أسطوانة (Cylinder)</option>
                <option value="sphere">كرة (Sphere)</option>
                <option value="cube_prism">مكعب / متوازي مستطيلات</option>
                <option value="pyramid">هرم رباعي (Pyramid)</option>
                <option value="vectors_3d">متجهات في الفضاء (x,y,z)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600 font-mono-num">
                  نصف القطر/الضلع: {s3d.radius ?? 3}
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={s3d.radius ?? 3}
                  onChange={(e) => setS3d({ radius: Number(e.target.value) })}
                  className="accent-[#0F172A]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600 font-mono-num">
                  الارتفاع (h): {s3d.height ?? 6}
                </span>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={0.5}
                  value={s3d.height ?? 6}
                  onChange={(e) => setS3d({ height: Number(e.target.value) })}
                  className="accent-[#0F172A]"
                />
              </label>
              <label className="flex items-center gap-2 min-h-[38px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={s3d.showCrossSection !== false}
                  onChange={(e) => setS3d({ showCrossSection: e.target.checked })}
                  className="accent-[#0F172A] w-4 h-4"
                />
                <span className="font-semibold text-slate-700">مقطع عرضي متحرك</span>
              </label>
              <label className="flex items-center gap-2 min-h-[38px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={s3d.showDimensions !== false}
                  onChange={(e) => setS3d({ showDimensions: e.target.checked })}
                  className="accent-[#0F172A] w-4 h-4"
                />
                <span className="font-semibold text-slate-700">إظهار الأبعاد</span>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">القانون العلوي</span>
                <input
                  type="text"
                  dir="ltr"
                  value={s3d.formulaTop || ""}
                  onChange={(e) => setS3d({ formulaTop: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">التعويض / الناتج</span>
                <input
                  type="text"
                  dir="ltr"
                  value={s3d.formulaBottom || ""}
                  onChange={(e) => setS3d({ formulaBottom: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">ملاحظة أسفل المجسم</span>
                <input
                  type="text"
                  value={s3d.note || ""}
                  onChange={(e) => setS3d({ note: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
            </div>
          </div>
        );
      })()}

      {slide.layout === "visual_proof" && (() => {
        const vp = resolveVisualProofData(slide);
        const setVp = (patch: Partial<NonNullable<SlideVisualData["visualProof"]>>) =>
          updateVisual({ visualProof: { ...vp, ...patch } });
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">إعدادات الإثبات البصري (Proof Without Words)</span>
              <select
                value={vp.mode}
                onChange={(e) => setVp({ mode: e.target.value as VisualProofMode })}
                className="min-h-[36px] px-2.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
              >
                <option value="triangle_angles_180">مجموع زوايا المثلث = 180° (المستقيم الموازي)</option>
                <option value="pythagoras_squares">مربعات فيثاغورس (a² + b² = c²)</option>
                <option value="circle_to_rect">تحويل شرائح الدائرة إلى مستطيل (πr²)</option>
                <option value="algebra_square">مربع مجموع حدين (a + b)²</option>
                <option value="triangle_area">مساحة المثلث = نصف المستطيل</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">القيمة a</span>
                <input
                  type="text"
                  dir="ltr"
                  value={vp.aVal || "a"}
                  onChange={(e) => setVp({ aVal: e.target.value })}
                  className="min-h-[36px] px-2 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">القيمة b</span>
                <input
                  type="text"
                  dir="ltr"
                  value={vp.bVal || "b"}
                  onChange={(e) => setVp({ bVal: e.target.value })}
                  className="min-h-[36px] px-2 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">القيمة c / r</span>
                <input
                  type="text"
                  dir="ltr"
                  value={vp.cVal || "c"}
                  onChange={(e) => setVp({ cVal: e.target.value })}
                  className="min-h-[36px] px-2 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">المعادلة المستنتجة</span>
                <input
                  type="text"
                  dir="ltr"
                  value={vp.formulaMain || ""}
                  onChange={(e) => setVp({ formulaMain: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">توضيح الإثبات</span>
                <input
                  type="text"
                  value={vp.note || ""}
                  onChange={(e) => setVp({ note: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
            </div>
          </div>
        );
      })()}

      {slide.layout === "stats_chart" && (() => {
        const sc = resolveStatsChartData(slide);
        const setSc = (patch: Partial<NonNullable<SlideVisualData["statsChart"]>>) =>
          updateVisual({ statsChart: { ...sc, ...patch } });
        const items = sc.items || [];
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">الإحصاء والاحتمالات والمصفوفات</span>
              <select
                value={sc.mode}
                onChange={(e) => setSc({ mode: e.target.value as StatsChartMode })}
                className="min-h-[36px] px-2.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
              >
                <option value="bar_chart">أعمدة بيانية + خط المتوسط</option>
                <option value="pie_chart">قطاعات دائرية ونسب مئوية</option>
                <option value="probability_tree">شجرة احتمالات متفرعة</option>
                <option value="matrix_ops">المصفوفات والمحددات (2×2)</option>
              </select>
            </div>
            {(sc.mode === "bar_chart" || sc.mode === "pie_chart") && (
              <div className="flex flex-col gap-2 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {items.map((item, i) => (
                    <div key={i} className="flex items-center gap-1.5 bg-white p-1.5 rounded-lg border border-slate-200">
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) => {
                          const next = [...items];
                          next[i] = { ...next[i], label: e.target.value };
                          setSc({ items: next });
                        }}
                        className="flex-1 min-w-0 min-h-[32px] px-2 rounded border border-slate-200"
                      />
                      <input
                        type="number"
                        value={item.value}
                        onChange={(e) => {
                          const next = [...items];
                          next[i] = { ...next[i], value: Number(e.target.value) };
                          setSc({ items: next });
                        }}
                        className="w-16 min-h-[32px] px-1.5 rounded border border-slate-200 font-mono-num text-center"
                      />
                      <button
                        type="button"
                        onClick={() => setSc({ items: items.filter((_, k) => k !== i) })}
                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSc({ items: [...items, { label: `عنصر ${items.length + 1}`, value: 25 }] })}
                    className="text-xs font-semibold text-[#0284C7] hover:underline"
                  >
                    + إضافة قيمة
                  </button>
                  {sc.mode === "bar_chart" && (
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(sc.showMeanLine)}
                        onChange={(e) => setSc({ showMeanLine: e.target.checked })}
                        className="accent-[#0F172A] w-3.5 h-3.5"
                      />
                      <span>إظهار خط المتوسط الحسابي</span>
                    </label>
                  )}
                </div>
              </div>
            )}
            {sc.mode === "matrix_ops" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="grid grid-cols-2 gap-1.5" dir="ltr">
                  {[0, 1].flatMap((r) =>
                    [0, 1].map((c) => (
                      <input
                        key={`${r}-${c}`}
                        type="text"
                        value={(sc.matrixA?.[r]?.[c]) ?? ""}
                        onChange={(e) => {
                          const m = [
                            [...(sc.matrixA?.[0] || ["2", "3"])],
                            [...(sc.matrixA?.[1] || ["1", "4"])],
                          ];
                          m[r][c] = e.target.value;
                          setSc({ matrixA: m });
                        }}
                        className="min-h-[34px] px-2 rounded-lg border border-slate-200 bg-white font-mono-num text-center"
                      />
                    ))
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <input
                    type="text"
                    value={sc.matrixOpLabel || ""}
                    onChange={(e) => setSc({ matrixOpLabel: e.target.value })}
                    placeholder="المطلوب (det A)"
                    className="min-h-[34px] px-2 rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={sc.matrixResult || ""}
                    onChange={(e) => setSc({ matrixResult: e.target.value })}
                    placeholder="الناتج النهائي"
                    className="min-h-[34px] px-2 rounded-lg border border-slate-200 bg-white font-mono-num"
                  />
                </div>
              </div>
            )}
            {sc.mode === "probability_tree" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600">جذر الشجرة (البداية)</span>
                  <input
                    type="text"
                    value={sc.treeRootLabel || ""}
                    onChange={(e) => setSc({ treeRootLabel: e.target.value })}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600">تعديل الفروع السريع</span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextBranches = (sc.treeBranches || []).length >= 2
                        ? sc.treeBranches
                        : [
                            { label: "نجاح", prob: "3/5", children: [{ label: "نهائي", prob: "2/4", outcome: "6/20" }] },
                            { label: "فشل", prob: "2/5", children: [{ label: "نهائي", prob: "1/4", outcome: "2/20" }] },
                          ];
                      setSc({ treeBranches: nextBranches });
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    تهيئة فرعين افتراضيين
                  </button>
                </label>
              </div>
            )}
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-600">ملاحظة أسفل الرسم</span>
              <input
                type="text"
                value={sc.note || ""}
                onChange={(e) => setSc({ note: e.target.value })}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white"
              />
            </label>
          </div>
        );
      })()}

      {slide.layout === "viral_puzzle" && (() => {
        const vpz = resolveViralPuzzleData(slide);
        const setVpz = (patch: Partial<NonNullable<SlideVisualData["viralPuzzle"]>>) =>
          updateVisual({ viralPuzzle: { ...vpz, ...patch } });
        const rows = vpz.rows || [];
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">لغز السوشيال ميديا وترتيب العمليات</span>
              <select
                value={vpz.mode}
                onChange={(e) => setVpz({ mode: e.target.value as ViralPuzzleMode })}
                className="min-h-[36px] px-2.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
              >
                <option value="emoji_algebra">معادلات الفواكه / الأيقونات (Viral)</option>
                <option value="pemdas_trap">فخ ترتيب العمليات (PEMDAS Trap)</option>
                <option value="matchstick_riddle">لغز أعواد الثقاب (حرّك عوداً واحداً)</option>
              </select>
            </div>
            {vpz.mode === "matchstick_riddle" ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600">قبل التحريك</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={vpz.matchBefore || "6 + 4 = 4"}
                    onChange={(e) => setVpz({ matchBefore: e.target.value })}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600">بعد تحريك العود</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={vpz.matchAfter || "8 - 4 = 4"}
                    onChange={(e) => setVpz({ matchAfter: e.target.value })}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600">وصف حركة العود</span>
                  <input
                    type="text"
                    value={vpz.matchMoveNote || ""}
                    onChange={(e) => setVpz({ matchMoveNote: e.target.value })}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white"
                  />
                </label>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 text-xs">
                {rows.map((r, rIdx) => (
                  <div key={rIdx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={r.expr}
                      onChange={(e) => {
                        const next = [...rows];
                        next[rIdx] = { ...next[rIdx], expr: e.target.value };
                        setVpz({ rows: next });
                      }}
                      className="flex-1 min-h-[34px] px-2 rounded-lg border border-slate-200 bg-white"
                    />
                    <span className="font-bold text-slate-500">=</span>
                    <input
                      type="text"
                      value={r.result}
                      onChange={(e) => {
                        const next = [...rows];
                        next[rIdx] = { ...next[rIdx], result: e.target.value };
                        setVpz({ rows: next });
                      }}
                      className="w-20 min-h-[34px] px-2 rounded-lg border border-slate-200 bg-white font-mono-num text-center"
                    />
                    <label className="flex items-center gap-1 text-[11px] whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={Boolean(r.isQuestion)}
                        onChange={(e) => {
                          const next = [...rows];
                          next[rIdx] = { ...next[rIdx], isQuestion: e.target.checked };
                          setVpz({ rows: next });
                        }}
                      />
                      <span>سؤال؟</span>
                    </label>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-rose-700">الإجابة الفخ (الشائعة خطأً)</span>
                <input
                  type="text"
                  value={vpz.trapAnswer || ""}
                  onChange={(e) => setVpz({ trapAnswer: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-emerald-700">الإجابة الصحيحة</span>
                <input
                  type="text"
                  value={vpz.correctAnswer}
                  onChange={(e) => setVpz({ correctAnswer: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">تلميح النقاش</span>
                <input
                  type="text"
                  value={vpz.debateHint || ""}
                  onChange={(e) => setVpz({ debateHint: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
            </div>
          </div>
        );
      })()}

      {slide.layout === "pause_challenge" && (() => {
        const pc = resolvePauseChallengeData(slide);
        const setPc = (patch: Partial<NonNullable<SlideVisualData["pauseChallenge"]>>) =>
          updateVisual({ pauseChallenge: { ...pc, ...patch } });
        return (
          <div className="p-3 bg-slate-50 rounded-xl flex flex-col gap-3 border border-slate-200/70">
            <span className="text-xs font-bold text-slate-800">
              تحدي التجميد وكشف الحل (⏸️ أوقف الفيديو واحسبها!)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">مسألة التحدي</span>
                <input
                  type="text"
                  dir="ltr"
                  value={pc.questionExpr}
                  onChange={(e) => setPc({ questionExpr: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">جملة التحدي العلوية</span>
                <input
                  type="text"
                  value={pc.pausePrompt || "⏸️ أوقف الفيديو الآن واحسبها!"}
                  onChange={(e) => setPc({ pausePrompt: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-emerald-700">الإجابة المكشوفة</span>
                <input
                  type="text"
                  dir="ltr"
                  value={pc.revealAnswer}
                  onChange={(e) => setPc({ revealAnswer: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600 font-mono-num">
                  عداد الثواني قبل الكشف ({pc.waitSeconds ?? 3}ث)
                </span>
                <input
                  type="range"
                  min={2}
                  max={6}
                  step={1}
                  value={pc.waitSeconds ?? 3}
                  onChange={(e) => setPc({ waitSeconds: Number(e.target.value) })}
                  className="accent-[#0F172A] mt-2"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-600">خيارات سريعة (بفاصلة)</span>
                <input
                  type="text"
                  value={(pc.options || []).join(", ")}
                  onChange={(e) =>
                    setPc({
                      options: e.target.value
                        .split(/[،,]/)
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .slice(0, 4),
                    })
                  }
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-600">توضيح القاعدة بعد الكشف</span>
              <input
                type="text"
                value={pc.revealRule || ""}
                onChange={(e) => setPc({ revealRule: e.target.value })}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white"
              />
            </label>
          </div>
        );
      })()}

      {/* Duration + Narration & TTS / Custom Audio */}
      <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700">النص المنطوق والتعليق الصوتي</label>
            {slide.audioBase64 && (
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${
                  slide.audioSource === "custom"
                    ? "bg-amber-50 text-amber-800 border border-amber-200"
                    : "bg-sky-50 text-sky-700 border border-sky-200"
                }`}
              >
                {slide.audioSource === "custom" ? "صوتك المرفوع/المسجّل" : "صوت ذكي"}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={audioFileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                handleUploadSlideAudio(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
            {slide.audioBase64 && (
              <>
                <button
                  type="button"
                  onClick={playSingleAudio}
                  className="min-h-[44px] sm:min-h-[38px] flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>سماع</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearSlideAudio}
                  title="حذف صوت هذا المشهد"
                  className="min-h-[44px] sm:min-h-[38px] flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف الصوت</span>
                </button>
              </>
            )}
            {!isRecording && (
              <>
                <button
                  type="button"
                  onClick={handleStartRecording}
                  disabled={isProcessingAudio || ttsLoadingIdx !== null}
                  className="min-h-[44px] sm:min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>تسجيل صوتي</span>
                </button>
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  disabled={isProcessingAudio || ttsLoadingIdx !== null}
                  className="min-h-[44px] sm:min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isProcessingAudio ? "جارٍ التحميل..." : "رفع صوت"}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onGenerateSlideTts(activeSlideIndex)}
              disabled={ttsLoadingIdx !== null || isRecording || !slide.narration.trim()}
              className="min-h-[44px] sm:min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{ttsLoadingIdx === activeSlideIndex ? "جارٍ التوليد..." : "صوت ذكي للمشهد"}</span>
            </button>
            {missingTtsCount > 0 && missingTtsCount < slides.length && (
              <button
                type="button"
                onClick={onGenerateMissingTts}
                disabled={ttsLoadingIdx !== null || isRecording}
                className="min-h-[44px] sm:min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>
                  {ttsLoadingIdx === "missing"
                    ? "جارٍ توليد الناقص..."
                    : `الناقص فقط (${missingTtsCount})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onGenerateAllTts}
              disabled={ttsLoadingIdx !== null || isRecording}
              className="min-h-[44px] sm:min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>
                {ttsLoadingIdx === "all"
                  ? ttsBatchProgress
                    ? `توليد الكل (${ttsBatchProgress.done}/${ttsBatchProgress.total})`
                    : "جارٍ توليد الكل..."
                  : "صوت كل المشاهد"}
              </span>
            </button>
            {(ttsLoadingIdx === "all" || ttsLoadingIdx === "missing") && onCancelTtsBatch && (
              <button
                type="button"
                onClick={onCancelTtsBatch}
                className="min-h-[44px] sm:min-h-[38px] flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-red-200 bg-white text-red-600 text-xs font-semibold hover:bg-red-50 whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء</span>
              </button>
            )}
          </div>
        </div>

        {isRecording && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs">
            <div className="flex items-center gap-2 text-red-700 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
              <span>جارٍ تسجيل صوتك للمشهد...</span>
              <span className="font-mono-num">
                {String(Math.floor(recordingSec / 60)).padStart(2, "0")}:
                {String(recordingSec % 60).padStart(2, "0")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleStopRecording}
                className="min-h-[44px] sm:min-h-[34px] flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>إيقاف وحفظ</span>
              </button>
              <button
                type="button"
                onClick={handleCancelRecording}
                className="min-h-[44px] sm:min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 bg-white text-red-700 font-semibold hover:bg-red-100/60"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}

        {audioInputError && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
            {audioInputError}
          </div>
        )}

        <div className="flex flex-col gap-1">
          <textarea
            rows={2}
            value={slide.narration}
            onChange={(e) =>
              onUpdateSlide(activeSlideIndex, {
                narration: e.target.value,
                ...(slide.audioSource === "custom"
                  ? {}
                  : {
                      audioBase64: undefined,
                      audioMimeType: undefined,
                      audioSource: undefined,
                      audioDurationSec: undefined,
                      audioEnergyProfile: undefined,
                      audioSpeechRange: undefined,
                    }),
              })
            }
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            placeholder="الجملة التي سيقرأها المعلق الصوتي (ويمكن إخفاؤها من أسفل الشاشة)..."
          />
          <div className="flex justify-end text-[10px] font-mono-num text-slate-400">
            <span className={slide.narration.length > 1800 ? "text-red-600 font-bold" : ""}>
              {slide.narration.length} / 1800 حرف
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
          <label className="min-h-[34px] flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showCaptionsGlobal}
              onChange={(e) => onToggleCaptionsGlobal(e.target.checked)}
              className="accent-[#0F172A] w-4 h-4"
            />
            <span className="font-semibold">إظهار الكلام أسفل الفيديو</span>
          </label>

          {showCaptionsGlobal && (
            <label className="min-h-[34px] flex items-center gap-2 cursor-pointer text-slate-600">
              <input
                type="checkbox"
                checked={Boolean(slide.hideCaption)}
                onChange={(e) => onUpdateSlide(activeSlideIndex, { hideCaption: e.target.checked })}
                className="accent-[#DC2626] w-4 h-4"
              />
              <span>إخفاء الكلام في هذا المشهد فقط</span>
            </label>
          )}

          <label className="min-h-[34px] flex items-center gap-2 text-slate-700">
            <span className="font-semibold">صوت هذا المشهد:</span>
            <select
              value={slide.voiceOverride || ""}
              onChange={(e) =>
                onUpdateSlide(activeSlideIndex, {
                  voiceOverride: (e.target.value || undefined) as VoiceName | undefined,
                })
              }
              className="min-h-[32px] px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
            >
              <option value="">افتراضي القناة</option>
              <option value="Kore">Kore — متوازن</option>
              <option value="Puck">Puck — حماسي</option>
              <option value="Charon">Charon — رخيم</option>
              <option value="Fenrir">Fenrir — حازم</option>
              <option value="Zephyr">Zephyr — هادئ</option>
            </select>
          </label>

          {slide.freehandStrokes && slide.freehandStrokes.length > 0 && (
            <button
              type="button"
              onClick={() => onUpdateSlide(activeSlideIndex, { freehandStrokes: [] })}
              className="min-h-[32px] px-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-semibold hover:bg-rose-100 whitespace-nowrap"
            >
              مسح رسومات القلم ({slide.freehandStrokes.length})
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-slate-600 font-mono-num whitespace-nowrap">
            المدة: {(slide.audioDurationSec || slide.durationSec).toFixed(1)} ث
          </span>
          <input
            type="range"
            min={1.5}
            max={60}
            step={0.5}
            disabled={Boolean(slide.audioDurationSec)}
            value={slide.audioDurationSec || slide.durationSec}
            onChange={(e) => onUpdateSlide(activeSlideIndex, { durationSec: Number(e.target.value) })}
            aria-label="مدة عرض المشهد بالثواني"
            className="flex-1 accent-[#0F172A] disabled:opacity-50"
          />
          {onBalancePacing && (
            <button
              type="button"
              onClick={onBalancePacing}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-800 whitespace-nowrap shrink-0"
            >
              موازنة الإيقاع
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Floating Callout / Pointer Annotation */}
      <div className="border-t border-slate-100 pt-2">
        <button
          type="button"
          onClick={() => setShowCalloutEditor((v) => !v)}
          className="w-full min-h-[40px] flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <span className="flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5 text-[#DC2626]" />
            <span>
              مؤشر وتنبيه عائم على الشاشة
              {slide.callout?.enabled ? " (مفعّل)" : ""}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${showCalloutEditor ? "rotate-180" : ""}`}
          />
        </button>

        {showCalloutEditor && (() => {
          const callout: SlideCallout = slide.callout || {
            enabled: false,
            text: "ركّز هنا!",
            xPct: 50,
            yPct: 35,
            style: "arrow_down",
          };
          const updateCallout = (patch: Partial<SlideCallout>) => {
            onUpdateSlide(activeSlideIndex, {
              callout: { ...callout, ...patch },
            });
          };
          return (
            <div className="pt-3 flex flex-col gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={callout.enabled}
                  onChange={(e) => updateCallout({ enabled: e.target.checked })}
                  className="accent-[#DC2626] w-4 h-4"
                />
                <span>إظهار مؤشر/سهم تنبيه متحرك فوق هذا المشهد</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-slate-600">نص التنبيه</label>
                  <input
                    type="text"
                    value={callout.text}
                    onChange={(e) => updateCallout({ text: e.target.value, enabled: true })}
                    placeholder="مثل: ركّز على الإشارة!"
                    className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-slate-600">شكل المؤشر</label>
                  <select
                    value={callout.style}
                    onChange={(e) =>
                      updateCallout({ style: e.target.value as CalloutStyle, enabled: true })
                    }
                    className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    {CALLOUT_STYLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                    أفقي (X): {callout.xPct}%
                  </span>
                  <input
                    type="range"
                    min={12}
                    max={88}
                    value={callout.xPct}
                    onChange={(e) => updateCallout({ xPct: Number(e.target.value), enabled: true })}
                    className="accent-[#0F172A]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                    عمودي (Y): {callout.yPct}%
                  </span>
                  <input
                    type="range"
                    min={18}
                    max={82}
                    value={callout.yPct}
                    onChange={(e) => updateCallout({ yPct: Number(e.target.value), enabled: true })}
                    className="accent-[#0F172A]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {[
                  { label: "أعلى الوسط", xPct: 50, yPct: 26 },
                  { label: "وسط الشاشة", xPct: 50, yPct: 48 },
                  { label: "يمين المعادلة", xPct: 76, yPct: 44 },
                  { label: "يسار المعادلة", xPct: 24, yPct: 44 },
                ].map((pos) => (
                  <button
                    key={pos.label}
                    type="button"
                    onClick={() => updateCallout({ xPct: pos.xPct, yPct: pos.yPct, enabled: true })}
                    className="min-h-[40px] sm:min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700"
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Collapsible Advanced Card Details */}
      <div className="border-t border-slate-100 pt-2">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full min-h-[40px] flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>خيارات إضافية للبطاقة (التصنيف، التلوين، الشارة)</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
          />
        </button>

        {showAdvanced && (
          <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-slate-600">التصنيف العلوي الصغير</label>
              <input
                type="text"
                value={slide.kicker}
                onChange={(e) => onUpdateSlide(activeSlideIndex, { kicker: e.target.value })}
                className="min-h-[38px] px-3 py-1.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-slate-600">نص الشارة السفلية</label>
              <input
                type="text"
                value={slide.badgeText || ""}
                placeholder="مثل: الإجابة النهائية"
                onChange={(e) => onUpdateSlide(activeSlideIndex, { badgeText: e.target.value })}
                className="min-h-[38px] px-3 py-1.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-slate-600">الجزء الملوّن بالأحمر</label>
              <MathLiveInput
                compact
                value={slide.accentPart || ""}
                onChange={(val) => onUpdateSlide(activeSlideIndex, { accentPart: val })}
                placeholder="مثل: ? أو 5"
                ariaLabel="الجزء الملون بالأحمر"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-slate-600">شطب متحرك (Cross-out)</label>
              <MathLiveInput
                compact
                value={slide.crossOutPart || ""}
                onChange={(val) => onUpdateSlide(activeSlideIndex, { crossOutPart: val })}
                placeholder="مثل: + 4"
                ariaLabel="شطب متحرك"
              />
            </div>
            <div className="sm:col-span-2 flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-600">طراز التصميم البصري للبطاقة</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { value: "clean", label: "كلاسيكي نظيف" },
                  { value: "bold_accent", label: "تركيز أحمر جريء" },
                  { value: "editorial", label: "تحريري فاخر" },
                  { value: "tech_grid", label: "شبكة هندسية" },
                ].map((tone) => {
                  const selected = (slide.visualData?.cardTone || "clean") === tone.value;
                  return (
                    <button
                      key={tone.value}
                      type="button"
                      onClick={() =>
                        updateVisual({
                          cardTone: tone.value as "clean" | "bold_accent" | "editorial" | "tech_grid",
                        })
                      }
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                        selected
                          ? "bg-[#0F172A] text-white border-[#0F172A]"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {tone.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
