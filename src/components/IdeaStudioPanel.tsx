import { useEffect, useState } from "react";
import {
  Bookmark,
  Lightbulb,
  MessageSquare,
  Rocket,
  Shuffle,
  Sparkles,
  Trash2,
} from "lucide-react";
import { generateViralIdeasDirect, isStandaloneClientAiMode } from "../engine/geminiDirect";
import { buildFallbackViralIdeas } from "../engine/lessonSchema";
import { getMathDomainSpec } from "../engine/mathDomains";
import { FORMAT_STYLE_OPTIONS } from "../presets";
import type {
  GradeLevel,
  MathDomain,
  SavedIdeaItem,
  VideoAspectRatio,
  ViralIdeaArchetype,
  ViralIdeaCard,
} from "../types";

const SAVED_IDEAS_STORAGE_KEY = "math_studio_saved_ideas_v1";

const ARCHETYPE_FILTERS: { id: ViralIdeaArchetype; label: string }[] = [
  { id: "mix", label: "خلطة القنوات العالمية" },
  { id: "paradox_3b1b", label: "مفارقة بصرية (3B1B)" },
  { id: "viral_debate", label: "فخ الـ 99% وجدل" },
  { id: "olympiad_hack", label: "حيلة أولمبياد سريعة" },
  { id: "storytelling_history", label: "قصة تاريخية مشوّقة" },
  { id: "real_life_magic", label: "لغز من الحياة اليومية" },
  { id: "exam_killer", label: "قاتل أسئلة الامتحان" },
];

function loadSavedIdeasLocal(): SavedIdeaItem[] {
  try {
    const raw = localStorage.getItem(SAVED_IDEAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedIdeaItem[]) : [];
  } catch {
    return [];
  }
}

interface IdeaStudioPanelProps {
  mathDomain: MathDomain;
  gradeLevel: GradeLevel;
  aspectRatio: VideoAspectRatio;
  startFromZero?: boolean;
  onChangeStartFromZero?: (val: boolean) => void;
  isGeneratingLesson: boolean;
  onProduceIdea: (card: ViralIdeaCard) => void;
  onDiscussIdea: (card: ViralIdeaCard) => void;
  onQuotaRefresh?: () => void;
}

