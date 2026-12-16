import type { MathProject, VideoAspectRatio } from "../types";
import { getAspectRatioSpec } from "./aspectRatio";
import { renderSlideFrame } from "./canvasRenderer";
import { getEffectiveSlideDuration } from "./slideTiming";

export interface GeneratedThumbnail {
  blob: Blob;
  dataUrl: string;
  filename: string;
}

export type ThumbnailTemplateId =
  | "high_contrast_trap"
  | "versus_vs"
  | "clean_3b1b"
  | "teacher_split";

export interface ThumbnailStudioOptions {
  aspectRatio?: VideoAspectRatio;
  template?: ThumbnailTemplateId;
  headlineOverlay?: string;
  badgeText?: string;
  formulaText?: string;
  wrongTrapText?: string;
  showArrow?: boolean;
  teacherPhotoUrl?: string;
}

function loadImage(dataUrl?: string): Promise<HTMLImageElement | null> {
  if (!dataUrl) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function formatReadableFormula(raw: string): string {
  return (raw || "")
    .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, "√($1)")
    .replace(/\\pi/g, "π")
    .replace(/\\theta/g, "θ")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\neq/g, "≠")
    .replace(/\\pm/g, "±")
    .replace(/\\infty/g, "∞")
    .replace(/\\to/g, "→")
    .replace(/\^2/g, "²")
    .replace(/\^3/g, "³")
    .replace(/[{}]/g, "")
    .replace(/\\/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function drawCurvedRedArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  ctx.save();
  const cx = (x1 + x2) / 2 - 40;
  const cy = Math.min(y1, y2) - 85;
  ctx.strokeStyle = "#EF4444";
  ctx.fillStyle = "#EF4444";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();

  const angle = Math.atan2(y2 - cy, x2 - cx);
  const headLen = 28;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export async function generateStudioThumbnail(
  project: MathProject,
  slideIndex: number,
  options: ThumbnailStudioOptions = {}
): Promise<GeneratedThumbnail> {
  const slides = project.slides;
  const safeIdx = Math.max(0, Math.min(slides.length - 1, slideIndex));
  const slide = slides[safeIdx];
  if (!slide) {
    throw new Error("لا يوجد مشهد محدد لتوليد الصورة المصغّرة.");
  }

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const ratio = options.aspectRatio || project.aspectRatio || "16:9";
  const spec = getAspectRatioSpec(ratio);
  const canvas = document.createElement("canvas");
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذّر تهيئة لوحة رسم الصورة المصغّرة.");
  }

  const template = options.template || "clean_3b1b";
  const headline = (options.headlineOverlay ?? slide.title ?? project.title ?? "").trim();
  const badge = (options.badgeText ?? slide.badgeText ?? "90% يخطئون!").trim();
  const formula = formatReadableFormula(options.formulaText ?? slide.mainExpression ?? "");
  const wrongTrap = formatReadableFormula(options.wrongTrapText ?? "خطأ شائع!");
  const teacherSrc =
    options.teacherPhotoUrl ||
    (project.brand.visualStyle?.pipOverlay?.mediaType !== "video"
      ? project.brand.visualStyle?.pipOverlay?.mediaDataUrl
      : undefined) ||
    project.brand.avatarDataUrl;

  if (template === "clean_3b1b" && !options.formulaText && !options.headlineOverlay) {
    // Classic clean frame render mode
    const avatarImg = await loadImage(project.brand.avatarDataUrl);
    const dur = getEffectiveSlideDuration(slide, project.brand.audioSettings);
    const sampleElapsed = Math.max(0.8, dur * 0.78);
    renderSlideFrame(
      ctx,
      slide,
      safeIdx,
      slides.length,
      project.brand,
      sampleElapsed,
      avatarImg,
      sampleElapsed,
      ratio,
      slides
    );
  } else {
    // High-CTR Studio Template Renderer
    const W = spec.width;
    const H = spec.height;
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (template === "high_contrast_trap") {
      bgGrad.addColorStop(0, "#120B18");
      bgGrad.addColorStop(0.55, "#1E112A");
      bgGrad.addColorStop(1, "#0B0D14");
    } else if (template === "versus_vs") {
      bgGrad.addColorStop(0, "#0F172A");
      bgGrad.addColorStop(0.5, "#1E293B");
      bgGrad.addColorStop(1, "#090D16");
    } else if (template === "teacher_split") {
      bgGrad.addColorStop(0, "#0E1726");
      bgGrad.addColorStop(1, "#182B49");
    } else {
      bgGrad.addColorStop(0, "#050A18");
      bgGrad.addColorStop(0.5, "#0B1630");
      bgGrad.addColorStop(1, "#050811");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle technical grid
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 2;
    const step = 72;
    for (let x = 0; x <= W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();

    // Accent glow orb
    ctx.save();
    const glow = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.45, W * 0.55);
    glow.addColorStop(0, template === "high_contrast_trap" ? "rgba(239, 68, 68, 0.22)" : "rgba(56, 189, 248, 0.18)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // Top badge
    if (badge) {
      ctx.save();
      const bFont = W >= 1500 ? 44 : 38;
      ctx.font = `900 ${bFont}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      const bw = Math.min(W * 0.8, ctx.measureText(badge).width + 88);
      const bh = bFont + 36;
      const bx = (W - bw) / 2;
      const by = H * 0.09;
      drawRoundedRect(ctx, bx, by, bw, bh, 20);
      ctx.fillStyle = template === "high_contrast_trap" ? "#DC2626" : "#FACC15";
      ctx.fill();
      ctx.fillStyle = template === "high_contrast_trap" ? "#FFFFFF" : "#0F172A";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = /[\u0600-\u06FF]/.test(badge) ? "rtl" : "ltr";
      ctx.fillText(badge, W / 2, by + bh / 2 + 2, bw - 36);
      ctx.restore();
    }

    if (template === "versus_vs") {
      // Split Left vs Right with giant VS medallion
      const isWide = W > H;
      const cardW = isWide ? W * 0.39 : W * 0.84;
      const cardH = isWide ? H * 0.42 : H * 0.22;
      const lx = isWide ? W * 0.06 : (W - cardW) / 2;
      const rx = isWide ? W * 0.55 : (W - cardW) / 2;
      const ly = isWide ? H * 0.31 : H * 0.25;
      const ry = isWide ? H * 0.31 : H * 0.56;

      // Wrong / Trap card
      ctx.save();
      drawRoundedRect(ctx, lx, ly, cardW, cardH, 28);
      ctx.fillStyle = "rgba(127, 29, 29, 0.72)";
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#EF4444";
      ctx.stroke();
      ctx.fillStyle = "#FCA5A5";
      ctx.font = `800 ${W >= 1500 ? 34 : 30}px "Cairo", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("✗ خطأ شائع", lx + cardW / 2, ly + 46);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `900 ${W >= 1500 ? 64 : 52}px "Cairo", monospace`;
      ctx.fillText(wrongTrap || "1", lx + cardW / 2, ly + cardH * 0.62, cardW - 40);
      ctx.restore();

      // Right / Smart card
      ctx.save();
      drawRoundedRect(ctx, rx, ry, cardW, cardH, 28);
      ctx.fillStyle = "rgba(6, 78, 59, 0.72)";
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#22C55E";
      ctx.stroke();
      ctx.fillStyle = "#86EFAC";
      ctx.font = `800 ${W >= 1500 ? 34 : 30}px "Cairo", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("✓ الحل العبقري", rx + cardW / 2, ry + 46);
      ctx.fillStyle = "#FACC15";
      ctx.font = `900 ${W >= 1500 ? 64 : 52}px "Cairo", monospace`;
      ctx.fillText(formula || "9", rx + cardW / 2, ry + cardH * 0.62, cardW - 40);
      ctx.restore();

      // VS Circle
      ctx.save();
      const vsX = W / 2;
      const vsY = isWide ? H * 0.52 : H * 0.515;
      ctx.beginPath();
      ctx.arc(vsX, vsY, 48, 0, Math.PI * 2);
      ctx.fillStyle = "#FACC15";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#0F172A";
      ctx.stroke();
      ctx.fillStyle = "#0F172A";
      ctx.font = `900 40px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("VS", vsX, vsY + 2);
      ctx.restore();
    } else if (template === "teacher_split") {
      const teacherImg = await loadImage(teacherSrc);
      const isWide = W > H;
      const circleR = isWide ? H * 0.25 : W * 0.2;
      const cx = isWide ? W * 0.22 : W * 0.5;
      const cy = isWide ? H * 0.5 : H * 0.34;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, circleR + 8, 0, Math.PI * 2);
      ctx.fillStyle = "#38BDF8";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, circleR, 0, Math.PI * 2);
      ctx.clip();
      if (teacherImg) {
        const sc = Math.max((circleR * 2) / teacherImg.width, (circleR * 2) / teacherImg.height);
        const dw = teacherImg.width * sc;
        const dh = teacherImg.height * sc;
        ctx.drawImage(teacherImg, cx - dw / 2, cy - dh / 2, dw, dh);
      } else {
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(cx - circleR, cy - circleR, circleR * 2, circleR * 2);
        ctx.fillStyle = "#38BDF8";
        ctx.font = `900 ${Math.round(circleR * 0.7)}px "Cairo", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(project.brand.avatarText || "∑", cx, cy);
      }
      ctx.restore();

      // Formula board beside/below teacher
      const cardW = isWide ? W * 0.52 : W * 0.86;
      const cardH = isWide ? H * 0.42 : H * 0.24;
      const cardX = isWide ? W * 0.42 : (W - cardW) / 2;
      const cardY = isWide ? H * 0.29 : H * 0.56;
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 30);
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#FACC15";
      ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `900 ${Math.min(74, Math.max(44, Math.round(cardW * 0.085)))}px "Cairo", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(formula || "x = ?", cardX + cardW / 2, cardY + cardH / 2, cardW - 56);
      ctx.restore();
    } else {
      // high_contrast_trap or styled clean_3b1b
      const cardW = W * 0.86;
      const cardH = H * 0.34;
      const cardX = (W - cardW) / 2;
      const cardY = H * 0.31;
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
      ctx.fillStyle = template === "high_contrast_trap" ? "rgba(15, 23, 42, 0.92)" : "rgba(10, 20, 44, 0.88)";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = template === "high_contrast_trap" ? "#FACC15" : "#38BDF8";
      ctx.stroke();
      ctx.fillStyle = template === "high_contrast_trap" ? "#FACC15" : "#FFFFFF";
      const fSize = Math.min(92, Math.max(48, Math.round(cardW * 0.095)));
      ctx.font = `900 ${fSize}px "Cairo", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(formula || "?", W / 2, cardY + cardH * 0.5, cardW - 60);
      ctx.restore();

      if (template === "high_contrast_trap" && wrongTrap) {
        ctx.save();
        ctx.fillStyle = "#FCA5A5";
        ctx.font = `800 ${W >= 1500 ? 40 : 34}px "Cairo", sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(`ليس ${wrongTrap} ❌`, W / 2, cardY + cardH + 46, W * 0.8);
        ctx.restore();
      }
    }

    if (options.showArrow) {
      drawCurvedRedArrow(ctx, W * 0.78, H * 0.24, W * 0.58, H * 0.42);
    }

    // Channel watermark corner
    if (project.brand.channelName?.trim()) {
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = `700 ${W >= 1500 ? 28 : 24}px "Cairo", sans-serif`;
      ctx.textAlign = "left";
      ctx.fillText(project.brand.channelName.trim(), 48, H - 36);
      ctx.restore();
    }
  }

  // Bottom headline bar
  if (headline) {
    ctx.save();
    const bannerW = Math.min(spec.width * 0.9, 1080);
    const fontSize = spec.width >= 1500 ? 50 : 42;
    ctx.font = `900 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    const measuredW = Math.min(bannerW - 48, ctx.measureText(headline).width + 92);
    const boxW = Math.max(380, measuredW);
    const boxH = fontSize + 44;
    const boxX = (spec.width - boxW) / 2;
    const boxY = spec.height - boxH - (spec.height >= 1500 ? 96 : 56);

    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 22);
    ctx.fillStyle = template === "clean_3b1b" ? "#0284C7" : "#DC2626";
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = /[\u0600-\u06FF]/.test(headline) ? "rtl" : "ltr";
    ctx.fillText(headline, spec.width / 2, boxY + boxH / 2 + 2, boxW - 44);
    ctx.restore();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("فشل إنشاء ملف الصورة PNG."));
      },
      "image/png",
      0.95
    );
  });

  const dataUrl = canvas.toDataURL("image/png", 0.95);
  const safeName = (project.title || "math-thumbnail")
    .replace(/[^\w\u0600-\u06FF-]+/g, "_")
    .slice(0, 40);

  return {
    blob,
    dataUrl,
    filename: `${safeName}-${ratio.replace(":", "x")}-thumb.png`,
  };
}

export async function generateSlideThumbnail(
  project: MathProject,
  slideIndex: number,
  options?: { headlineOverlay?: string }
): Promise<GeneratedThumbnail> {
  return generateStudioThumbnail(project, slideIndex, {
    template: "clean_3b1b",
    headlineOverlay: options?.headlineOverlay ?? "",
  });
}
