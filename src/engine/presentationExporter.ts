import { jsPDF } from "jspdf";
import PptxGenJS from "pptxgenjs";
import type { ChannelBrand, MathProject, MathSlide, VideoAspectRatio } from "../types";
import { getExportDimensions, resolveAspectRatio } from "./aspectRatio";
import { renderSlideFrame } from "./canvasRenderer";
import { localizeMathString } from "./mathNotation";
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
  // Ensure timed reveals (e.g., 3-2-1 challenge answer flip) are fully shown on static slides
  if (slide.layout === "challenge_outro" && slide.visualData?.challengeAnswer?.trim()) {
    return Math.max(dur, 4.1);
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
  onProgress: (percent: number, statusText: string) => void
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

    const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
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
