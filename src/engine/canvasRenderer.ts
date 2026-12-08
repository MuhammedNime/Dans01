import type { ChannelBrand, DiagramColorRole, MathSlide, VideoAspectRatio } from "../types";
import { computeAnimatedDiagramFrame } from "./animatedDiagram";
import { type AspectRatioSpec, getAspectRatioSpec } from "./aspectRatio";
import { computeLogoPlacement } from "./brandLogoLayout";
import { drawRichMath, localizeMathString } from "./mathNotation";
import { computeMorphFrame } from "./morphTimeline";
import { getEffectiveSlideDuration } from "./slideTiming";
import { resolveSlidePalette, type ThemePalette } from "./themePalette";

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;

function easeOutCubic(x: number): number {
  const clamped = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeOutBack(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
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

function drawRadialTicks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  count: number,
  rotation: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const angle = rotation + (i / count) * Math.PI * 2;
    const isMajor = i % 2 === 0;
    ctx.lineWidth = isMajor ? 5 : 3;
    const r1 = innerR;
    const r2 = isMajor ? outerR : outerR - 14;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  bgColor: string,
  textColor: string,
  borderColor?: string,
  fontSize = 36,
  alpha = 1
) {
  if (!text.trim()) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
  const metrics = ctx.measureText(text);
  const padX = 44;
  const height = fontSize + 36;
  const width = Math.max(180, Math.min(920, metrics.width + padX * 2));

  drawRoundedRect(ctx, cx - width / 2, cy - height / 2, width, height, height / 2);
  ctx.fillStyle = bgColor;
  ctx.fill();
  if (borderColor) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = borderColor;
    ctx.stroke();
  }

  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  ctx.fillText(text, cx, cy + 2);
  ctx.restore();
}

function drawKaraokeCaptions(
  ctx: CanvasRenderingContext2D,
  narration: string,
  progress: number,
  palette: ThemePalette,
  spec: AspectRatioSpec
) {
  const words = narration.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const activeWordIdx = Math.min(
    words.length - 1,
    Math.floor(Math.max(0, Math.min(0.999, progress)) * words.length)
  );

  const windowSize = 6;
  const windowIdx = Math.floor(activeWordIdx / windowSize);
  const start = windowIdx * windowSize;
  const visibleWords = words.slice(start, start + windowSize);
  const localActive = activeWordIdx - start;

  ctx.save();
  ctx.font = `700 ${spec.captionFontSize}px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";

  const gap = 18;
  const widths = visibleWords.map((w) => ctx.measureText(w).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, visibleWords.length - 1);

  const drawWordRow = (rowWords: string[], rowStartIdx: number, rowY: number) => {
    const rw = rowWords.map((w) => ctx.measureText(w).width);
    const rTotal = rw.reduce((a, b) => a + b, 0) + gap * Math.max(0, rowWords.length - 1);
    let rightCursor = spec.width / 2 + rTotal / 2;

    rowWords.forEach((word, i) => {
      const globalI = rowStartIdx + i;
      const w = rw[i];
      const wordCenterX = rightCursor - w / 2;
      ctx.textAlign = "center";

      if (globalI === localActive) {
        const pillPadX = 18;
        const pillW = w + pillPadX * 2;
        const pillH = Math.round(spec.captionFontSize * 1.28);
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.fillStyle = palette.accent;
        drawRoundedRect(ctx, wordCenterX - pillW / 2, rowY - pillH / 2, pillW, pillH, 14);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(word, wordCenterX, rowY + 1);
        ctx.restore();
      } else if (globalI < localActive) {
        ctx.fillStyle = palette.muted;
        ctx.globalAlpha = 0.85;
        ctx.fillText(word, wordCenterX, rowY);
      } else {
        ctx.fillStyle = palette.muted;
        ctx.globalAlpha = 0.45;
        ctx.fillText(word, wordCenterX, rowY);
      }

      rightCursor -= w + gap;
    });
  };

  if (totalW <= spec.captionMaxRowWidth || visibleWords.length <= 3) {
    drawWordRow(visibleWords, 0, spec.captionSingleY);
  } else {
    const mid = Math.ceil(visibleWords.length / 2);
    drawWordRow(visibleWords.slice(0, mid), 0, spec.captionRow1Y);
    drawWordRow(visibleWords.slice(mid), mid, spec.captionRow2Y);
  }

  ctx.restore();
}

function drawBrandLogoOverlay(
  ctx: CanvasRenderingContext2D,
  brand: ChannelBrand,
  palette: ThemePalette,
  logoTimeSec: number,
  spec: AspectRatioSpec,
  avatarImage?: HTMLImageElement | null
) {
  const placement = computeLogoPlacement(brand, logoTimeSec, spec.width, spec.height);
  const cfg = placement.settings;
  if (!cfg.showImage && !cfg.showName) return;

  const isVertical = cfg.layoutDirection === "vertical";
  const hasImageObj = Boolean(avatarImage && avatarImage.complete && avatarImage.naturalWidth > 0);
  const badgeColor = cfg.badgeColor || palette.accent;

  // Compute image box dimensions
  const imgH = 64;
  let imgW = 64;
  if (cfg.showImage && cfg.shape === "free" && hasImageObj && avatarImage) {
    const aspect = avatarImage.naturalWidth / Math.max(1, avatarImage.naturalHeight);
    imgW = Math.min(150, Math.max(36, Math.round(imgH * aspect)));
  }

  // Measure name & subtitle widths
  const nameStr = cfg.showName ? (brand.channelName || "").trim() : "";
  const subStr = cfg.showName ? (cfg.subtitle || "").trim() : "";

  ctx.save();
  let nameW = 0;
  let subW = 0;
  if (nameStr) {
    ctx.font = `700 32px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    nameW = ctx.measureText(nameStr).width;
  }
  if (subStr) {
    ctx.font = `600 20px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
    subW = ctx.measureText(subStr).width;
  }
  const textBlockW = Math.max(nameW, subW);
  const textBlockH = (nameStr ? 38 : 0) + (subStr ? 24 : 0);

  const hasImg = cfg.showImage;
  const hasTxt = Boolean(nameStr || subStr);
  const gap = hasImg && hasTxt ? (isVertical ? 10 : 16) : 0;

  const contentW = isVertical
    ? Math.max(hasImg ? imgW : 0, textBlockW)
    : (hasImg ? imgW : 0) + gap + textBlockW;
  const contentH = isVertical
    ? (hasImg ? imgH : 0) + gap + textBlockH
    : Math.max(hasImg ? imgH : 0, textBlockH);

  const padX = cfg.backdrop === "none" ? 0 : 24;
  const padY = cfg.backdrop === "none" ? 0 : 14;
  const boxW = contentW + padX * 2;
  const boxH = contentH + padY * 2;

  // Apply anchor, alignment, scale, rotation, and opacity
  ctx.globalAlpha = placement.opacity;
  ctx.translate(placement.anchorX, placement.anchorY);
  ctx.rotate(placement.rotationRad);
  ctx.scale(placement.scale, placement.scale);

  const originOffsetX =
    placement.align === "left" ? 0 : placement.align === "right" ? -boxW : -boxW / 2;
  const boxX = originOffsetX;
  const boxY = -boxH / 2;

  // Optional backdrop
  if (cfg.backdrop === "glass") {
    const radius = isVertical ? 28 : boxH / 2;
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, radius);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
  } else if (cfg.backdrop === "pill") {
    const radius = isVertical ? 28 : boxH / 2;
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, radius);
    ctx.fillStyle = badgeColor;
    ctx.fill();
  }

  // Draw image / monogram
  if (hasImg) {
    const imgX = isVertical ? boxX + (boxW - imgW) / 2 : boxX + padX;
    const imgY = isVertical ? boxY + padY : boxY + (boxH - imgH) / 2;

    if (cfg.shape !== "free" || !hasImageObj) {
      ctx.save();
      if (cfg.shape === "circle") {
        ctx.beginPath();
        ctx.arc(imgX + imgW / 2, imgY + imgH / 2, imgW / 2, 0, Math.PI * 2);
        ctx.closePath();
      } else if (cfg.shape === "rounded") {
        drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 18);
      } else {
        drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 4);
      }
      ctx.fillStyle = badgeColor;
      ctx.fill();
      ctx.clip();

      if (hasImageObj && avatarImage) {
        // Cover crop into box
        const scaleFit = Math.max(imgW / avatarImage.naturalWidth, imgH / avatarImage.naturalHeight);
        const dw = avatarImage.naturalWidth * scaleFit;
        const dh = avatarImage.naturalHeight * scaleFit;
        ctx.drawImage(avatarImage, imgX + (imgW - dw) / 2, imgY + (imgH - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `700 24px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "ltr";
        ctx.fillText(
          (brand.avatarText || "AT").slice(0, 3).toUpperCase(),
          imgX + imgW / 2,
          imgY + imgH / 2 + 1
        );
      }
      ctx.restore();
    } else if (hasImageObj && avatarImage) {
      ctx.drawImage(avatarImage, imgX, imgY, imgW, imgH);
    }
  }

  // Draw name & subtitle
  if (hasTxt) {
    const textColor = cfg.backdrop === "pill" ? "#FFFFFF" : palette.ink;
    const subColor = cfg.backdrop === "pill" ? "rgba(255,255,255,0.85)" : palette.muted;
    const textCenterY = isVertical
      ? boxY + padY + (hasImg ? imgH + gap : 0) + textBlockH / 2
      : boxY + boxH / 2;

    const textAnchorX = isVertical
      ? boxX + boxW / 2
      : boxX + padX + (hasImg ? imgW + gap : 0);

    ctx.textAlign = isVertical ? "center" : "left";
    ctx.textBaseline = "middle";

    if (nameStr && subStr) {
      ctx.fillStyle = textColor;
      ctx.font = `700 32px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      ctx.direction = /[\u0600-\u06FF]/.test(nameStr) ? "rtl" : "ltr";
      ctx.fillText(
        nameStr,
        isVertical ? textAnchorX : /[\u0600-\u06FF]/.test(nameStr) ? textAnchorX + textBlockW : textAnchorX,
        textCenterY - 12
      );

      ctx.fillStyle = subColor;
      ctx.font = `600 20px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
      ctx.direction = /[\u0600-\u06FF]/.test(subStr) ? "rtl" : "ltr";
      ctx.fillText(
        subStr,
        isVertical ? textAnchorX : /[\u0600-\u06FF]/.test(subStr) ? textAnchorX + textBlockW : textAnchorX,
        textCenterY + 18
      );
    } else if (nameStr) {
      ctx.fillStyle = textColor;
      ctx.font = `700 32px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      const isRtl = /[\u0600-\u06FF]/.test(nameStr);
      ctx.direction = isRtl ? "rtl" : "ltr";
      ctx.textAlign = isVertical ? "center" : isRtl ? "right" : "left";
      ctx.fillText(
        nameStr,
        isVertical ? textAnchorX : isRtl ? textAnchorX + textBlockW : textAnchorX,
        textCenterY + 1
      );
    } else if (subStr) {
      ctx.fillStyle = subColor;
      ctx.font = `600 20px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
      const isRtl = /[\u0600-\u06FF]/.test(subStr);
      ctx.direction = isRtl ? "rtl" : "ltr";
      ctx.textAlign = isVertical ? "center" : isRtl ? "right" : "left";
      ctx.fillText(
        subStr,
        isVertical ? textAnchorX : isRtl ? textAnchorX + textBlockW : textAnchorX,
        textCenterY + 1
      );
    }
  }

  ctx.restore();
}

