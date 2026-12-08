import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  CopyPlus,
  Eye,
  Mic,
  Plus,
  Redo2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
} from "lucide-react";
import type { MathSlide, MorphMotionType, MorphStage, SlideLayout, SlideTheme, SlideVisualData } from "../types";
import { MathLiveInput } from "./MathLiveInput";

export type SlideImproveMode = "expand_steps" | "simplify" | "rewrite_narration";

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
  onGenerateAllTts: () => void;
  ttsLoadingIdx: number | "all" | null;
}

const LAYOUT_OPTIONS: { value: SlideLayout; label: string }[] = [
  { value: "hero_hook", label: "بداية مشوّقة (Hook)" },
  { value: "equation_morph", label: "حل متتابع داخل نفس الشريحة (Morph)" },
  { value: "step_equation", label: "معادلة ونتيجة + شطب" },
  { value: "steps_list", label: "خطوات متتالية (List)" },
  { value: "radial_answer", label: "جواب إشعاعي (Radial)" },
  { value: "number_strip", label: "شريط أرقام (Strip)" },
  { value: "fraction_circle", label: "دائرة الكسور والنسب" },
  { value: "area_model", label: "نموذج المساحة (2×2)" },
  { value: "number_line", label: "خط الأعداد المتحرك" },
  { value: "right_triangle", label: "مثلث فيثاغورس القائم" },
  { value: "balance_scale", label: "ميزان المعادلات" },
  { value: "find_mistake", label: "أين الخطأ؟ (تفاعلي)" },
  { value: "split_compare", label: "مقارنة: التقليدي vs الذكي" },
  { value: "challenge_outro", label: "تحدّي النهاية + عداد 3-2-1" },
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
  onGenerateAllTts,
  ttsLoadingIdx,
}: SlideEditorProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const slide = slides[activeSlideIndex];
  if (!slide) return null;

  const updateVisual = (patch: Partial<SlideVisualData>) => {
    onUpdateSlide(activeSlideIndex, {
      visualData: { ...(slide.visualData || {}), ...patch },
    });
  };

  const playSingleAudio = () => {
    if (!slide.audioBase64) return;
    const audio = new Audio(`data:audio/wav;base64,${slide.audioBase64}`);
    audio.play().catch(() => {});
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
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="إعادة"
            aria-label="إعادة"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDuplicateSlide(activeSlideIndex)}
            title="تكرار المشهد"
            aria-label="تكرار المشهد"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <CopyPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMoveSlide(activeSlideIndex, activeSlideIndex - 1)}
            disabled={activeSlideIndex === 0}
            title="تحريك للأعلى"
            aria-label="تحريك للأعلى"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMoveSlide(activeSlideIndex, activeSlideIndex + 1)}
            disabled={activeSlideIndex >= slides.length - 1}
            title="تحريك للأسفل"
            aria-label="تحريك للأسفل"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteSlide(activeSlideIndex)}
            disabled={slides.length <= 2}
            title="حذف المشهد"
            aria-label="حذف المشهد"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50 disabled:opacity-35"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Single-Slide AI Improve Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
        <span className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#DC2626]" />
          <span>تحسين هذا المشهد بالذكاء:</span>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isImprovingSlide}
            onClick={() => onImproveSlide(activeSlideIndex, "expand_steps")}
            className="min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
          >
            {isImprovingSlide ? "جارٍ التحسين..." : "تفصيل الحل خطوة بخطوة"}
          </button>
          <button
            type="button"
            disabled={isImprovingSlide}
            onClick={() => onImproveSlide(activeSlideIndex, "simplify")}
            className="min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
          >
            تبسيط الشرح
          </button>
          <button
            type="button"
            disabled={isImprovingSlide}
            onClick={() => onImproveSlide(activeSlideIndex, "rewrite_narration")}
            className="min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
          >
            تحسين النص الصوتي
          </button>
        </div>
      </div>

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
          <label className="text-xs font-semibold text-slate-600">سمة الخلفية</label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl min-h-[42px]">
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

        {slide.layout !== "equation_morph" && (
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
                          className="min-h-[32px] px-2 flex items-center gap-1 text-[11px] font-semibold text-[#0284C7] hover:bg-sky-50 rounded-lg whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>معاينة</span>
                        </button>
                        {morphStages.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setMorphStages(morphStages.filter((_, i) => i !== stIdx))}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg"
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

      {/* Duration + Narration & TTS */}
      <div className="border-t border-slate-100 pt-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-700">النص المنطوق والتعليق الصوتي</label>
          <div className="flex flex-wrap items-center gap-1.5">
            {slide.audioBase64 && (
              <button
                type="button"
                onClick={playSingleAudio}
                className="min-h-[38px] flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>سماع</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onGenerateSlideTts(activeSlideIndex)}
              disabled={ttsLoadingIdx !== null || !slide.narration.trim()}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{ttsLoadingIdx === activeSlideIndex ? "جارٍ التوليد..." : "صوت المشهد"}</span>
            </button>
            <button
              type="button"
              onClick={onGenerateAllTts}
              disabled={ttsLoadingIdx !== null}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{ttsLoadingIdx === "all" ? "جارٍ توليد الكل..." : "صوت كل المشاهد"}</span>
            </button>
          </div>
        </div>

        <textarea
          rows={2}
          value={slide.narration}
          onChange={(e) =>
            onUpdateSlide(activeSlideIndex, {
              narration: e.target.value,
              audioBase64: undefined,
              audioDurationSec: undefined,
            })
          }
          className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          placeholder="الجملة التي سيقرأها المعلق الصوتي وتظهر أسفل الشاشة..."
        />

        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-slate-600 font-mono-num whitespace-nowrap">
            المدة: {(slide.audioDurationSec || slide.durationSec).toFixed(1)} ث
          </span>
          <input
            type="range"
            min={2}
            max={16}
            step={0.2}
            disabled={Boolean(slide.audioDurationSec)}
            value={slide.audioDurationSec || slide.durationSec}
            onChange={(e) => onUpdateSlide(activeSlideIndex, { durationSec: Number(e.target.value) })}
            aria-label="مدة عرض المشهد بالثواني"
            className="flex-1 accent-[#0F172A] disabled:opacity-50"
          />
        </div>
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
          </div>
        )}
      </div>
    </div>
  );
}
