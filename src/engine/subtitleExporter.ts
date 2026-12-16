import type { MathProject } from "../types";
import { sanitizeDisplayNarration } from "./lessonSchema";
import { saveOrDownloadBlob } from "./nativeExport";
import { getEffectiveSlideDuration } from "./slideTiming";

function formatSrtTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = Math.floor(safe % 60);
  const millis = Math.round((safe - Math.floor(safe)) * 1000) % 1000;

  return (
    String(hours).padStart(2, "0") +
    ":" +
    String(minutes).padStart(2, "0") +
    ":" +
    String(seconds).padStart(2, "0") +
    "," +
    String(millis).padStart(3, "0")
  );
}

function wrapSubtitleLines(text: string, maxCharsPerLine = 42): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (text.length <= maxCharsPerLine) return words.join(" ");

  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxCharsPerLine) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.join("\n");
}

export function buildProjectSrt(project: MathProject): string {
  const entries: string[] = [];
  let cursorSec = 0;
  let cueNumber = 1;

  for (const slide of project.slides) {
    const dur = getEffectiveSlideDuration(slide, project.brand.audioSettings);
    const startSec = cursorSec;
    const endSec = cursorSec + Math.max(0.5, dur - 0.05);
    cursorSec += dur;

    const text = sanitizeDisplayNarration(slide.narration || "").trim();
    if (!text) continue;

    entries.push(
      `${cueNumber}\n${formatSrtTimestamp(startSec)} --> ${formatSrtTimestamp(endSec)}\n${wrapSubtitleLines(text)}`
    );
    cueNumber++;
  }

  return entries.join("\n\n") + (entries.length > 0 ? "\n" : "");
}

export async function downloadProjectSrt(project: MathProject): Promise<boolean> {
  const srt = buildProjectSrt(project);
  if (!srt.trim()) return false;

  const blob = new Blob(["\uFEFF" + srt], { type: "text/plain;charset=utf-8" });
  const safeName = (project.title || "math-subtitles")
    .replace(/[^\w\u0600-\u06FF-]+/g, "_")
    .slice(0, 40);

  await saveOrDownloadBlob(blob, `${safeName}.srt`, "ملف الترجمة SRT");
  return true;
}

export function buildProjectEnglishSrt(
  project: MathProject,
  englishSegments: { slideIndex: number; text: string }[]
): string {
  const segMap = new Map<number, string>();
  for (const seg of englishSegments) {
    if (seg.text?.trim()) segMap.set(seg.slideIndex, seg.text.trim());
  }

  const entries: string[] = [];
  let cursorSec = 0;
  let cueNumber = 1;

  project.slides.forEach((slide, idx) => {
    const dur = getEffectiveSlideDuration(slide, project.brand.audioSettings);
    const startSec = cursorSec;
    const endSec = cursorSec + Math.max(0.5, dur - 0.05);
    cursorSec += dur;

    const text = (segMap.get(idx) || slide.title || slide.mainExpression || "").trim();
    if (!text) return;

    entries.push(
      `${cueNumber}\n${formatSrtTimestamp(startSec)} --> ${formatSrtTimestamp(endSec)}\n${wrapSubtitleLines(text)}`
    );
    cueNumber++;
  });

  return entries.join("\n\n") + (entries.length > 0 ? "\n" : "");
}

export async function downloadProjectEnglishSrt(
  project: MathProject,
  englishSegments: { slideIndex: number; text: string }[]
): Promise<boolean> {
  const srt = buildProjectEnglishSrt(project, englishSegments);
  if (!srt.trim()) return false;

  const blob = new Blob(["\uFEFF" + srt], { type: "text/plain;charset=utf-8" });
  const safeName = (project.title || "math-subtitles")
    .replace(/[^\w\u0600-\u06FF-]+/g, "_")
    .slice(0, 40);

  await saveOrDownloadBlob(blob, `${safeName}_en.srt`, "ملف الترجمة الإنجليزية EN SRT");
  return true;
}

function formatChapterTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function buildPublishingPack(project: MathProject): string {
  const title = (project.title || "درس رياضيات").trim();
  const desc = (project.description || "").trim();
  const hashtags = (project.hashtags || "#رياضيات #تعليم #maths #shorts").trim();

  let cursorSec = 0;
  const chapters: string[] = [];
  const highlights: string[] = [];

  project.slides.forEach((slide, idx) => {
    const dur = getEffectiveSlideDuration(slide, project.brand.audioSettings);
    const stamp = formatChapterTimestamp(cursorSec);
    const label = (slide.title || slide.kicker || `المشهد ${idx + 1}`).trim();
    chapters.push(`${stamp} ${label}`);

    const cleanExpr = (slide.mainExpression || "").replace(/\s+/g, " ").trim();
    if (cleanExpr && cleanExpr.length <= 42 && !cleanExpr.includes("?")) {
      highlights.push(`• ${label}: ${cleanExpr}`);
    }
    cursorSec += dur;
  });

  const sections: string[] = [title];
  if (desc) {
    sections.push(desc);
  }
  if (chapters.length > 0) {
    sections.push(`⏱️ فصول الدرس:\n${chapters.join("\n")}`);
  }
  if (highlights.length > 0) {
    sections.push(`📌 ملخص القوانين والنتائج:\n${highlights.slice(0, 6).join("\n")}`);
  }
  if (project.brand.channelName?.trim()) {
    sections.push(`📺 قناة ${project.brand.channelName.trim()}`);
  }
  sections.push(hashtags);

  return sections.join("\n\n");
}

