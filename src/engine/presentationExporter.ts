import { jsPDF } from "jspdf";
import PptxGenJS from "pptxgenjs";
import type { ChannelBrand, MathProject, MathSlide, VideoAspectRatio } from "../types";
import { getExportDimensions, resolveAspectRatio } from "./aspectRatio";
import { renderSlideFrame } from "./canvasRenderer";
import {
  drawRichMath,
  localizeMathString,
  matchChallengeOptionIndex,
  measureRichMathBox,
} from "./mathNotation";
import { getEffectiveSlideDuration } from "./slideTiming";
import { resolveFontFamilies } from "./visualDirector";

export interface DocumentExportResult {
  blob: Blob;
  mimeType: string;
  extension: "pdf" | "pptx";
}

interface RenderedSlideAsset {
  slide: MathSlide;
  index: number;
  dataUrl: string;
  width: number;
  height: number;
}

async function loadAvatarImage(dataUrl?: string): Promise<HTMLImageElement | null> {
  if (!dataUrl) return null;
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function resolveCaptureTimestamp(slide: MathSlide, brand: ChannelBrand): number {
  const dur = getEffectiveSlideDuration(slide, brand.audioSettings);
  // Ensure timed reveals (e.g., countdown challenge answer flip) are fully shown on static slides
  if (slide.layout === "challenge_outro" && slide.visualData?.challengeAnswer?.trim()) {
    const cSec = Math.max(2, Math.min(6, Math.round(slide.visualData?.challengeCountdownSec || 3)));
    return Math.max(dur, cSec + 1.1);
  }
  return dur;
}

function sanitizeExpressionForNotes(expr: string | undefined, mode: ChannelBrand["notationMode"]): string {
  if (!expr) return "";
  return localizeMathString(expr, mode || "latin").trim();
}

function buildSlideSpeakerNotes(
  project: MathProject,
  slide: MathSlide,
  index: number,
  total: number
): string {
  const mode = project.brand.notationMode || "latin";
  const lines: string[] = [];

  lines.push(`الشريحة ${index + 1} من ${total}: ${slide.title || slide.kicker || "شرح"}`);
  if (slide.kicker && slide.kicker !== slide.title) {
    lines.push(`التصنيف: ${slide.kicker}`);
  }

  if (index === 0 && project.questionAnalysis?.foundationalRule) {
    lines.push("");
    lines.push(`القاعدة التأسيسية: ${project.questionAnalysis.foundationalRule}`);
  }

  const main = sanitizeExpressionForNotes(slide.mainExpression, mode);
  if (main) {
    lines.push("");
    lines.push(`العبارة الرئيسية: ${main}`);
  }
  const sec = sanitizeExpressionForNotes(slide.secondaryExpression, mode);
  if (sec) {
    lines.push(`التوضيح الإضافي: ${sec}`);
  }

  if (slide.steps && slide.steps.length > 0) {
    lines.push("");
    lines.push("الخطوات:");
    slide.steps.forEach((st, idx) => {
      const expr = sanitizeExpressionForNotes(st.expr, mode);
      const note = st.note ? ` (${st.note})` : "";
      lines.push(`${idx + 1}. ${expr}${note}`);
    });
  } else if (slide.visualData?.liveSolveSteps && slide.visualData.liveSolveSteps.length > 0) {
    lines.push("");
    lines.push("خطوات الحل:");
    slide.visualData.liveSolveSteps.forEach((st, idx) => {
      const expr = sanitizeExpressionForNotes(st.expr, mode);
      const note = st.note || st.propertyLabel ? ` (${st.note || st.propertyLabel})` : "";
      lines.push(`${idx + 1}. ${expr}${note}`);
    });
  } else if (slide.visualData?.morphStages && slide.visualData.morphStages.length > 0) {
    lines.push("");
    lines.push("مراحل التحويل:");
    slide.visualData.morphStages.forEach((st, idx) => {
      const expr = sanitizeExpressionForNotes(st.expr, mode);
      const note = st.note ? ` (${st.note})` : "";
      lines.push(`${idx + 1}. ${expr}${note}`);
    });
  }

  if (slide.layout === "challenge_outro" && slide.visualData?.challengeAnswer) {
    lines.push("");
    lines.push(
      `إجابة التحدي: ${sanitizeExpressionForNotes(slide.visualData.challengeAnswer, mode)}`
    );
  }

  if (slide.narration?.trim()) {
    lines.push("");
    lines.push("نص المعلم / الشرح:");
    lines.push(slide.narration.trim());
  }

  if (index === total - 1 && project.questionAnalysis?.exactFinalAnswer) {
    lines.push("");
    lines.push(`الخلاصة النهائية: ${project.questionAnalysis.exactFinalAnswer}`);
  }

  return lines.join("\n");
}

async function renderProjectSlideFrames(
  project: MathProject,
  onProgress: (percent: number, statusText: string) => void,
  imageMime: "image/jpeg" | "image/png" = "image/jpeg"
): Promise<RenderedSlideAsset[]> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const avatarImage = await loadAvatarImage(project.brand.avatarDataUrl);
  const dims = getExportDimensions(project.aspectRatio, project.exportQuality);

  const canvas = document.createElement("canvas");
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذّر تهيئة لوحة الرسم لتصدير العرض.");
  }

  // Keep studio branding & header clean on static slides without truncated karaoke video subtitles
  const presentationBrand: ChannelBrand = {
    ...project.brand,
    overlaySettings: {
      ...project.brand.overlaySettings,
      showCaptions: false,
      showProgressBar: false,
    },
  };

  const assets: RenderedSlideAsset[] = [];
  const total = project.slides.length;
  let runningTime = 0;

  for (let i = 0; i < total; i++) {
    const slide = project.slides[i];
    const captureSec = resolveCaptureTimestamp(slide, presentationBrand);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, dims.width, dims.height);
    ctx.scale(dims.scaleX, dims.scaleY);
    renderSlideFrame(
      ctx,
      slide,
      i,
      total,
      presentationBrand,
      captureSec,
      avatarImage,
      runningTime + captureSec,
      project.aspectRatio,
      project.slides
    );
    ctx.restore();

    const dataUrl =
      imageMime === "image/png"
        ? canvas.toDataURL("image/png")
        : canvas.toDataURL("image/jpeg", 0.94);
    assets.push({
      slide,
      index: i,
      dataUrl,
      width: dims.width,
      height: dims.height,
    });

    runningTime += captureSec;
    const pct = Math.min(78, Math.round(10 + ((i + 1) / Math.max(1, total)) * 68));
    onProgress(pct, `تجهيز الشريحة ${i + 1} من ${total}...`);
    await new Promise((r) => setTimeout(r, 0));
  }

  return assets;
}

function wrapRtlLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r/g, "").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawSummaryRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/**
 * Renders crisp Arabic RTL study-sheet summary page(s) onto A4-proportioned Canvas
 * so Arabic glyphs and mathematical text never break inside jsPDF.
 */
