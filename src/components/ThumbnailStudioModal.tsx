import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Download,
  Eye,
  Image as ImageIcon,
  Loader2,
  MonitorPlay,
  Smartphone,
  Sparkles,
  Sun,
  Moon,
  Wand2,
  X,
} from "lucide-react";
import { generateYoutubeGrowthDirect, isStandaloneClientAiMode } from "../engine/geminiDirect";
import { saveOrDownloadBlob } from "../engine/nativeExport";
import { getEffectiveSlideDuration } from "../engine/slideTiming";
import {
  generateStudioThumbnail,
  type GeneratedThumbnail,
  type ThumbnailTemplateId,
} from "../engine/thumbnailGenerator";
import type {
  MathProject,
  VideoAspectRatio,
  YoutubeGrowthPack,
  YoutubeThumbnailVariant,
} from "../types";

interface ThumbnailStudioModalProps {
  project: MathProject;
  initialSlideIndex: number;
  onApplyVideoTitle?: (title: string) => void;
  onSaveYoutubeGrowthPack?: (pack: YoutubeGrowthPack) => void;
  onClose: () => void;
}

const TEMPLATE_OPTIONS: { id: ThumbnailTemplateId; label: string; desc: string }[] = [
  { id: "high_contrast_trap", label: "فخ 99% (ناري)", desc: "خلفية عالية التباين مع إطار أصفر" },
  { id: "versus_vs", label: "مقارنة VS (صح vs خطأ)", desc: "بطاقتان متقابلتان لجذب النقاش" },
  { id: "clean_3b1b", label: "كلاسيكي هندسي", desc: "مشهد الدرس المباشر مع عنوان سفلي" },
  { id: "teacher_split", label: "المعلم + المعادلة", desc: "صورة المعلم مع بطاقة المعادلة" },
];

const RATIO_OPTIONS: { id: VideoAspectRatio; label: string }[] = [
  { id: "16:9", label: "16:9 (يوتيوب)" },
  { id: "4:5", label: "4:5 (فيسبوك)" },
  { id: "9:16", label: "9:16 (شورتس/ريلز)" },
];