export interface PlatformPublishingPacks {
  youtube: string;
  youtubePinnedComment: string;
  facebook: string;
  facebookPinnedComment: string;
  tiktokReels: string;
}

export function buildPlatformPublishingPacks(project: MathProject): PlatformPublishingPacks {
  const title = (project.title || "درس رياضيات").trim();
  const desc = (project.description || "").trim();
  const hashtags = (project.hashtags || "#رياضيات #تعليم #maths #shorts").trim();
  const channel = project.brand.channelName?.trim() || "قناتنا التعليمية";
  const baseYoutube = buildPublishingPack(project);

  const lastSlide = project.slides[project.slides.length - 1];
  const challengeLine =
    lastSlide?.visualData?.pauseChallenge?.questionExpr ||
    lastSlide?.mainExpression ||
    title;

  const ansHint =
    lastSlide?.visualData?.pauseChallenge?.revealAnswer ||
    lastSlide?.visualData?.challengeAnswer ||
    lastSlide?.secondaryExpression ||
    "راجع المشهد الأخير من الفيديو للتأكد من الحل!";

  const youtubePinnedComment = [
    `🧠 تحدي الحلقة: حاول حلّ (${challengeLine}) ذهنياً قبل كتابة الإجابة!`,
    `✍️ اكتب نتيجتك وطريقة تفكيرك في التعليقات لنناقشها معاً (الحل: ${ansHint}).`,
    `🔔 هل تريد درساً بصرياً للخطوة الأصعب في هذا الموضوع؟ اقترحه في الردود!`,
  ].join("\n");

  const facebook = [
    `🔥 ${title}`,
    desc || "شرح مبسّط خطوة بخطوة بطريقة بصرية واضحة تناسب الجميع.",
    `❓ تحدي التعليقات: ما الجواب الصحيح لـ (${challengeLine})؟`,
    `📌 اكتب إجابتك في التعليقات قبل أن ترى أول تعليق مثبت 👇`,
    `📺 تابعوا صفحة ${channel} لمزيد من الحيل والدروس البصرية.`,
    hashtags.replace(/#shorts/gi, "#رياضيات_ببساطة #فيسبوك"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const facebookPinnedComment = `💬 شاركونا إجاباتكم أولاً!\n✅ التحقق من التحدي: ${ansHint}\n🔔 إذا أعجبكم الشرح اضغطوا متابعة وشاركوا المنشور مع أصدقائكم الطلاب.`;

  const tiktokReels = [
    `⚡ ${title}`,
    `⏱️ احفظ الفيديو للمراجعة قبل الامتحان واختبر صديقك في التحدي الأخير!`,
    hashtags.includes("#تيك_توك") ? hashtags : `${hashtags} #تيك_توك #ريلز #الرياضيات`,
  ].join("\n\n");

  return {
    youtube: baseYoutube,
    youtubePinnedComment,
    facebook,
    facebookPinnedComment,
    tiktokReels,
  };
}

export interface RetentionAuditTip {
  slideIndex?: number;
  message: string;
}

const DYNAMIC_LAYOUTS = new Set([
  "live_solve",
  "equation_morph",
  "visual_3d_solid",
  "visual_proof",
  "long_division",
  "vertical_arithmetic",
  "sticks_math",
  "balance_scale",
  "number_line",
  "coordinate_graph",
  "pause_challenge",
]);

/**
 * Checks project pacing against YouTube retention best practices (hook length, dead-frame risk, interactive outro).
 */
export function auditProjectRetention(project: MathProject): RetentionAuditTip[] {
  const tips: RetentionAuditTip[] = [];
  if (!project.slides || project.slides.length === 0) return tips;

  const first = project.slides[0];
  const firstDur = getEffectiveSlideDuration(first, project.brand.audioSettings);
  if (firstDur > 4.8 && first.layout === "hero_hook") {
    tips.push({
      slideIndex: 0,
      message: `المشهد الافتتاحي مدته ${firstDur.toFixed(1)}ث — في يوتيوب يفضّل أن يكون الخطاف ≤ 4ث لتفادي هبوط المشاهدين.`,
    });
  }

  project.slides.forEach((slide, idx) => {
    const dur = getEffectiveSlideDuration(slide, project.brand.audioSettings);
    if (dur > 8.5 && !DYNAMIC_LAYOUTS.has(slide.layout)) {
      tips.push({
        slideIndex: idx,
        message: `المشهد ${idx + 1} (${slide.title || slide.layout}) طويل نسبياً (${dur.toFixed(1)}ث) بدون حركة خطوات متتابعة — يمكنك تقسيمه أو تحويله لـ live_solve.`,
      });
    }
  });

  const hasChallenge = project.slides.some(
    (s) =>
      s.layout === "challenge_outro" ||
      s.layout === "pause_challenge" ||
      s.layout === "viral_puzzle"
  );
  if (!hasChallenge && project.slides.length >= 3) {
    tips.push({
      message: "لا يوجد مشهد «تحدي/توقف للتفكير» في النهاية — إضافة تحدٍّ أخير يضاعف التعليقات والإكمال.",
    });
  }

  return tips.slice(0, 3);
}