export function renderSlideFrame(
  ctx: CanvasRenderingContext2D,
  slide: MathSlide,
  slideIndex: number,
  totalSlides: number,
  brand: ChannelBrand,
  slideElapsedSec: number,
  avatarImage?: HTMLImageElement | null,
  globalElapsedSec?: number,
  aspectRatio?: VideoAspectRatio
) {
  const spec = getAspectRatioSpec(aspectRatio);
  const duration = getEffectiveSlideDuration(slide, brand.audioSettings);
  const progress = Math.max(0, Math.min(1, slideElapsedSec / duration));
  const enter = easeOutCubic(Math.min(1, slideElapsedSec / 0.45));
  const pop = easeOutBack(Math.min(1, slideElapsedSec / 0.55));
  const crossProgress = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.55) / 0.4)));
  const palette = resolveSlidePalette(slide.theme, brand.customTheme);
  const notationMode = brand.notationMode || "latin";

  // 1. Background
  const grad = ctx.createLinearGradient(0, 0, 0, spec.height);
  grad.addColorStop(0, palette.bg);
  grad.addColorStop(1, palette.bgSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, spec.width, spec.height);

  // Subtle geometric grid
  ctx.save();
  ctx.strokeStyle = palette.gridLine;
  ctx.lineWidth = 1.5;
  const cell = 72;
  for (let x = 0; x <= spec.width; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, spec.height);
    ctx.stroke();
  }
  for (let y = 0; y <= spec.height; y += cell) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(spec.width, y);
    ctx.stroke();
  }
  ctx.restore();

  const overlay = brand.overlaySettings || {
    showHeader: true,
    showCounter: true,
    showCaptions: true,
    showProgressBar: true,
    transition: "none",
  };

  const transType = overlay.transition || "none";
  const transP = easeOutCubic(Math.min(1, slideElapsedSec / 0.38));
  ctx.save();
  if (transType !== "none") {
    ctx.globalAlpha = transP;
  }
  if (transType === "slide_up") {
    ctx.translate(0, (1 - transP) * 70);
  } else if (transType === "zoom") {
    const sc = 0.92 + 0.08 * transP;
    ctx.translate(spec.width / 2, spec.height / 2);
    ctx.scale(sc, sc);
    ctx.translate(-spec.width / 2, -spec.height / 2);
  }

  ctx.save();
  ctx.translate(spec.width - spec.headerRight, spec.headerTop);
  ctx.scale(spec.headerScale, spec.headerScale);
  if (overlay.showCounter) {
    const counterStr = `${String(slideIndex + 1).padStart(2, "0")} / ${String(totalSlides).padStart(2, "0")}`;
    ctx.font = `600 26px "IBM Plex Mono", monospace`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText(counterStr, 0, 20);
  }

  if (slide.kicker) {
    ctx.font = `600 30px "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(slide.kicker, 0, 80);
  }

  if (slide.title) {
    ctx.font = `800 54px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillStyle = palette.ink;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(slide.title, 0, 147);
  }
  ctx.restore();

  // 3. Central Motion Graphics Stage (virtual 1080x1920 scaled & centered into target canvas)
  const centerX = CANVAS_WIDTH / 2;
  const stageCenterY = 860;
  const slideOffsetY = (1 - enter) * 44;

  ctx.save();
  ctx.translate(spec.stageOffsetX, spec.stageOffsetY);
  ctx.scale(spec.stageScale, spec.stageScale);
  ctx.translate(0, slideOffsetY);

  if (slide.layout === "hero_hook") {
    drawRadialTicks(
      ctx,
      centerX,
      stageCenterY - 20,
      235,
      280,
      24,
      slideElapsedSec * 0.25,
      palette.accent,
      0.45 * enter
    );

    ctx.save();
    ctx.translate(centerX, stageCenterY - 20);
    ctx.scale(0.88 + 0.12 * pop, 0.88 + 0.12 * pop);
    drawRichMath(ctx, slide.mainExpression, {
      cx: 0,
      cy: 0,
      baseSize: 132,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      crossOutPart: slide.crossOutPart,
      crossProgress,
      alpha: enter,
      notationMode,
    });
    ctx.restore();

    if (slide.secondaryExpression) {
      drawRichMath(ctx, slide.secondaryExpression, {
        cx: centerX,
        cy: stageCenterY + 205,
        baseSize: 50,
        inkColor: palette.muted,
        accentColor: palette.accent,
        alpha: enter,
        notationMode,
      });
    }

    if (slide.badgeText) {
      drawPill(
        ctx,
        slide.badgeText,
        centerX,
        stageCenterY + 330,
        palette.cardBg,
        palette.ink,
        palette.cardBorder,
        36,
        enter
      );
    }
  } else if (slide.layout === "step_equation") {
    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, 96, stageCenterY - 310, CANVAS_WIDTH - 192, 210, 32);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.restore();

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY - 205,
      baseSize: 78,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      crossOutPart: slide.crossOutPart,
      crossProgress,
      alpha: enter,
      notationMode,
    });

    ctx.save();
    ctx.globalAlpha = enter * 0.75;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(centerX, stageCenterY - 72);
    ctx.lineTo(centerX, stageCenterY + 18);
    ctx.moveTo(centerX - 22, stageCenterY - 6);
    ctx.lineTo(centerX, stageCenterY + 20);
    ctx.lineTo(centerX + 22, stageCenterY - 6);
    ctx.stroke();
    ctx.restore();

    const secReveal = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.25) / 0.45)));
    if (slide.secondaryExpression) {
      drawRadialTicks(
        ctx,
        centerX,
        stageCenterY + 150,
        155,
        192,
        20,
        -slideElapsedSec * 0.2,
        palette.accent,
        0.3 * secReveal
      );
      drawRichMath(ctx, slide.secondaryExpression, {
        cx: centerX,
        cy: stageCenterY + 150,
        baseSize: 80,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        alpha: secReveal,
        notationMode,
      });
    }

    if (slide.badgeText) {
      drawPill(
        ctx,
        slide.badgeText,
        centerX,
        stageCenterY + 345,
        palette.accentSoft,
        palette.accent,
        palette.accent,
        34,
        secReveal
      );
    }
  } else if (slide.layout === "equation_morph") {
    const m = computeMorphFrame(slide, slideElapsedSec, duration, centerX, stageCenterY);

    // Top stage progress header & segments
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.font = `700 26px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(
      `الحل خطوة بخطوة (${m.transIdx + 1} / ${m.stages.length - 1})`,
      CANVAS_WIDTH - 96,
      432
    );

    ctx.font = `700 24px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
    ctx.fillStyle = palette.accent;
    ctx.textAlign = "left";
    ctx.direction = "rtl";
    const modeLabel =
      m.motionType === "to_exponent"
        ? "رفع للأس"
        : m.motionType === "flip_sign" || m.motionType === "cross_equals"
          ? "نقل عبر ="
          : m.motionType === "cancel_merge"
            ? "اختصار وتبسيط"
            : "خطوة تالية";
    ctx.fillText(modeLabel, 96, 432);

    const segGap = 10;
    const totalSegW = CANVAS_WIDTH - 192;
    const segW = (totalSegW - segGap * (m.stages.length - 1)) / Math.max(1, m.stages.length);
    m.stages.forEach((_, stIdx) => {
      const done = stIdx <= m.transIdx + (m.localP >= 0.68 ? 1 : 0);
      const isCurrent = stIdx === m.transIdx + (m.localP >= 0.48 ? 1 : 0);
      ctx.save();
      ctx.globalAlpha = enter * (done || isCurrent ? 1 : 0.45);
      ctx.fillStyle = isCurrent ? palette.accent : done ? palette.ink : palette.cardBorder;
      drawRoundedRect(ctx, 96 + stIdx * (segW + segGap), 460, segW, 8, 4);
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();

    // Downward connectors & step reasons
    m.connectors.forEach((conn) => {
      if (conn.opacity <= 0.02) return;
      ctx.save();
      ctx.globalAlpha = enter * conn.opacity;
      const circleX = conn.note ? CANVAS_WIDTH - 140 : centerX;
      ctx.fillStyle = conn.isActive ? palette.accent : palette.accentSoft;
      ctx.beginPath();
      ctx.arc(circleX, conn.midY, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = conn.isActive ? "#FFFFFF" : palette.accent;
      ctx.font = `800 24px "Cairo", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("↓", circleX, conn.midY + 1);

      if (conn.note) {
        const noteSize = m.stages.length >= 4 ? 26 : 29;
        ctx.font = `700 ${noteSize}px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
        const nw = Math.min(720, ctx.measureText(conn.note).width + 40);
        const boxX = circleX - 30 - nw;
        drawRoundedRect(ctx, boxX, conn.midY - 22, nw, 44, 14);
        ctx.fillStyle = conn.isActive ? palette.accentSoft : palette.cardBg;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = conn.isActive ? palette.accent : palette.cardBorder;
        ctx.stroke();

        ctx.fillStyle = conn.isActive ? palette.accent : palette.muted;
        ctx.textAlign = "right";
        ctx.direction = "rtl";
        ctx.fillText(conn.note, circleX - 48, conn.midY + 1);
      }
      ctx.restore();
    });

    // Progressive equation rows
    m.rows.forEach((row) => {
      if (row.opacity <= 0.02) return;
      const rowAlpha = enter * row.opacity * (row.isCompleted && !row.isSource && !row.isActiveTarget ? 0.86 : 1);
      const scale = 0.94 + 0.06 * Math.min(1.08, row.revealP);
      const borderColor = row.isFinalAnswer
        ? palette.accent
        : row.isActiveTarget
          ? palette.accent
          : row.isSource
            ? palette.ink
            : palette.cardBorder;
      const bgColor = row.isFinalAnswer ? palette.accentSoft : palette.cardBg;

      ctx.save();
      ctx.globalAlpha = rowAlpha;
      ctx.translate(centerX, row.centerY);
      ctx.scale(scale, scale);
      drawRoundedRect(ctx, -(CANVAS_WIDTH - 168) / 2, -row.height / 2, CANVAS_WIDTH - 168, row.height, 26);
      ctx.fillStyle = bgColor;
      ctx.fill();
      ctx.lineWidth = row.isFinalAnswer || row.isActiveTarget ? 3.5 : 2;
      ctx.strokeStyle = borderColor;
      ctx.stroke();

      drawRichMath(ctx, row.stage.expr, {
        cx: 0,
        cy: 0,
        baseSize: m.rowFontSize,
        maxWidth: 820,
        inkColor: row.isFinalAnswer ? palette.accent : palette.ink,
        accentColor: palette.accent,
        accentPart: row.highlightToken,
        crossOutPart: row.crossToken,
        crossProgress: row.crossActive ? 1 : 0,
        alpha: rowAlpha,
        notationMode,
      });
      ctx.restore();
    });

    // Bezier curved trajectory & arrowhead
    if (m.movingToken && m.arcDrawP > 0.02) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = palette.accent;

      ctx.globalAlpha = enter * 0.42 * m.arcDrawP * (m.phase === "settle" ? 0.3 : 1);
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(m.startX, m.startY);
      ctx.quadraticCurveTo(m.ctrlX, m.ctrlY, m.endX, m.endY);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.globalAlpha = enter * (m.phase === "settle" ? 0.35 : 0.92);
      ctx.lineWidth = 6;
      const steps = 28;
      const maxSteps = Math.max(1, Math.floor(steps * m.flightT));
      if (m.flightT > 0.01) {
        ctx.beginPath();
        for (let i = 0; i <= maxSteps; i++) {
          const tt = i / steps;
          const invT = 1 - tt;
          const px = invT * invT * m.startX + 2 * invT * tt * m.ctrlX + tt * tt * m.endX;
          const py = invT * invT * m.startY + 2 * invT * tt * m.ctrlY + tt * tt * m.endY;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      if (m.flightT > 0.72) {
        const arrowAngle = Math.atan2(m.endY - m.ctrlY, m.endX - m.ctrlX);
        const arrowSize = 18;
        ctx.beginPath();
        ctx.moveTo(
          m.endX - arrowSize * Math.cos(arrowAngle - Math.PI / 6),
          m.endY - arrowSize * Math.sin(arrowAngle - Math.PI / 6)
        );
        ctx.lineTo(m.endX, m.endY);
        ctx.lineTo(
          m.endX - arrowSize * Math.cos(arrowAngle + Math.PI / 6),
          m.endY - arrowSize * Math.sin(arrowAngle + Math.PI / 6)
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    // Landing impact ring
    if (m.landRingP > 0) {
      ctx.save();
      ctx.globalAlpha = enter * (1 - m.landRingP) * 0.85;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(m.endX, m.endY, 18 + 46 * m.landRingP, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Flying token pill
    if (m.showFlight && m.displayFlyingToken) {
      const chipText = localizeMathString(m.displayFlyingToken, notationMode);
      ctx.save();
      ctx.translate(m.flyX, m.flyY);
      ctx.scale(m.flyScale, m.flyScale);
      ctx.font = `800 46px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      const tw = ctx.measureText(chipText).width;
      const chipW = Math.max(70, tw + 44);
      const chipH = 68;
      ctx.shadowColor = "rgba(230, 57, 40, 0.35)";
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 10;
      drawRoundedRect(ctx, -chipW / 2, -chipH / 2, chipW, chipH, 18);
      ctx.fillStyle = palette.accent;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(chipText, 0, 2);
      ctx.restore();
    }

    if (m.activeNote) {
      const isFinalBanner = m.phase === "settle" && m.transIdx === m.stages.length - 2;
      drawPill(
        ctx,
        m.activeNote,
        centerX,
        m.bottomNoteY + 28,
        isFinalBanner ? palette.badgeBg : palette.accentSoft,
        isFinalBanner ? palette.badgeText : palette.accent,
        palette.accent,
        31,
        enter
      );
    }
  } else if (slide.layout === "steps_list") {
    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY - 315,
      baseSize: 86,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      crossOutPart: slide.crossOutPart,
      crossProgress,
      alpha: enter,
      notationMode,
    });

    const steps = slide.steps && slide.steps.length > 0 ? slide.steps : [];
    const startY = stageCenterY - 115;
    const rowGap = 165;

    steps.forEach((step, idx) => {
      const stepDelay = idx * 0.45;
      const stepEnter = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - stepDelay) / 0.45)));
      const ry = startY + idx * rowGap + (1 - stepEnter) * 24;

      ctx.save();
      ctx.globalAlpha = stepEnter;
      drawRoundedRect(ctx, 88, ry - 68, CANVAS_WIDTH - 176, 136, 28);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      // Rich math on left half
      drawRichMath(ctx, step.expr, {
        cx: 325,
        cy: ry,
        baseSize: 44,
        maxWidth: 420,
        inkColor: idx === steps.length - 1 ? palette.accent : palette.ink,
        accentColor: palette.accent,
        alpha: stepEnter,
        notationMode,
      });

      // Arabic Note on right
      ctx.font = `600 32px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
      ctx.fillStyle = palette.muted;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.direction = "rtl";
      ctx.fillText(step.note, CANVAS_WIDTH - 124, ry);
      ctx.restore();
    });

    if (slide.badgeText) {
      drawPill(
        ctx,
        slide.badgeText,
        centerX,
        startY + Math.max(1, steps.length) * rowGap + 25,
        palette.badgeBg,
        palette.badgeText,
        undefined,
        34,
        enter
      );
    }
  } else if (slide.layout === "radial_answer") {
    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY - 315,
      baseSize: 66,
      inkColor: palette.muted,
      accentColor: palette.accent,
      alpha: enter,
      notationMode,
    });

    const ansText = slide.secondaryExpression || slide.accentPart || slide.mainExpression;

    drawRadialTicks(
      ctx,
      centerX,
      stageCenterY - 20,
      225,
      275,
      24,
      slideElapsedSec * 0.35,
      palette.accent,
      0.85 * enter
    );

    ctx.save();
    ctx.translate(centerX, stageCenterY - 20);
    ctx.scale(0.82 + 0.18 * pop, 0.82 + 0.18 * pop);
    drawRichMath(ctx, ansText, {
      cx: 0,
      cy: 0,
      baseSize: 152,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart || ".",
      alpha: enter,
      notationMode,
    });
    ctx.restore();

    drawPill(
      ctx,
      slide.badgeText || "الإجابة النهائية",
      centerX,
      stageCenterY + 265,
      palette.badgeBg,
      palette.badgeText,
      undefined,
      38,
      enter
    );
  } else if (slide.layout === "number_strip") {
    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY - 210,
      baseSize: 112,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      alpha: enter,
      notationMode,
    });

    if (slide.secondaryExpression) {
      drawRichMath(ctx, slide.secondaryExpression, {
        cx: centerX,
        cy: stageCenterY - 40,
        baseSize: 46,
        inkColor: palette.muted,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        alpha: enter,
        notationMode,
      });
    }

    const items = slide.stripItems || [];
    if (items.length > 0) {
      const count = items.length;
      const maxSpan = 880;
      const stepX = count > 1 ? maxSpan / (count - 1) : 0;
      const startX = centerX - (count > 1 ? maxSpan / 2 : 0);
      const stripY = stageCenterY + 210;

      items.forEach((item, idx) => {
        const ix = startX + idx * stepX;
        const r = item.active ? 48 : 38;
        ctx.save();
        ctx.globalAlpha = enter;

        ctx.beginPath();
        ctx.arc(ix, stripY, r, 0, Math.PI * 2);
        ctx.fillStyle = item.active ? palette.accent : palette.cardBg;
        ctx.fill();
        if (!item.active) {
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = palette.cardBorder;
          ctx.stroke();
        }

        ctx.fillStyle = item.active ? "#FFFFFF" : palette.ink;
        ctx.font = `800 ${item.active ? 34 : 28}px "IBM Plex Mono", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "ltr";
        ctx.fillText(localizeMathString(item.label, notationMode), ix, stripY + 1);

        ctx.fillStyle = item.active ? palette.accent : palette.muted;
        ctx.font = `700 24px "IBM Plex Mono", sans-serif`;
        ctx.fillText(localizeMathString(item.sub, notationMode), ix, stripY + r + 32);
        ctx.restore();
      });
    }
  } else if (slide.layout === "fraction_circle") {
    const num = Math.max(0, slide.visualData?.numerator ?? 3);
    const den = Math.max(1, Math.min(24, slide.visualData?.denominator ?? 4));
    const fillRatio = Math.min(1, num / den);
    const animFill = fillRatio * easeOutCubic(Math.min(1, slideElapsedSec / 0.9));

    const pieY = stageCenterY - 120;
    const pieR = 205;

    // Base circle
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.beginPath();
    ctx.arc(centerX, pieY, pieR, 0, Math.PI * 2);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    // Animated filled wedge
    if (animFill > 0) {
      ctx.beginPath();
      ctx.moveTo(centerX, pieY);
      ctx.arc(
        centerX,
        pieY,
        pieR - 3,
        -Math.PI / 2,
        -Math.PI / 2 + animFill * Math.PI * 2
      );
      ctx.closePath();
      ctx.fillStyle = palette.accent;
      ctx.fill();
    }

    // Slice division lines
    ctx.strokeStyle = palette.bg;
    ctx.lineWidth = 6;
    for (let i = 0; i < den; i++) {
      const a = -Math.PI / 2 + (i / den) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(centerX, pieY);
      ctx.lineTo(centerX + Math.cos(a) * pieR, pieY + Math.sin(a) * pieR);
      ctx.stroke();
    }
    ctx.restore();

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY + 195,
      baseSize: 94,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      alpha: enter,
      notationMode,
    });

    if (slide.badgeText) {
      drawPill(
        ctx,
        slide.badgeText,
        centerX,
        stageCenterY + 340,
        palette.cardBg,
        palette.ink,
        palette.cardBorder,
        34,
        enter
      );
    }
  } else if (slide.layout === "area_model") {
    const vd = slide.visualData || {};
    const gridW = 540;
    const gridH = 440;
    const gx = centerX - gridW / 2 + 28;
    const gy = stageCenterY - 210;
    const splitX = gridW * 0.56;
    const splitY = gridH * 0.56;

    // Top labels
    ctx.save();
    ctx.globalAlpha = enter;
    drawRichMath(ctx, vd.topLabelA || "a", {
      cx: gx + splitX / 2,
      cy: gy - 44,
      baseSize: 44,
      inkColor: palette.ink,
      accentColor: palette.accent,
      notationMode,
    });
    drawRichMath(ctx, vd.topLabelB || "b", {
      cx: gx + splitX + (gridW - splitX) / 2,
      cy: gy - 44,
      baseSize: 44,
      inkColor: palette.accent,
      accentColor: palette.accent,
      notationMode,
    });
    // Side labels
    drawRichMath(ctx, vd.sideLabelA || "a", {
      cx: gx - 56,
      cy: gy + splitY / 2,
      baseSize: 44,
      inkColor: palette.ink,
      accentColor: palette.accent,
      notationMode,
    });
    drawRichMath(ctx, vd.sideLabelB || "b", {
      cx: gx - 56,
      cy: gy + splitY + (gridH - splitY) / 2,
      baseSize: 44,
      inkColor: palette.accent,
      accentColor: palette.accent,
      notationMode,
    });
    ctx.restore();

    const boxes = [
      {
        x: gx,
        y: gy,
        w: splitX - 6,
        h: splitY - 6,
        label: vd.topLeft || "a^2",
        fill: palette.cardBg,
        color: palette.ink,
        delay: 0.05,
      },
      {
        x: gx + splitX + 6,
        y: gy,
        w: gridW - splitX - 6,
        h: splitY - 6,
        label: vd.topRight || "ab",
        fill: palette.accentSoft,
        color: palette.accent,
        delay: 0.35,
      },
      {
        x: gx,
        y: gy + splitY + 6,
        w: splitX - 6,
        h: gridH - splitY - 6,
        label: vd.bottomLeft || "ab",
        fill: palette.accentSoft,
        color: palette.accent,
        delay: 0.65,
      },
      {
        x: gx + splitX + 6,
        y: gy + splitY + 6,
        w: gridW - splitX - 6,
        h: gridH - splitY - 6,
        label: vd.bottomRight || "b^2",
        fill: palette.badgeBg,
        color: palette.badgeText,
        delay: 0.95,
      },
    ];

    boxes.forEach((b) => {
      const boxEnter = easeOutBack(Math.max(0, Math.min(1, (slideElapsedSec - b.delay) / 0.45)));
      ctx.save();
      ctx.globalAlpha = boxEnter;
      drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 20);
      ctx.fillStyle = b.fill;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      drawRichMath(ctx, b.label, {
        cx: b.x + b.w / 2,
        cy: b.y + b.h / 2,
        baseSize: 52,
        maxWidth: b.w - 24,
        inkColor: b.color,
        accentColor: b.color,
        alpha: boxEnter,
        notationMode,
      });
      ctx.restore();
    });

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: gy + gridH + 92,
      baseSize: 60,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      alpha: enter,
      notationMode,
    });

    if (slide.badgeText) {
      drawPill(
        ctx,
        slide.badgeText,
        centerX,
        gy + gridH + 195,
        palette.cardBg,
        palette.ink,
        palette.cardBorder,
        32,
        enter
      );
    }
  } else if (slide.layout === "number_line") {
    const vd = slide.visualData || {};
    const minV = vd.lineMin ?? 9;
    const maxV = vd.lineMax ?? 10;
    const span = Math.max(0.001, maxV - minV);
    const targetV = vd.markerValue ?? (minV + maxV) / 2;
    const ratio = Math.max(0, Math.min(1, (targetV - minV) / span));
    const slideRatio = ratio * easeOutCubic(Math.min(1, Math.max(0, (slideElapsedSec - 0.2) / 0.9)));

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY - 250,
      baseSize: 92,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      alpha: enter,
      notationMode,
    });

    const lineY = stageCenterY + 40;
    const leftX = 140;
    const rightX = CANVAS_WIDTH - 140;
    const lineW = rightX - leftX;

    ctx.save();
    ctx.globalAlpha = enter;
    // Axis line
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(leftX, lineY);
    ctx.lineTo(rightX, lineY);
    ctx.stroke();

    // Ticks
    const tickCount = 10;
    for (let i = 0; i <= tickCount; i++) {
      const tx = leftX + (i / tickCount) * lineW;
      const isEnd = i === 0 || i === tickCount || i === 5;
      ctx.lineWidth = isEnd ? 6 : 3;
      ctx.strokeStyle = isEnd ? palette.ink : palette.muted;
      ctx.beginPath();
      ctx.moveTo(tx, lineY - (isEnd ? 26 : 14));
      ctx.lineTo(tx, lineY + (isEnd ? 26 : 14));
      ctx.stroke();
    }

    // End numeric labels
    ctx.fillStyle = palette.ink;
    ctx.font = `800 42px "IBM Plex Mono", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.direction = "ltr";
    ctx.fillText(localizeMathString(String(minV), notationMode), leftX, lineY + 42);
    ctx.fillText(localizeMathString(String(maxV), notationMode), rightX, lineY + 42);

    // Animated marker pin
    const markerX = leftX + slideRatio * lineW;
    ctx.beginPath();
    ctx.arc(markerX, lineY, 24, 0, Math.PI * 2);
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = palette.bg;
    ctx.stroke();

    // Marker label pill above pin
    const mLabel = vd.markerLabel || String(targetV);
    drawPill(ctx, localizeMathString(mLabel, notationMode), markerX, lineY - 95, palette.accent, "#FFFFFF", undefined, 34, enter);
    ctx.restore();

    if (slide.secondaryExpression) {
      drawRichMath(ctx, slide.secondaryExpression, {
        cx: centerX,
        cy: stageCenterY + 260,
        baseSize: 48,
        inkColor: palette.muted,
        accentColor: palette.accent,
        alpha: enter,
        notationMode,
      });
    }
  } else if (slide.layout === "right_triangle") {
    const vd = slide.visualData || {};
    const ax = centerX - 210;
    const ay = stageCenterY - 220;
    const bx = centerX - 210;
    const by = stageCenterY + 130;
    const cxPt = centerX + 230;
    const cyPt = stageCenterY + 130;

    const drawP = easeOutCubic(Math.min(1, slideElapsedSec / 0.85));

    ctx.save();
    ctx.globalAlpha = enter;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 10;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Draw triangle edges progressively
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, ay + (by - ay) * Math.min(1, drawP * 2));
    if (drawP > 0.35) {
      const p2 = Math.min(1, (drawP - 0.35) / 0.4);
      ctx.lineTo(bx + (cxPt - bx) * p2, by);
    }
    if (drawP > 0.65) {
      const p3 = Math.min(1, (drawP - 0.65) / 0.35);
      ctx.lineTo(cxPt + (ax - cxPt) * p3, cyPt + (ay - cyPt) * p3);
    }
    ctx.stroke();

    // Right angle square
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(bx, by - 42, 42, 42);

    // Side labels
    drawRichMath(ctx, vd.sideA || "a", {
      cx: bx - 68,
      cy: (ay + by) / 2,
      baseSize: 58,
      inkColor: palette.ink,
      accentColor: palette.accent,
      notationMode,
    });
    drawRichMath(ctx, vd.sideB || "b", {
      cx: (bx + cxPt) / 2,
      cy: by + 62,
      baseSize: 58,
      inkColor: palette.ink,
      accentColor: palette.accent,
      notationMode,
    });
    drawRichMath(ctx, vd.sideC || "?", {
      cx: (ax + cxPt) / 2 + 52,
      cy: (ay + cyPt) / 2 - 42,
      baseSize: 66,
      inkColor: palette.accent,
      accentColor: palette.accent,
      notationMode,
    });
    ctx.restore();

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY + 275,
      baseSize: 68,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      alpha: enter,
      notationMode,
    });

    if (slide.badgeText) {
      drawPill(
        ctx,
        localizeMathString(slide.badgeText, notationMode),
        centerX,
        stageCenterY + 385,
        palette.accentSoft,
        palette.accent,
        palette.accent,
        32,
        enter
      );
    }
  } else if (slide.layout === "balance_scale") {
    const vd = slide.visualData || {};
    const tilt = Math.sin(slideElapsedSec * 3.5) * Math.max(0, 0.08 - slideElapsedSec * 0.04);
    const pivotY = stageCenterY + 55;

    ctx.save();
    ctx.globalAlpha = enter;
    // Fulcrum stand
    ctx.fillStyle = palette.muted;
    ctx.beginPath();
    ctx.moveTo(centerX, pivotY);
    ctx.lineTo(centerX - 55, pivotY + 120);
    ctx.lineTo(centerX + 55, pivotY + 120);
    ctx.closePath();
    ctx.fill();

    // Beam
    ctx.save();
    ctx.translate(centerX, pivotY);
    ctx.rotate(tilt);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 12;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-320, 0);
    ctx.lineTo(320, 0);
    ctx.stroke();

    // Left & Right pans
    [-290, 290].forEach((px, i) => {
      ctx.fillStyle = palette.cardBg;
      ctx.strokeStyle = i === 0 ? palette.ink : palette.accent;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, px - 145, -135, 290, 115, 24);
      ctx.fill();
      ctx.stroke();

      const panText = i === 0 ? vd.leftPan || "2x + 4" : vd.rightPan || "14";
      drawRichMath(ctx, panText, {
        cx: px,
        cy: -77,
        baseSize: 52,
        maxWidth: 250,
        inkColor: i === 0 ? palette.ink : palette.accent,
        accentColor: palette.accent,
        crossOutPart: slide.crossOutPart,
        crossProgress,
        notationMode,
      });
    });
    ctx.restore();
    ctx.restore();

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY - 260,
      baseSize: 82,
      inkColor: palette.ink,
      accentColor: palette.accent,
      crossOutPart: slide.crossOutPart,
      crossProgress,
      alpha: enter,
      notationMode,
    });

    if (slide.badgeText) {
      drawPill(
        ctx,
        localizeMathString(slide.badgeText, notationMode),
        centerX,
        stageCenterY + 295,
        palette.badgeBg,
        palette.badgeText,
        undefined,
        38,
        enter
      );
    }
  } else if (slide.layout === "find_mistake") {
    const mistakeIdx = slide.visualData?.mistakeLineIndex ?? 1;
    const revealAt = Math.min(duration * 0.52, 1.75);
    const revealed = slideElapsedSec >= revealAt;

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY - 320,
      baseSize: 78,
      inkColor: palette.ink,
      accentColor: palette.accent,
      alpha: enter,
      notationMode,
    });

    const steps = slide.steps && slide.steps.length > 0 ? slide.steps : [];
    const startY = stageCenterY - 125;
    const rowGap = 160;

    steps.forEach((st, idx) => {
      const isMistake = idx === mistakeIdx;
      const ry = startY + idx * rowGap;
      ctx.save();
      ctx.globalAlpha = enter;
      drawRoundedRect(ctx, 88, ry - 66, CANVAS_WIDTH - 176, 132, 26);
      ctx.fillStyle = revealed && isMistake ? palette.accentSoft : palette.cardBg;
      ctx.fill();
      ctx.lineWidth = revealed && isMistake ? 4 : 2;
      ctx.strokeStyle = revealed && isMistake ? palette.accent : palette.cardBorder;
      ctx.stroke();

      drawRichMath(ctx, st.expr, {
        cx: 350,
        cy: ry,
        baseSize: 42,
        maxWidth: 460,
        inkColor: revealed && isMistake ? palette.accent : palette.ink,
        accentColor: palette.accent,
        crossOutPart: revealed && isMistake ? st.expr : undefined,
        crossProgress: revealed && isMistake ? 1 : 0,
        notationMode,
      });

      ctx.font = `700 30px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
      ctx.fillStyle = revealed && isMistake ? palette.accent : palette.muted;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.direction = "rtl";
      ctx.fillText(revealed && isMistake ? "✗ هنا الخطأ!" : st.note, CANVAS_WIDTH - 122, ry);
      ctx.restore();
    });

    if (revealed && slide.visualData?.correctionText) {
      drawPill(
        ctx,
        slide.visualData.correctionText,
        centerX,
        startY + Math.max(1, steps.length) * rowGap + 25,
        palette.accent,
        "#FFFFFF",
        undefined,
        34,
        1
      );
    } else if (!revealed) {
      const secLeft = Math.max(1, Math.ceil(revealAt - slideElapsedSec));
      drawPill(
        ctx,
        `اكتشف الخطأ خلال ${secLeft}...`,
        centerX,
        startY + Math.max(1, steps.length) * rowGap + 25,
        palette.cardBg,
        palette.ink,
        palette.cardBorder,
        34,
        enter
      );
    }
  } else if (slide.layout === "split_compare") {
    const vd = slide.visualData || {};
    const tradLines = vd.traditionalLines || ["الخطوة 1...", "الخطوة 2...", "الخطوة 3..."];
    const shortcut = vd.shortcutLine || slide.mainExpression;

    // Top Panel: Traditional Method
    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, 88, stageCenterY - 350, CANVAS_WIDTH - 176, 310, 28);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    ctx.font = `700 30px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "right";
    ctx.direction = "rtl";
    ctx.fillText(vd.traditionalLabel || "الطريقة التقليدية", CANVAS_WIDTH - 128, stageCenterY - 295);

    tradLines.slice(0, 4).forEach((ln, idx) => {
      drawRichMath(ctx, ln, {
        cx: centerX,
        cy: stageCenterY - 220 + idx * 52,
        baseSize: 40,
        maxWidth: 780,
        inkColor: palette.muted,
        accentColor: palette.accent,
        notationMode,
      });
    });
    ctx.restore();

    // Bottom Panel: Smart Shortcut
    const smartEnter = easeOutBack(Math.max(0, Math.min(1, (slideElapsedSec - 0.4) / 0.5)));
    ctx.save();
    ctx.globalAlpha = smartEnter;
    drawRoundedRect(ctx, 88, stageCenterY + 10, CANVAS_WIDTH - 176, 260, 28);
    ctx.fillStyle = palette.accentSoft;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = palette.accent;
    ctx.stroke();

    ctx.font = `800 34px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillStyle = palette.accent;
    ctx.textAlign = "right";
    ctx.direction = "rtl";
    ctx.fillText(vd.shortcutLabel || "الطريقة الذهنية السريعة", CANVAS_WIDTH - 128, stageCenterY + 70);

    drawRichMath(ctx, shortcut, {
      cx: centerX,
      cy: stageCenterY + 170,
      baseSize: 56,
      maxWidth: 820,
      inkColor: palette.ink,
      accentColor: palette.accent,
      alpha: smartEnter,
      notationMode,
    });
    ctx.restore();

    if (slide.badgeText) {
      drawPill(
        ctx,
        slide.badgeText,
        centerX,
        stageCenterY + 350,
        palette.badgeBg,
        palette.badgeText,
        undefined,
        36,
        smartEnter
      );
    }
  } else if (slide.layout === "challenge_outro") {
    // 3-2-1 countdown progress ring
    const countdownSec = 3;
    const rem = Math.max(0, countdownSec - slideElapsedSec);
    const arcFrac = Math.min(1, slideElapsedSec / countdownSec);

    ctx.save();
    ctx.globalAlpha = enter * 0.85;
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(centerX, stageCenterY - 260, 56, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = palette.accent;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(
      centerX,
      stageCenterY - 260,
      56,
      -Math.PI / 2,
      -Math.PI / 2 + (1 - arcFrac) * Math.PI * 2
    );
    ctx.stroke();

    ctx.fillStyle = palette.ink;
    ctx.font = `800 44px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(rem > 0.1 ? String(Math.ceil(rem)) : "!", centerX, stageCenterY - 258);
    ctx.restore();

    drawRadialTicks(
      ctx,
      centerX,
      stageCenterY - 20,
      230,
      280,
      28,
      slideElapsedSec * 0.4,
      palette.accent,
      0.5 * enter
    );

    ctx.save();
    ctx.translate(centerX, stageCenterY - 20);
    ctx.scale(0.9 + 0.1 * pop, 0.9 + 0.1 * pop);
    drawRichMath(ctx, slide.mainExpression, {
      cx: 0,
      cy: 0,
      baseSize: 120,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart || "?",
      alpha: enter,
      notationMode,
    });
    ctx.restore();

    if (slide.secondaryExpression) {
      drawRichMath(ctx, slide.secondaryExpression, {
        cx: centerX,
        cy: stageCenterY + 190,
        baseSize: 44,
        inkColor: palette.muted,
        accentColor: palette.accent,
        alpha: enter,
        notationMode,
      });
    }

    drawPill(
      ctx,
      slide.badgeText || "اكتب الإجابة بالتعليقات",
      centerX,
      stageCenterY + 325,
      palette.badgeBg,
      palette.badgeText,
      undefined,
      36,
      enter
    );
  } else if (slide.layout === "animated_diagram") {
    const board = { x: 140, y: stageCenterY - 360, w: 800, h: 560 };
    const frame = computeAnimatedDiagramFrame(slide.visualData?.animatedDiagram, progress, board);
    const resolveDiagramColor = (role: DiagramColorRole) => {
      if (role === "secondary") return palette.secondaryAccent;
      if (role === "muted") return palette.muted;
      if (role === "ink") return palette.ink;
      return palette.accent;
    };

    // Board Card Background
    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, board.x, board.y, board.w, board.h, 28);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    // Clip interior to rounded board
    ctx.clip();

    // Grid
    if (frame.showGrid) {
      ctx.save();
      ctx.globalAlpha = enter * 0.14;
      ctx.strokeStyle = palette.muted;
      ctx.lineWidth = 1.5;
      for (const gx of frame.gridX) {
        ctx.beginPath();
        ctx.moveTo(gx, board.y);
        ctx.lineTo(gx, board.y + board.h);
        ctx.stroke();
      }
      for (const gy of frame.gridY) {
        ctx.beginPath();
        ctx.moveTo(board.x, gy);
        ctx.lineTo(board.x + board.w, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Axes & Ticks
    if (frame.showAxes) {
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.strokeStyle = palette.muted;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(board.x, frame.originPx.y);
      ctx.lineTo(board.x + board.w, frame.originPx.y);
      ctx.moveTo(frame.originPx.x, board.y);
      ctx.lineTo(frame.originPx.x, board.y + board.h);
      ctx.stroke();

      ctx.fillStyle = palette.muted;
      ctx.font = `600 18px "IBM Plex Mono", monospace`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      for (const t of frame.xTicks) {
        ctx.beginPath();
        ctx.moveTo(t.px, frame.originPx.y - 6);
        ctx.lineTo(t.px, frame.originPx.y + 6);
        ctx.stroke();
        ctx.fillText(t.label, t.px, Math.min(board.y + board.h - 14, frame.originPx.y + 20));
      }

      ctx.textAlign = "right";
      for (const t of frame.yTicks) {
        ctx.beginPath();
        ctx.moveTo(frame.originPx.x - 6, t.py);
        ctx.lineTo(frame.originPx.x + 6, t.py);
        ctx.stroke();
        ctx.fillText(t.label, Math.max(board.x + 28, frame.originPx.x - 14), t.py);
      }
      ctx.restore();
    }

    // Function Curves & Tracer Dots
    for (const curve of frame.curves) {
      const col = resolveDiagramColor(curve.color);
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.strokeStyle = col;
      ctx.lineWidth = 5.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const seg of curve.segments) {
        if (seg.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(seg[0].x, seg[0].y);
        for (let i = 1; i < seg.length; i++) {
          ctx.lineTo(seg[i].x, seg[i].y);
        }
        ctx.stroke();
      }

      if (curve.label && curve.labelPos) {
        drawRoundedRect(ctx, curve.labelPos.x - 56, curve.labelPos.y - 18, 112, 32, 10);
        ctx.fillStyle = palette.cardBg;
        ctx.globalAlpha = enter * 0.9;
        ctx.fill();
        ctx.globalAlpha = enter;
        ctx.lineWidth = 2;
        ctx.strokeStyle = col;
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.font = `700 22px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(curve.label, curve.labelPos.x, curve.labelPos.y);
      }

      if (curve.dot) {
        const d = curve.dot;
        const pillX = Math.max(board.x + 84, Math.min(board.x + board.w - 84, d.x));
        const pillY = d.y - 34 < board.y + 24 ? d.y + 34 : d.y - 34;

        ctx.save();
        ctx.globalAlpha = enter * 0.6;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x, d.axisY);
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.axisX, d.y);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = enter * 0.22;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 8.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(d.x, d.y, 3.5, 0, Math.PI * 2);
        ctx.fill();

        drawRoundedRect(ctx, pillX - 66, pillY - 17, 132, 34, 17);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `700 20px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`(${d.mathX}, ${d.mathY})`, pillX, pillY);
      }
      ctx.restore();
    }

    // Geometric Elements
    for (const sh of frame.shapes) {
      if (sh.alpha <= 0.01) continue;
      const col = resolveDiagramColor(sh.color);
      ctx.save();
      ctx.globalAlpha = enter * sh.alpha;
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (sh.dashed) ctx.setLineDash([10, 8]);

      let labelPos: { x: number; y: number } | null = null;

      if (sh.kind === "line" || sh.kind === "arrow") {
        const ex = sh.px + (sh.px2 - sh.px) * sh.drawFraction;
        const ey = sh.py + (sh.py2 - sh.py) * sh.drawFraction;
        labelPos = { x: (sh.px + ex) / 2, y: (sh.py + ey) / 2 - 18 };
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(sh.px, sh.py);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        if (sh.kind === "arrow" && sh.drawFraction > 0.12) {
          const angle = Math.atan2(sh.py2 - sh.py, sh.px2 - sh.px);
          const headLen = 18;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(ex - headLen * Math.cos(angle - Math.PI / 6), ey - headLen * Math.sin(angle - Math.PI / 6));
          ctx.lineTo(ex, ey);
          ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 6), ey - headLen * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        }
      } else if (sh.kind === "circle") {
        labelPos = { x: sh.px, y: sh.py - sh.ry - 16 };
        if (sh.fill) {
          ctx.save();
          ctx.globalAlpha = enter * sh.alpha * sh.fillOpacity * sh.drawFraction;
          ctx.beginPath();
          ctx.ellipse(sh.px, sh.py, sh.rx, sh.ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        const endArc = sh.drawFraction >= 0.999 ? Math.PI * 2 : -Math.PI / 2 + Math.PI * 2 * sh.drawFraction;
        const startArc = sh.drawFraction >= 0.999 ? 0 : -Math.PI / 2;
        ctx.ellipse(sh.px, sh.py, sh.rx, sh.ry, 0, startArc, endArc);
        ctx.stroke();
      } else if (sh.kind === "arc") {
        const anticlockwise = sh.endAngleRad < sh.startAngleRad;
        const midAngle = (sh.startAngleRad + sh.endAngleRad) / 2;
        labelPos = {
          x: sh.px + (sh.rx + 28) * Math.cos(midAngle),
          y: sh.py + (sh.ry + 28) * Math.sin(midAngle),
        };
        if (sh.fill) {
          ctx.save();
          ctx.globalAlpha = enter * sh.alpha * sh.fillOpacity;
          ctx.beginPath();
          ctx.moveTo(sh.px, sh.py);
          ctx.ellipse(sh.px, sh.py, sh.rx, sh.ry, 0, sh.startAngleRad, sh.endAngleRad, anticlockwise);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.ellipse(sh.px, sh.py, sh.rx, sh.ry, 0, sh.startAngleRad, sh.endAngleRad, anticlockwise);
        ctx.stroke();
      } else if (sh.kind === "rect") {
        labelPos = { x: sh.px, y: sh.py };
        ctx.save();
        ctx.translate(sh.px, sh.py);
        ctx.rotate(sh.rotationRad);
        drawRoundedRect(ctx, -sh.widthPx / 2, -sh.heightPx / 2, sh.widthPx, sh.heightPx, 10);
        if (sh.fill) {
          ctx.save();
          ctx.globalAlpha = enter * sh.alpha * sh.fillOpacity;
          ctx.fill();
          ctx.restore();
        }
        ctx.stroke();
        ctx.restore();
      } else if (sh.kind === "polygon" && sh.pointsPx.length >= 2) {
        const cxPoly = sh.pointsPx.reduce((s, p) => s + p.x, 0) / sh.pointsPx.length;
        const cyPoly = sh.pointsPx.reduce((s, p) => s + p.y, 0) / sh.pointsPx.length;
        labelPos = { x: cxPoly, y: cyPoly };
        ctx.beginPath();
        ctx.moveTo(sh.pointsPx[0].x, sh.pointsPx[0].y);
        for (let i = 1; i < sh.pointsPx.length; i++) {
          ctx.lineTo(sh.pointsPx[i].x, sh.pointsPx[i].y);
        }
        ctx.closePath();
        if (sh.fill) {
          ctx.save();
          ctx.globalAlpha = enter * sh.alpha * sh.fillOpacity * sh.drawFraction;
          ctx.fill();
          ctx.restore();
        }
        ctx.stroke();
      } else if (sh.kind === "point") {
        labelPos = { x: sh.px + 22, y: sh.py - 18 };
        ctx.save();
        ctx.globalAlpha = enter * sh.alpha * 0.22;
        ctx.beginPath();
        ctx.arc(sh.px, sh.py, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(sh.px, sh.py, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(sh.px, sh.py, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      if (sh.label && labelPos) {
        ctx.setLineDash([]);
        drawRoundedRect(ctx, labelPos.x - 24, labelPos.y - 16, 48, 30, 8);
        ctx.fillStyle = palette.cardBg;
        ctx.globalAlpha = enter * sh.alpha * 0.85;
        ctx.fill();
        ctx.globalAlpha = enter * sh.alpha;
        ctx.fillStyle = col;
        ctx.font = `700 24px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(sh.label, labelPos.x, labelPos.y);
      }

      ctx.restore();
    }

    ctx.restore(); // unclip board

    if (slide.mainExpression) {
      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: stageCenterY + 270,
        baseSize: 54,
        maxWidth: 860,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        alpha: enter,
        notationMode,
      });
    }

    if (slide.badgeText) {
      drawPill(
        ctx,
        slide.badgeText,
        centerX,
        stageCenterY + 365,
        palette.accentSoft,
        palette.accent,
        palette.accent,
        34,
        enter
      );
    }
  }

  ctx.restore();
  ctx.restore(); // end transition transform/alpha

  // 4. Synchronized Word-by-Word Arabic Captions (Optional)
  if (overlay.showCaptions && !slide.hideCaption) {
    drawKaraokeCaptions(ctx, slide.narration, progress, palette, spec);
  }

  // 5. Thin bottom overall progress bar (Optional)
  if (overlay.showProgressBar) {
    ctx.save();
    ctx.fillStyle = palette.cardBorder;
    ctx.fillRect(spec.progressMarginX, spec.progressY, spec.width - spec.progressMarginX * 2, 6);
    ctx.fillStyle = palette.accent;
    const overallProgress = (slideIndex + progress) / Math.max(1, totalSlides);
    ctx.fillRect(
      spec.progressMarginX,
      spec.progressY,
      (spec.width - spec.progressMarginX * 2) * overallProgress,
      6
    );
    ctx.restore();
  }

  // 6. Floating Callout / Pointer Annotation
  if (slide.callout?.enabled && (slide.callout.text.trim() || slide.callout.style === "ring")) {
    const c = slide.callout;
    const cx = (Math.max(10, Math.min(90, c.xPct)) / 100) * spec.width;
    const bob = Math.sin(slideElapsedSec * 3.5) * 6;
    const cy = (Math.max(15, Math.min(85, c.yPct)) / 100) * spec.height + bob;
    const callPop = easeOutBack(Math.min(1, Math.max(0, slideElapsedSec - 0.2) / 0.45));
    const scaleCallout = 0.65 + 0.35 * callPop;

    ctx.save();
    ctx.globalAlpha = Math.min(1, callPop);
    ctx.translate(cx, cy);
    ctx.scale(scaleCallout, scaleCallout);

    let pillY = 0;
    if (c.style === "ring") {
      ctx.save();
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, c.text.trim() ? -32 : 0, 60, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = palette.accentSoft;
      ctx.fill();
      ctx.restore();
      pillY = 54;
    } else if (c.style === "arrow_up") {
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(14, -30);
      ctx.lineTo(5, -30);
      ctx.lineTo(5, -18);
      ctx.lineTo(-5, -18);
      ctx.lineTo(-5, -30);
      ctx.lineTo(-14, -30);
      ctx.closePath();
      ctx.fill();
      pillY = 12;
    } else if (c.style === "arrow_down") {
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(0, 48);
      ctx.lineTo(14, 30);
      ctx.lineTo(5, 30);
      ctx.lineTo(5, 18);
      ctx.lineTo(-5, 18);
      ctx.lineTo(-5, 30);
      ctx.lineTo(-14, 30);
      ctx.closePath();
      ctx.fill();
      pillY = -12;
    }

    if (c.text.trim()) {
      drawPill(
        ctx,
        c.text,
        0,
        pillY,
        palette.accent,
        palette.badgeText,
        undefined,
        28,
        Math.min(1, callPop)
      );
    }

    ctx.restore();
  }

  // 7. Customizable Animated Brand Logo Overlay (on top of video)
  if (overlay.showHeader) {
    drawBrandLogoOverlay(
      ctx,
      brand,
      palette,
      globalElapsedSec ?? slideElapsedSec,
      spec,
      avatarImage
    );
  }
}
