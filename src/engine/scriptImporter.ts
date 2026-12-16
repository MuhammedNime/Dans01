import type { LiveSolveStep, MathProject, MathSlide, SlideLayout, SlideTheme } from "../types";

const MATH_LINE_RE =
  /(?:[=+\-×÷*/^√]|\\frac|\\sqrt|\\left|\\right|\b[a-zA-Z]\s*(?:[=+\-^]|$))/.source;

function looksLikeMathFormula(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  const hasMathOp = new RegExp(MATH_LINE_RE).test(trimmed);
  if (!hasMathOp) return false;

  const arabicWords = trimmed.match(/[\u0600-\u06FF]{2,}/g) || [];
  // Pure formula or compact symbolic relation (e.g. "x + 3 = 7", "المساحة = الطول × العرض")
  if (arabicWords.length <= 3) return true;
  if (/^[A-Za-z0-9٠-٩√(\\[{].*[=+\-×÷*/^].*/.test(trimmed) && arabicWords.length <= 4) {
    return true;
  }
  return false;
}

function splitChunkIntoProseAndMath(chunkLines: string[]): {
  heading: string;
  formulas: string[];
  narration: string;
} {
  const cleaned = chunkLines.map((l) => l.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return { heading: "مشهد جديد", formulas: [], narration: "" };
  }

  let heading = "";
  const startIdx = /^#{1,4}\s+/.test(cleaned[0]) || cleaned[0].endsWith(":") ? 1 : 0;
  if (startIdx === 1) {
    heading = cleaned[0].replace(/^#{1,4}\s+/, "").replace(/:$/, "").trim();
  }

  const formulas: string[] = [];
  const proseParts: string[] = [];

  for (let i = startIdx; i < cleaned.length; i++) {
    const line = cleaned[i]
      .replace(/^[-*•]\s+/, "")
      .replace(/^\d+[.)\-:]\s+/, "")
      .trim();
    if (!line) continue;

    if (looksLikeMathFormula(line)) {
      formulas.push(line);
    } else {
      // Check if an inline colon introduces a short formula, e.g. "المعادلة: 2x + 4 = 10"
      const colonParts = line.split(/[:：]\s*/);
      if (colonParts.length === 2 && looksLikeMathFormula(colonParts[1])) {
        if (colonParts[0].trim()) proseParts.push(colonParts[0].trim());
        formulas.push(colonParts[1].trim());
      } else {
        proseParts.push(line);
      }
    }
  }

  if (!heading) {
    const firstProse = proseParts[0] || formulas[0] || "خطوة الشرح";
    heading =
      firstProse.length > 44
        ? firstProse.split(/\s+/).slice(0, 6).join(" ")
        : firstProse;
  }

  const narration =
    proseParts.join(" ").trim() ||
    (formulas.length > 0 ? `نلاحظ العلاقة التالية: ${formulas.join(" ، ثم ")}` : heading);

  return { heading, formulas, narration };
}

function segmentRawScript(rawText: string): string[][] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Prefer explicit paragraph breaks if present
  const doubleNewlineBlocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);

  if (doubleNewlineBlocks.length >= 2) {
    return doubleNewlineBlocks.slice(0, 30);
  }

  // Fallback: split on headings, numbered bullets, or sentence groups
  const rawLines = normalized.split("\n").map((l) => l.trim()).filter(Boolean);
  if (rawLines.length >= 2) {
    const groups: string[][] = [];
    let current: string[] = [];
    for (const line of rawLines) {
      const startsNewSection =
        /^(?:#{1,4}\s+|\d+[.)\-:]\s+|[١-٩][.)\-:]\s+|[-*•]\s+|(?:أولاً|ثانياً|ثالثاً|رابعاً|خامساً|المقدمة|القاعدة|مثال|الخطوة|الخلاصة|تحدي))/.test(
          line
        );
      if (startsNewSection && current.length > 0) {
        groups.push(current);
        current = [line];
      } else {
        current.push(line);
        if (current.length >= 3) {
          groups.push(current);
          current = [];
        }
      }
    }
    if (current.length > 0) groups.push(current);
    if (groups.length >= 2) return groups.slice(0, 30);
  }

  // Fallback for single long paragraph: split cleanly by punctuation into 2-sentence slides
  const sentences = normalized
    .split(/(?<=[.!؟])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks: string[][] = [];
  for (let i = 0; i < sentences.length; i += 2) {
    chunks.push(sentences.slice(i, i + 2));
  }
  return chunks.slice(0, 30);
}

export function parseScriptTextToSlides(params: {
  rawText: string;
  titleHint?: string;
  startFromZero?: boolean;
  baseTheme?: SlideTheme;
}): { title: string; slides: MathSlide[] } {
  const blocks = segmentRawScript(params.rawText);
  const ts = Date.now();
  const baseTheme: SlideTheme = params.baseTheme || "light";

  if (blocks.length === 0) {
    return {
      title: params.titleHint?.trim() || "فيديو من النص المستورد",
      slides: [],
    };
  }

  const parsedBlocks = blocks.map(splitChunkIntoProseAndMath);
  const derivedTitle =
    params.titleHint?.trim() ||
    parsedBlocks[0].heading ||
    "درس من النص المستورد";

  const slides: MathSlide[] = parsedBlocks.map((blk, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === parsedBlocks.length - 1 && parsedBlocks.length >= 3;
    const theme: SlideTheme = idx % 2 === 0 ? baseTheme : baseTheme === "light" ? "dark" : "light";

    let layout: SlideLayout = "step_equation";
    if (isFirst) {
      layout = "hero_hook";
    } else if (
      isLast &&
      (/[؟?]/.test(blk.narration + blk.heading) || /تحدي|اختبر|احسب|جرب/.test(blk.narration + blk.heading))
    ) {
      layout = "challenge_outro";
    } else if (blk.formulas.length >= 2) {
      layout = "live_solve";
    }

    const mainExpression = blk.formulas[0] || "";
    const secondaryExpression = blk.formulas[1] || "";

    let liveSolveSteps: LiveSolveStep[] | undefined;
    if (layout === "live_solve") {
      liveSolveSteps = blk.formulas.slice(0, 6).map((f, fIdx, arr) => ({
        expr: f,
        propertyLabel: fIdx === arr.length - 1 ? "النتيجة" : `خطوة ${fIdx + 1}`,
        isFinalAnswer: fIdx === arr.length - 1,
      }));
    }

    const steps =
      layout === "step_equation" && blk.formulas.length > 2
        ? blk.formulas.slice(1, 5).map((f, fIdx) => ({
            expr: f,
            note: `خطوة ${fIdx + 1}`,
          }))
        : undefined;

    const wordCount = blk.narration.split(/\s+/).filter(Boolean).length;
    const durationSec = Math.max(3.2, Math.min(11, 1.8 + wordCount * 0.36));

    return {
      id: `slide-imp-${ts}-${idx + 1}`,
      layout,
      theme,
      kicker: isFirst
        ? params.startFromZero !== false
          ? "تأسيس من الصفر"
          : "مقدمة الدرس"
        : isLast
          ? "الخلاصة والتطبيق"
          : `الخطوة ${idx}`,
      title: blk.heading,
      mainExpression,
      secondaryExpression,
      badgeText: isFirst ? "فيديو واحد متكامل" : "",
      narration: blk.narration,
      steps,
      ...(liveSolveSteps ? { visualData: { liveSolveSteps } } : {}),
      durationSec: Number(durationSec.toFixed(1)),
    };
  });

  return { title: derivedTitle, slides };
}

export function buildScriptAiApprovedPlan(params: {
  rawText: string;
  titleHint?: string;
  startFromZero?: boolean;
}): { topic: string; approvedPlan: string; suggestedSlideCount: number } {
  const blocks = segmentRawScript(params.rawText);
  const title = params.titleHint?.trim() || "تحويل النص الجاهز إلى فيديو رياضيات";
  const count = Math.max(4, Math.min(35, blocks.length + (params.startFromZero !== false ? 2 : 1)));

  const approvedPlan = [
    `المطلوب تحويل النص/السكريبت الجاهز التالي حرفياً وبأمانة رياضية إلى فيديو واحد منسّق بصرياً:`,
    params.startFromZero !== false
      ? `ابدأ بمشهد افتتاحي جذاب يليه تأسيس من الصفر للقاعدة والرموز الواردة في النص قبل الدخول في الأمثلة.`
      : `حافظ على التسلسل المباشر الوارد في النص مع رسوم وحل تفاعلي واضح.`,
    `التزم بالأرقام والمعادلات والأفكار الموجودة في النص التالي مع صياغة تعليق صوتي عربي سلس ومشاهد مرئية مناسبة:`,
    `--- النص المستورد ---\n${params.rawText.trim().slice(0, 6000)}`,
  ].join("\n\n");

  return {
    topic: title,
    approvedPlan,
    suggestedSlideCount: count,
  };
}

export function applyImportedSlidesToProject(
  current: MathProject,
  imported: { title: string; slides: MathSlide[] }
): MathProject {
  return {
    ...current,
    id: `proj-${Date.now()}`,
    title: imported.title,
    createdAt: new Date().toISOString(),
    slides: imported.slides,
  };
}
