import type { MathProject } from "../types";
import { getAspectRatioSpec } from "./aspectRatio";
import { renderSlideFrame } from "./canvasRenderer";
import { getEffectiveSlideDuration } from "./slideTiming";

export interface GeneratedThumbnail {
  blob: Blob;
  dataUrl: string;
  filename: string;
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

export async function generateSlideThumbnail(
  project: MathProject,
  slideIndex: number,
  options?: { headlineOverlay?: string }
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

  const spec = getAspectRatioSpec(project.aspectRatio);
  const canvas = document.createElement("canvas");
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذّر تهيئة لوحة رسم الصورة المصغّرة.");
  }

  const avatarImg = await loadImage(project.brand.avatarDataUrl);
  const dur = getEffectiveSlideDuration(slide, project.brand.audioSettings);
  // Sample near 78% of slide duration so reveal animations, diagrams, and callouts are visible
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
    project.aspectRatio,
    slides
  );

  // Optional YouTube/Reels cover headline ribbon
  const headline = (options?.headlineOverlay || "").trim();
  if (headline) {
    ctx.save();
    const bannerW = Math.min(spec.width * 0.88, 920);
    const fontSize = spec.width >= 1500 ? 52 : 46;
    ctx.font = `800 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    const measuredW = Math.min(bannerW - 72, ctx.measureText(headline).width + 92);
    const boxW = Math.max(360, measuredW);
    const boxH = fontSize + 52;
    const boxX = (spec.width - boxW) / 2;
    const boxY = spec.height - boxH - (spec.height >= 1500 ? 130 : 72);

    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 24);
    ctx.fillStyle = "#DC2626";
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
    filename: `${safeName}-thumb.png`,
  };
}