function formatDurationBadge(totalSec: number): string {
  const s = Math.max(1, Math.round(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export const ThumbnailStudioModal: React.FC<ThumbnailStudioModalProps> = ({
  project,
  initialSlideIndex,
  onApplyVideoTitle,
  onSaveYoutubeGrowthPack,
  onClose,
}) => {
  const safeIdx = Math.max(0, Math.min(project.slides.length - 1, initialSlideIndex));
  const initialSlide = project.slides[safeIdx];

  const [slideIdx, setSlideIdx] = useState<number>(safeIdx);
  const [ratio, setRatio] = useState<VideoAspectRatio>(
    !project.aspectRatio || project.aspectRatio === "1:1" ? "16:9" : project.aspectRatio
  );
  const [template, setTemplate] = useState<ThumbnailTemplateId>("high_contrast_trap");
  const [headline, setHeadline] = useState<string>(initialSlide?.title || project.title || "");
  const [badgeText, setBadgeText] = useState<string>(initialSlide?.badgeText || "90% يخطئون فيها!");
  const [formulaText, setFormulaText] = useState<string>(initialSlide?.mainExpression || "");
  const [wrongTrapText, setWrongTrapText] = useState<string>(
    initialSlide?.visualData?.viralPuzzle?.trapAnswer || "خطأ شائع"
  );
  const [showArrow, setShowArrow] = useState<boolean>(true);
  const [teacherPhotoUrl, setTeacherPhotoUrl] = useState<string>(
    project.brand.visualStyle?.pipOverlay?.mediaType === "image"
      ? project.brand.visualStyle?.pipOverlay?.mediaDataUrl || ""
      : ""
  );

  const [preview, setPreview] = useState<GeneratedThumbnail | null>(null);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [savedToast, setSavedToast] = useState<boolean>(false);

  // AI A/B Variants & YouTube Feed Mockup state
  const [abVariants, setAbVariants] = useState<YoutubeThumbnailVariant[]>(
    project.brand.visualStyle?.youtubeGrowth?.variants || []
  );
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    project.brand.visualStyle?.youtubeGrowth?.variants?.[0]?.id || ""
  );
  const [activeFeedTitle, setActiveFeedTitle] = useState<string>(project.title || "شرح رياضيات");
  const [isGeneratingAb, setIsGeneratingAb] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<"canvas" | "youtube_feed">("canvas");
  const [feedDevice, setFeedDevice] = useState<"desktop" | "mobile">("desktop");
  const [feedDark, setFeedDark] = useState<boolean>(true);
  const [appliedTitleId, setAppliedTitleId] = useState<string>("");

  const totalSec = project.slides.reduce(
    (sum, s) => sum + getEffectiveSlideDuration(s, project.brand.audioSettings),
    0
  );

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsRendering(true);
      try {
        const res = await generateStudioThumbnail(project, slideIdx, {
          aspectRatio: ratio,
          template,
          headlineOverlay: headline,
          badgeText,
          formulaText,
          wrongTrapText,
          showArrow,
          teacherPhotoUrl: teacherPhotoUrl || undefined,
        });
        if (!cancelled) {
          setPreview(res);
        }
      } catch {
        // ignore transient render failures
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [project, slideIdx, ratio, template, headline, badgeText, formulaText, wrongTrapText, showArrow, teacherPhotoUrl]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setTeacherPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownload = async () => {
    if (!preview) return;
    await saveOrDownloadBlob(preview.blob, preview.filename, "صورة الغلاف PNG");
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2500);
  };

  const handleApplyVariant = (v: YoutubeThumbnailVariant) => {
    setSelectedVariantId(v.id);
    setFormulaText(v.thumbnailMainText);
    setHeadline(v.thumbnailSubText);
    setBadgeText(v.badgeText);
    setActiveFeedTitle(v.videoTitle);
  };

  const handleGenerateAbIdeas = async () => {
    if (isGeneratingAb) return;
    setIsGeneratingAb(true);
    try {
      const slideDigest = project.slides.map((s, idx) => ({
        index: idx,
        title: s.title,
        mainExpression: s.mainExpression,
        narration: s.narration,
      }));
      let pack: YoutubeGrowthPack | null = null;
      if (isStandaloneClientAiMode()) {
        pack = await generateYoutubeGrowthDirect({
          title: project.title,
          description: project.description,
          hashtags: project.hashtags,
          slides: slideDigest,
        });
      } else {
        const res = await fetch("/api/youtube-growth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: project.title,
            description: project.description,
            hashtags: project.hashtags,
            slides: slideDigest,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.pack) pack = data.pack as YoutubeGrowthPack;
        }
      }
      if (pack && pack.variants.length > 0) {
        setAbVariants(pack.variants);
        onSaveYoutubeGrowthPack?.(pack);
        handleApplyVariant(pack.variants[0]);
      }
    } catch {
      // ignore non-fatal generation error
    } finally {
      setIsGeneratingAb(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6"
      dir="rtl"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">استوديو الصور المصغّرة + اختبار A/B ليوتيوب</h2>
              <p className="text-xs text-slate-400">صمّم غلافاً عالي النقرات وعاينه داخل واجهة يوتيوب الحقيقية</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
            إغلاق
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-5">
            {/* AI A/B Generator Box */}
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-200">أفكار أغلفة وعناوين A/B بالذكاء</span>
                <button
                  type="button"
                  onClick={handleGenerateAbIdeas}
                  disabled={isGeneratingAb}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60 whitespace-nowrap"
                >
                  {isGeneratingAb ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                  {isGeneratingAb ? "جارٍ التوليد..." : abVariants.length > 0 ? "تحديث 3 أفكار A/B" : "توليد 3 أفكار A/B"}
                </button>
              </div>
              {abVariants.length > 0 && (
                <div className="space-y-1.5">
                  {abVariants.map((v, idx) => {
                    const isSelected = selectedVariantId === v.id;
                    const isApplied = appliedTitleId === v.id;
                    return (
                      <div
                        key={v.id}
                        className={`rounded-lg border p-2 text-right transition ${
                          isSelected
                            ? "border-amber-400 bg-slate-900/90"
                            : "border-slate-700/70 bg-slate-900/50 hover:border-slate-500"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleApplyVariant(v)}
                          className="w-full text-right"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-amber-300">
                              {idx === 0 ? "A" : idx === 1 ? "B" : "C"} • {v.angleLabel}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate max-w-[140px]">{v.badgeText}</span>
                          </div>
                          <div className="mt-1 text-xs font-bold text-white line-clamp-1">{v.videoTitle}</div>
                          <div className="mt-0.5 text-[10px] text-slate-400 line-clamp-1">{v.ctrReason}</div>
                        </button>
                        {onApplyVideoTitle && (
                          <div className="mt-1.5 flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                handleApplyVariant(v);
                                onApplyVideoTitle(v.videoTitle);
                                setAppliedTitleId(v.id);
                              }}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                                isApplied
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                              }`}
                            >
                              {isApplied && <Check className="h-3 w-3" />}
                              <span>{isApplied ? "تم اعتماد العنوان" : "اعتماد كعنوان الفيديو"}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">القالب البصري</label>
              <div className="grid grid-cols-2 gap-2">
                {TEMPLATE_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplate(t.id)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-right transition ${
                      template === t.id
                        ? "border-sky-400 bg-sky-500/15 text-white"
                        : "border-slate-700/80 bg-slate-800/60 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <div className="text-xs font-bold">{t.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{t.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">مقاس الغلاف</label>
              <div className="flex flex-wrap gap-2">
                {RATIO_OPTIONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRatio(r.id)}
                    className={`min-h-[40px] flex-1 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      ratio === r.id
                        ? "border-amber-400 bg-amber-500/20 text-amber-200"
                        : "border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">شارة الجذب العلوية</label>
                <input
                  type="text"
                  value={badgeText}
                  onChange={(e) => setBadgeText(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  placeholder="90% يخطئون فيها!"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">مصدر الشريحة</label>
                <select
                  value={slideIdx}
                  onChange={(e) => {
                    const nextIdx = Number(e.target.value);
                    setSlideIdx(nextIdx);
                    const s = project.slides[nextIdx];
                    if (s) {
                      setFormulaText(s.mainExpression || "");
                      setHeadline(s.title || "");
                    }
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                >
                  {project.slides.map((s, i) => (
                    <option key={s.id} value={i}>
                      #{i + 1} — {s.title || s.kicker}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">المعادلة أو النص الضخم وسط الغلاف</label>
              <input
                type="text"
                dir="auto"
                value={formulaText}
                onChange={(e) => setFormulaText(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-amber-300 focus:border-sky-400 focus:outline-none"
                placeholder="6 ÷ 2(1 + 2) = ?"
              />
            </div>

            {(template === "high_contrast_trap" || template === "versus_vs") && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">الإجابة الخاطئة الشائعة (للمقارنة)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={wrongTrapText}
                  onChange={(e) => setWrongTrapText(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-rose-300 focus:border-sky-400 focus:outline-none"
                  placeholder="1"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">الشريط السفلي الجذّاب</label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                placeholder="السر الذي يحلها في 3 ثوانٍ!"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowArrow((prev) => !prev)}
                className={`flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-bold ${
                  showArrow
                    ? "border-rose-400 bg-rose-500/20 text-rose-200"
                    : "border-slate-700 bg-slate-800 text-slate-300"
                }`}
              >
                <ArrowUpRight className="h-4 w-4" />
                {showArrow ? "السهم الأحمر مُفعّل" : "إضافة سهم أحمر"}
              </button>

              {template === "teacher_split" && (
                <label className="flex min-h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700">
                  <ImageIcon className="h-4 w-4 text-sky-400" />
                  رفع صورة المعلم
                  <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                </label>
              )}
            </div>
          </div>

          {/* Preview + YouTube Feed Mockup */}
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-4 lg:col-span-7">
            {/* View Mode Bar */}
            <div className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="inline-flex rounded-xl border border-slate-700 bg-slate-900 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("canvas")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    viewMode === "canvas" ? "bg-sky-500 text-slate-950" : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  الغلاف الكامل
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("youtube_feed")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    viewMode === "youtube_feed" ? "bg-rose-500 text-white" : "text-slate-300 hover:text-white"
                  }`}
                >
                  <MonitorPlay className="h-3.5 w-3.5" />
                  معاينة في واجهة يوتيوب
                </button>
              </div>

              {viewMode === "youtube_feed" && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFeedDevice((d) => (d === "desktop" ? "mobile" : "desktop"))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    {feedDevice === "desktop" ? <MonitorPlay className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
                    {feedDevice === "desktop" ? "كمبيوتر" : "موبايل"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedDark((d) => !d)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    {feedDark ? <Moon className="h-3.5 w-3.5 text-amber-300" /> : <Sun className="h-3.5 w-3.5 text-amber-400" />}
                    {feedDark ? "داكن" : "فاتح"}
                  </button>
                </div>
              )}
            </div>

            <div className="flex w-full flex-1 items-center justify-center overflow-hidden">
              {!preview ? (
                <div className="flex h-64 w-full items-center justify-center text-xs text-slate-400">
                  جاري تجهيز المعاينة...
                </div>
              ) : viewMode === "canvas" ? (
                <img
                  src={preview.dataUrl}
                  alt="معاينة الصورة المصغّرة"
                  className="max-h-[54vh] w-auto rounded-xl border border-slate-700/80 object-contain shadow-xl"
                />
              ) : (
                <div
                  className={`w-full rounded-2xl border p-4 transition-colors ${
                    feedDark
                      ? "border-slate-800 bg-[#0F0F0F] text-white"
                      : "border-slate-200 bg-white text-slate-900"
                  }`}
                >
                  <div className={`mx-auto ${feedDevice === "mobile" ? "max-w-[340px]" : "max-w-[440px]"}`}>
                    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-900 shadow-md">
                      <img
                        src={preview.dataUrl}
                        alt="معاينة يوتيوب"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-2 left-2 rounded-md bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
                        {formatDurationBadge(totalSec)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-rose-600 text-xs font-bold text-white">
                        {project.brand.avatarDataUrl ? (
                          <img
                            src={project.brand.avatarDataUrl}
                            alt={project.brand.channelName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          (project.brand.avatarText || "M").slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1 text-right">
                        <input
                          type="text"
                          value={activeFeedTitle}
                          onChange={(e) => setActiveFeedTitle(e.target.value)}
                          className={`w-full bg-transparent text-sm font-bold leading-snug focus:outline-none ${
                            feedDark ? "text-white" : "text-slate-900"
                          }`}
                          aria-label="عنوان الفيديو في واجهة يوتيوب"
                        />
                        <div className={`mt-1 text-xs ${feedDark ? "text-slate-400" : "text-slate-600"}`}>
                          <span>{project.brand.channelName?.trim() || "استوديو الرياضيات"}</span>
                          <span className="mx-1.5">•</span>
                          <span>128 ألف مشاهدة</span>
                          <span className="mx-1.5">•</span>
                          <span>قبل 3 ساعات</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
              <span className="text-xs text-slate-400">
                {isRendering ? "جاري التحديث..." : "دقة عالية جاهزة للرفع مباشرة (PNG)"}
              </span>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!preview}
                className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {savedToast ? <CheckCircle2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                {savedToast ? "تم تحميل الغلاف!" : "تحميل الغلاف PNG"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
