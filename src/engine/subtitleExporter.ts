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