function renderStudySummaryPages(project: MathProject): { dataUrl: string; width: number; height: number }[] {
  const pageW = 1240;
  const pageH = 1754;
  const marginX = 76;
  const contentW = pageW - marginX * 2;
  const bottomLimit = pageH - 96;
  const fontPair = resolveFontFamilies(project.brand.visualStyle?.fontPreset);
  const sans = fontPair.canvasSans;
  const mode = project.brand.notationMode || "latin";

  const pages: { dataUrl: string; width: number; height: number }[] = [];

  const createPageCanvas = (pageNumber: number) => {
    const c = document.createElement("canvas");
    c.width = pageW;
    c.height = pageH;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("تعذّر إنشاء صفحة ملخص الدرس.");

    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, pageW, pageH);

    // Top accent bar
    ctx.fillStyle = "#DC2626";
    ctx.fillRect(0, 0, pageW, 12);

    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";

    let cursorY = 58;
    if (pageNumber === 1) {
      ctx.fillStyle = "#64748B";
      ctx.font = `700 22px ${sans}`;
      const brandLabel = project.brand.channelName?.trim() || "ملخص الدرس التعليمي";
      ctx.fillText(brandLabel, pageW - marginX, cursorY);

      cursorY += 38;
      ctx.fillStyle = "#0F172A";
      ctx.font = `800 38px ${sans}`;
      const titleLines = wrapRtlLines(ctx, project.title || "درس الرياضيات", contentW);
      for (const tl of titleLines) {
        ctx.fillText(tl, pageW - marginX, cursorY);
        cursorY += 50;
      }

      if (project.questionAnalysis?.mathDomain) {
        ctx.fillStyle = "#475569";
        ctx.font = `600 21px ${sans}`;
        ctx.fillText(`المجال: ${project.questionAnalysis.mathDomain}`, pageW - marginX, cursorY + 4);
        cursorY += 36;
      }

      cursorY += 12;
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginX, cursorY);
      ctx.lineTo(pageW - marginX, cursorY);
      ctx.stroke();
      cursorY += 28;
    } else {
      ctx.fillStyle = "#64748B";
      ctx.font = `700 22px ${sans}`;
      ctx.fillText(`${project.title || "ملخص الدرس"} — تابع الملخص`, pageW - marginX, cursorY);
      cursorY += 52;
    }

    // Footer helper drawn right before exporting page
    return { c, ctx, startY: cursorY };
  };

  const finalizePage = (c: HTMLCanvasElement, ctx: CanvasRenderingContext2D, pageNum: number) => {
    ctx.save();
    ctx.direction = "rtl";
    ctx.fillStyle = "#94A3B8";
    ctx.font = `600 18px ${sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(`ورقة ملخص ومراجعة — صفحة ${pageNum}`, pageW / 2, pageH - 36);
    ctx.restore();
    pages.push({
      dataUrl: c.toDataURL("image/jpeg", 0.92),
      width: pageW,
      height: pageH,
    });
  };

  let pageNum = 1;
  let { c, ctx, startY } = createPageCanvas(pageNum);
  let y = startY;

  const ensureSpace = (neededH: number) => {
    if (y + neededH > bottomLimit) {
      finalizePage(c, ctx, pageNum);
      pageNum += 1;
      const next = createPageCanvas(pageNum);
      c = next.c;
      ctx = next.ctx;
      y = next.startY;
    }
  };

  // Highlighted Rule & Final Answer boxes if available
  const qa = project.questionAnalysis;
  if (qa?.foundationalRule?.trim()) {
    ctx.font = `600 23px ${sans}`;
    const ruleLines = wrapRtlLines(ctx, qa.foundationalRule.trim(), contentW - 56);
    const boxH = 58 + ruleLines.length * 34 + 18;
    ensureSpace(boxH + 20);
    drawSummaryRoundedBox(ctx, marginX, y, contentW, boxH, 16, "#FFFBEB", "#FCD34D");
    ctx.fillStyle = "#B45309";
    ctx.font = `800 22px ${sans}`;
    ctx.fillText("القاعدة الأساسية للدرس", pageW - marginX - 28, y + 20);
    ctx.fillStyle = "#1E293B";
    ctx.font = `600 23px ${sans}`;
    let ry = y + 58;
    for (const rl of ruleLines) {
      ctx.fillText(rl, pageW - marginX - 28, ry);
      ry += 34;
    }
    y += boxH + 20;
  }

  if (qa?.exactFinalAnswer?.trim()) {
    ctx.font = `700 23px ${sans}`;
    const ansLines = wrapRtlLines(ctx, qa.exactFinalAnswer.trim(), contentW - 56);
    const boxH = 56 + ansLines.length * 34 + 16;
    ensureSpace(boxH + 20);
    drawSummaryRoundedBox(ctx, marginX, y, contentW, boxH, 16, "#ECFDF5", "#6EE7B7");
    ctx.fillStyle = "#047857";
    ctx.font = `800 22px ${sans}`;
    ctx.fillText("النتيجة النهائية المعتمدة", pageW - marginX - 28, y + 18);
    ctx.fillStyle = "#064E3B";
    ctx.font = `700 23px ${sans}`;
    let ay = y + 54;
    for (const al of ansLines) {
      ctx.fillText(al, pageW - marginX - 28, ay);
      ay += 34;
    }
    y += boxH + 24;
  }

  // Slide-by-slide notes
  ensureSpace(64);
  ctx.fillStyle = "#0F172A";
  ctx.font = `800 26px ${sans}`;
  ctx.fillText("تفصيل المشاهد ونصوص الشرح", pageW - marginX, y);
  y += 44;

  project.slides.forEach((slide, idx) => {
    const headerText = `${idx + 1}. ${slide.title || slide.kicker || `المشهد ${idx + 1}`}`;
    const exprParts: string[] = [];
    if (slide.mainExpression?.trim()) {
      exprParts.push(sanitizeExpressionForNotes(slide.mainExpression, mode));
    }
    if (slide.secondaryExpression?.trim()) {
      exprParts.push(sanitizeExpressionForNotes(slide.secondaryExpression, mode));
    }
    if (slide.steps && slide.steps.length > 0) {
      slide.steps.forEach((st) => {
        const sExpr = sanitizeExpressionForNotes(st.expr, mode);
        if (sExpr) exprParts.push(`• ${sExpr}${st.note ? ` — ${st.note}` : ""}`);
      });
    } else if (slide.visualData?.liveSolveSteps && slide.visualData.liveSolveSteps.length > 0) {
      slide.visualData.liveSolveSteps.forEach((st) => {
        const sExpr = sanitizeExpressionForNotes(st.expr, mode);
        if (sExpr) exprParts.push(`• ${sExpr}${st.note ? ` — ${st.note}` : ""}`);
      });
    } else if (slide.visualData?.morphStages && slide.visualData.morphStages.length > 0) {
      slide.visualData.morphStages.forEach((st) => {
        const sExpr = sanitizeExpressionForNotes(st.expr, mode);
        if (sExpr) exprParts.push(`• ${sExpr}${st.note ? ` — ${st.note}` : ""}`);
      });
    }
    if (slide.layout === "challenge_outro" && slide.visualData?.challengeAnswer) {
      exprParts.push(
        `الإجابة: ${sanitizeExpressionForNotes(slide.visualData.challengeAnswer, mode)}`
      );
    }

    const innerMaxW = contentW - 48;
    ctx.font = `800 22px ${sans}`;
    const hLines = wrapRtlLines(ctx, headerText, innerMaxW);
    ctx.font = `600 20px ${sans}`;
    const eLines = exprParts.length > 0 ? wrapRtlLines(ctx, exprParts.join("   |   "), innerMaxW) : [];
    ctx.font = `500 21px ${sans}`;
    const nLines = slide.narration?.trim()
      ? wrapRtlLines(ctx, slide.narration.trim(), innerMaxW)
      : [];

    const cardH =
      20 +
      hLines.length * 30 +
      (eLines.length > 0 ? 8 + eLines.length * 28 : 0) +
      (nLines.length > 0 ? 8 + nLines.length * 30 : 0) +
      20;

    ensureSpace(cardH + 16);
    drawSummaryRoundedBox(ctx, marginX, y, contentW, cardH, 14, "#FFFFFF", "#CBD5E1");

    let cy = y + 18;
    ctx.fillStyle = "#0F172A";
    ctx.font = `800 22px ${sans}`;
    for (const hl of hLines) {
      ctx.fillText(hl, pageW - marginX - 24, cy);
      cy += 30;
    }

    if (eLines.length > 0) {
      cy += 6;
      ctx.fillStyle = "#DC2626";
      ctx.font = `700 20px ${sans}`;
      for (const el of eLines) {
        ctx.fillText(el, pageW - marginX - 24, cy);
        cy += 28;
      }
    }

    if (nLines.length > 0) {
      cy += 6;
      ctx.fillStyle = "#334155";
      ctx.font = `500 21px ${sans}`;
      for (const nl of nLines) {
        ctx.fillText(nl, pageW - marginX - 24, cy);
        cy += 30;
      }
    }

    y += cardH + 16;
  });

  finalizePage(c, ctx, pageNum);
  return pages;
}

export async function exportProjectPdf(
  project: MathProject,
  onProgress: (percent: number, statusText: string) => void
): Promise<DocumentExportResult> {
  onProgress(5, "تحضير الشرائح لملف PDF...");
  const frames = await renderProjectSlideFrames(project, onProgress);
  if (frames.length === 0) {
    throw new Error("لا توجد شرائح لتصديرها إلى PDF.");
  }

  onProgress(82, "بناء صفحات PDF عالية الدقة...");
  const first = frames[0];
  const ptScale = 0.5;
  const slideW = Math.round(first.width * ptScale);
  const slideH = Math.round(first.height * ptScale);
  const slideOrient = slideW >= slideH ? "landscape" : "portrait";

  const pdf = new jsPDF({
    orientation: slideOrient,
    unit: "pt",
    format: [slideW, slideH],
    compress: true,
  });

  pdf.setProperties({
    title: project.title || "ملخص درس رياضيات",
    subject: project.questionAnalysis?.mathDomain || "الرياضيات",
    creator: project.brand.channelName || "استوديو الرياضيات",
  });

  frames.forEach((frame, idx) => {
    if (idx > 0) {
      pdf.addPage([slideW, slideH], slideOrient);
    }
    pdf.addImage(frame.dataUrl, "JPEG", 0, 0, slideW, slideH, undefined, "FAST");
  });

  onProgress(90, "إضافة ورقة الملخص والشرح المكتوب...");
  await new Promise((r) => setTimeout(r, 0));

  const summaryPages = renderStudySummaryPages(project);
  for (const sp of summaryPages) {
    const sumW = Math.round(sp.width * 0.48);
    const sumH = Math.round(sp.height * 0.48);
    pdf.addPage([sumW, sumH], "portrait");
    pdf.addImage(sp.dataUrl, "JPEG", 0, 0, sumW, sumH, undefined, "FAST");
  }

  onProgress(97, "حفظ ملف PDF...");
  const blob = pdf.output("blob");
  onProgress(100, "تم تجهيز ملف PDF بنجاح!");
  return {
    blob,
    mimeType: "application/pdf",
    extension: "pdf",
  };
}

function getPptxLayoutDimensions(ratio?: VideoAspectRatio): { width: number; height: number } {
  const resolved = resolveAspectRatio(ratio);
  if (resolved === "16:9") return { width: 13.333, height: 7.5 };
  if (resolved === "1:1") return { width: 10, height: 10 };
  if (resolved === "4:5") return { width: 8, height: 10 };
  return { width: 7.5, height: 13.333 };
}

export async function exportProjectPptx(
  project: MathProject,
  onProgress: (percent: number, statusText: string) => void
): Promise<DocumentExportResult> {
  onProgress(5, "تحضير الشرائح لعرض PowerPoint...");
  const frames = await renderProjectSlideFrames(project, onProgress);
  if (frames.length === 0) {
    throw new Error("لا توجد شرائح لتصديرها إلى PowerPoint.");
  }

  onProgress(84, "تجميع شرائح PowerPoint وملاحظات المعلم...");
  const pptx = new PptxGenJS();
  const dims = getPptxLayoutDimensions(project.aspectRatio);
  pptx.defineLayout({ name: "STUDIO_RATIO", width: dims.width, height: dims.height });
  pptx.layout = "STUDIO_RATIO";
  pptx.rtlMode = true;
  pptx.title = project.title || "عرض درس رياضيات";
  pptx.subject = project.questionAnalysis?.mathDomain || "الرياضيات";
  pptx.author = project.brand.channelName || "استوديو الرياضيات";

  const total = frames.length;
  for (const frame of frames) {
    const pptSlide = pptx.addSlide();
    pptSlide.addImage({
      data: frame.dataUrl,
      x: 0,
      y: 0,
      w: "100%",
      h: "100%",
    });
    const notes = buildSlideSpeakerNotes(project, frame.slide, frame.index, total);
    if (notes.trim()) {
      pptSlide.addNotes(notes);
    }
  }

  onProgress(95, "حفظ ملف .pptx...");
  const rawOutput = await pptx.write({ outputType: "blob" });
  const blob =
    rawOutput instanceof Blob
      ? rawOutput
      : new Blob([rawOutput as ArrayBuffer], {
          type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        });

  onProgress(100, "تم تجهيز عرض PowerPoint بنجاح!");
  return {
    blob,
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extension: "pptx",
  };
}

interface WorksheetItem {
  index: number;
  kind: "challenge" | "find_mistake" | "exercise";
  title: string;
  promptText: string;
  mathExpr?: string;
  options?: string[];
  correctIndex: number;
  finalAnswer: string;
  solutionSteps: string[];
  mistakeIndex?: number;
  mistakeSteps?: string[];
  explanationNote?: string;
}

function normalizeExprKey(raw: string | undefined): string {
  return (raw || "")
    .replace(/[\s${}]+/g, "")
    .replace(/\\(?:times|cdot)/g, "*")
    .replace(/×/g, "*")
    .replace(/÷|\\div/g, "/")
    .replace(/−/g, "-")
    .toLowerCase();
}

function extractSlideFinalAnswer(slide: MathSlide): string {
  const vd = slide.visualData;
  if (slide.layout === "challenge_outro" && vd?.challengeAnswer?.trim()) {
    return vd.challengeAnswer.trim();
  }
  if (slide.layout === "find_mistake" && vd?.correctionText?.trim()) {
    return vd.correctionText.trim();
  }
  if (vd?.liveSolveSteps && vd.liveSolveSteps.length > 0) {
    const finalStep =
      vd.liveSolveSteps.find((st) => st.isFinalAnswer) ||
      vd.liveSolveSteps[vd.liveSolveSteps.length - 1];
    if (finalStep?.expr?.trim()) return finalStep.expr.trim();
  }
  if (vd?.morphStages && vd.morphStages.length > 0) {
    const lastStage = vd.morphStages[vd.morphStages.length - 1];
    if (lastStage?.expr?.trim()) return lastStage.expr.trim();
  }
  if (vd?.quadraticCross?.factoredExpr?.trim()) {
    return vd.quadraticCross.factoredExpr.trim();
  }
  if (vd?.termBreakdown?.finalValue?.trim() || vd?.termBreakdown?.factoredExpr?.trim()) {
    return (vd.termBreakdown.finalValue || vd.termBreakdown.factoredExpr || "").trim();
  }
  if (vd?.sequencePattern?.revealedLast?.trim()) {
    return vd.sequencePattern.revealedLast.trim();
  }
  if (vd?.verticalArithmetic?.result?.trim()) {
    return vd.verticalArithmetic.result.trim();
  }
  if (vd?.longDivision?.quotient?.trim()) {
    return vd.longDivision.finalRemainder?.trim()
      ? `${vd.longDivision.quotient.trim()} (الباقي ${vd.longDivision.finalRemainder.trim()})`
      : vd.longDivision.quotient.trim();
  }
  if (vd?.sideC?.trim() && vd.sideC.trim() !== "?") {
    return vd.sideC.trim();
  }
  if (slide.steps && slide.steps.length > 0) {
    const lastExpr = slide.steps[slide.steps.length - 1]?.expr?.trim();
    if (lastExpr) return lastExpr;
  }
  if (slide.secondaryExpression?.trim()) {
    return slide.secondaryExpression.trim();
  }
  return "";
}

function extractSlideSolutionSteps(slide: MathSlide): string[] {
  const out: string[] = [];
  const vd = slide.visualData;

  if (vd?.liveSolveSteps && vd.liveSolveSteps.length > 0) {
    vd.liveSolveSteps.forEach((st) => {
      const expr = st.expr?.trim();
      const note = (st.note || st.propertyLabel || "").trim();
      if (expr) out.push(note ? `${expr}  (${note})` : expr);
      else if (note) out.push(note);
    });
  } else if (vd?.morphStages && vd.morphStages.length > 0) {
    vd.morphStages.forEach((st) => {
      const expr = st.expr?.trim();
      const note = st.note?.trim();
      if (expr) out.push(note ? `${expr}  (${note})` : expr);
      else if (note) out.push(note);
    });
  } else if (slide.steps && slide.steps.length > 0) {
    slide.steps.forEach((st) => {
      const expr = st.expr?.trim();
      const note = st.note?.trim();
      if (expr) out.push(note ? `${expr}  (${note})` : expr);
      else if (note) out.push(note);
    });
  } else if (vd?.traditionalLines && vd.traditionalLines.length > 0) {
    vd.traditionalLines.forEach((l) => {
      if (l.trim()) out.push(l.trim());
    });
    if (vd.shortcutLine?.trim()) {
      out.push(`الطريقة السريعة: ${vd.shortcutLine.trim()}`);
    }
  } else if (slide.narration?.trim()) {
    out.push(slide.narration.trim());
  }

  return out.slice(0, 6);
}

function extractWorksheetItems(project: MathProject): WorksheetItem[] {
  const items: WorksheetItem[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: Omit<WorksheetItem, "index">) => {
    const key = normalizeExprKey(item.mathExpr || item.title);
    if (key && seenKeys.has(key) && item.kind !== "challenge" && item.kind !== "find_mistake") {
      return;
    }
    if (key) seenKeys.add(key);
    items.push({ ...item, index: items.length + 1 });
  };

  // Prioritize interactive challenges & mistake-discovery slides first or preserve lesson flow?
  // Preserving lesson flow feels natural for students, while making sure challenge & find_mistake are always included.
  for (const slide of project.slides) {
    if (slide.layout === "challenge_outro") {
      const options = (slide.visualData?.challengeOptions || [])
        .map((o) => o.trim())
        .filter(Boolean)
        .slice(0, 4);
      const ans = extractSlideFinalAnswer(slide);
      const correctIdx = options.length > 0 ? matchChallengeOptionIndex(options, ans) : -1;
      pushUnique({
        kind: "challenge",
        title: slide.title?.trim() || "تحدّي التفكير",
        promptText: "اختر الإجابة الصحيحة أو اكتب خطوات الحل:",
        mathExpr: slide.mainExpression?.trim() || slide.secondaryExpression?.trim(),
        options: options.length >= 2 ? options : undefined,
        correctIndex: correctIdx,
        finalAnswer: ans || slide.secondaryExpression?.trim() || "انظر الشرح في الدرس",
        solutionSteps: extractSlideSolutionSteps(slide),
        explanationNote: slide.narration?.trim(),
      });
      continue;
    }

    if (slide.layout === "find_mistake") {
      const mSteps = (slide.steps || []).map((s) => s.expr.trim()).filter(Boolean);
      const mIdx = slide.visualData?.mistakeLineIndex ?? 0;
      const corr = extractSlideFinalAnswer(slide);
      pushUnique({
        kind: "find_mistake",
        title: slide.title?.trim() || "اكتشف الخطأ وصوّبه",
        promptText: "حدّد السطر الذي يحتوي على خطأ رياضي في الحل التالي واكتب التصويب الصحيح:",
        mathExpr: slide.mainExpression?.trim(),
        correctIndex: -1,
        finalAnswer: corr || "راجع السطر المصوّب",
        mistakeIndex: mIdx,
        mistakeSteps: mSteps,
        solutionSteps: corr ? [`التصويب الصحيح: ${corr}`] : extractSlideSolutionSteps(slide),
        explanationNote:
          mSteps[mIdx] !== undefined
            ? `الخطأ في السطر رقم (${mIdx + 1}): ${mSteps[mIdx]}`
            : undefined,
      });
      continue;
    }

    const expr = slide.mainExpression?.trim();
    const ans = extractSlideFinalAnswer(slide);
    const steps = extractSlideSolutionSteps(slide);

    const isPracticeLayout =
      slide.layout === "step_equation" ||
      slide.layout === "equation_morph" ||
      slide.layout === "live_solve" ||
      slide.layout === "long_division" ||
      slide.layout === "vertical_arithmetic" ||
      slide.layout === "sticks_math" ||
      slide.layout === "right_triangle" ||
      slide.layout === "geometry_angles" ||
      slide.layout === "quadratic_cross" ||
      slide.layout === "term_breakdown" ||
      slide.layout === "balance_scale" ||
      slide.layout === "split_compare" ||
      slide.layout === "sequence_pattern" ||
      slide.layout === "area_model";

    if (isPracticeLayout && (expr || ans)) {
      pushUnique({
        kind: "exercise",
        title: slide.title?.trim() || slide.kicker?.trim() || "تمرين تطبيقي",
        promptText:
          slide.layout === "sequence_pattern"
            ? "أكمل النمط التالي وأوجد العدد المفقود:"
            : slide.layout === "quadratic_cross" || slide.layout === "term_breakdown"
              ? "حلّل العبارة الرياضية التالية إلى عواملها:"
              : slide.layout === "right_triangle" || slide.layout === "geometry_angles"
                ? "أوجد القيمة المجهولة بناءً على المعطيات الهندسية:"
                : "أوجد الناتج أو حلّ المعادلة التالية موضحاً خطوات الحل:",
        mathExpr: expr || slide.title,
        correctIndex: -1,
        finalAnswer: ans || project.questionAnalysis?.exactFinalAnswer || "راجع خطوات الحل",
        solutionSteps: steps,
        explanationNote: slide.narration?.trim(),
      });
    }
  }

  // Ensure the core analyzed question from the lesson is included if items are sparse
  if (items.length < 2 && project.questionAnalysis?.coreQuestion?.trim()) {
    pushUnique({
      kind: "exercise",
      title: "المسألة الرئيسية في الدرس",
      promptText: project.questionAnalysis.coreQuestion.trim(),
      mathExpr: project.slides[0]?.mainExpression?.trim(),
      correctIndex: -1,
      finalAnswer:
        project.questionAnalysis.exactFinalAnswer?.trim() ||
        extractSlideFinalAnswer(project.slides[project.slides.length - 1] || project.slides[0]) ||
        "",
      solutionSteps: project.questionAnalysis.solvedStepsCheck
        ? project.questionAnalysis.solvedStepsCheck
            .split(/\n+/)
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 6)
        : [],
    });
  }

  // Final safety fallback so every project can generate a clean printable sheet
  if (items.length === 0) {
    project.slides.slice(0, 4).forEach((s) => {
      if (s.mainExpression?.trim() || s.title?.trim()) {
        pushUnique({
          kind: "exercise",
          title: s.title?.trim() || "تمرين",
          promptText: "اشرح العبارة التالية واكتب ناتجها النهائي:",
          mathExpr: s.mainExpression?.trim() || s.title,
          correctIndex: -1,
          finalAnswer: extractSlideFinalAnswer(s) || s.narration?.trim() || "—",
          solutionSteps: extractSlideSolutionSteps(s),
        });
      }
    });
  }

  return items;
}

function drawDashedWritingLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number
) {
  ctx.save();
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function renderStudentWorksheetPages(
  project: MathProject,
  items: WorksheetItem[]
): { dataUrl: string; width: number; height: number }[] {
  const pageW = 1240;
  const pageH = 1754;
  const marginX = 74;
  const contentW = pageW - marginX * 2;
  const bottomLimit = pageH - 96;
  const fontPair = resolveFontFamilies(project.brand.visualStyle?.fontPreset);
  const sans = fontPair.canvasSans;
  const mode = project.brand.notationMode || "latin";
  const optionLetters = mode === "arabic" ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];

  const pages: { dataUrl: string; width: number; height: number }[] = [];

  const createPageCanvas = (pageNumber: number) => {
    const c = document.createElement("canvas");
    c.width = pageW;
    c.height = pageH;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("تعذّر تهيئة صفحة ورقة العمل.");

    // Crisp print-friendly pure white sheet
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, pageW, pageH);

    // Top thin header stripe
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, pageW, 10);

    ctx.direction = "rtl";
    ctx.textBaseline = "top";

    let cursorY = 46;
    if (pageNumber === 1) {
      ctx.fillStyle = "#475569";
      ctx.font = `700 20px ${sans}`;
      ctx.textAlign = "right";
      const brandLabel = project.brand.channelName?.trim() || "قسم الرياضيات";
      ctx.fillText(brandLabel, pageW - marginX, cursorY);

      if (project.questionAnalysis?.mathDomain) {
        ctx.textAlign = "left";
        ctx.fillStyle = "#64748B";
        ctx.fillText(project.questionAnalysis.mathDomain, marginX, cursorY);
      }

      cursorY += 36;
      ctx.textAlign = "right";
      ctx.fillStyle = "#0F172A";
      ctx.font = `800 34px ${sans}`;
      const titleLines = wrapRtlLines(
        ctx,
        `ورقة عمل وتدريبات: ${project.title || "درس الرياضيات"}`,
        contentW
      );
      for (const tl of titleLines) {
        ctx.fillText(tl, pageW - marginX, cursorY);
        cursorY += 46;
      }

      // Student metadata strip
      cursorY += 8;
      drawSummaryRoundedBox(ctx, marginX, cursorY, contentW, 88, 12, "#F8FAFC", "#94A3B8");
      ctx.fillStyle = "#1E293B";
      ctx.font = `700 21px ${sans}`;
      ctx.textAlign = "right";
      ctx.fillText("اسم الطالب / الطالبة: ..................................................", pageW - marginX - 24, cursorY + 14);
      ctx.textAlign = "left";
      ctx.fillText("الشعبة / الصف: .........................", marginX + 24, cursorY + 14);

      ctx.textAlign = "right";
      ctx.fillText("التاريخ: ....... / ....... / 202...", pageW - marginX - 24, cursorY + 50);
      ctx.textAlign = "left";
      ctx.fillText(`الدرجة: ........ / ${items.length}`, marginX + 24, cursorY + 50);

      cursorY += 108;
    } else {
      ctx.textAlign = "right";
      ctx.fillStyle = "#475569";
      ctx.font = `700 21px ${sans}`;
      ctx.fillText(`ورقة عمل: ${project.title || "درس الرياضيات"} — تابع التمارين`, pageW - marginX, cursorY);
      cursorY += 46;
    }

    return { c, ctx, startY: cursorY };
  };

  const finalizePage = (c: HTMLCanvasElement, ctx: CanvasRenderingContext2D, pageNum: number) => {
    ctx.save();
    ctx.direction = "rtl";
    ctx.fillStyle = "#64748B";
    ctx.font = `600 18px ${sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(`ورقة عمل الطالب — صفحة ${pageNum}`, pageW / 2, pageH - 34);
    ctx.restore();
    pages.push({
      dataUrl: c.toDataURL("image/jpeg", 0.93),
      width: pageW,
      height: pageH,
    });
  };

  let pageNum = 1;
  let { c, ctx, startY } = createPageCanvas(pageNum);
  let y = startY;

  const ensureSpace = (neededH: number) => {
    if (y + neededH > bottomLimit) {
      finalizePage(c, ctx, pageNum);
      pageNum += 1;
      const next = createPageCanvas(pageNum);
      c = next.c;
      ctx = next.ctx;
      y = next.startY;
    }
  };

  // Optional foundational rule reminder box
  const rule = project.questionAnalysis?.foundationalRule?.trim();
  if (rule) {
    ctx.font = `600 21px ${sans}`;
    const ruleLines = wrapRtlLines(ctx, rule, contentW - 56);
    const boxH = 54 + ruleLines.length * 32 + 16;
    ensureSpace(boxH + 18);
    drawSummaryRoundedBox(ctx, marginX, y, contentW, boxH, 12, "#F8FAFC", "#CBD5E1");
    ctx.textAlign = "right";
    ctx.fillStyle = "#0F172A";
    ctx.font = `800 20px ${sans}`;
    ctx.fillText("تذكير بالقاعدة الأساسية:", pageW - marginX - 24, y + 16);
    ctx.fillStyle = "#334155";
    ctx.font = `600 21px ${sans}`;
    let ry = y + 50;
    for (const rl of ruleLines) {
      ctx.fillText(rl, pageW - marginX - 24, ry);
      ry += 32;
    }
    y += boxH + 22;
  }

  // Render numbered exercises
  for (const item of items) {
    const innerW = contentW - 56;
    ctx.font = `700 22px ${sans}`;
    const headerStr =
      item.promptText && item.promptText !== item.title
        ? `${item.title} — ${item.promptText}`
        : item.title || item.promptText;
    const promptLines = wrapRtlLines(ctx, headerStr, innerW - 60);

    const mathMetrics = item.mathExpr
      ? measureRichMathBox(ctx, item.mathExpr, {
          baseSize: 34,
          maxWidth: innerW - 40,
          maxHeight: 150,
          notationMode: mode,
        })
      : null;

    const mathBoxH = mathMetrics ? Math.max(76, Math.round(mathMetrics.height + 34)) : 0;

    let mistakeBlockH = 0;
    if (item.kind === "find_mistake" && item.mistakeSteps && item.mistakeSteps.length > 0) {
      mistakeBlockH = item.mistakeSteps.length * 46 + 16;
    }

    const hasOptions = Boolean(item.options && item.options.length >= 2);
    const optionRows = hasOptions ? Math.ceil((item.options?.length || 0) / 2) : 0;
    const optionsBlockH = hasOptions ? optionRows * 74 + 12 : 0;
    const workAreaH = hasOptions ? 0 : item.kind === "find_mistake" ? 84 : 112;

    const cardH =
      22 +
      Math.max(40, promptLines.length * 31) +
      (mathBoxH > 0 ? 12 + mathBoxH : 0) +
      (mistakeBlockH > 0 ? 12 + mistakeBlockH : 0) +
      (optionsBlockH > 0 ? 14 + optionsBlockH : 14 + workAreaH) +
      20;

    ensureSpace(cardH + 18);

    drawSummaryRoundedBox(ctx, marginX, y, contentW, cardH, 14, "#FFFFFF", "#94A3B8");

    // Question number square badge (right side)
    const badgeSize = 40;
    const badgeX = pageW - marginX - 24 - badgeSize;
    const badgeY = y + 20;
    drawSummaryRoundedBox(ctx, badgeX, badgeY, badgeSize, badgeSize, 10, "#0F172A");
    ctx.save();
    ctx.direction = "ltr";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 22px ${sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(item.index), badgeX + badgeSize / 2, badgeY + badgeSize / 2 + 1);
    ctx.restore();

    // Prompt text
    let cy = y + 24;
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#0F172A";
    ctx.font = `700 22px ${sans}`;
    for (const pl of promptLines) {
      ctx.fillText(pl, badgeX - 16, cy);
      cy += 31;
    }
    cy = Math.max(cy, badgeY + badgeSize + 8);

    // Math expression box
    if (item.mathExpr && mathBoxH > 0) {
      cy += 8;
      drawSummaryRoundedBox(ctx, marginX + 28, cy, innerW, mathBoxH, 10, "#F8FAFC", "#E2E8F0");
      drawRichMath(ctx, item.mathExpr, {
        cx: pageW / 2,
        cy: cy + mathBoxH / 2,
        baseSize: 34,
        maxWidth: innerW - 40,
        maxHeight: 140,
        inkColor: "#0F172A",
        accentColor: "#B91C1C",
        notationMode: mode,
      });
      cy += mathBoxH;
    }

    // Find-mistake numbered lines
    if (item.kind === "find_mistake" && item.mistakeSteps && item.mistakeSteps.length > 0) {
      cy += 12;
      item.mistakeSteps.forEach((stepExpr, sIdx) => {
        drawSummaryRoundedBox(ctx, marginX + 28, cy, innerW, 38, 8, "#FFFFFF", "#CBD5E1");
        ctx.save();
        ctx.direction = "rtl";
        ctx.fillStyle = "#475569";
        ctx.font = `700 18px ${sans}`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(`(${sIdx + 1})`, pageW - marginX - 42, cy + 19);
        ctx.restore();

        drawRichMath(ctx, stepExpr, {
          cx: pageW / 2 - 12,
          cy: cy + 19,
          baseSize: 22,
          maxWidth: innerW - 100,
          maxHeight: 34,
          inkColor: "#0F172A",
          accentColor: "#0F172A",
          notationMode: mode,
        });
        cy += 46;
      });
    }

    // Options grid OR blank writing space
    if (hasOptions && item.options) {
      cy += 14;
      const gap = 18;
      const optW = (innerW - gap) / 2;
      const optH = 60;

      item.options.forEach((optText, oIdx) => {
        const row = Math.floor(oIdx / 2);
        const col = oIdx % 2;
        const ox = mode === "arabic"
          ? col === 0
            ? pageW - marginX - 28 - optW
            : marginX + 28
          : col === 0
            ? marginX + 28
            : pageW - marginX - 28 - optW;
        const oy = cy + row * 74;

        drawSummaryRoundedBox(ctx, ox, oy, optW, optH, 10, "#FFFFFF", "#CBD5E1");

        // Empty choice bubble circle
        const circleX = ox + optW - 28;
        const circleY = oy + optH / 2;
        ctx.save();
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(circleX, circleY, 15, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#0F172A";
        ctx.font = `800 17px ${sans}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(optionLetters[oIdx] || String(oIdx + 1), circleX, circleY + 1);
        ctx.restore();

        drawRichMath(ctx, optText, {
          cx: ox + (optW - 56) / 2,
          cy: oy + optH / 2,
          baseSize: 25,
          maxWidth: optW - 76,
          maxHeight: 46,
          inkColor: "#0F172A",
          accentColor: "#B91C1C",
          notationMode: mode,
        });
      });
    } else {
      cy += 16;
      ctx.save();
      ctx.direction = "rtl";
      ctx.fillStyle = "#64748B";
      ctx.font = `600 17px ${sans}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText(
        item.kind === "find_mistake" ? "التصويب الصحيح:" : "خطوات الحل والنتيجة:",
        pageW - marginX - 28,
        cy
      );
      ctx.restore();

      const linesCount = item.kind === "find_mistake" ? 2 : 3;
      for (let li = 0; li < linesCount; li++) {
        drawDashedWritingLine(ctx, marginX + 28, pageW - marginX - 28, cy + 36 + li * 34);
      }
    }

    y += cardH + 18;
  }

  finalizePage(c, ctx, pageNum);
  return pages;
}

function renderTeacherAnswerKeyPages(
  project: MathProject,
  items: WorksheetItem[]
): { dataUrl: string; width: number; height: number }[] {
  const pageW = 1240;
  const pageH = 1754;
  const marginX = 74;
  const contentW = pageW - marginX * 2;
  const bottomLimit = pageH - 96;
  const fontPair = resolveFontFamilies(project.brand.visualStyle?.fontPreset);
  const sans = fontPair.canvasSans;
  const mode = project.brand.notationMode || "latin";
  const optionLetters = mode === "arabic" ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];

  const pages: { dataUrl: string; width: number; height: number }[] = [];

  const createPageCanvas = (pageNumber: number) => {
    const c = document.createElement("canvas");
    c.width = pageW;
    c.height = pageH;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("تعذّر تهيئة صفحة نموذج الإجابة.");

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, pageW, pageH);

    // Emerald teacher header stripe
    ctx.fillStyle = "#047857";
    ctx.fillRect(0, 0, pageW, 10);

    ctx.direction = "rtl";
    ctx.textBaseline = "top";

    let cursorY = 46;
    if (pageNumber === 1) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#047857";
      ctx.font = `800 20px ${sans}`;
      ctx.fillText("دليل المعلم — نموذج التصحيح المعتمد", pageW - marginX, cursorY);

      cursorY += 34;
      ctx.fillStyle = "#0F172A";
      ctx.font = `800 32px ${sans}`;
      ctx.fillText("نموذج الإجابة والحلول التفصيلية", pageW - marginX, cursorY);

      cursorY += 46;
      ctx.fillStyle = "#475569";
      ctx.font = `600 22px ${sans}`;
      const subLines = wrapRtlLines(ctx, `الدرس: ${project.title || "درس الرياضيات"}`, contentW);
      for (const sl of subLines) {
        ctx.fillText(sl, pageW - marginX, cursorY);
        cursorY += 32;
      }
      cursorY += 12;
    } else {
      ctx.textAlign = "right";
      ctx.fillStyle = "#047857";
      ctx.font = `700 21px ${sans}`;
      ctx.fillText(`نموذج الإجابة (${project.title || "درس الرياضيات"}) — تابع`, pageW - marginX, cursorY);
      cursorY += 46;
    }

    return { c, ctx, startY: cursorY };
  };

  const finalizePage = (c: HTMLCanvasElement, ctx: CanvasRenderingContext2D, pageNum: number) => {
    ctx.save();
    ctx.direction = "rtl";
    ctx.fillStyle = "#64748B";
    ctx.font = `600 18px ${sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(`نموذج الإجابة للمعلم — صفحة ${pageNum}`, pageW / 2, pageH - 34);
    ctx.restore();
    pages.push({
      dataUrl: c.toDataURL("image/jpeg", 0.93),
      width: pageW,
      height: pageH,
    });
  };

  let pageNum = 1;
  let { c, ctx, startY } = createPageCanvas(pageNum);
  let y = startY;

  const ensureSpace = (neededH: number) => {
    if (y + neededH > bottomLimit) {
      finalizePage(c, ctx, pageNum);
      pageNum += 1;
      const next = createPageCanvas(pageNum);
      c = next.c;
      ctx = next.ctx;
      y = next.startY;
    }
  };

  if (project.questionAnalysis?.exactFinalAnswer?.trim()) {
    const qaAns = project.questionAnalysis.exactFinalAnswer.trim();
    const m = measureRichMathBox(ctx, qaAns, {
      baseSize: 28,
      maxWidth: contentW - 80,
      maxHeight: 90,
      notationMode: mode,
    });
    const boxH = 54 + Math.max(44, Math.round(m.height + 16));
    ensureSpace(boxH + 20);
    drawSummaryRoundedBox(ctx, marginX, y, contentW, boxH, 12, "#ECFDF5", "#6EE7B7");
    ctx.textAlign = "right";
    ctx.fillStyle = "#047857";
    ctx.font = `800 20px ${sans}`;
    ctx.fillText("الإجابة النهائية المعتمدة للسؤال الأساسي:", pageW - marginX - 24, y + 16);
    drawRichMath(ctx, qaAns, {
      cx: pageW / 2,
      cy: y + 54 + (boxH - 54) / 2,
      baseSize: 28,
      maxWidth: contentW - 80,
      maxHeight: 80,
      inkColor: "#064E3B",
      accentColor: "#047857",
      notationMode: mode,
    });
    y += boxH + 20;
  }

  for (const item of items) {
    const innerW = contentW - 56;
    ctx.font = `800 21px ${sans}`;
    const titleLines = wrapRtlLines(ctx, `${item.index}. ${item.title}`, innerW);

    const ansText =
      item.options && item.correctIndex >= 0
        ? `(${optionLetters[item.correctIndex]})  ${item.options[item.correctIndex]}`
        : item.finalAnswer || "انظر الخطوات التفصيلية";

    const ansMetrics = measureRichMathBox(ctx, ansText, {
      baseSize: 27,
      maxWidth: innerW - 40,
      maxHeight: 90,
      notationMode: mode,
    });
    const ansBoxH = Math.max(54, Math.round(ansMetrics.height + 24));

    const stepsToShow = item.solutionSteps.slice(0, 5);
    const stepHeights = stepsToShow.map((st) => {
      const m = measureRichMathBox(ctx, st, {
        baseSize: 21,
        maxWidth: innerW - 40,
        maxHeight: 68,
        notationMode: mode,
      });
      return Math.max(34, Math.round(m.height + 10));
    });
    const stepsTotalH = stepHeights.reduce((acc, h) => acc + h + 6, 0);

    const explainLines =
      item.explanationNote && stepsToShow.length === 0
        ? wrapRtlLines(ctx, item.explanationNote, innerW)
        : item.kind === "find_mistake" && item.explanationNote
          ? wrapRtlLines(ctx, item.explanationNote, innerW)
          : [];

    const cardH =
      20 +
      titleLines.length * 30 +
      10 +
      ansBoxH +
      (stepsTotalH > 0 ? 12 + stepsTotalH : 0) +
      (explainLines.length > 0 ? 10 + explainLines.length * 28 : 0) +
      20;

    ensureSpace(cardH + 16);

    drawSummaryRoundedBox(ctx, marginX, y, contentW, cardH, 12, "#FFFFFF", "#A7F3D0");

    let cy = y + 20;
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#0F172A";
    ctx.font = `800 21px ${sans}`;
    for (const tl of titleLines) {
      ctx.fillText(tl, pageW - marginX - 28, cy);
      cy += 30;
    }

    cy += 8;
    drawSummaryRoundedBox(ctx, marginX + 28, cy, innerW, ansBoxH, 10, "#ECFDF5", "#6EE7B7");
    drawRichMath(ctx, ansText, {
      cx: pageW / 2,
      cy: cy + ansBoxH / 2,
      baseSize: 27,
      maxWidth: innerW - 40,
      maxHeight: 80,
      inkColor: "#065F46",
      accentColor: "#047857",
      notationMode: mode,
    });
    cy += ansBoxH;

    if (explainLines.length > 0) {
      cy += 10;
      ctx.fillStyle = "#B91C1C";
      ctx.font = `700 19px ${sans}`;
      for (const el of explainLines) {
        ctx.fillText(el, pageW - marginX - 28, cy);
        cy += 28;
      }
    }

    if (stepsToShow.length > 0) {
      cy += 12;
      stepsToShow.forEach((st, idx) => {
        const sh = stepHeights[idx];
        drawRichMath(ctx, st, {
          cx: pageW / 2,
          cy: cy + sh / 2,
          baseSize: 21,
          maxWidth: innerW - 40,
          maxHeight: sh,
          inkColor: "#334155",
          accentColor: "#0284C7",
          notationMode: mode,
        });
        cy += sh + 6;
      });
    }

    y += cardH + 16;
  }

  finalizePage(c, ctx, pageNum);
  return pages;
}

export async function exportProjectWorksheetPdf(
  project: MathProject,
  onProgress: (percent: number, statusText: string) => void
): Promise<DocumentExportResult> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  onProgress(12, "استخراج التمارين والأسئلة من مشاهد الدرس...");
  const items = extractWorksheetItems(project);

  onProgress(40, "تنسيق صفحات ورقة العمل للطباعة (A4)...");
  await new Promise((r) => setTimeout(r, 0));
  const studentPages = renderStudentWorksheetPages(project, items);

  onProgress(70, "إعداد نموذج الإجابة والحلول التفصيلية للمعلم...");
  await new Promise((r) => setTimeout(r, 0));
  const teacherPages = renderTeacherAnswerKeyPages(project, items);

  onProgress(88, "تجميع ملف ورقة العمل PDF...");
  const allPages = [...studentPages, ...teacherPages];
  const first = allPages[0];
  const ptW = Math.round(first.width * 0.48);
  const ptH = Math.round(first.height * 0.48);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: [ptW, ptH],
    compress: true,
  });

  pdf.setProperties({
    title: `ورقة عمل وحلول — ${project.title || "درس الرياضيات"}`,
    subject: project.questionAnalysis?.mathDomain || "الرياضيات",
    creator: project.brand.channelName || "استوديو الرياضيات",
  });

  allPages.forEach((p, idx) => {
    const pw = Math.round(p.width * 0.48);
    const ph = Math.round(p.height * 0.48);
    if (idx > 0) {
      pdf.addPage([pw, ph], "portrait");
    }
    pdf.addImage(p.dataUrl, "JPEG", 0, 0, pw, ph, undefined, "FAST");
  });

  onProgress(97, "حفظ ملف ورقة العمل...");
  const blob = pdf.output("blob");
  onProgress(100, "تم تجهيز ورقة العمل ونموذج الإجابة بنجاح!");
  return {
    blob,
    mimeType: "application/pdf",
    extension: "pdf",
  };
}

export interface CarouselSlideImage {
  index: number;
  title: string;
  dataUrl: string;
  filename: string;
}

export interface CarouselExportResult {
  zipBlob: Blob;
  zipFilename: string;
  images: CarouselSlideImage[];
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(",");
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function buildStoredZipBlob(entries: Array<{ name: string; data: Uint8Array }>): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = computeCrc32(entry.data);
    const size = entry.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, entry.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  let centralSize = 0;
  for (const cp of centralParts) centralSize += cp.length;

  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((p) => p.slice().buffer),
    ...centralParts.map((p) => p.slice().buffer),
    endRecord.slice().buffer,
  ];
  return new Blob(blobParts, { type: "application/zip" });
}

export async function exportProjectCarouselImages(
  project: MathProject,
  onProgress: (percent: number, statusText: string) => void
): Promise<CarouselExportResult> {
  onProgress(5, "تصيير الشرائح كصور PNG عالية الدقة...");
  const frames = await renderProjectSlideFrames(project, onProgress, "image/png");
  if (frames.length === 0) {
    throw new Error("لا توجد شرائح لتصديرها كصور.");
  }

  onProgress(86, "تجهيز حزمة الصور المتتابعة (ZIP)...");
  const safeBase = (project.title || "math-carousel")
    .replace(/[^\w\u0600-\u06FF-]+/g, "_")
    .slice(0, 32);

  const images: CarouselSlideImage[] = [];
  const zipEntries: Array<{ name: string; data: Uint8Array }> = [];

  frames.forEach((frame, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    const filename = `${safeBase}-slide-${num}.png`;
    images.push({
      index: idx,
      title: frame.slide.title || frame.slide.kicker || `المشهد ${idx + 1}`,
      dataUrl: frame.dataUrl,
      filename,
    });
    zipEntries.push({
      name: filename,
      data: dataUrlToUint8Array(frame.dataUrl),
    });
  });

  const zipBlob = buildStoredZipBlob(zipEntries);
  onProgress(100, "اكتمل تجهيز سلسلة صور المنشورات (PNG)!");
  return {
    zipBlob,
    zipFilename: `${safeBase}-carousel-png.zip`,
    images,
  };
}