export function IdeaStudioPanel({
  mathDomain,
  gradeLevel,
  aspectRatio,
  startFromZero = true,
  onChangeStartFromZero,
  isGeneratingLesson,
  onProduceIdea,
  onDiscussIdea,
  onQuotaRefresh,
}: IdeaStudioPanelProps) {
  const [archetype, setArchetype] = useState<ViralIdeaArchetype>("mix");
  const [seedTopic, setSeedTopic] = useState("");
  const [ideas, setIdeas] = useState<ViralIdeaCard[]>(() =>
    buildFallbackViralIdeas({ archetype: "mix", mathDomain })
  );
  const [ideaSource, setIdeaSource] = useState<"curated" | "ai">("curated");
  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"explore" | "saved">("explore");
  const [savedIdeas, setSavedIdeas] = useState<SavedIdeaItem[]>(() => loadSavedIdeasLocal());
  const [seenTitles, setSeenTitles] = useState<string[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_IDEAS_STORAGE_KEY, JSON.stringify(savedIdeas.slice(0, 40)));
    } catch {
      // ignore storage quota errors
    }
  }, [savedIdeas]);

  const isSaved = (card: ViralIdeaCard) =>
    savedIdeas.some((s) => s.id === card.id || s.title === card.title);

  const toggleSaveIdea = (card: ViralIdeaCard) => {
    setSavedIdeas((prev) => {
      const exists = prev.some((s) => s.id === card.id || s.title === card.title);
      if (exists) {
        return prev.filter((s) => s.id !== card.id && s.title !== card.title);
      }
      return [{ ...card, savedAt: new Date().toISOString() }, ...prev];
    });
  };

  const generateIdeas = async (customArchetype?: ViralIdeaArchetype, customSeed?: string) => {
    const activeArch = customArchetype ?? archetype;
    const activeSeed = (customSeed ?? seedTopic).trim();
    setIsLoading(true);
    setErrorText(null);
    setViewMode("explore");

    try {
      let nextIdeas: ViralIdeaCard[] = [];
      let source: "ai" | "curated" = "ai";

      if (isStandaloneClientAiMode()) {
        const res = await generateViralIdeasDirect({
          archetype: activeArch,
          mathDomain,
          gradeLevel,
          aspectRatio,
          seedTopic: activeSeed,
          avoidTitles: seenTitles,
          startFromZero,
        });
        nextIdeas = res.ideas;
        source = res.source;
      } else {
        const res = await fetch("/api/generate-ideas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            archetype: activeArch,
            mathDomain,
            gradeLevel,
            aspectRatio,
            seedTopic: activeSeed,
            avoidTitles: seenTitles,
            startFromZero,
          }),
        });
        if (!res.ok) {
          throw new Error(`تعذّر توليد الأفكار (${res.status})`);
        }
        const data = (await res.json()) as {
          ideas?: ViralIdeaCard[];
          source?: "ai" | "curated";
        };
        nextIdeas = Array.isArray(data.ideas) ? data.ideas : [];
        source = data.source === "ai" ? "ai" : "curated";
      }

      if (nextIdeas.length > 0) {
        setIdeas(nextIdeas);
        setIdeaSource(source);
        setSeenTitles((prev) => [...prev, ...nextIdeas.map((i) => i.title)].slice(-16));
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "تعذّر الاتصال بمولّد الأفكار الآن.");
    } finally {
      setIsLoading(false);
      onQuotaRefresh?.();
    }
  };

  const activeList = viewMode === "saved" ? savedIdeas : ideas;

  return (
    <div className="flex flex-col gap-3.5 min-w-0">
      {/* Header + Explore/Saved Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <Lightbulb className="w-4 h-4 text-[#DC2626] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-[#0F172A]">
              مولد الأفكار الخرافية (مستوحى من 3B1B و Veritasium و MindYourDecisions)
            </h2>
            <p className="text-[11px] text-slate-500">
              يبتعد عن العناوين المدرسية ويصمم خطاف أول 3 ثوانٍ ومساراً بصرياً وسؤال جدل للتعليقات
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode("explore")}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
              viewMode === "explore"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            الأفكار المولّدة
          </button>
          <button
            type="button"
            onClick={() => setViewMode("saved")}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1 ${
              viewMode === "saved"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Bookmark className="w-3.5 h-3.5 text-amber-600" />
            <span>بنك الأفكار ({savedIdeas.length})</span>
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-3 min-w-0">
        <div className="flex flex-wrap gap-1.5 min-w-0">
          {ARCHETYPE_FILTERS.map((f) => {
            const selected = archetype === f.id;
            return (
              <button
                key={f.id}
                type="button"
                disabled={isLoading}
                onClick={() => setArchetype(f.id)}
                className={`min-h-[38px] px-3 py-1 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap ${
                  selected
                    ? "bg-[#0F172A] text-white border-[#0F172A]"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2 min-w-0">
          <input
            type="text"
            value={seedTopic}
            onChange={(e) => setSeedTopic(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void generateIdeas();
              }
            }}
            placeholder="بذرة اختيارية: مثلاً (الدائرة، الكسور، المعادلات، اللانهاية) أو اتركه فارغاً للإلهام..."
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isLoading || isGeneratingLesson}
              onClick={() => void generateIdeas()}
              className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isLoading ? "جارٍ ابتكار الأفكار..." : "ولّد 4 أفكار خرافية"}</span>
            </button>
            <button
              type="button"
              disabled={isLoading || isGeneratingLesson}
              onClick={() => {
                setSeedTopic("");
                void generateIdeas("mix", "");
              }}
              title="فاجئني بأفكار غير متوقعة"
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-100 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>فاجئني</span>
            </button>
          </div>
        </div>

        {onChangeStartFromZero && (
          <label className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-white cursor-pointer hover:border-slate-300 transition-colors">
            <input
              type="checkbox"
              checked={startFromZero}
              onChange={(e) => onChangeStartFromZero(e.target.checked)}
              className="w-4 h-4 accent-[#0284C7] rounded cursor-pointer shrink-0"
            />
            <span className="text-[11px] sm:text-xs font-bold text-slate-800">
              تصميم الفكرة لتبدأ من الصفر للاحتراف (تأسيس كامل + تشويق لفيديو واحد مستقل)
            </span>
          </label>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            {ideaSource === "ai"
              ? "مُبتكر بالذكاء الاصطناعي كفيديو واحد مستقل — اضغط «أنتج الفيديو فوراً» لتحويل الفكرة لدرس كامل."
              : "أفكار مختارة جاهزة لفيديو واحد مستقل — اضغط «ولّد 4 أفكار خرافية» لتوليد موجة جديدة مخصّصة."}
          </span>
        </div>
      </div>

      {errorText && (
        <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-800">
          {errorText}
        </div>
      )}

      {/* Idea Cards Grid */}
      {activeList.length === 0 ? (
        <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50 text-center text-xs text-slate-500">
          {viewMode === "saved"
            ? "بنك الأفكار المحفوظة فارغ حالياً — اضغط «حفظ» على أي فكرة تعجبك لتخزينها للمستقبل."
            : "اضغط على «ولّد 4 أفكار خرافية» لابتكار أفكار جديدة."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 min-w-0">
          {activeList.map((card) => {
            const saved = isSaved(card);
            const domainBadge = getMathDomainSpec(card.recommendedDomain).badge;
            const fmtLabel =
              FORMAT_STYLE_OPTIONS.find((f) => f.value === card.recommendedFormat)?.label ||
              card.recommendedFormat;

            return (
              <article
                key={card.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col gap-3 hover:border-slate-300 transition-colors min-w-0"
              >
                {/* Unboxed clean metadata line (zero pill stacking) */}
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="text-[11px] font-semibold text-slate-500 min-w-0 truncate">
                    {card.archetypeLabel} · {domainBadge} · ~{card.estimatedSlides} مشاهد · {fmtLabel}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSaveIdea(card)}
                    className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      saved
                        ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {viewMode === "saved" ? (
                      <>
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>إزالة</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>{saved ? "محفوظة" : "حفظ"}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Title */}
                <h3 className="text-sm sm:text-base font-display font-bold text-[#0F172A] leading-snug">
                  {card.title}
                </h3>

                {/* Hook 3 Sec */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-[#DC2626]">
                    خطاف أول 3 ثوانٍ (Opening Hook)
                  </span>
                  <p className="text-xs text-slate-800 font-semibold leading-relaxed">
                    {card.hook3Sec}
                  </p>
                </div>

                {/* Why Viral + Visual Plan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-700">لماذا ينتشر هذا الفيديو؟</span>
                    <p className="text-slate-600 leading-relaxed">{card.whyViral}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-[#0284C7]">خطة الحركة والبصريات</span>
                    <p className="text-slate-600 leading-relaxed">{card.visualMotionPlan}</p>
                  </div>
                </div>

                {/* Story Arc Beats */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-slate-700">مسار القصة والتصاعد الدرامي</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {card.storyBeats.map((beat, bIdx) => (
                      <div
                        key={bIdx}
                        className="flex items-start gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2 text-[11px] text-slate-700 leading-snug"
                      >
                        <span className="font-mono-num font-bold text-[#0284C7] shrink-0">
                          {bIdx + 1}.
                        </span>
                        <span>{beat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Comment Bait */}
                <div className="text-[11px] text-slate-600 bg-sky-50/60 border border-sky-200/80 rounded-xl px-3 py-2">
                  <span className="font-bold text-sky-900">سؤال إشعال التعليقات: </span>
                  {card.commentBait}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isGeneratingLesson}
                    onClick={() => onProduceIdea(card)}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Rocket className="w-4 h-4" />
                    <span>{isGeneratingLesson ? "جارٍ الإنتاج..." : "أنتج الفيديو فوراً"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isGeneratingLesson}
                    onClick={() => onDiscussIdea(card)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <MessageSquare className="w-4 h-4 text-[#0284C7]" />
                    <span>ناقش وعدّل الفكرة</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
