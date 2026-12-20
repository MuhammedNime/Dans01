import type { ChannelBrand, DiagramColorRole, MathSlide, VideoAspectRatio } from "../types";
import { computeAnimatedDiagramFrame } from "./animatedDiagram";
import { type AspectRatioSpec, getAspectRatioSpec } from "./aspectRatio";
import { drawGeometryConstructionBoard } from "./geometryCanvasRenderer";
import { computeLogoPlacement } from "./brandLogoLayout";
import {
  drawRichMath,
  hasRichMathTokens,
  localizeMathString,
  matchChallengeOptionIndex,
  measureRichMathBox,
  measureRichMathTokenX,
  setActiveCanvasSemanticMath,
} from "./mathNotation";
import { computeLiveSolveFrame } from "./liveSolveTimeline";
import { computeLongDivisionFrame } from "./longDivisionTimeline";
import { computeSticksMathFrame } from "./sticksMathTimeline";
import { computeVerticalArithmeticFrame } from "./verticalArithmeticTimeline";
import { computeMorphFrame } from "./morphTimeline";
import {
  computeNarrationCueState,
  matchLabelCue,
  matchStepCue,
  parseTriangleSideLabel,
  resolveTriangleSideRoles,
} from "./narrationCue";
import {
  computeOrbitalRingGeometry,
  isOrbitalRingCompatible,
  resolveCardTone,
  resolveHookStyle,
} from "./hookVariants";
import { getEffectiveSlideDuration, getSpeechWindowRatio } from "./slideTiming";
import { isHexLight, resolveSlidePalette, type ThemePalette } from "./themePalette";
import {
  resolveEffectiveBackgroundPattern,
  resolveEffectiveMotionStyle,
  resolveFontFamilies,
} from "./visualDirector";
import {
  computeAnswerBurstFrame,
  computeAudioSpectrumBars,
  computeBalancePhysicsFrame,
  computeCardFlip3D,
  computeImpactShakeFrame,
  computeQuadBezierPoint,
  computeRollupDisplayExpression,
  computeStageCameraFrame,
  computeStampSlamFrame,
  computeStepWritingState,
  isBranchGlowMotion,
  isBurstEnhancedMotion,
  isCalculusRiemannMotion,
  shouldEnablePenWriting,
  shouldShowAudioSpectrum,
  type AnswerBurstFrame,
} from "./stageMotionFx";
import {
  compute3DSolidFrame,
  computePauseChallengePhase,
  computeVisualProofFrame,
  resolvePauseChallengeData,
  resolveStatsChartData,
  resolveViralPuzzleData,
} from "./visual3dAndProofs";
import type { CaptionHighlightStyle } from "../types";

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

function drawPenNibCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  accentColor: string,
  isLightBoard: boolean,
  scale = 1
) {
  ctx.save();
  ctx.translate(x, y);
  if (scale !== 1) ctx.scale(scale, scale);

  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 16;
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10, -16);
  ctx.lineTo(32, -44);
  ctx.lineTo(39, -38);
  ctx.lineTo(17, -10);
  ctx.closePath();
  ctx.fillStyle = isLightBoard ? "#0F172A" : "#F8FAFC";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10, -16);
  ctx.lineTo(17, -10);
  ctx.closePath();
  ctx.fillStyle = accentColor;
  ctx.fill();
  ctx.restore();
}

function drawAnswerBurstAt(
  ctx: CanvasRenderingContext2D,
  burst: AnswerBurstFrame | null,
  cx: number,
  cy: number,
  accentColor: string,
  secondaryColor: string,
  alphaScale = 1
) {
  if (!burst || !burst.active) return;
  ctx.save();
  if (burst.ring1Alpha > 0.02) {
    ctx.globalAlpha = burst.ring1Alpha * alphaScale;
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, burst.ring1Radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (burst.ring2Alpha > 0.02) {
    ctx.globalAlpha = burst.ring2Alpha * alphaScale;
    ctx.strokeStyle = secondaryColor;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, burst.ring2Radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const pt of burst.particles) {
    ctx.globalAlpha = pt.alpha * alphaScale;
    ctx.fillStyle = pt.useSecondary ? secondaryColor : accentColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1.5, pt.radius), 0, Math.PI * 2);
    ctx.fill();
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
  alpha = 1,
  notationMode: "latin" | "arabic" = "latin",
  accentColor?: string,
  displayFont = '"Cairo", "IBM Plex Sans Arabic", sans-serif'
) {
  if (!text.trim()) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const isRich = hasRichMathTokens(text);
  const padX = 44;
  let width = 220;
  let height = fontSize + 36;

  if (isRich) {
    const box = measureRichMathBox(ctx, text, {
      baseSize: fontSize,
      maxWidth: 830,
      notationMode,
    });
    width = Math.max(180, Math.min(920, box.width + padX * 2));
    height = Math.max(fontSize + 36, Math.round(box.height + 28));
  } else {
    ctx.font = `700 ${fontSize}px ${displayFont}`;
    const metrics = ctx.measureText(localizeMathString(text, notationMode));
    width = Math.max(180, Math.min(920, metrics.width + padX * 2));
  }

  drawRoundedRect(ctx, cx - width / 2, cy - height / 2, width, height, height / 2);
  ctx.fillStyle = bgColor;
  ctx.fill();
  if (borderColor) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = borderColor;
    ctx.stroke();
  }

  if (isRich) {
    drawRichMath(ctx, text, {
      cx,
      cy,
      baseSize: fontSize,
      maxWidth: width - 48,
      inkColor: textColor,
      accentColor: accentColor || textColor,
      alpha,
      notationMode,
    });
  } else {
    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(localizeMathString(text, notationMode), cx, cy + 2);
  }
  ctx.restore();
}

function drawKaraokeCaptions(
  ctx: CanvasRenderingContext2D,
  narration: string,
  activeWordIdxFromCue: number,
  palette: ThemePalette,
  spec: AspectRatioSpec,
  overlay: {
    captionPosition?: "bottom" | "middle" | "top";
    captionScale?: number;
    captionHighlightStyle?: CaptionHighlightStyle;
    isPaperDarkCapsule?: boolean;
    sansFont?: string;
  }
) {
  const words = narration.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const activeWordIdx = Math.max(0, Math.min(words.length - 1, activeWordIdxFromCue));

  const capPos = overlay.captionPosition || "bottom";
  const capScale = Math.max(0.75, Math.min(1.35, overlay.captionScale ?? 1));
  const highlightStyle = overlay.captionHighlightStyle || "pill";
  const targetTop =
    capPos === "top"
      ? spec.id === "9:16"
        ? 365
        : Math.round(spec.height * 0.21)
      : capPos === "middle"
        ? spec.id === "9:16"
          ? 1245
          : Math.round(spec.height * 0.67)
        : spec.captionTopPx;
  const deltaY = targetTop - spec.captionTopPx;

  if (highlightStyle === "tiktok_pop") {
    const popStart = Math.max(0, Math.min(Math.max(0, words.length - 3), activeWordIdx - 1));
    const popWords = words.slice(popStart, popStart + 3);
    const popLocalActive = activeWordIdx - popStart;
    const curWord = words[activeWordIdx] || "";
    const smartEmoji = /صح|نعم|يساوي|إذن|النتيجة|ممتاز/.test(curWord)
      ? "✅"
      : /خطأ|غلط|انتبه|فخ|تخطئ/.test(curWord)
        ? "❌"
        : /سرعة|خدعة|ذكية|فوراً|ثواني/.test(curWord)
          ? "⚡"
          : /أوقف|تحدي|احسب|جرب/.test(curWord)
            ? "⏸️"
            : "🎯";
    const popSize = Math.round(spec.captionFontSize * capScale * 1.24);
    ctx.save();
    ctx.font = `900 ${popSize}px ${overlay.sansFont || '"Cairo", "IBM Plex Sans Arabic", sans-serif'}`;
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    const gapPop = 20;
    const emojiW = popSize * 1.15;
    const wWidths = popWords.map((w) => ctx.measureText(w).width);
    const totalPopW = wWidths.reduce((a, b) => a + b, 0) + gapPop * popWords.length + emojiW;
    const pillW = Math.min(spec.width - spec.captionMarginX * 2, totalPopW + 74);
    const pillH = Math.round(popSize * 1.65);
    const boxY = spec.captionSingleY + deltaY;

    ctx.save();
    ctx.globalAlpha = 0.9;
    drawRoundedRect(ctx, spec.width / 2 - pillW / 2, boxY - pillH / 2, pillW, pillH, 24);
    ctx.fillStyle = "#0F172A";
    ctx.shadowColor = "rgba(0,0,0,0.38)";
    ctx.shadowBlur = 24;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
    ctx.stroke();
    ctx.restore();

    let cursorX = spec.width / 2 + (totalPopW - gapPop * 0.2) / 2;
    popWords.forEach((word, i) => {
      const w = wWidths[i];
      const cxWord = cursorX - w / 2;
      const isCur = i === popLocalActive;
      ctx.save();
      ctx.textAlign = "center";
      ctx.translate(cxWord, boxY);
      ctx.scale(isCur ? 1.12 : 0.96, isCur ? 1.12 : 0.96);
      ctx.fillStyle = isCur ? "#FACC15" : "#FFFFFF";
      ctx.shadowColor = isCur ? "rgba(250,204,21,0.55)" : "rgba(0,0,0,0.6)";
      ctx.shadowBlur = isCur ? 16 : 6;
      ctx.fillText(word, 0, 2);
      ctx.restore();
      cursorX -= w + gapPop;
    });
    ctx.textAlign = "center";
    ctx.fillText(smartEmoji, cursorX - emojiW / 2, boxY + 2);
    ctx.restore();
    return;
  }

  const windowSize = 6;
  const windowIdx = Math.floor(activeWordIdx / windowSize);
  const start = windowIdx * windowSize;
  const visibleWords = words.slice(start, start + windowSize);
  const localActive = activeWordIdx - start;

  const usePill = highlightStyle === "pill";
  const useUnderline = highlightStyle === "underline";
  const useGlow = highlightStyle === "glow";
  const fontSize = Math.round(spec.captionFontSize * capScale);

  ctx.save();
  ctx.font = `700 ${fontSize}px ${overlay.sansFont || '"IBM Plex Sans Arabic", "Cairo", sans-serif'}`;
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";

  const gap = 18;
  const widths = visibleWords.map((w) => ctx.measureText(w).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, visibleWords.length - 1);

  const isSingleRow = totalW <= spec.captionMaxRowWidth || visibleWords.length <= 3;
  const mid = Math.ceil(visibleWords.length / 2);
  const row1Y = (isSingleRow ? spec.captionSingleY : spec.captionRow1Y) + deltaY;
  const row2Y = spec.captionRow2Y + deltaY;

  const measureRowWidth = (rwWords: string[]) => {
    const rw = rwWords.map((w) => ctx.measureText(w).width);
    return rw.reduce((a, b) => a + b, 0) + gap * Math.max(0, rwWords.length - 1);
  };

  const backdropW = isSingleRow
    ? Math.min(spec.width - spec.captionMarginX * 2, totalW + 84)
    : Math.min(
        spec.width - spec.captionMarginX * 2,
        Math.max(measureRowWidth(visibleWords.slice(0, mid)), measureRowWidth(visibleWords.slice(mid))) + 84
      );
  const pillHalfH = Math.round(fontSize * 0.72);
  const bgTop = row1Y - pillHalfH - 16;
  const bgBottom = (isSingleRow ? row1Y : row2Y) + pillHalfH + 16;

  const isPaperDarkCapsule = Boolean(
    (overlay as { isPaperDarkCapsule?: boolean }).isPaperDarkCapsule
  );
  ctx.save();
  ctx.globalAlpha = 0.92;
  drawRoundedRect(ctx, spec.width / 2 - backdropW / 2, bgTop, backdropW, bgBottom - bgTop, 26);
  ctx.fillStyle = isPaperDarkCapsule ? "#1E1C1A" : palette.cardBg;
  ctx.shadowColor = "rgba(15, 23, 42, 0.18)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = isPaperDarkCapsule ? "rgba(255,255,255,0.18)" : palette.cardBorder;
  ctx.stroke();
  ctx.restore();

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
        ctx.save();
        ctx.globalAlpha = 1;
        if (usePill) {
          const pillPadX = 18;
          const pillW = w + pillPadX * 2;
          const pillH = Math.round(fontSize * 1.28);
          ctx.fillStyle = palette.accent;
          drawRoundedRect(ctx, wordCenterX - pillW / 2, rowY - pillH / 2, pillW, pillH, 14);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.fillText(word, wordCenterX, rowY + 1);
        } else {
          const activeColor = isPaperDarkCapsule ? "#F59E0B" : palette.accent;
          ctx.fillStyle = activeColor;
          ctx.shadowColor = useGlow ? activeColor : "rgba(0,0,0,0.18)";
          ctx.shadowBlur = useGlow ? 20 : 8;
          ctx.fillText(word, wordCenterX, rowY + 1);
          if (useUnderline) {
            ctx.shadowBlur = 0;
            ctx.fillRect(
              wordCenterX - w / 2,
              rowY + Math.round(fontSize * 0.56),
              w,
              4
            );
          }
        }
        ctx.restore();
      } else if (globalI < localActive) {
        ctx.fillStyle = isPaperDarkCapsule ? "#FFFFFF" : palette.ink;
        ctx.globalAlpha = 0.92;
        ctx.fillText(word, wordCenterX, rowY);
      } else {
        ctx.fillStyle = isPaperDarkCapsule ? "#CFC9BE" : palette.muted;
        ctx.globalAlpha = 0.68;
        ctx.fillText(word, wordCenterX, rowY);
      }

      rightCursor -= w + gap;
    });
  };

  if (isSingleRow) {
    drawWordRow(visibleWords, 0, row1Y);
  } else {
    drawWordRow(visibleWords.slice(0, mid), 0, row1Y);
    drawWordRow(visibleWords.slice(mid), mid, row2Y);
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

  const logoFonts = resolveFontFamilies(brand.visualStyle?.fontPreset);
  ctx.save();
  let nameW = 0;
  let subW = 0;
  if (nameStr) {
    ctx.font = `700 32px ${logoFonts.canvasDisplay}`;
    nameW = ctx.measureText(nameStr).width;
  }
  if (subStr) {
    ctx.font = `600 20px ${logoFonts.canvasSans}`;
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

  const swapOrder = Boolean(cfg.swapOrder);

  // Draw image / monogram
  if (hasImg) {
    const imgX = isVertical
      ? boxX + (boxW - imgW) / 2
      : swapOrder
        ? boxX + padX + (hasTxt ? textBlockW + gap : 0)
        : boxX + padX;
    const imgY = isVertical
      ? swapOrder
        ? boxY + padY + (hasTxt ? textBlockH + gap : 0)
        : boxY + padY
      : boxY + (boxH - imgH) / 2;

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
    const colorMode = cfg.textColorMode || "auto";
    const textColor =
      colorMode === "light"
        ? "#FFFFFF"
        : colorMode === "dark"
          ? "#0F172A"
          : colorMode === "accent"
            ? palette.accent
            : cfg.backdrop === "pill"
              ? "#FFFFFF"
              : palette.ink;
    const subColor =
      colorMode === "light"
        ? "rgba(255,255,255,0.82)"
        : colorMode === "dark"
          ? "#475569"
          : colorMode === "accent"
            ? palette.muted
            : cfg.backdrop === "pill"
              ? "rgba(255,255,255,0.85)"
              : palette.muted;

    const textCenterY = isVertical
      ? swapOrder
        ? boxY + padY + textBlockH / 2
        : boxY + padY + (hasImg ? imgH + gap : 0) + textBlockH / 2
      : boxY + boxH / 2;

    const textAreaLeftX = swapOrder ? boxX + padX : boxX + padX + (hasImg ? imgW + gap : 0);
    const textDrawX = isVertical
      ? boxX + boxW / 2
      : swapOrder
        ? textAreaLeftX + textBlockW
        : textAreaLeftX;

    ctx.textAlign = isVertical ? "center" : swapOrder ? "right" : "left";
    ctx.textBaseline = "middle";

    if (nameStr && subStr) {
      ctx.fillStyle = textColor;
      ctx.font = `700 32px ${logoFonts.canvasDisplay}`;
      ctx.direction = /[\u0600-\u06FF]/.test(nameStr) ? "rtl" : "ltr";
      ctx.fillText(nameStr, textDrawX, textCenterY - 12);

      ctx.fillStyle = subColor;
      ctx.font = `600 20px ${logoFonts.canvasSans}`;
      ctx.direction = /[\u0600-\u06FF]/.test(subStr) ? "rtl" : "ltr";
      ctx.fillText(subStr, textDrawX, textCenterY + 18);
    } else if (nameStr) {
      ctx.fillStyle = textColor;
      ctx.font = `700 32px ${logoFonts.canvasDisplay}`;
      ctx.direction = /[\u0600-\u06FF]/.test(nameStr) ? "rtl" : "ltr";
      ctx.fillText(nameStr, textDrawX, textCenterY + 1);
    } else if (subStr) {
      ctx.fillStyle = subColor;
      ctx.font = `600 20px ${logoFonts.canvasSans}`;
      ctx.direction = /[\u0600-\u06FF]/.test(subStr) ? "rtl" : "ltr";
      ctx.fillText(subStr, textDrawX, textCenterY + 1);
    }
  }

  ctx.restore();
}

function drawWidescreenBroadcastWings(
  ctx: CanvasRenderingContext2D,
  slide: MathSlide,
  allSlides: MathSlide[] | undefined,
  slideIndex: number,
  totalSlides: number,
  brand: ChannelBrand,
  palette: ThemePalette,
  spec: AspectRatioSpec,
  notationMode: "latin" | "arabic",
  liveVoicePulse: number,
  enter: number
) {
  if (spec.id !== "16:9") return;
  const wingFonts = resolveFontFamilies(brand.visualStyle?.fontPreset);

  const wingY = 225;
  const wingH = 610;
  const wingW = 454;
  const leftX = 44;
  const rightX = spec.width - 44 - wingW;

  // Left Wing: Active Scene Context Card + Formula + Voice Waveform
  ctx.save();
  ctx.globalAlpha = 0.94 * enter;
  ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, leftX, wingY, wingW, wingH, 28);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  // Top accent strip
  drawRoundedRect(ctx, leftX + 28, wingY + 18, wingW - 56, 6, 3);
  ctx.fillStyle = palette.accent;
  ctx.fill();

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  ctx.font = `700 20px ${wingFonts.canvasSans}`;
  ctx.fillStyle = palette.muted;
  ctx.fillText(slide.kicker || "ملخص المشهد", leftX + wingW - 30, wingY + 58, wingW - 60);

  ctx.font = `800 30px ${wingFonts.canvasDisplay}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText(slide.title || `المشهد ${slideIndex + 1}`, leftX + wingW - 30, wingY + 104, wingW - 60);

  // Key Formula Box inside Left Wing
  const fBoxY = wingY + 150;
  const fBoxH = 260;
  drawRoundedRect(ctx, leftX + 26, fBoxY, wingW - 52, fBoxH, 20);
  ctx.fillStyle = palette.bgSecondary;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  const focusExpr = (slide.mainExpression || slide.secondaryExpression || slide.badgeText || "").trim();
  if (focusExpr) {
    drawRichMath(ctx, focusExpr, {
      cx: leftX + wingW / 2,
      cy: fBoxY + fBoxH / 2 - (slide.badgeText && slide.mainExpression ? 26 : 0),
      baseSize: 38,
      maxWidth: wingW - 92,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      alpha: enter,
      notationMode,
    });
  }
  if (slide.badgeText && slide.mainExpression) {
    drawPill(
      ctx,
      slide.badgeText,
      leftX + wingW / 2,
      fBoxY + fBoxH - 44,
      palette.accentSoft,
      palette.accent,
      palette.accent,
      20,
      enter,
      notationMode,
      palette.accent,
      wingFonts.canvasSans
    );
  }

  // Audio Voice Waveform Footer
  const barCount = 12;
  const barAreaW = wingW - 72;
  const barStep = barAreaW / barCount;
  const waveBaseY = wingY + wingH - 52;
  for (let b = 0; b < barCount; b++) {
    const waveShape = 0.45 + 0.55 * Math.sin(b * 0.9 + liveVoicePulse * 6.2);
    const barH = Math.round(10 + waveShape * (12 + 34 * liveVoicePulse));
    const bx = leftX + 36 + b * barStep + (barStep - 10) / 2;
    drawRoundedRect(ctx, bx, waveBaseY - barH / 2, 10, barH, 5);
    ctx.fillStyle = liveVoicePulse > 0.15 ? palette.accent : palette.cardBorder;
    ctx.fill();
  }
  ctx.font = `600 18px ${wingFonts.canvasSans}`;
  ctx.fillStyle = palette.muted;
  ctx.textAlign = "right";
  ctx.direction = "rtl";
  ctx.fillText(brand.channelName?.trim() || "استوديو الرياضيات", leftX + wingW - 30, wingY + wingH - 110, wingW - 60);
  ctx.restore();

  // Right Wing: Numbered Lesson Roadmap
  ctx.save();
  ctx.globalAlpha = 0.94 * enter;
  ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, rightX, wingY, wingW, wingH, 28);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  ctx.font = `800 24px ${wingFonts.canvasDisplay}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText("خريطة خطوات الدرس", rightX + wingW - 28, wingY + 46, wingW - 140);

  ctx.textAlign = "left";
  ctx.direction = "ltr";
  ctx.font = `700 20px "IBM Plex Mono", monospace`;
  ctx.fillStyle = palette.accent;
  ctx.fillText(`${slideIndex + 1}/${totalSlides}`, rightX + 28, wingY + 46);

  const maxVisible = 7;
  const startIdx = Math.max(0, Math.min(Math.max(0, totalSlides - maxVisible), slideIndex - 3));
  const endIdx = Math.min(totalSlides, startIdx + maxVisible);
  const rowStartY = wingY + 92;
  const rowStep = 71;

  for (let i = startIdx; i < endIdx; i++) {
    const slot = i - startIdx;
    const ry = rowStartY + slot * rowStep;
    const isCurrent = i === slideIndex;
    const isPast = i < slideIndex;
    const item = allSlides?.[i];
    const rowLabel = (item?.title || item?.kicker || `المشهد ${i + 1}`).trim();

    drawRoundedRect(ctx, rightX + 22, ry, wingW - 44, 58, 16);
    ctx.fillStyle = isCurrent ? palette.accentSoft : palette.bgSecondary;
    ctx.fill();
    ctx.lineWidth = isCurrent ? 2.5 : 1.2;
    ctx.strokeStyle = isCurrent ? palette.accent : palette.cardBorder;
    ctx.stroke();

    // Number or checkmark badge on the right (RTL)
    const badgeX = rightX + wingW - 56;
    const badgeY = ry + 29;
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 17, 0, Math.PI * 2);
    ctx.fillStyle = isCurrent ? palette.accent : isPast ? "#10B981" : palette.cardBg;
    ctx.fill();
    if (!isCurrent && !isPast) {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.font = `700 17px "IBM Plex Mono", monospace`;
    ctx.fillStyle = isCurrent || isPast ? "#FFFFFF" : palette.muted;
    ctx.fillText(isPast ? "✓" : String(i + 1), badgeX, badgeY + 1);

    // Step Title
    ctx.textAlign = "right";
    ctx.direction = "rtl";
    ctx.font = `${isCurrent ? "800" : "600"} 21px ${wingFonts.canvasSans}`;
    ctx.fillStyle = isCurrent ? palette.ink : isPast ? palette.muted : palette.ink;
    ctx.fillText(rowLabel, rightX + wingW - 86, badgeY + 1, wingW - 124);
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
  aspectRatio?: VideoAspectRatio,
  allSlides?: MathSlide[],
  pipMediaElement?: HTMLImageElement | HTMLVideoElement | null
) {
  const paletteForSem = resolveSlidePalette(slide.theme, brand.customTheme, brand.visualStyle);
  const isDarkForSem = brand.customTheme?.enabled
    ? !isHexLight(paletteForSem.bg)
    : slide.theme === "dark" || slide.theme === "navy" || slide.theme === "chalkboard";
  setActiveCanvasSemanticMath(brand.visualStyle?.semanticColorCoding !== false, isDarkForSem);
  try {
    renderSlideFrameInner(
      ctx,
      slide,
      slideIndex,
      totalSlides,
      brand,
      slideElapsedSec,
      avatarImage,
      globalElapsedSec,
      aspectRatio,
      allSlides,
      pipMediaElement
    );
  } finally {
    setActiveCanvasSemanticMath(false, true);
  }
}

function renderSlideFrameInner(
  ctx: CanvasRenderingContext2D,
  slide: MathSlide,
  slideIndex: number,
  totalSlides: number,
  brand: ChannelBrand,
  slideElapsedSec: number,
  avatarImage?: HTMLImageElement | null,
  globalElapsedSec?: number,
  aspectRatio?: VideoAspectRatio,
  allSlides?: MathSlide[],
  pipMediaElement?: HTMLImageElement | HTMLVideoElement | null
) {
  const spec = getAspectRatioSpec(aspectRatio);
  const duration = getEffectiveSlideDuration(slide, brand.audioSettings);
  const progress = Math.max(0, Math.min(1, slideElapsedSec / duration));
  const visualStyle = brand.visualStyle;
  const palette = resolveSlidePalette(slide.theme, brand.customTheme, visualStyle);
  const fontPair = resolveFontFamilies(visualStyle?.fontPreset);
  const bgPattern = resolveEffectiveBackgroundPattern(slide.theme, visualStyle);
  const cardStyle = visualStyle?.cardStyle || "auto";
  const motionStyle = resolveEffectiveMotionStyle(slide.theme, visualStyle);
  const spotlightActiveEnabled = visualStyle?.spotlightActiveStep !== false;
  const ambientT = globalElapsedSec ?? slideElapsedSec;
  const enter =
    motionStyle === "kinetic_pop"
      ? easeOutCubic(Math.min(1, slideElapsedSec / 0.34))
      : easeOutCubic(Math.min(1, slideElapsedSec / 0.45));
  const pop = easeOutBack(Math.min(1, slideElapsedSec / (motionStyle === "kinetic_pop" ? 0.44 : 0.55)));
  const crossProgress = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.55) / 0.4)));
  const isDarkStage = brand.customTheme?.enabled
    ? !isHexLight(palette.bg)
    : slide.theme === "dark" || slide.theme === "navy" || slide.theme === "chalkboard";
  const notationMode = brand.notationMode || "latin";
  const cueState = computeNarrationCueState(
    slide.narration,
    progress,
    slideElapsedSec,
    getSpeechWindowRatio(slide, brand.audioSettings),
    {
      audioEnergyProfile: slide.audioEnergyProfile,
      audioSpeechRange: slide.audioSpeechRange,
    }
  );
  const liveVoicePulse = cueState.voicePulse;
  const glowColor = "#F59E0B";
  const impactShake = computeImpactShakeFrame({
    slide,
    motionStyle,
    slideElapsedSec,
    duration,
    cameraMode: visualStyle?.cameraMotion || "auto",
  });

  // 1. Background
  const grad = ctx.createLinearGradient(0, 0, 0, spec.height);
  grad.addColorStop(0, palette.bg);
  grad.addColorStop(1, palette.bgSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, spec.width, spec.height);

  // Subtle geometric pattern backdrop matching KatexStage
  ctx.save();
  if (bgPattern === "dots") {
    ctx.fillStyle = palette.gridLine;
    const step = 48;
    for (let x = 24; x <= spec.width; x += step) {
      for (let y = 24; y <= spec.height; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (bgPattern === "grid") {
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
  } else if (bgPattern === "notebook") {
    ctx.strokeStyle = palette.gridLine;
    ctx.lineWidth = 1.5;
    for (let y = 64; y <= spec.height; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(spec.width, y);
      ctx.stroke();
    }
    ctx.save();
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(104, 0);
    ctx.lineTo(104, spec.height);
    ctx.stroke();
    ctx.restore();
  } else if (bgPattern === "isometric") {
    ctx.strokeStyle = palette.gridLine;
    ctx.lineWidth = 1.4;
    for (let idx = 0; idx < 28; idx++) {
      const offset = -spec.height + idx * 110;
      ctx.beginPath();
      ctx.moveTo(0, offset);
      ctx.lineTo(spec.width, offset + spec.width * 0.577);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(spec.width, offset);
      ctx.lineTo(0, offset + spec.width * 0.577);
      ctx.stroke();
    }
  } else if (bgPattern === "concentric") {
    ctx.strokeStyle = palette.gridLine;
    ctx.lineWidth = 2;
    const pulseOffset = (ambientT * 20) % 130;
    for (let ringIdx = 0; ringIdx <= 8; ringIdx++) {
      const r = 130 * ringIdx + pulseOffset;
      if (r < 24) continue;
      ctx.beginPath();
      ctx.arc(spec.width * 0.5, spec.height * 0.45, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (bgPattern === "diagonal") {
    ctx.strokeStyle = palette.gridLine;
    ctx.lineWidth = 1.5;
    const span = spec.width + spec.height;
    for (let x = -spec.height; x <= span; x += 68) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + spec.height, spec.height);
      ctx.stroke();
    }
  } else if (bgPattern === "math_watermark") {
    const syms = ["π", "∑", "√", "∞", "∫", "Δ", "θ", "≈", "÷", "×"];
    ctx.fillStyle = palette.ink;
    ctx.globalAlpha = isDarkStage ? 0.048 : 0.058;
    ctx.font = `800 72px ${fontPair.canvasDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 4; col++) {
        const idx = row * 4 + col;
        const driftY = Math.sin(ambientT * 0.85 + idx * 0.9) * 14;
        const tilt = Math.sin(ambientT * 0.55 + idx * 1.1) * 4;
        const sx = ((col + 0.55) / 4) * spec.width + (row % 2 === 0 ? -24 : 24);
        const sy = ((row + 0.5) / 5) * spec.height + driftY;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate((((idx % 2 === 0 ? -1 : 1) * 14 + tilt) * Math.PI) / 180);
        ctx.fillText(syms[idx % syms.length], 0, 0);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  } else if (bgPattern === "aurora_mesh") {
    const orb1X = spec.width * (0.8 + 0.06 * Math.sin(ambientT * 0.55));
    const orb1Y = spec.height * (0.18 + 0.05 * Math.cos(ambientT * 0.45));
    const g1 = ctx.createRadialGradient(
      orb1X,
      orb1Y,
      20,
      orb1X,
      orb1Y,
      Math.max(spec.width, spec.height) * 0.52
    );
    g1.addColorStop(0, palette.accentSoft);
    g1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, spec.width, spec.height);

    const orb2X = spec.width * (0.18 + 0.06 * Math.cos(ambientT * 0.5));
    const orb2Y = spec.height * (0.8 + 0.05 * Math.sin(ambientT * 0.42));
    const g2 = ctx.createRadialGradient(
      orb2X,
      orb2Y,
      20,
      orb2X,
      orb2Y,
      Math.max(spec.width, spec.height) * 0.52
    );
    g2.addColorStop(0, palette.secondaryAccent);
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, spec.width, spec.height);
    ctx.globalAlpha = 1;
  }

  // Atmospheric stage spotlight + subtle edge vignette for depth
  if (bgPattern !== "aurora_mesh") {
    const spotX = spec.width * 0.5;
    const spotY = spec.height * 0.45;
    const spotR = Math.max(spec.width, spec.height) * 0.56;
    const spot = ctx.createRadialGradient(spotX, spotY, 20, spotX, spotY, spotR);
    spot.addColorStop(0, palette.accentSoft);
    spot.addColorStop(1, "rgba(0,0,0,0)");
    const breathAlpha =
      motionStyle === "manim_glow" || motionStyle === "neon_pulse"
        ? 0.28 + 0.14 * (0.5 + 0.5 * Math.sin(ambientT * 2.1)) + 0.1 * liveVoicePulse
        : 0.34;
    ctx.globalAlpha = breathAlpha;
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, spec.width, spec.height);
  }

  if (isDarkStage || slide.theme === "paper") {
    const spotX = spec.width * 0.5;
    const spotY = spec.height * 0.45;
    const spotR = Math.max(spec.width, spec.height) * 0.56;
    const vig = ctx.createRadialGradient(spotX, spotY, spotR * (isDarkStage ? 0.45 : 0.52), spotX, spotY, spotR * 1.08);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, isDarkStage ? "rgba(0,0,0,0.32)" : "rgba(30,28,26,0.09)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, spec.width, spec.height);
  }

  // Card Style & Motion Style Architectural Frame Accents
  if (cardStyle === "sharp_editorial") {
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(22, 22, spec.width - 44, spec.height - 44);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 4;
    const bLen = motionStyle === "kinetic_pop" ? Math.round(28 + 6 * pop) : 28;
    const corners = [
      [22, 22, 1, 1],
      [spec.width - 22, 22, -1, 1],
      [22, spec.height - 22, 1, -1],
      [spec.width - 22, spec.height - 22, -1, -1],
    ];
    for (const [cx0, cy0, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx0, cy0 + dy * bLen);
      ctx.lineTo(cx0, cy0);
      ctx.lineTo(cx0 + dx * bLen, cy0);
      ctx.stroke();
    }
  } else if (cardStyle === "neon_glow" || motionStyle === "neon_pulse" || motionStyle === "cinematic_burst") {
    const pulseOsc = 0.5 + 0.5 * Math.sin(ambientT * 3.1);
    const neonAlpha =
      motionStyle === "neon_pulse"
        ? Math.min(0.95, 0.48 + 0.28 * pulseOsc + 0.22 * liveVoicePulse)
        : motionStyle === "cinematic_burst"
          ? 0.42 + 0.24 * liveVoicePulse
          : 0.65;
    ctx.save();
    ctx.globalAlpha = neonAlpha;
    drawRoundedRect(ctx, 20, 20, spec.width - 40, spec.height - 40, 28);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = motionStyle === "neon_pulse" || motionStyle === "cinematic_burst" ? 2.5 + 1.2 * pulseOsc : 2.5;
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = motionStyle === "neon_pulse" ? 20 + 16 * pulseOsc : 22;
    ctx.stroke();
    ctx.restore();
  } else if (cardStyle === "glass") {
    drawRoundedRect(ctx, 18, 18, spec.width - 36, spec.height - 36, 32);
    ctx.strokeStyle = isDarkStage ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.1)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (cardStyle === "paper_stack") {
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, spec.width - 44, spec.height - 44);
    ctx.fillStyle = palette.bg;
    ctx.fillRect(22, 22, spec.width - 44, spec.height - 44);
    ctx.strokeRect(22, 22, spec.width - 44, spec.height - 44);
  }
  ctx.restore();

  const overlay = brand.overlaySettings || {
    showHeader: true,
    showCounter: true,
    showSlideTitle: true,
    showKicker: true,
    slideHeaderAlign: "right" as const,
    showCaptions: true,
    showProgressBar: true,
    transition: "none",
  };

  const showCounter = overlay.showCounter !== false;
  const showKicker = overlay.showKicker !== false;
  const showSlideTitle = overlay.showSlideTitle !== false;
  const headerAlign = overlay.slideHeaderAlign || "right";
  const maxHeaderTextW = Math.max(260, spec.headerMaxWidth / spec.headerScale);
  const headerAnchorX =
    headerAlign === "center"
      ? spec.width / 2
      : headerAlign === "left"
        ? spec.headerRight
        : spec.width - spec.headerRight;

  if (showCounter || (showKicker && slide.kicker) || (showSlideTitle && slide.title)) {
    ctx.save();
    ctx.translate(headerAnchorX, spec.headerTop);
    ctx.scale(spec.headerScale, spec.headerScale);
    let curY = 20;

    if (showCounter) {
      const counterStr = `${String(slideIndex + 1).padStart(2, "0")} / ${String(totalSlides).padStart(2, "0")}`;
      ctx.font = `600 26px "IBM Plex Mono", monospace`;
      ctx.fillStyle = palette.muted;
      ctx.textAlign = headerAlign;
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(counterStr, 0, curY);
      curY += 60;
    }

    if (showKicker && slide.kicker) {
      ctx.font = `600 30px ${fontPair.canvasSans}`;
      ctx.fillStyle = palette.muted;
      ctx.textAlign = headerAlign;
      ctx.textBaseline = "middle";
      ctx.direction = "rtl";
      ctx.fillText(slide.kicker, 0, curY, maxHeaderTextW);
      curY += 67;
    }

    if (showSlideTitle && slide.title) {
      ctx.font = `800 54px ${fontPair.canvasDisplay}`;
      ctx.fillStyle = palette.ink;
      ctx.textAlign = headerAlign;
      ctx.textBaseline = "middle";
      ctx.direction = "rtl";
      ctx.fillText(slide.title, 0, curY, maxHeaderTextW);
      curY += 38;
    }
    if (
      motionStyle === "manim_glow" ||
      motionStyle === "chalk_sketch" ||
      motionStyle === "handwriting_flow" ||
      motionStyle === "pen_strike" ||
      motionStyle === "branch_cascade"
    ) {
      const ruleSweep = easeOutCubic(Math.min(1, slideElapsedSec / 0.55));
      const ruleW = 240 * ruleSweep;
      const startX =
        headerAlign === "center" ? -ruleW / 2 : headerAlign === "left" ? 0 : -ruleW;
      ctx.save();
      ctx.strokeStyle =
        motionStyle === "manim_glow" || motionStyle === "branch_cascade"
          ? palette.secondaryAccent
          : palette.accent;
      ctx.lineWidth = motionStyle === "chalk_sketch" ? 4.5 : 3.5;
      ctx.lineCap = "round";
      if (motionStyle === "chalk_sketch") ctx.setLineDash([12, 8]);
      if (motionStyle === "manim_glow" || motionStyle === "branch_cascade") {
        ctx.shadowColor = palette.secondaryAccent;
        ctx.shadowBlur = 14;
      }
      ctx.beginPath();
      ctx.moveTo(startX, curY);
      ctx.lineTo(startX + ruleW, curY);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Widescreen 16:9 Broadcast Wing Cards
  if (spec.id === "16:9") {
    drawWidescreenBroadcastWings(
      ctx,
      slide,
      allSlides,
      slideIndex,
      totalSlides,
      brand,
      palette,
      spec,
      notationMode,
      liveVoicePulse,
      enter
    );
  }

  // 3. Central Motion Graphics Stage (virtual 1080x1920 scaled & centered + Smart Camera Pan/Zoom)
  const centerX = CANVAS_WIDTH / 2;
  const stageCenterY = 860;
  const morphFrameForCam =
    slide.layout === "equation_morph"
      ? computeMorphFrame(
          slide,
          slideElapsedSec,
          duration,
          centerX,
          stageCenterY,
          (expr, tok, fSize, cx, maxW) => measureRichMathTokenX(expr, tok, fSize, cx, maxW, notationMode, ctx)
        )
      : undefined;
  const liveSolveFrameForCam =
    slide.layout === "live_solve"
      ? computeLiveSolveFrame(slide, slideElapsedSec, duration)
      : undefined;
  const cameraFrame = computeStageCameraFrame({
    slide,
    motionStyle,
    cameraMode: visualStyle?.cameraMotion || "auto",
    slideElapsedSec,
    duration,
    progress,
    stageCenterY,
    morphFrame: morphFrameForCam,
    liveSolveFrame: liveSolveFrameForCam,
  });

  const slideOffsetX = motionStyle === "handwriting_flow" ? (1 - enter) * 28 : 0;
  const slideOffsetY =
    motionStyle === "kinetic_pop"
      ? (1 - enter) * 30
      : motionStyle === "handwriting_flow"
        ? (1 - enter) * 14
        : (1 - enter) * 44;
  const stageMotionScale = motionStyle === "kinetic_pop" ? 0.94 + 0.06 * pop : 1;
  const totalCamScale = stageMotionScale * cameraFrame.zoom;

  ctx.save();
  ctx.translate(spec.stageOffsetX, spec.stageOffsetY);
  ctx.scale(spec.stageScale, spec.stageScale);
  ctx.translate(
    slideOffsetX + cameraFrame.translateX + impactShake.shakeX,
    slideOffsetY + cameraFrame.translateY + impactShake.shakeY
  );
  if (totalCamScale !== 1 || impactShake.shakeRotDeg !== 0) {
    ctx.translate(centerX, stageCenterY);
    if (impactShake.shakeRotDeg !== 0) {
      ctx.rotate((impactShake.shakeRotDeg * Math.PI) / 180);
    }
    if (totalCamScale !== 1) {
      ctx.scale(totalCamScale, totalCamScale);
    }
    ctx.translate(-centerX, -stageCenterY);
  }

  if (slide.layout === "hero_hook") {
    const hookStyle = resolveHookStyle(slide, slideIndex);
    const lineSweep = easeOutCubic(Math.min(1, slideElapsedSec / 0.65));
    const stamp = computeStampSlamFrame(motionStyle, slideElapsedSec);

    if (hookStyle === "orbital_ring") {
      const geom = computeOrbitalRingGeometry(slide.mainExpression, stageCenterY, {
        baseCyOffset: -85,
        minInnerR: 210,
        maxInnerR: 270,
        baseFontPx: 108,
      });

      ctx.save();
      ctx.globalAlpha = 0.55 * enter;
      ctx.beginPath();
      ctx.arc(geom.cx, geom.cy, geom.innerR - 14, 0, Math.PI * 2);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();

      drawRadialTicks(
        ctx,
        geom.cx,
        geom.cy,
        geom.innerR,
        geom.outerR,
        24,
        slideElapsedSec * 0.25,
        palette.accent,
        0.58 * enter
      );

      ctx.save();
      ctx.translate(geom.cx, geom.cy);
      ctx.scale((0.88 + 0.12 * pop) * stamp.scale, (0.88 + 0.12 * pop) * stamp.scale);
      drawRichMath(ctx, slide.mainExpression, {
        cx: 0,
        cy: 0,
        baseSize: geom.exprFontPx,
        maxWidth: geom.exprMaxWidthPx,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        crossOutPart: slide.crossOutPart,
        crossProgress,
        alpha: enter * stamp.opacity,
        notationMode,
      });
      ctx.restore();

      if (slide.secondaryExpression) {
        drawRichMath(ctx, slide.secondaryExpression, {
          cx: centerX,
          cy: geom.secondaryY,
          baseSize: 46,
          maxWidth: 880,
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
          geom.badgeY,
          palette.cardBg,
          palette.ink,
          palette.cardBorder,
          34,
          enter,
          notationMode,
          palette.accent,
          fontPair.canvasSans
        );
      }
    } else if (hookStyle === "versus_split") {
      const secReveal = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.18) / 0.45)));

      // Top primary question/equation card
      ctx.save();
      ctx.globalAlpha = enter * stamp.opacity;
      const topY = stageCenterY - 295;
      const topScale = (0.92 + 0.08 * pop) * stamp.scale;
      ctx.translate(centerX, topY + 127.5);
      ctx.scale(topScale, topScale);
      ctx.translate(-centerX, -(topY + 127.5));
      drawRoundedRect(ctx, 88, topY, CANVAS_WIDTH - 176, 255, 34);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      ctx.save();
      drawRoundedRect(ctx, 88, topY, CANVAS_WIDTH - 176, 255, 34);
      ctx.clip();
      ctx.fillStyle = palette.accent;
      ctx.fillRect(CANVAS_WIDTH - 100, topY, 12, 255);
      if (stamp.sheenVisible) {
        const cardW = CANVAS_WIDTH - 176;
        const swW = cardW * 0.28;
        const sx = 88 + (stamp.sheenPct / 100) * cardW;
        const sg = ctx.createLinearGradient(sx, topY, sx + swW, topY + 70);
        sg.addColorStop(0, "rgba(255,255,255,0)");
        sg.addColorStop(0.5, "rgba(255,255,255,0.28)");
        sg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sg;
        ctx.fillRect(sx - 30, topY - 20, swW + 60, 295);
      }
      ctx.restore();

      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: topY + 127.5,
        baseSize: 90,
        maxWidth: 810,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        crossOutPart: slide.crossOutPart,
        crossProgress,
        alpha: enter * stamp.opacity,
        notationMode,
      });
      ctx.restore();

      // Bottom contrast card
      if (slide.secondaryExpression) {
        const botY = stageCenterY + 46 + (1 - secReveal) * 18;
        ctx.save();
        ctx.globalAlpha = secReveal;
        drawRoundedRect(ctx, 118, botY, CANVAS_WIDTH - 236, 185, 30);
        ctx.fillStyle = palette.accentSoft;
        ctx.fill();
        ctx.setLineDash([12, 8]);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = palette.accent;
        ctx.stroke();
        ctx.setLineDash([]);
        drawRichMath(ctx, slide.secondaryExpression, {
          cx: centerX,
          cy: botY + 92.5,
          baseSize: 46,
          maxWidth: 770,
          inkColor: palette.ink,
          accentColor: palette.accent,
          alpha: secReveal,
          notationMode,
        });
        ctx.restore();
      }

      // Animated Bridge Circle
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.translate(centerX, stageCenterY - 2);
      ctx.scale(pop, pop);
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `800 32px ${fontPair.canvasSans}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("↓", 0, 2);
      ctx.restore();

      if (slide.badgeText) {
        drawPill(
          ctx,
          slide.badgeText,
          centerX,
          stageCenterY + 318,
          palette.badgeBg,
          palette.badgeText,
          undefined,
          34,
          enter,
          notationMode,
          palette.accent,
          fontPair.canvasSans
        );
      }
    } else if (hookStyle === "blueprint_grid") {
      const boxX = 88;
      const boxY = stageCenterY - 260;
      const boxW = CANVAS_WIDTH - 176;
      const boxH = 350;
      const tracerX = 140 + ((Math.sin(slideElapsedSec * 1.4) + 1) * 0.5) * 800;

      ctx.save();
      ctx.globalAlpha = 0.58 * enter;
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.restore();

      // Inner sub-grid clipped to frame
      ctx.save();
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
      ctx.clip();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.55 * enter;
      for (let gx = boxX; gx <= boxX + boxW; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, boxY);
        ctx.lineTo(gx, boxY + boxH);
        ctx.stroke();
      }
      for (let gy = boxY; gy <= boxY + boxH; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(boxX, gy);
        ctx.lineTo(boxX + boxW, gy);
        ctx.stroke();
      }
      ctx.restore();

      // 4 Corner reticles
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(88, stageCenterY - 208);
      ctx.lineTo(88, stageCenterY - 260);
      ctx.lineTo(142, stageCenterY - 260);
      ctx.moveTo(938, stageCenterY - 260);
      ctx.lineTo(992, stageCenterY - 260);
      ctx.lineTo(992, stageCenterY - 208);
      ctx.moveTo(88, stageCenterY + 38);
      ctx.lineTo(88, stageCenterY + 90);
      ctx.lineTo(142, stageCenterY + 90);
      ctx.moveTo(938, stageCenterY + 90);
      ctx.lineTo(992, stageCenterY + 90);
      ctx.lineTo(992, stageCenterY + 38);
      ctx.stroke();

      // Bottom horizontal ruler + tracer dot
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(140, stageCenterY + 90);
      ctx.lineTo(940, stageCenterY + 90);
      ctx.stroke();

      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = 0.7 * enter;
      for (let ti = 0; ti < 17; ti++) {
        const tx = 140 + ti * 50;
        const h = ti % 4 === 0 ? 18 : 10;
        ctx.lineWidth = ti % 4 === 0 ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(tx, stageCenterY + 90 - h / 2);
        ctx.lineTo(tx, stageCenterY + 90 + h / 2);
        ctx.stroke();
      }

      ctx.globalAlpha = enter;
      ctx.beginPath();
      ctx.arc(tracerX, stageCenterY + 90, 9, 0, Math.PI * 2);
      ctx.fillStyle = palette.secondaryAccent;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(centerX, stageCenterY - 90);
      ctx.scale((0.9 + 0.1 * pop) * stamp.scale, (0.9 + 0.1 * pop) * stamp.scale);
      drawRichMath(ctx, slide.mainExpression, {
        cx: 0,
        cy: 0,
        baseSize: 96,
        maxWidth: 820,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        crossOutPart: slide.crossOutPart,
        crossProgress,
        alpha: enter * stamp.opacity,
        notationMode,
      });
      ctx.restore();

      if (slide.secondaryExpression) {
        drawRichMath(ctx, slide.secondaryExpression, {
          cx: centerX,
          cy: stageCenterY + 182,
          baseSize: 46,
          maxWidth: 860,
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
          stageCenterY + 314,
          palette.cardBg,
          palette.ink,
          palette.accent,
          34,
          enter,
          notationMode,
          palette.accent,
          fontPair.canvasSans
        );
      }
    } else if (hookStyle === "spotlight_question") {
      const barW = Math.round(540 * lineSweep);
      const spotGrad = ctx.createRadialGradient(centerX, stageCenterY - 85, 0, centerX, stageCenterY - 85, 390);
      spotGrad.addColorStop(0, palette.accentSoft);
      spotGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save();
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(centerX, stageCenterY - 85, 390, 0, Math.PI * 2);
      ctx.fill();

      // Sweeping accent bar
      ctx.globalAlpha = 0.9 * enter;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(centerX - barW / 2, stageCenterY + 72);
      ctx.lineTo(centerX + barW / 2, stageCenterY + 72);
      ctx.stroke();

      ctx.globalAlpha = lineSweep;
      ctx.beginPath();
      ctx.arc(centerX + barW / 2, stageCenterY + 72, 10, 0, Math.PI * 2);
      ctx.fillStyle = palette.secondaryAccent;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(centerX, stageCenterY - 95);
      ctx.scale((0.88 + 0.12 * pop) * stamp.scale, (0.88 + 0.12 * pop) * stamp.scale);
      drawRichMath(ctx, slide.mainExpression, {
        cx: 0,
        cy: 0,
        baseSize: 108,
        maxWidth: 890,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        crossOutPart: slide.crossOutPart,
        crossProgress,
        alpha: enter * stamp.opacity,
        notationMode,
      });
      ctx.restore();

      if (slide.secondaryExpression) {
        drawRichMath(ctx, slide.secondaryExpression, {
          cx: centerX,
          cy: stageCenterY + 170,
          baseSize: 46,
          maxWidth: 860,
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
          stageCenterY + 312,
          palette.badgeBg,
          palette.badgeText,
          undefined,
          34,
          enter,
          notationMode,
          palette.accent,
          fontPair.canvasSans
        );
      }
    } else {
      // "framed_card": Elevated Spotlight Card with Top Accent Bar
      const aura = ctx.createRadialGradient(centerX, stageCenterY - 80, 0, centerX, stageCenterY - 80, 420);
      aura.addColorStop(0, palette.accentSoft);
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save();
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(centerX, stageCenterY - 80, 420, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const cardY = stageCenterY - 255;
      const cardH = 335;
      const cardScale = (0.9 + 0.1 * pop) * stamp.scale;
      ctx.save();
      ctx.globalAlpha = enter * stamp.opacity;
      ctx.translate(centerX, cardY + cardH / 2);
      ctx.scale(cardScale, cardScale);
      ctx.translate(-centerX, -(cardY + cardH / 2));

      drawRoundedRect(ctx, 84, cardY, CANVAS_WIDTH - 168, cardH, 36);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      ctx.save();
      drawRoundedRect(ctx, 84, cardY, CANVAS_WIDTH - 168, cardH, 36);
      ctx.clip();
      ctx.fillStyle = palette.accent;
      ctx.fillRect(84, cardY, CANVAS_WIDTH - 168, 10);
      if (stamp.sheenVisible) {
        const cardW = CANVAS_WIDTH - 168;
        const swW = cardW * 0.28;
        const sx = 84 + (stamp.sheenPct / 100) * cardW;
        const sg = ctx.createLinearGradient(sx, cardY, sx + swW, cardY + 80);
        sg.addColorStop(0, "rgba(255,255,255,0)");
        sg.addColorStop(0.5, "rgba(255,255,255,0.32)");
        sg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sg;
        ctx.fillRect(sx - 30, cardY - 20, swW + 60, cardH + 40);
      }
      ctx.restore();

      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: cardY + cardH / 2 + 4,
        baseSize: 100,
        maxWidth: 830,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        crossOutPart: slide.crossOutPart,
        crossProgress,
        alpha: enter * stamp.opacity,
        notationMode,
      });
      ctx.restore();

      if (slide.secondaryExpression) {
        ctx.save();
        ctx.globalAlpha = enter;
        drawRoundedRect(ctx, 120, stageCenterY + 120, CANVAS_WIDTH - 240, 110, 24);
        ctx.fillStyle = palette.accentSoft;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = palette.cardBorder;
        ctx.stroke();
        drawRichMath(ctx, slide.secondaryExpression, {
          cx: centerX,
          cy: stageCenterY + 175,
          baseSize: 44,
          maxWidth: 780,
          inkColor: palette.ink,
          accentColor: palette.accent,
          alpha: enter,
          notationMode,
        });
        ctx.restore();
      }

      if (slide.badgeText) {
        drawPill(
          ctx,
          slide.badgeText,
          centerX,
          stageCenterY + 314,
          palette.cardBg,
          palette.ink,
          palette.cardBorder,
          34,
          enter,
          notationMode,
          palette.accent,
          fontPair.canvasSans
        );
      }
    }
  } else if (slide.layout === "step_equation") {
    const cardTone = resolveCardTone(slide, slideIndex);
    const isEditorial = cardTone === "editorial";
    const isTech = cardTone === "tech_grid";
    const pen1 = computeStepWritingState(0, slideElapsedSec, motionStyle, 0.06, 0.52);
    const pen2 = computeStepWritingState(1, slideElapsedSec, motionStyle, 0.34, 0.56);
    const slashP = slide.crossOutPart && slideElapsedSec >= 0.55 ? easeOutCubic(Math.min(1, (slideElapsedSec - 0.55) / 0.35)) : 0;

    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, 96, stageCenterY - 315, CANVAS_WIDTH - 192, 205, isTech ? 22 : 32);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    if (isEditorial) {
      ctx.save();
      drawRoundedRect(ctx, 96, stageCenterY - 315, CANVAS_WIDTH - 192, 205, 32);
      ctx.clip();
      ctx.fillStyle = palette.secondaryAccent;
      ctx.fillRect(CANVAS_WIDTH - 106, stageCenterY - 315, 10, 205);
      ctx.restore();
    }
    ctx.restore();

    const mainBox = measureRichMathBox(ctx, slide.mainExpression, {
      baseSize: 74,
      maxWidth: 810,
      notationMode,
    });
    const mainLeft = centerX - mainBox.width / 2;
    const mainCy = stageCenterY - 212;
    if (pen1.enabled && pen1.revealP < 0.995) {
      const revealW1 = mainBox.width * pen1.revealP;
      const halfClip1 = Math.max(76, mainBox.height * 1.15);
      const clipTop1 = mainCy - halfClip1;
      const clipH1 = halfClip1 * 2;
      ctx.save();
      ctx.beginPath();
      if (mainBox.isRtl) {
        ctx.rect(mainLeft + mainBox.width - revealW1 - 36, clipTop1, revealW1 + 72, clipH1);
      } else {
        ctx.rect(mainLeft - 36, clipTop1, revealW1 + 72, clipH1);
      }
      ctx.clip();
      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: mainCy,
        baseSize: 74,
        maxWidth: 810,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        crossOutPart: slide.crossOutPart,
        crossProgress,
        alpha: enter,
        notationMode,
      });
      ctx.restore();
      if (pen1.penActive) {
        const pen1X = mainBox.isRtl ? mainLeft + mainBox.width - revealW1 : mainLeft + revealW1;
        drawPenNibCanvas(ctx, pen1X, mainCy + pen1.penBobY, palette.accent, !isDarkStage, 1);
      }
    } else {
      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: mainCy,
        baseSize: 74,
        maxWidth: 810,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        crossOutPart: slide.crossOutPart,
        crossProgress,
        alpha: enter,
        notationMode,
      });
    }

    if (slashP > 0.04 && shouldEnablePenWriting(motionStyle)) {
      const sLeft = centerX - Math.min(360, mainBox.width * 0.45);
      const sW = Math.min(720, mainBox.width * 0.9);
      ctx.save();
      ctx.globalAlpha = enter * 0.78;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sLeft, mainCy + 26);
      ctx.lineTo(sLeft + sW * slashP, mainCy + 26 - 52 * slashP);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = enter * 0.85;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(centerX, stageCenterY - 82);
    ctx.lineTo(centerX, stageCenterY + 6);
    ctx.moveTo(centerX - 22, stageCenterY - 18);
    ctx.lineTo(centerX, stageCenterY + 8);
    ctx.lineTo(centerX + 22, stageCenterY - 18);
    ctx.stroke();
    ctx.restore();

    const secReveal = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.25) / 0.45)));
    if (slide.secondaryExpression) {
      const resY = stageCenterY + 34;
      const resH = 215;
      const resScale = 0.95 + 0.05 * secReveal;
      ctx.save();
      ctx.globalAlpha = secReveal;
      ctx.translate(centerX, resY + resH / 2);
      ctx.scale(resScale, resScale);
      ctx.translate(-centerX, -(resY + resH / 2));

      drawRoundedRect(ctx, 96, resY, CANVAS_WIDTH - 192, resH, isTech ? 24 : 34);
      ctx.fillStyle = isTech ? palette.cardBg : palette.accentSoft;
      ctx.fill();
      if (isTech) ctx.setLineDash([12, 8]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      drawRoundedRect(ctx, 96, resY, CANVAS_WIDTH - 192, resH, isTech ? 24 : 34);
      ctx.clip();
      ctx.globalAlpha = secReveal * (cardTone === "bold_accent" ? 1 : 0.45);
      ctx.fillStyle = palette.accent;
      ctx.fillRect(96, resY, CANVAS_WIDTH - 192, 8);
      ctx.restore();

      const secBox = measureRichMathBox(ctx, slide.secondaryExpression, {
        baseSize: 74,
        maxWidth: 820,
        notationMode,
      });
      const secLeft = centerX - secBox.width / 2;
      const secCy = resY + resH / 2;
      if (pen2.enabled && pen2.revealP < 0.995) {
        const revealW2 = secBox.width * pen2.revealP;
        const halfClip2 = Math.max(76, secBox.height * 1.15);
        const clipTop2 = secCy - halfClip2;
        const clipH2 = halfClip2 * 2;
        ctx.save();
        ctx.beginPath();
        if (secBox.isRtl) {
          ctx.rect(secLeft + secBox.width - revealW2 - 36, clipTop2, revealW2 + 72, clipH2);
        } else {
          ctx.rect(secLeft - 36, clipTop2, revealW2 + 72, clipH2);
        }
        ctx.clip();
        drawRichMath(ctx, slide.secondaryExpression, {
          cx: centerX,
          cy: secCy,
          baseSize: 74,
          maxWidth: 820,
          inkColor: palette.ink,
          accentColor: palette.accent,
          accentPart: slide.accentPart,
          alpha: secReveal,
          notationMode,
        });
        ctx.restore();
        if (pen2.penActive) {
          const pen2X = secBox.isRtl ? secLeft + secBox.width - revealW2 : secLeft + revealW2;
          drawPenNibCanvas(ctx, pen2X, secCy + pen2.penBobY, palette.accent, !isDarkStage, 1);
        }
      } else {
        drawRichMath(ctx, slide.secondaryExpression, {
          cx: centerX,
          cy: secCy,
          baseSize: 74,
          maxWidth: 820,
          inkColor: palette.ink,
          accentColor: palette.accent,
          accentPart: slide.accentPart,
          alpha: secReveal,
          notationMode,
        });
      }
      ctx.restore();
    }

    if (slide.badgeText) {
      drawPill(
        ctx,
        slide.badgeText,
        centerX,
        stageCenterY + 342,
        palette.accentSoft,
        palette.accent,
        palette.accent,
        34,
        secReveal,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "equation_morph") {
    const m = morphFrameForCam!;
    const quizMasked = Boolean(slide.visualData?.stepQuizMode) && progress < 0.7;

    // Top stage progress header & segments
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.font = `700 26px ${fontPair.canvasSans}`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(
      `الحل خطوة بخطوة (${m.transIdx + 1} / ${m.stages.length - 1})`,
      CANVAS_WIDTH - 96,
      432
    );

    ctx.font = `700 24px ${fontPair.canvasSans}`;
    ctx.fillStyle = palette.accent;
    ctx.textAlign = "left";
    ctx.direction = "rtl";
    const modeLabel = m.relationFlipped
      ? "عكس المتراجحة!"
      : m.motionType === "to_exponent"
        ? "رفع للأس"
        : m.motionType === "flip_sign" || m.motionType === "cross_equals"
          ? m.relationSymbol === "="
            ? "نقل عبر ="
            : `نقل عبر ${m.relationSymbol}`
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
      ctx.font = `800 24px ${fontPair.canvasDisplay}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("↓", circleX, conn.midY + 1);

      if (conn.note) {
        const noteSize = m.stages.length >= 4 ? 26 : 29;
        ctx.font = `700 ${noteSize}px ${fontPair.canvasSans}`;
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

      const hideRowForQuiz = quizMasked && row.index === m.stages.length - 1;
      drawRichMath(ctx, hideRowForQuiz ? "؟" : row.stage.expr, {
        cx: 0,
        cy: 0,
        baseSize: row.fontSizePx,
        maxWidth: 830,
        maxHeight: Math.max(46, row.height - 18),
        inkColor: row.isFinalAnswer || hideRowForQuiz ? palette.accent : palette.ink,
        accentColor: palette.accent,
        accentPart: hideRowForQuiz ? undefined : row.highlightToken,
        crossOutPart: hideRowForQuiz ? undefined : row.crossToken,
        crossProgress: row.crossActive && !hideRowForQuiz ? 1 : 0,
        alpha: rowAlpha,
        notationMode,
      });
      ctx.restore();
    });

    // Bezier curved trajectory, trail particles & arrowhead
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

    // Glowing Bezier trail particles
    if (m.trailPoints.length > 0) {
      m.trailPoints.forEach((tp, idx) => {
        ctx.save();
        ctx.globalAlpha = enter * tp.alpha;
        ctx.fillStyle = idx % 2 === 0 ? palette.accent : palette.secondaryAccent;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, tp.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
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

    // Flying token pill with Mid-Air Sign/Operator Flip Aura
    if (m.showFlight && m.displayFlyingToken && m.flyOpacity > 0.02) {
      const chipText = localizeMathString(m.displayFlyingToken, notationMode);
      const isFlippedMid = m.midFlipStrength > 0.45;
      const showFlipBadge = m.midFlipStrength > 0.42;
      ctx.save();
      ctx.globalAlpha = enter * m.flyOpacity;
      ctx.translate(m.flyX, m.flyY);
      ctx.scale(
        m.flyScale * (1 + m.midFlipStrength * 0.16),
        m.flyScale * (1 - m.midFlipStrength * 0.14)
      );
      ctx.font = `800 32px ${fontPair.canvasDisplay}`;
      const tw = ctx.measureText(chipText).width;
      const flipBadgeStr = m.relationFlipped ? "عكس الإشارة!" : `عبر ${m.relationSymbol}`;
      ctx.font = `800 15px ${fontPair.canvasSans}`;
      const bwText = showFlipBadge ? ctx.measureText(flipBadgeStr).width : 0;
      const chipW = Math.max(58, Math.max(tw, bwText) + 36);
      const chipH = showFlipBadge ? 72 : 54;
      ctx.shadowColor = isFlippedMid ? "rgba(245, 158, 11, 0.48)" : "rgba(230, 57, 40, 0.34)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, -chipW / 2, -chipH / 2, chipW, chipH, 16);
      ctx.fillStyle = isFlippedMid ? palette.secondaryAccent : palette.accent;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.font = `800 32px ${fontPair.canvasDisplay}`;
      ctx.fillText(chipText, 0, showFlipBadge ? -8 : 2);
      if (showFlipBadge) {
        ctx.font = `800 15px ${fontPair.canvasSans}`;
        ctx.direction = "rtl";
        ctx.fillText(flipBadgeStr, 0, 20);
      }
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
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "live_solve") {
    const m = liveSolveFrameForCam!;
    const activeRow = m.rows[m.activeStepIndex];
    const isLightBoard = slide.theme === "light";
    const sheetLeft = 72;
    const sheetW = CANVAS_WIDTH - 144;
    const sheetRight = sheetLeft + sheetW;
    const sheetSurface = isLightBoard ? "rgba(255,255,255,0.92)" : palette.cardBg;
    const rulingColor = isLightBoard ? "rgba(15, 23, 42, 0.06)" : "rgba(255, 255, 255, 0.07)";

    // 1. Pinned Top Question Box
    ctx.save();
    ctx.globalAlpha = enter * m.questionRevealP;
    const qYOff = (1 - m.questionRevealP) * 14;
    drawRoundedRect(ctx, sheetLeft, m.questionTop + qYOff, sheetW, m.questionHeight, 24);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.font = `800 20px ${fontPair.canvasSans}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText("السؤال", sheetRight - 24, m.questionTop + qYOff + 24);

    drawRichMath(ctx, m.question, {
      cx: centerX,
      cy: m.questionTop + qYOff + m.questionHeight * 0.56,
      baseSize: 56,
      maxWidth: 760,
      maxHeight: 94,
      inkColor: palette.ink,
      accentColor: palette.accent,
      alpha: enter * m.questionRevealP,
      notationMode,
    });

    if (m.questionUnderlineP > 0.02) {
      const ulW = 460 * m.questionUnderlineP;
      drawRoundedRect(
        ctx,
        centerX - ulW / 2,
        m.questionTop + qYOff + m.questionHeight - 16,
        ulW,
        4,
        2
      );
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = enter * 0.78;
      ctx.fill();
    }
    ctx.restore();

    // 2. Clipped Live Solving Sheet
    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, sheetLeft, m.sheetTop, sheetW, m.sheetHeight, 28);
    ctx.fillStyle = sheetSurface;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.clip();

    ctx.translate(0, -m.scrollOffsetY);

    // Subtle notebook / board ruling lines
    ctx.strokeStyle = rulingColor;
    ctx.lineWidth = 1.5;
    for (let ry = m.sheetTop + 52; ry < m.sheetBottom + 520; ry += 58) {
      ctx.beginPath();
      ctx.moveTo(sheetLeft + 28, ry);
      ctx.lineTo(sheetRight - 28, ry);
      ctx.stroke();
    }

    const mathZoneLeft = sheetLeft + 56;
    const mathZoneRight = sheetRight - 96;
    const mathCx = (mathZoneLeft + mathZoneRight) / 2;

    for (const row of m.rows) {
      if (!row.started || row.rowOpacity <= 0.01) continue;
      const spotDim =
        spotlightActiveEnabled && m.activeStepIndex >= 0 && !row.isActive && !row.isFinalAnswer
          ? 0.62
          : 1;
      const rowAlpha = enter * row.rowOpacity * spotDim;

      ctx.save();
      ctx.globalAlpha = rowAlpha;

      // Active highlight wash
      if (row.isActive && !row.isFinalAnswer) {
        drawRoundedRect(ctx, sheetLeft + 26, row.topY + 4, sheetW - 52, row.height - 8, 20);
        ctx.fillStyle = palette.accentSoft;
        ctx.globalAlpha = rowAlpha * 0.45;
        ctx.fill();
        ctx.globalAlpha = rowAlpha;
      }

      // Final answer perimeter highlight + Celebration Burst
      if (row.isFinalAnswer && row.finalBoxP > 0.02) {
        const bx = sheetLeft + 26;
        const by = row.topY + 4;
        const bw = sheetW - 52;
        const bh = row.height - 8;
        const ansBurst = computeAnswerBurstFrame(
          bx + bw / 2,
          by + bh / 2,
          row.finalBoxP,
          isBurstEnhancedMotion(motionStyle) ? 1.15 : 0.75,
          row.index
        );
        drawAnswerBurstAt(ctx, ansBurst, bx + bw / 2, by + bh / 2, palette.accent, palette.secondaryAccent, rowAlpha);

        drawRoundedRect(ctx, bx, by, bw, bh, 22);
        ctx.fillStyle = palette.accentSoft;
        ctx.globalAlpha = rowAlpha * 0.55 * row.finalBoxP;
        ctx.fill();

        const perim = 2 * (bw + bh);
        ctx.globalAlpha = rowAlpha;
        ctx.setLineDash([perim, perim]);
        ctx.lineDashOffset = perim * (1 - row.finalBoxP);
        ctx.lineWidth = 4;
        ctx.strokeStyle = palette.accent;
        drawRoundedRect(ctx, bx, by, bw, bh, 22);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = palette.accent;
        ctx.font = `800 20px ${fontPair.canvasSans}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        ctx.globalAlpha = rowAlpha * row.finalBoxP;
        ctx.fillText("✓ النتيجة", bx + 18, by + 22);
        ctx.globalAlpha = rowAlpha;
      }

      // Step badge on right
      const badgeX = sheetRight - 78;
      const badgeY = row.exprCenterY - 21;
      drawRoundedRect(ctx, badgeX, badgeY, 42, 42, 12);
      ctx.fillStyle = row.isActive || row.isFinalAnswer ? palette.accent : palette.accentSoft;
      ctx.fill();
      ctx.fillStyle = row.isActive || row.isFinalAnswer ? "#FFFFFF" : palette.accent;
      ctx.font = `800 22px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(String(row.index + 1), badgeX + 21, row.exprCenterY + 1);

      // Measure & clip-reveal math stroke
      const box = measureRichMathBox(ctx, row.step.expr, {
        baseSize: row.exprFontSize,
        maxWidth: 680,
        maxHeight: Math.round(row.height * 0.56),
        notationMode,
      });
      const mathLeft = mathCx - box.width / 2;
      const revealW = box.width * row.writeP;
      const clipTop = row.exprCenterY - Math.max(46, box.height * 0.78);
      const clipH = Math.max(92, box.height * 1.56);

      ctx.save();
      ctx.beginPath();
      if (box.isRtl) {
        ctx.rect(mathLeft + box.width - revealW - 18, clipTop, revealW + 36, clipH);
      } else {
        ctx.rect(mathLeft - 18, clipTop, revealW + 36, clipH);
      }
      ctx.clip();

      drawRichMath(ctx, row.step.expr, {
        cx: mathCx,
        cy: row.exprCenterY,
        baseSize: row.exprFontSize,
        maxWidth: 680,
        maxHeight: Math.round(row.height * 0.56),
        inkColor: row.isFinalAnswer ? palette.accent : palette.ink,
        accentColor: palette.accent,
        accentPart: row.step.accentPart,
        crossOutPart: row.step.crossOutPart,
        crossProgress: row.crossP,
        alpha: rowAlpha,
        notationMode,
      });
      ctx.restore();

      // Animated Pen / Chalk Nib following write front
      if (row.penActive) {
        const penX = box.isRtl ? mathLeft + box.width - revealW : mathLeft + revealW;
        const penY = row.exprCenterY + row.penBobY;
        ctx.save();
        ctx.translate(penX, penY);

        // Ink glow dot
        ctx.shadowColor = palette.accent;
        ctx.shadowBlur = 16;
        ctx.fillStyle = palette.accent;
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Pen body tilted upward-right
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(10, -16);
        ctx.lineTo(32, -44);
        ctx.lineTo(39, -38);
        ctx.lineTo(17, -10);
        ctx.closePath();
        ctx.fillStyle = isLightBoard ? "#0F172A" : "#F8FAFC";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = palette.accent;
        ctx.stroke();

        // Nib tip
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(10, -16);
        ctx.lineTo(17, -10);
        ctx.closePath();
        ctx.fillStyle = palette.accent;
        ctx.fill();
        ctx.restore();
      }

      // Applied property / rule pill beneath expression
      const propText = (row.step.propertyLabel || row.step.note || "").trim();
      if (propText && row.propertyP > 0.02) {
        ctx.save();
        const pyOff = (1 - row.propertyP) * 8;
        ctx.globalAlpha = rowAlpha * row.propertyP;
        ctx.font = `700 23px ${fontPair.canvasSans}`;
        const pw = Math.min(660, ctx.measureText(propText).width + 38);
        const ph = 36;
        const px = mathCx - pw / 2;
        const py = row.propertyY - ph / 2 + pyOff;
        drawRoundedRect(ctx, px, py, pw, ph, 18);
        ctx.fillStyle = row.isActive || row.isFinalAnswer ? palette.accentSoft : "transparent";
        if (row.isActive || row.isFinalAnswer) ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = row.isActive || row.isFinalAnswer ? palette.accent : palette.cardBorder;
        ctx.stroke();

        ctx.fillStyle = row.isActive || row.isFinalAnswer ? palette.accent : palette.muted;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        ctx.fillText(propText, mathCx, row.propertyY + 1 + pyOff, 630);
        ctx.restore();
      }

      ctx.restore();
    }

    ctx.restore();

    // 3. Bottom Active Property / Note Pill
    if (m.activeNoteText) {
      drawPill(
        ctx,
        m.activeNoteText,
        centerX,
        m.sheetBottom + 48,
        activeRow?.isFinalAnswer ? palette.badgeBg : palette.accentSoft,
        activeRow?.isFinalAnswer ? palette.badgeText : palette.accent,
        palette.accent,
        29,
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "long_division") {
    const m = computeLongDivisionFrame(slide, slideElapsedSec, duration);
    const fmtDigits = (raw: string) =>
      notationMode === "arabic"
        ? raw.replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)] ?? d)
        : raw;
    const isLightBoard = slide.theme === "light";
    const sheetSurface = isLightBoard ? "rgba(255,255,255,0.94)" : palette.cardBg;
    const digitFontSize = m.cellW >= 86 ? 60 : m.cellW >= 80 ? 54 : 48;
    const activeCyc = m.cycles[m.activeCycleIndex]?.cycle;
    const bracketX = m.dividendStartX - 16;
    const bracketTopY = m.dividendY - m.rowStepY * 0.48;
    const bracketBottomY = m.dividendY + m.rowStepY * 0.56;
    const bracketRightX = m.dividendStartX + m.data.dividend.length * m.cellW + 16;

    // 1. Board Surface
    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, m.boardLeft, m.boardTop, m.boardWidth, m.boardHeight, 28);
    ctx.fillStyle = sheetSurface;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    // Header separator line
    ctx.beginPath();
    ctx.moveTo(m.boardLeft, m.boardTop + 126);
    ctx.lineTo(m.boardLeft + m.boardWidth, m.boardTop + 126);
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 4-phase operation tabs inside top bar
    const opTabs: { id: typeof m.activeOpPhase; label: string }[] = [
      { id: "divide", label: "١. اقسم ÷" },
      { id: "multiply", label: "٢. اضرب ×" },
      { id: "subtract", label: "٣. اطرح −" },
      { id: "bring_down", label: "٤. أنزل ↓" },
    ];
    ctx.font = `800 22px ${fontPair.canvasSans}`;
    const tabGap = 14;
    const tabMetrics = opTabs.map((t) => ({
      ...t,
      w: ctx.measureText(t.label).width + 34,
    }));
    const totalTabW = tabMetrics.reduce((a, b) => a + b.w, 0) + tabGap * (tabMetrics.length - 1);
    let rightTabCursor = centerX + totalTabW / 2;
    for (const tm of tabMetrics) {
      const tx = rightTabCursor - tm.w;
      const ty = m.boardTop + 20;
      const isOpActive = m.activeOpPhase === tm.id;
      drawRoundedRect(ctx, tx, ty, tm.w, 40, 20);
      if (isOpActive) {
        ctx.fillStyle = palette.accent;
        ctx.fill();
      }
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = isOpActive ? palette.accent : palette.cardBorder;
      ctx.stroke();
      ctx.fillStyle = isOpActive ? "#FFFFFF" : palette.muted;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "rtl";
      ctx.fillText(tm.label, tx + tm.w / 2, ty + 21);
      rightTabCursor = tx - tabGap;
    }

    // Problem header line
    const headerProblem =
      `${fmtDigits(m.data.dividend)} ÷ ${fmtDigits(m.data.divisor)}` +
      (m.finalAnswerP > 0.1 ? ` = ${fmtDigits(m.data.quotient)}` : "");
    ctx.fillStyle = palette.ink;
    ctx.font = `800 30px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText(headerProblem, centerX, m.boardTop + 94);

    // 2. Clipped Scrolling Tableau Region
    ctx.save();
    drawRoundedRect(ctx, m.boardLeft, m.boardTop + 126, m.boardWidth, m.boardHeight - 126, 28);
    ctx.clip();
    ctx.translate(0, -m.scrollOffsetY);

    // Classic Bracket
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 5.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(bracketX, bracketTopY);
    ctx.lineTo(bracketX, bracketTopY + (bracketBottomY - bracketTopY) * m.bracketRevealP);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(bracketX, bracketTopY);
    ctx.lineTo(bracketX + (bracketRightX - bracketX) * m.bracketRevealP, bracketTopY);
    ctx.stroke();

    // Active highlight behind initial partial dividend
    if (activeCyc && activeCyc.index === 0 && m.activeOpPhase === "divide") {
      drawRoundedRect(
        ctx,
        m.dividendStartX + activeCyc.startCol * m.cellW + 4,
        m.dividendY - m.rowStepY * 0.4,
        (activeCyc.endCol - activeCyc.startCol + 1) * m.cellW - 8,
        m.rowStepY * 0.8,
        14
      );
      ctx.fillStyle = palette.accentSoft;
      ctx.fill();
    }

    // Divisor
    const isDivHighlight = m.activeOpPhase === "divide" || m.activeOpPhase === "multiply";
    ctx.save();
    const divCx = m.tableauStartX + m.divisorAreaWidth / 2;
    ctx.translate(divCx, m.dividendY);
    if (isDivHighlight) ctx.scale(1.08, 1.08);
    ctx.fillStyle = isDivHighlight ? palette.accent : palette.ink;
    ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText(fmtDigits(m.data.divisor), 0, 2);
    ctx.restore();

    // Dividend Digits
    m.data.dividend.split("").forEach((digit, dIdx) => {
      const cx = m.dividendStartX + dIdx * m.cellW + m.cellW / 2;
      const isBringTarget =
        m.activeOpPhase === "bring_down" && activeCyc?.bringDownCol === dIdx;
      ctx.fillStyle = isBringTarget ? palette.accent : palette.ink;
      ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(fmtDigits(digit), cx, m.dividendY + 2);
    });

    // Final Quotient Box Highlight
    if (m.finalAnswerP > 0.05 && m.cycles.length > 0) {
      const qBoxX = m.dividendStartX + m.cycles[0].cycle.endCol * m.cellW - 4;
      const qBoxY = m.quotientY - m.rowStepY * 0.44;
      const qBoxW =
        (m.cycles[m.cycles.length - 1].cycle.endCol - m.cycles[0].cycle.endCol + 1) * m.cellW + 8;
      const qBoxH = m.rowStepY * 0.84;
      ctx.save();
      ctx.globalAlpha = enter * m.finalAnswerP;
      drawRoundedRect(ctx, qBoxX, qBoxY, qBoxW, qBoxH, 16);
      ctx.fillStyle = palette.accentSoft;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();
      ctx.restore();
    }

    // Cycles: Quotient, Subtracted Product, Bar, Remainder & Bring-Down Arrow
    for (const cycF of m.cycles) {
      if (!cycF.started) continue;
      const c = cycF.cycle;
      const prodY = m.dividendY + (c.index * 2 + 1) * m.rowStepY;
      const lineY = prodY + m.rowStepY * 0.48;
      const remY = prodY + m.rowStepY;
      const pDigits = c.product.split("");
      const rDigits = c.remainder.split("");
      const isLastCycle = c.index === m.cycles.length - 1;
      const remHighlight = isLastCycle && c.bringDownCol === null && cycF.subtractP > 0.7;

      // Quotient digit
      if (cycF.divideP > 0.02) {
        const qCx = m.dividendStartX + c.endCol * m.cellW + m.cellW / 2;
        ctx.save();
        ctx.globalAlpha = enter * cycF.divideP;
        ctx.translate(qCx, m.quotientY);
        const s = 0.72 + 0.28 * cycF.divideP;
        ctx.scale(s, s);
        ctx.fillStyle =
          (cycF.isActive && m.activeOpPhase === "divide") || m.finalAnswerP > 0.1
            ? palette.accent
            : palette.ink;
        ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "ltr";
        ctx.fillText(fmtDigits(c.quotientDigit), 0, 2);
        ctx.restore();
      }

      // Minus + Product digits
      if (cycF.multiplyP > 0.02) {
        ctx.save();
        ctx.globalAlpha = enter * cycF.multiplyP;
        const firstProdCol = c.endCol - pDigits.length + 1;
        const minusCx = m.dividendStartX + firstProdCol * m.cellW - m.cellW * 0.26;
        ctx.fillStyle = palette.accent;
        ctx.font = `800 ${Math.round(digitFontSize * 0.85)}px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "ltr";
        ctx.fillText("−", minusCx, prodY + 2);

        pDigits.forEach((pd, pIdx) => {
          const col = firstProdCol + pIdx;
          const cx = m.dividendStartX + col * m.cellW + m.cellW / 2;
          ctx.fillStyle =
            cycF.isActive && m.activeOpPhase === "multiply" ? palette.accent : palette.muted;
          ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
          ctx.fillText(fmtDigits(pd), cx, prodY + 2);
        });
        ctx.restore();
      }

      // Horizontal subtraction bar
      if (cycF.subtractP > 0.02) {
        const leftMostCol = Math.min(c.startCol, c.endCol - pDigits.length + 1);
        const lineX1 = m.dividendStartX + leftMostCol * m.cellW - 14;
        const lineX2 = m.dividendStartX + (c.endCol + 1) * m.cellW + 10;
        ctx.save();
        ctx.strokeStyle = palette.ink;
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(lineX1, lineY);
        ctx.lineTo(lineX1 + (lineX2 - lineX1) * cycF.subtractP, lineY);
        ctx.stroke();
        ctx.restore();
      }

      // Remainder digits
      if (cycF.subtractP > 0.2) {
        ctx.save();
        ctx.globalAlpha = enter * Math.min(1, (cycF.subtractP - 0.2) * 1.4);
        ctx.fillStyle = remHighlight ? palette.accent : palette.ink;
        ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "ltr";
        rDigits.forEach((rd, rIdx) => {
          const col = c.endCol - rDigits.length + 1 + rIdx;
          const cx = m.dividendStartX + col * m.cellW + m.cellW / 2;
          ctx.fillText(fmtDigits(rd), cx, remY + 2);
        });
        ctx.restore();
      }

      // Bring-down arrow & falling digit
      if (c.bringDownCol !== null && c.bringDownDigit !== undefined && cycF.bringDownP > 0.02) {
        const arrowX = m.dividendStartX + c.bringDownCol * m.cellW + m.cellW / 2;
        const arrowStartY = m.dividendY + m.rowStepY * 0.44;
        const arrowEndY = remY - m.rowStepY * 0.44;
        const curArrowY = arrowStartY + (arrowEndY - arrowStartY) * cycF.bringDownP;

        ctx.save();
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(arrowX, arrowStartY);
        ctx.lineTo(arrowX, curArrowY);
        ctx.stroke();
        ctx.setLineDash([]);

        if (cycF.bringDownP > 0.5) {
          ctx.globalAlpha = enter * Math.min(1, (cycF.bringDownP - 0.5) * 2);
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.moveTo(arrowX - 8, arrowEndY - 12);
          ctx.lineTo(arrowX + 8, arrowEndY - 12);
          ctx.lineTo(arrowX, arrowEndY + 2);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        const fallY = m.dividendY + (remY - m.dividendY) * cycF.bringDownP;
        ctx.save();
        ctx.globalAlpha = enter * Math.min(1, cycF.bringDownP * 2);
        ctx.fillStyle = cycF.bringDownP < 0.96 ? palette.accent : palette.ink;
        ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "ltr";
        ctx.fillText(fmtDigits(c.bringDownDigit), arrowX, fallY + 2);
        ctx.restore();
      }
    }

    ctx.restore();
    ctx.restore();

    if (m.statusBannerText) {
      drawPill(
        ctx,
        m.statusBannerText,
        centerX,
        m.boardBottom + 48,
        m.activeOpPhase === "done" ? palette.badgeBg : palette.accentSoft,
        m.activeOpPhase === "done" ? palette.badgeText : palette.accent,
        palette.accent,
        29,
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "vertical_arithmetic") {
    const v = computeVerticalArithmeticFrame(slide, slideElapsedSec, duration);
    const fmtDigits = (txt: string) => localizeMathString(txt, notationMode);
    const digitFontSize = v.data.totalCols >= 5 ? 60 : v.data.totalCols === 4 ? 68 : 76;
    const smallFontSize = Math.round(digitFontSize * 0.56);
    const isMulMulti = v.data.op === "mul" && v.data.mulPartialRows.length > 1;

    ctx.save();
    ctx.globalAlpha = enter;

    // Board Card
    ctx.save();
    drawRoundedRect(ctx, v.boardLeft, v.boardTop, v.boardWidth, v.boardHeight, 36);
    ctx.fillStyle = palette.cardBg;
    ctx.shadowColor = "rgba(15, 23, 42, 0.12)";
    ctx.shadowBlur = 34;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.clip();

    // Subtle notebook horizontal guide lines
    ctx.save();
    ctx.globalAlpha = enter * 0.35;
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1;
    for (let lIdx = 0; lIdx < 11; lIdx++) {
      const ly = v.boardTop + 128 + lIdx * 72;
      ctx.beginPath();
      ctx.moveTo(v.boardLeft + 28, ly);
      ctx.lineTo(v.boardLeft + v.boardWidth - 28, ly);
      ctx.stroke();
    }
    ctx.restore();

    // Top Header Strip
    drawRoundedRect(ctx, v.boardLeft + 32, v.boardTop + 24, v.boardWidth - 64, 88, 22);
    ctx.fillStyle = palette.accentSoft;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.accent;
    ctx.stroke();

    const opTitleAr =
      v.data.op === "add" ? "الجمع العمودي" : v.data.op === "sub" ? "الطرح العمودي" : "الضرب العمودي";
    ctx.fillStyle = palette.accent;
    ctx.font = `700 24px ${fontPair.canvasSans}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(opTitleAr, v.boardLeft + v.boardWidth - 56, v.boardTop + 68);

    ctx.fillStyle = palette.ink;
    ctx.font = `800 40px "IBM Plex Mono", monospace`;
    ctx.textAlign = "left";
    ctx.direction = "ltr";
    ctx.fillText(
      fmtDigits(
        `${v.data.operandA} ${v.data.opSymbol} ${v.data.operandB}${v.allDone ? ` = ${v.data.result}` : ""}`
      ),
      v.boardLeft + 56,
      v.boardTop + 70
    );

    // Active Column Spotlight
    if (v.activeAddSubCol !== null) {
      ctx.save();
      ctx.globalAlpha = enter * 0.85;
      drawRoundedRect(
        ctx,
        v.gridStartX + v.activeAddSubCol * v.cellW + 6,
        v.topCarryY - 38,
        v.cellW - 12,
        v.firstResultY - v.topCarryY + v.rowStepY * 0.92,
        20
      );
      ctx.fillStyle = palette.accentSoft;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = palette.accent;
      ctx.stroke();
      ctx.restore();
    }

    // Main Horizontal Bar
    if (v.lineRevealP > 0.02) {
      const lx1 = v.opColX - 10;
      const lx2 = lx1 + ((v.data.totalCols + 1) * v.cellW + 24) * v.lineRevealP;
      ctx.save();
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(lx1, v.rule1Y);
      ctx.lineTo(lx2, v.rule1Y);
      ctx.stroke();
      ctx.restore();
    }

    // Second Sum Bar for Multi-Digit Multiplication
    if (v.rule2Y !== null && v.finalSumRevealP > 0.02) {
      const lx1 = v.opColX - 10;
      const lx2 = lx1 + ((v.data.totalCols + 1) * v.cellW + 24) * Math.min(1, v.finalSumRevealP * 1.6);
      ctx.save();
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(lx1, v.rule2Y);
      ctx.lineTo(lx2, v.rule2Y);
      ctx.stroke();
      ctx.restore();
    }

    // Carry Badges (Addition)
    for (const [col, info] of v.activeCarries.entries()) {
      const cx = v.gridStartX + col * v.cellW + v.cellW / 2;
      const cy = v.topCarryY;
      ctx.save();
      ctx.globalAlpha = enter * info.alpha;
      ctx.translate(cx, cy);
      const sc = 0.75 + 0.25 * info.alpha;
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `800 ${smallFontSize}px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(`+${fmtDigits(info.value)}`, 0, 1);
      ctx.restore();
    }

    // Borrowed Top Values (Subtraction)
    for (const [col, info] of v.borrowedTopOverrides.entries()) {
      const cx = v.gridStartX + col * v.cellW + v.cellW / 2;
      ctx.save();
      ctx.globalAlpha = enter * info.alpha;
      ctx.fillStyle = palette.accent;
      ctx.font = `800 ${Math.round(smallFontSize * 1.15)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(fmtDigits(info.value), cx, v.topCarryY);
      ctx.restore();
    }

    // Operand A Digits + Borrow Slashes
    v.data.paddedA.forEach((digit, col) => {
      if (!digit) return;
      const cx = v.gridStartX + col * v.cellW + v.cellW / 2;
      const isCrossed = v.crossedTopCols.has(col);
      ctx.save();
      ctx.globalAlpha = enter * (isCrossed ? 0.52 : 1);
      ctx.fillStyle = isCrossed ? palette.muted : palette.ink;
      ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(fmtDigits(digit), cx, v.rowAY + 2);
      ctx.restore();

      if (isCrossed) {
        ctx.save();
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 4.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx - 26, v.rowAY + 24);
        ctx.lineTo(cx + 26, v.rowAY - 24);
        ctx.stroke();
        ctx.restore();
      }
    });

    // Operator Symbol
    ctx.fillStyle = palette.accent;
    ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText(v.data.opSymbol, v.opColX + v.cellW / 2, v.rowBY + 2);

    // Operand B Digits
    v.data.paddedB.forEach((digit, col) => {
      if (!digit) return;
      const cx = v.gridStartX + col * v.cellW + v.cellW / 2;
      ctx.fillStyle = palette.ink;
      ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(fmtDigits(digit), cx, v.rowBY + 2);
    });

    // Final Box Highlight
    if (v.finalBoxP > 0.05) {
      const fx = v.gridStartX + (v.data.totalCols - v.data.result.length) * v.cellW - 12;
      const fy = (v.finalSumY ?? v.firstResultY) - v.rowStepY * 0.45;
      const fw = v.data.result.length * v.cellW + 24;
      const fh = v.rowStepY * 0.9;
      ctx.save();
      ctx.globalAlpha = enter * v.finalBoxP;
      drawRoundedRect(ctx, fx, fy, fw, fh, 20);
      ctx.fillStyle = palette.accentSoft;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();
      ctx.restore();
    }

    // Add/Sub Result Digits
    if (v.data.op === "add" || v.data.op === "sub") {
      v.data.finalSumCols.forEach((digit, col) => {
        if (!digit || !v.revealedResultCols.has(col)) return;
        const alpha = v.resultColAlphas.get(col) ?? 1;
        const cx = v.gridStartX + col * v.cellW + v.cellW / 2;
        ctx.save();
        ctx.globalAlpha = enter * alpha;
        ctx.translate(cx, v.firstResultY);
        const sc = 0.76 + 0.24 * alpha;
        ctx.scale(sc, sc);
        ctx.fillStyle = v.activeAddSubCol === col || v.finalBoxP > 0.2 ? palette.accent : palette.ink;
        ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "ltr";
        ctx.fillText(fmtDigits(digit), 0, 2);
        ctx.restore();
      });
    } else {
      // Multiplication Partial Rows & Final Sum
      v.data.mulPartialRows.forEach((pRow, rIdx) => {
        const p = v.partialRowProgress[rIdx] || 0;
        if (p <= 0.02) return;
        const ry = v.firstResultY + rIdx * v.rowStepY;
        ctx.save();
        ctx.globalAlpha = enter * p;
        if (isMulMulti && rIdx === 1) {
          ctx.fillStyle = palette.accent;
          ctx.font = `800 ${Math.round(digitFontSize * 0.85)}px "IBM Plex Mono", monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.direction = "ltr";
          ctx.fillText("+", v.opColX + v.cellW / 2, ry + 2);
        }
        pRow.colsRightAligned.forEach((pd, col) => {
          if (!pd) return;
          const cx = v.gridStartX + col * v.cellW + v.cellW / 2;
          ctx.fillStyle =
            v.activePartialRowIdx === rIdx
              ? palette.accent
              : !isMulMulti && v.finalBoxP > 0.2
                ? palette.accent
                : palette.ink;
          ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.direction = "ltr";
          ctx.fillText(fmtDigits(pd), cx, ry + 2);
        });
        ctx.restore();
      });

      if (isMulMulti && v.finalSumY !== null && v.finalSumRevealP > 0.02) {
        ctx.save();
        ctx.globalAlpha = enter * v.finalSumRevealP;
        v.data.finalSumCols.forEach((digit, col) => {
          if (!digit) return;
          const cx = v.gridStartX + col * v.cellW + v.cellW / 2;
          ctx.fillStyle = v.finalBoxP > 0.2 ? palette.accent : palette.ink;
          ctx.font = `800 ${digitFontSize}px "IBM Plex Mono", monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.direction = "ltr";
          ctx.fillText(fmtDigits(digit), cx, v.finalSumY! + 2);
        });
        ctx.restore();
      }
    }

    ctx.restore(); // end clip
    ctx.restore();

    if (v.statusBannerText) {
      drawPill(
        ctx,
        v.statusBannerText,
        centerX,
        v.boardBottom + 48,
        v.allDone ? palette.badgeBg : palette.accentSoft,
        v.allDone ? palette.badgeText : palette.accent,
        palette.accent,
        28,
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "sticks_math") {
    const sm = computeSticksMathFrame(slide, slideElapsedSec, duration);
    const fmtDigits = (txt: string) => localizeMathString(txt, notationMode);

    ctx.save();
    ctx.globalAlpha = enter;

    ctx.save();
    drawRoundedRect(ctx, sm.boardLeft, sm.boardTop, sm.boardWidth, sm.boardHeight, 36);
    ctx.fillStyle = palette.cardBg;
    ctx.shadowColor = "rgba(15, 23, 42, 0.12)";
    ctx.shadowBlur = 34;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.clip();

    // Header Strip
    drawRoundedRect(ctx, sm.boardLeft + 32, sm.boardTop + 24, sm.boardWidth - 64, 86, 22);
    ctx.fillStyle = palette.accentSoft;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.accent;
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.font = `700 24px ${fontPair.canvasSans}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(
      sm.mode === "japanese_multiply" ? "الضرب بالعصي اليابانية" : "الحساب بالعصي",
      sm.boardLeft + sm.boardWidth - 56,
      sm.boardTop + 67
    );

    ctx.fillStyle = palette.ink;
    ctx.font = `800 40px "IBM Plex Mono", monospace`;
    ctx.textAlign = "left";
    ctx.direction = "ltr";
    ctx.fillText(
      fmtDigits(`${sm.equationHeader}${sm.finalBoxP > 0.2 ? ` = ${sm.result}` : " = ?"}`),
      sm.boardLeft + 56,
      sm.boardTop + 69
    );

    if (sm.mode === "japanese_multiply") {
      // Dashed vertical zone dividers
      if (sm.zones.length >= 2) {
        ctx.save();
        ctx.globalAlpha = enter * 0.8;
        ctx.strokeStyle = palette.cardBorder;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 10]);
        for (let idx = 0; idx < sm.zones.length - 1; idx++) {
          const midX = (sm.zones[idx].cx + sm.zones[idx + 1].cx) / 2;
          ctx.beginPath();
          ctx.moveTo(midX, sm.boardTop + 145);
          ctx.lineTo(midX, sm.boardTop + sm.boardHeight - 175);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Intersecting diagonal stick lines
      for (const ln of sm.lines) {
        if (ln.revealP <= 0.01) continue;
        const x2 = ln.x1 + (ln.x2 - ln.x1) * ln.revealP;
        const y2 = ln.y1 + (ln.y2 - ln.y1) * ln.revealP;
        ctx.save();
        ctx.globalAlpha = enter * (ln.dashedZero ? 0.55 : 0.92);
        ctx.strokeStyle = ln.dashedZero
          ? palette.muted
          : ln.group === "A"
            ? palette.accent
            : palette.secondaryAccent;
        ctx.lineWidth = ln.dashedZero ? 3.5 : 7;
        ctx.lineCap = "round";
        if (ln.dashedZero) ctx.setLineDash([9, 8]);
        ctx.beginPath();
        ctx.moveTo(ln.x1, ln.y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
      }

      // Intersection dots
      for (const dot of sm.dots) {
        if (dot.revealP <= 0.02) continue;
        const r = 10 * (0.4 + 0.6 * dot.revealP);
        ctx.save();
        ctx.globalAlpha = enter * dot.revealP;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, r + 3, 0, Math.PI * 2);
        ctx.fillStyle = palette.cardBg;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, r, 0, Math.PI * 2);
        ctx.fillStyle =
          dot.zone === "right"
            ? palette.accent
            : dot.zone === "middle"
              ? palette.secondaryAccent
              : palette.ink;
        ctx.fill();
        ctx.restore();
      }

      // Zone digit summary badges
      for (const z of sm.zones) {
        if (z.countRevealP <= 0.05) continue;
        const bx = z.cx - 90;
        const by = z.countY - 22;
        const activeZone = z.isActive || sm.finalBoxP > 0.2;
        ctx.save();
        ctx.globalAlpha = enter * z.countRevealP;
        drawRoundedRect(ctx, bx, by, 180, 92, 18);
        ctx.fillStyle = activeZone ? palette.accentSoft : palette.bg;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = activeZone ? palette.accent : palette.cardBorder;
        ctx.stroke();

        ctx.fillStyle = palette.muted;
        ctx.font = `700 19px ${fontPair.canvasSans}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        ctx.fillText(`${z.labelAr} (${fmtDigits(String(z.rawCount))})`, z.cx, by + 26);

        ctx.fillStyle = palette.ink;
        ctx.font = `800 42px "IBM Plex Mono", monospace`;
        ctx.direction = "ltr";
        ctx.fillText(fmtDigits(z.writtenDigit), z.cx, by + 64);
        ctx.restore();
      }
    } else {
      // Counting Sticks Mode
      for (const st of sm.countingSticks) {
        if (st.revealP <= 0.02) continue;
        const sy2 = st.y1 + (st.y2 - st.y1) * st.revealP;
        const col =
          st.group === "B"
            ? palette.secondaryAccent
            : st.group === "bundle"
              ? (st.bundleIndex || 0) % 2 === 0
                ? palette.accent
                : palette.secondaryAccent
              : palette.accent;
        ctx.save();
        ctx.globalAlpha = enter * (st.crossedP > 0.3 ? 0.38 : 1);
        ctx.strokeStyle = col;
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(st.x, st.y1);
        ctx.lineTo(st.x, sy2);
        ctx.stroke();

        if (st.crossedP > 0.05) {
          const midY = (st.y1 + st.y2) / 2;
          ctx.globalAlpha = enter;
          ctx.strokeStyle = "#DC2626";
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.moveTo(st.x - 16, midY + 28);
          ctx.lineTo(st.x - 16 + 32 * st.crossedP, midY + 28 - 56 * st.crossedP);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (sm.countingGroupSummary) {
        ctx.save();
        ctx.globalAlpha = enter;
        ctx.fillStyle = palette.ink;
        ctx.font = `800 34px ${fontPair.canvasSans}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        ctx.fillText(fmtDigits(sm.countingGroupSummary), centerX, sm.boardBottom - 54);
        ctx.restore();
      }
    }

    ctx.restore(); // end clip
    ctx.restore();

    if (sm.statusBannerText) {
      drawPill(
        ctx,
        sm.statusBannerText,
        centerX,
        sm.boardBottom + 48,
        sm.finalBoxP > 0.2 ? palette.badgeBg : palette.accentSoft,
        sm.finalBoxP > 0.2 ? palette.badgeText : palette.accent,
        palette.accent,
        28,
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "steps_list") {
    const steps = slide.steps && slide.steps.length > 0 ? slide.steps : [];
    const isDense = steps.length >= 5;
    const isSix = steps.length >= 6;
    const isCompact = steps.length === 4;
    const mainCy = isDense ? 412 : isCompact ? 452 : stageCenterY - 342;

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: mainCy,
      baseSize: isDense ? 62 : isCompact ? 74 : 84,
      maxWidth: 900,
      maxHeight: isDense ? 106 : 118,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      crossOutPart: slide.crossOutPart,
      crossProgress,
      alpha: enter,
      notationMode,
    });

    const rowH = isSix ? 94 : isDense ? 104 : isCompact ? 114 : 134;
    const rowGap = isSix ? 108 : isDense ? 118 : isCompact ? 130 : 158;
    const startBaseY = isSix ? 482 : isDense ? 492 : isCompact ? 534 : stageCenterY - 220;
    const startY = startBaseY + rowH / 2;
    const exprBaseSz = isSix ? 30 : isDense ? 33 : isCompact ? 36 : 40;
    const baseNoteSz = isSix ? 21 : isDense ? 23 : isCompact ? 25 : 27;

    // Branch Cascade Glowing Vertical Spine behind step cards
    const showCascadeSpine = isBranchGlowMotion(motionStyle) && steps.length >= 2;
    if (showCascadeSpine) {
      const spineProgress = easeOutCubic(Math.min(1, slideElapsedSec / Math.max(0.8, steps.length * 0.45)));
      const sx = 948;
      const sy1 = startY;
      const sy2 = startY + (steps.length - 1) * rowGap;
      const curY = sy1 + (sy2 - sy1) * spineProgress;
      ctx.save();
      ctx.globalAlpha = enter * 0.45;
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(sx, sy1);
      ctx.lineTo(sx, sy2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.globalAlpha = enter * 0.85;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, sy1);
      ctx.lineTo(sx, curY);
      ctx.stroke();
      if (spineProgress < 0.99) {
        ctx.fillStyle = palette.accent;
        ctx.beginPath();
        ctx.arc(sx, curY, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const anySpokenActive =
      spotlightActiveEnabled &&
      steps.some((st) => matchStepCue(st.note, st.expr, cueState) > 0.16);

    steps.forEach((step, idx) => {
      const stepDelay = idx * 0.45;
      const stepEnter = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - stepDelay) / 0.45)));
      const ry = startY + idx * rowGap + (1 - stepEnter) * 24;
      const stepPulse = matchStepCue(step.note, step.expr, cueState);
      const isSpokenActive = stepPulse > 0.16;
      const spotDim = anySpokenActive && !isSpokenActive ? 0.62 : 1;
      const rowPen = computeStepWritingState(idx, slideElapsedSec, motionStyle, stepDelay + 0.08, 0.48);

      ctx.save();
      ctx.globalAlpha = stepEnter * spotDim;
      ctx.translate(centerX, ry);
      ctx.scale(1 + 0.028 * stepPulse, 1 + 0.028 * stepPulse);
      ctx.translate(-centerX, -ry);
      if (isSpokenActive) {
        ctx.shadowColor = "rgba(245, 158, 11, 0.25)";
        ctx.shadowBlur = 24 * stepPulse;
      }
      drawRoundedRect(ctx, 88, ry - rowH / 2, CANVAS_WIDTH - 176, rowH, isDense ? 22 : 26);
      ctx.fillStyle = isSpokenActive ? palette.accentSoft : palette.cardBg;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = isSpokenActive ? 3.5 : 2;
      ctx.strokeStyle = isSpokenActive ? palette.accent : palette.cardBorder;
      ctx.stroke();

      // Left edge stripe clipped inside card
      ctx.save();
      drawRoundedRect(ctx, 88, ry - rowH / 2, CANVAS_WIDTH - 176, rowH, isDense ? 22 : 26);
      ctx.clip();
      ctx.fillStyle = idx === steps.length - 1 || isSpokenActive ? palette.accent : palette.cardBorder;
      ctx.fillRect(88, ry - rowH / 2, 8, rowH);
      ctx.restore();

      const hideStepForQuiz =
        Boolean(slide.visualData?.stepQuizMode) && idx === steps.length - 1 && progress < 0.7;
      const stepExprStr = hideStepForQuiz ? "؟" : step.expr;

      // Rich math on left half with optional live pen reveal + animated slash
      const sBox = measureRichMathBox(ctx, stepExprStr, {
        baseSize: exprBaseSz,
        maxWidth: 430,
        maxHeight: rowH - 14,
        notationMode,
      });
      const sLeft = 332 - sBox.width / 2;
      if (rowPen.enabled && rowPen.revealP < 0.995 && !hideStepForQuiz) {
        const sRevealW = sBox.width * rowPen.revealP;
        const sHalfClip = Math.max(56, sBox.height * 1.15);
        const sClipTop = ry - sHalfClip;
        const sClipH = sHalfClip * 2;
        ctx.save();
        ctx.beginPath();
        if (sBox.isRtl) {
          ctx.rect(sLeft + sBox.width - sRevealW - 28, sClipTop, sRevealW + 56, sClipH);
        } else {
          ctx.rect(sLeft - 28, sClipTop, sRevealW + 56, sClipH);
        }
        ctx.clip();
        drawRichMath(ctx, stepExprStr, {
          cx: 332,
          cy: ry,
          baseSize: exprBaseSz,
          maxWidth: 430,
          maxHeight: rowH - 14,
          inkColor: idx === steps.length - 1 ? palette.accent : palette.ink,
          accentColor: palette.accent,
          accentPart: step.accentPart,
          crossOutPart: step.crossOutPart,
          crossProgress,
          alpha: stepEnter,
          notationMode,
        });
        ctx.restore();

        if (rowPen.penActive) {
          const sPenX = sBox.isRtl ? sLeft + sBox.width - sRevealW : sLeft + sRevealW;
          drawPenNibCanvas(ctx, sPenX, ry + rowPen.penBobY, palette.accent, !isDarkStage, 0.76);
        }
      } else {
        drawRichMath(ctx, stepExprStr, {
          cx: 332,
          cy: ry,
          baseSize: exprBaseSz,
          maxWidth: 430,
          maxHeight: rowH - 14,
          inkColor: idx === steps.length - 1 ? palette.accent : palette.ink,
          accentColor: palette.accent,
          accentPart: hideStepForQuiz ? undefined : step.accentPart,
          crossOutPart: hideStepForQuiz ? undefined : step.crossOutPart,
          crossProgress: hideStepForQuiz ? 0 : crossProgress,
          alpha: stepEnter,
          notationMode,
        });
      }

      if (!hideStepForQuiz && step.crossOutPart && rowPen.slashP > 0.05) {
        const slX = 332 - Math.min(180, sBox.width * 0.44);
        const slW = Math.min(360, sBox.width * 0.88);
        ctx.save();
        ctx.globalAlpha = stepEnter * 0.82;
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 4.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(slX, ry + 18);
        ctx.lineTo(slX + slW * rowPen.slashP, ry + 18 - 36 * rowPen.slashP);
        ctx.stroke();
        ctx.restore();
      }

      // Numbered Step Index Badge on far right
      const isHighlight = isSpokenActive || idx === steps.length - 1;
      const badgeX = CANVAS_WIDTH - 138;
      const badgeSz = isDense ? 38 : 44;
      drawRoundedRect(ctx, badgeX - badgeSz / 2, ry - badgeSz / 2, badgeSz, badgeSz, 13);
      ctx.fillStyle = isHighlight ? palette.accent : palette.accentSoft;
      ctx.fill();
      ctx.fillStyle = isHighlight ? "#FFFFFF" : palette.accent;
      ctx.font = `800 ${isDense ? 20 : 22}px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(String(idx + 1), badgeX, ry + 1);

      // Arabic Note beside badge (auto-fit width inside card)
      const displayNote = hideStepForQuiz ? "فكّر بالنتيجة النهائية..." : step.note;
      let noteSz = baseNoteSz;
      ctx.font = `600 ${noteSz}px ${fontPair.canvasSans}`;
      while (ctx.measureText(displayNote).width > 305 && noteSz > 16) {
        noteSz -= 2;
        ctx.font = `600 ${noteSz}px ${fontPair.canvasSans}`;
      }
      ctx.fillStyle = palette.muted;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.direction = "rtl";
      ctx.fillText(displayNote, badgeX - 38, ry);
      ctx.restore();
    });

    if (slide.badgeText) {
      const lastRowBottom = startY + Math.max(0, steps.length - 1) * rowGap + rowH / 2;
      drawPill(
        ctx,
        slide.badgeText,
        centerX,
        Math.min(1255, lastRowBottom + 48),
        palette.badgeBg,
        palette.badgeText,
        undefined,
        32,
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "radial_answer") {
    const ansText = slide.secondaryExpression || slide.accentPart || slide.mainExpression;
    const geom = computeOrbitalRingGeometry(ansText, stageCenterY, {
      baseCyOffset: -20,
      minInnerR: 225,
      maxInnerR: 268,
      baseFontPx: 132,
    });
    const burstIntensity = isBurstEnhancedMotion(motionStyle) ? 1.3 : 0.92;
    const ansBurst = computeAnswerBurstFrame(
      geom.cx,
      geom.cy,
      Math.max(0, (slideElapsedSec - 0.14) / 1.15),
      burstIntensity,
      slideIndex
    );

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY - 360,
      baseSize: 60,
      maxWidth: 880,
      inkColor: palette.muted,
      accentColor: palette.accent,
      alpha: enter,
      notationMode,
    });

    drawAnswerBurstAt(ctx, ansBurst, geom.cx, geom.cy, palette.accent, palette.secondaryAccent, enter);

    ctx.save();
    ctx.globalAlpha = 0.65 * enter;
    ctx.beginPath();
    ctx.arc(geom.cx, geom.cy, geom.innerR - 14, 0, Math.PI * 2);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.globalAlpha = enter;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.restore();

    drawRadialTicks(
      ctx,
      geom.cx,
      geom.cy,
      geom.innerR,
      geom.outerR,
      24,
      slideElapsedSec * 0.35,
      palette.accent,
      0.85 * enter
    );

    const rolledAnsExpr = computeRollupDisplayExpression(ansText, slideElapsedSec, 0.1, 0.62);
    const displayAnsText = rolledAnsExpr ?? ansText;

    ctx.save();
    ctx.translate(geom.cx, geom.cy);
    ctx.scale(0.82 + 0.18 * pop, 0.82 + 0.18 * pop);
    drawRichMath(ctx, displayAnsText, {
      cx: 0,
      cy: 0,
      baseSize: geom.exprFontPx,
      maxWidth: geom.exprMaxWidthPx,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: rolledAnsExpr ? undefined : (slide.accentPart || "."),
      alpha: enter,
      notationMode,
    });
    ctx.restore();

    drawPill(
      ctx,
      slide.badgeText || "الإجابة النهائية",
      centerX,
      Math.max(stageCenterY + 332, geom.cy + geom.outerR + 74),
      palette.badgeBg,
      palette.badgeText,
      undefined,
      36,
      enter,
      notationMode,
      palette.accent,
      fontPair.canvasSans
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
    const numPulse = cueState.cues.numerator;
    const denPulse = cueState.cues.denominator;
    const pieScale =
      1 +
      0.022 * Math.sin(slideElapsedSec * 2.2) +
      0.035 * Math.max(numPulse, denPulse, liveVoicePulse * 0.35);

    // Base circle with breathing & voice-synced highlights
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate(centerX, pieY);
    ctx.scale(pieScale, pieScale);
    ctx.translate(-centerX, -pieY);

    if (denPulse > 0.08) {
      ctx.save();
      ctx.globalAlpha = enter * 0.45 * denPulse;
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 10 * denPulse;
      ctx.beginPath();
      ctx.arc(centerX, pieY, pieR + 12 * denPulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(centerX, pieY, pieR, 0, Math.PI * 2);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 4 + 4 * denPulse;
    ctx.strokeStyle = denPulse > 0.2 ? glowColor : palette.cardBorder;
    ctx.stroke();

    // Animated filled wedge
    if (animFill > 0) {
      if (numPulse > 0.08) {
        ctx.save();
        ctx.globalAlpha = enter * 0.4 * numPulse;
        ctx.beginPath();
        ctx.moveTo(centerX, pieY);
        ctx.arc(
          centerX,
          pieY,
          pieR + 10 * numPulse,
          -Math.PI / 2,
          -Math.PI / 2 + animFill * Math.PI * 2
        );
        ctx.closePath();
        ctx.fillStyle = glowColor;
        ctx.fill();
        ctx.restore();
      }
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
      ctx.fillStyle = numPulse > 0.28 ? glowColor : palette.accent;
      ctx.fill();
    }

    // Staggered slice cut lines + sweeping laser edge + concentric inner accent ring
    ctx.strokeStyle = denPulse > 0.25 ? glowColor : palette.bg;
    ctx.lineWidth = 6 + 3 * denPulse;
    ctx.lineCap = "round";
    for (let i = 0; i < den; i++) {
      const a = -Math.PI / 2 + (i / den) * Math.PI * 2;
      const cutP = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - i * 0.04) / 0.35)));
      ctx.beginPath();
      ctx.moveTo(centerX, pieY);
      ctx.lineTo(centerX + Math.cos(a) * pieR * cutP, pieY + Math.sin(a) * pieR * cutP);
      ctx.stroke();
    }

    if (animFill > 0.03 && animFill < 0.995 && slideElapsedSec < 1.15) {
      const endAng = -Math.PI / 2 + animFill * Math.PI * 2;
      ctx.save();
      ctx.globalAlpha = enter * 0.78;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(centerX, pieY);
      ctx.lineTo(centerX + Math.cos(endAng) * (pieR - 3), pieY + Math.sin(endAng) * (pieR - 3));
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = enter * 0.26;
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centerX, pieY, pieR * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(centerX, pieY, 10, 0, Math.PI * 2);
    ctx.fillStyle = palette.bg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = denPulse > 0.2 ? glowColor : palette.ink;
    ctx.stroke();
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
        enter,
        notationMode,
        palette.accent
      );
    }
  } else if (slide.layout === "area_model") {
    const vd = slide.visualData || {};
    const hasTopB = Boolean(vd.topLabelB && vd.topLabelB.trim());
    const hasSideB = Boolean(vd.sideLabelB && vd.sideLabelB.trim());
    const isSingleRect = !hasTopB && !hasSideB;
    const isSameSquare =
      isSingleRect &&
      Boolean(vd.topLabelA?.trim()) &&
      (vd.topLabelA?.trim() === vd.sideLabelA?.trim() || !vd.sideLabelA?.trim());
    const gridW = isSameSquare ? 420 : 540;
    const gridH = isSameSquare ? 420 : isSingleRect ? 340 : 440;
    const gx = centerX - gridW / 2 + 28;
    const gy = stageCenterY - gridH / 2 + 10;
    const splitX = hasTopB ? gridW * 0.56 : gridW;
    const splitY = hasSideB ? gridH * 0.56 : gridH;

    // Top labels + joiner '+'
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
    if (hasTopB) {
      ctx.fillStyle = palette.muted;
      ctx.font = `800 34px "IBM Plex Mono", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("+", gx + splitX, gy - 44);
      drawRichMath(ctx, vd.topLabelB || "b", {
        cx: gx + splitX + (gridW - splitX) / 2,
        cy: gy - 44,
        baseSize: 44,
        inkColor: palette.accent,
        accentColor: palette.accent,
        notationMode,
      });
    }
    // Side labels + joiner '+'
    drawRichMath(ctx, vd.sideLabelA || vd.topLabelA || "a", {
      cx: gx - 60,
      cy: gy + splitY / 2,
      baseSize: 44,
      inkColor: palette.ink,
      accentColor: palette.accent,
      notationMode,
    });
    if (hasSideB) {
      ctx.fillStyle = palette.muted;
      ctx.font = `800 34px "IBM Plex Mono", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("+", gx - 60, gy + splitY);
      drawRichMath(ctx, vd.sideLabelB || "b", {
        cx: gx - 60,
        cy: gy + splitY + (gridH - splitY) / 2,
        baseSize: 44,
        inkColor: palette.accent,
        accentColor: palette.accent,
        notationMode,
      });
    }
    ctx.restore();

    // Construction Ruler Dimension Brackets along Top & Side
    const rulerP = easeOutCubic(Math.min(1, slideElapsedSec / 0.55));
    if (rulerP > 0.02) {
      ctx.save();
      ctx.globalAlpha = enter * 0.62 * rulerP;
      ctx.strokeStyle = palette.muted;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 16);
      ctx.lineTo(gx + gridW * rulerP, gy - 16);
      ctx.moveTo(gx, gy - 24);
      ctx.lineTo(gx, gy - 8);
      if (hasTopB && rulerP > 0.5) {
        ctx.moveTo(gx + splitX, gy - 24);
        ctx.lineTo(gx + splitX, gy - 8);
      }
      if (rulerP > 0.92) {
        ctx.moveTo(gx + gridW, gy - 24);
        ctx.lineTo(gx + gridW, gy - 8);
      }
      ctx.moveTo(gx - 18, gy);
      ctx.lineTo(gx - 18, gy + gridH * rulerP);
      ctx.moveTo(gx - 26, gy);
      ctx.lineTo(gx - 10, gy);
      if (hasSideB && rulerP > 0.5) {
        ctx.moveTo(gx - 26, gy + splitY);
        ctx.lineTo(gx - 10, gy + splitY);
      }
      if (rulerP > 0.92) {
        ctx.moveTo(gx - 26, gy + gridH);
        ctx.lineTo(gx - 10, gy + gridH);
      }
      ctx.stroke();
      ctx.restore();
    }

    const boxes = isSingleRect
      ? [
          {
            x: gx,
            y: gy,
            w: gridW,
            h: gridH,
            label: vd.topLeft || slide.mainExpression || `${vd.topLabelA || "a"}^2`,
            fill: palette.accentSoft,
            color: palette.accent,
            delay: 0.05,
            isHighlight: false,
          },
        ]
      : hasTopB && !hasSideB
        ? [
            {
              x: gx,
              y: gy,
              w: splitX - 6,
              h: gridH,
              label: vd.topLeft || "ab",
              fill: palette.cardBg,
              color: palette.ink,
              delay: 0.05,
              isHighlight: false,
            },
            {
              x: gx + splitX + 6,
              y: gy,
              w: gridW - splitX - 6,
              h: gridH,
              label: vd.topRight || "ac",
              fill: palette.accentSoft,
              color: palette.accent,
              delay: 0.35,
              isHighlight: false,
            },
          ]
        : !hasTopB && hasSideB
          ? [
              {
                x: gx,
                y: gy,
                w: gridW,
                h: splitY - 6,
                label: vd.topLeft || "ab",
                fill: palette.cardBg,
                color: palette.ink,
                delay: 0.05,
                isHighlight: false,
              },
              {
                x: gx,
                y: gy + splitY + 6,
                w: gridW,
                h: gridH - splitY - 6,
                label: vd.bottomLeft || "cb",
                fill: palette.accentSoft,
                color: palette.accent,
                delay: 0.35,
                isHighlight: false,
              },
            ]
          : [
              {
                x: gx,
                y: gy,
                w: splitX - 6,
                h: splitY - 6,
                label: vd.topLeft || "a^2",
                fill: palette.cardBg,
                color: palette.ink,
                delay: 0.05,
                isHighlight: false,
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
                isHighlight: false,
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
                isHighlight: false,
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
                isHighlight: true,
              },
            ];

    boxes.forEach((b, idx) => {
      const boxEnter = easeOutBack(Math.max(0, Math.min(1, (slideElapsedSec - b.delay) / 0.45)));
      const clampedEnter = Math.min(1, boxEnter);
      const slideDx = boxes.length === 1 ? 0 : idx % 2 === 0 ? -28 : 28;
      const slideDy = boxes.length === 1 ? 18 : idx < 2 ? -24 : 24;
      const bScale = 0.86 + 0.14 * boxEnter;
      const bcx = b.x + b.w / 2;
      const bcy = b.y + b.h / 2;
      ctx.save();
      ctx.globalAlpha = clampedEnter;
      ctx.translate((1 - clampedEnter) * slideDx, (1 - clampedEnter) * slideDy);
      ctx.translate(bcx, bcy);
      ctx.scale(bScale, bScale);
      ctx.translate(-bcx, -bcy);
      drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 20);
      ctx.fillStyle = b.fill;
      ctx.fill();

      // Animated Algebra Unit Sub-Tiles Grid
      const tileProg = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - (b.delay + 0.12)) / 0.55)));
      const tileCols = isSingleRect ? 4 : idx === 0 ? 3 : idx === 1 ? 3 : idx === 2 ? 2 : 3;
      const tileRows = isSingleRect ? (isSameSquare ? 4 : 3) : idx === 0 ? 3 : idx === 1 ? 1 : idx === 2 ? 3 : 2;
      const totalSubTiles = tileCols * tileRows;
      const insetPad = 12;
      const tileGap = 7;
      const subW = (b.w - insetPad * 2 - tileGap * (tileCols - 1)) / tileCols;
      const subH = (b.h - insetPad * 2 - tileGap * (tileRows - 1)) / tileRows;
      for (let tr = 0; tr < tileRows; tr++) {
        for (let tc = 0; tc < tileCols; tc++) {
          const ti = tr * tileCols + tc;
          const subP = Math.max(0, Math.min(1, tileProg * totalSubTiles - ti * 0.72));
          if (subP <= 0.02) continue;
          const scTile = 0.7 + 0.3 * subP;
          const tx = b.x + insetPad + tc * (subW + tileGap) + subW / 2;
          const ty = b.y + insetPad + tr * (subH + tileGap) + subH / 2;
          ctx.save();
          ctx.globalAlpha = clampedEnter * 0.12 * subP;
          ctx.translate(tx, ty);
          ctx.scale(scTile, scTile);
          drawRoundedRect(ctx, -subW / 2, -subH / 2, subW, subH, 8);
          ctx.fillStyle = b.isHighlight ? "#FFFFFF" : palette.accent;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = b.isHighlight ? "#FFFFFF" : palette.accent;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Diagonal shimmer sweep clipped inside box
      if (slideElapsedSec > b.delay && slideElapsedSec < b.delay + 0.85) {
        const sweepFrac = (slideElapsedSec - b.delay) / 0.72 - 0.14;
        const swW = b.w * 0.42;
        const sx = b.x + sweepFrac * b.w * 1.4;
        ctx.save();
        drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 20);
        ctx.clip();
        const sg = ctx.createLinearGradient(sx, b.y, sx + swW, b.y);
        sg.addColorStop(0, "rgba(255,255,255,0)");
        sg.addColorStop(0.5, "rgba(255,255,255,0.28)");
        sg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sg;
        ctx.fillRect(sx - 20, b.y, swW + 40, b.h);
        ctx.restore();
      }

      ctx.lineWidth = 3;
      ctx.strokeStyle = isSingleRect ? palette.accent : palette.cardBorder;
      drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 20);
      ctx.stroke();

      drawRichMath(ctx, b.label, {
        cx: b.x + b.w / 2,
        cy: b.y + b.h / 2,
        baseSize: isSingleRect ? 56 : 52,
        maxWidth: b.w - 32,
        inkColor: b.color,
        accentColor: b.color,
        alpha: clampedEnter,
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
        enter,
        notationMode,
        palette.accent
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

    // Marker label pill above pin (supports rich LaTeX fractions/roots cleanly)
    const mLabel = vd.markerLabel || String(targetV);
    drawPill(ctx, mLabel, markerX, lineY - 95, palette.accent, "#FFFFFF", undefined, 34, enter, notationMode, "#FFFFFF");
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
    const ax = centerX - 200;
    const ay = stageCenterY - 300;
    const bx = centerX - 200;
    const by = stageCenterY + 20;
    const cxPt = centerX + 230;
    const cyPt = stageCenterY + 20;

    const drawP = easeOutCubic(Math.min(1, slideElapsedSec / 0.85));
    const triCx = (ax + bx + cxPt) / 3;
    const triCy = (ay + by + cyPt) / 3;
    const roles = resolveTriangleSideRoles(vd.sideA, vd.sideB);
    const sideAPulse = Math.max(cueState.cues[roles.sideARole], matchLabelCue(vd.sideA, cueState));
    const sideBPulse = Math.max(cueState.cues[roles.sideBRole], matchLabelCue(vd.sideB, cueState));
    const sideCPulse = Math.max(cueState.cues.hypotenuse, matchLabelCue(vd.sideC, cueState));
    const anglePulse = cueState.cues.angle;
    const rightAnglePulse = cueState.cues.rightAngle;
    const circlePulse = Math.max(cueState.cues.circle, cueState.cues.hypotenuse * 0.45);
    const vectorPulse = Math.max(cueState.cues.vector, sideAPulse * 0.65, sideBPulse * 0.65, sideCPulse * 0.65);

    const maxCue = Math.max(sideAPulse, sideBPulse, sideCPulse, anglePulse, circlePulse);
    const triScale =
      1 + 0.015 * Math.sin(slideElapsedSec * 2.2) + 0.024 * Math.max(maxCue, liveVoicePulse * 0.4);

    const p1t = Math.min(1, drawP * 2);
    const p2t = Math.max(0, Math.min(1, (drawP - 0.3) / 0.4));
    const p3t = Math.max(0, Math.min(1, (drawP - 0.6) / 0.4));

    const hypMidX = (ax + cxPt) / 2;
    const hypMidY = (ay + cyPt) / 2;
    const hypR = Math.hypot(cxPt - ax, cyPt - ay) / 2;
    const circDraw = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.14) / 0.35)));
    const rodDraw = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.28) / 0.35)));

    const thetaCx = roles.acuteVertex === "bottom_right" ? cxPt : ax;
    const thetaCy = roles.acuteVertex === "bottom_right" ? cyPt : ay;
    const thetaStartRad = roles.acuteVertex === "bottom_right" ? Math.PI : Math.PI / 2;
    const rawEndRad =
      roles.acuteVertex === "bottom_right"
        ? Math.atan2(ay - cyPt, ax - cxPt)
        : Math.atan2(cyPt - ay, cxPt - ax);
    const thetaEndRad =
      roles.acuteVertex === "bottom_right" && rawEndRad < 0
        ? rawEndRad + Math.PI * 2
        : rawEndRad;
    const thetaR = 64 + 14 * anglePulse;
    const thetaMid = (thetaStartRad + thetaEndRad) / 2;
    const thetaAnticlockwise = roles.acuteVertex === "top_left";

    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate(triCx, triCy);
    ctx.scale(triScale, triScale);
    ctx.translate(-triCx, -triCy);

    // Auxiliary Thales circumcircle
    if (circDraw > 0.02) {
      ctx.save();
      if (circlePulse > 0.08) {
        ctx.save();
        ctx.globalAlpha = enter * 0.32 * circlePulse;
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = 12 * circlePulse;
        ctx.beginPath();
        ctx.arc(hypMidX, hypMidY, hypR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = enter * (0.18 + 0.58 * circlePulse);
      ctx.strokeStyle = circlePulse > 0.2 ? glowColor : palette.muted;
      ctx.lineWidth = circlePulse > 0.2 ? 4 : 2;
      if (circDraw >= 0.99) ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.arc(hypMidX, hypMidY, hypR, -Math.PI / 2, -Math.PI / 2 + circDraw * Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (circDraw > 0.05 && circDraw < 0.98) {
        const tipAng = -Math.PI / 2 + circDraw * Math.PI * 2;
        ctx.fillStyle = palette.accent;
        ctx.globalAlpha = enter;
        ctx.beginPath();
        ctx.arc(hypMidX + Math.cos(tipAng) * hypR, hypMidY + Math.sin(tipAng) * hypR, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Breathing triangle interior fill
    if (drawP > 0.7) {
      ctx.save();
      ctx.globalAlpha = enter * (0.08 + 0.06 * liveVoicePulse);
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.lineTo(cxPt, cyPt);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Auxiliary median/radius rod
    if (rodDraw > 0.02) {
      ctx.save();
      const exRod = hypMidX + (bx - hypMidX) * rodDraw;
      const eyRod = hypMidY + (by - hypMidY) * rodDraw;
      ctx.globalAlpha = enter * (0.28 + 0.65 * Math.max(vectorPulse, circlePulse));
      if (vectorPulse > 0.15) {
        ctx.save();
        ctx.globalAlpha = enter * 0.35 * vectorPulse;
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = 12 * vectorPulse;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(hypMidX, hypMidY);
        ctx.lineTo(exRod, eyRod);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = vectorPulse > 0.2 ? glowColor : palette.secondaryAccent;
      ctx.lineWidth = 3.5 + 3 * vectorPulse;
      ctx.setLineDash([10, 7]);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hypMidX, hypMidY);
      ctx.lineTo(exRod, eyRod);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = palette.secondaryAccent;
      ctx.beginPath();
      ctx.arc(hypMidX, hypMidY, 6 + 3 * circlePulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Acute angle theta arc & sector
    if (drawP > 0.45) {
      ctx.save();
      if (anglePulse > 0.08) {
        ctx.save();
        ctx.globalAlpha = enter * 0.28 * anglePulse;
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.moveTo(thetaCx, thetaCy);
        ctx.arc(thetaCx, thetaCy, thetaR + 10, thetaStartRad, thetaEndRad, thetaAnticlockwise);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = enter * (0.18 + 0.24 * anglePulse);
      ctx.fillStyle = anglePulse > 0.2 ? glowColor : palette.accent;
      ctx.beginPath();
      ctx.moveTo(thetaCx, thetaCy);
      ctx.arc(thetaCx, thetaCy, thetaR, thetaStartRad, thetaEndRad, thetaAnticlockwise);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = anglePulse > 0.2 ? glowColor : palette.accent;
      ctx.lineWidth = 4 + 4 * anglePulse;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(thetaCx, thetaCy, thetaR, thetaStartRad, thetaEndRad, thetaAnticlockwise);
      ctx.stroke();

      ctx.fillStyle = anglePulse > 0.2 ? glowColor : palette.accent;
      ctx.font = `800 ${anglePulse > 0.2 ? 38 : 32}px "IBM Plex Mono", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        "θ",
        thetaCx + (thetaR + 28) * Math.cos(thetaMid),
        thetaCy + (thetaR + 28) * Math.sin(thetaMid)
      );
      ctx.restore();
    }

    // Right angle square
    ctx.save();
    if (rightAnglePulse > 0.15) {
      ctx.fillStyle = glowColor;
      ctx.globalAlpha = enter * 0.24 * rightAnglePulse;
      ctx.fillRect(bx, by - 42, 42, 42);
      ctx.globalAlpha = enter;
    }
    ctx.strokeStyle = rightAnglePulse > 0.2 ? glowColor : palette.accent;
    ctx.lineWidth = 5 + 4 * rightAnglePulse;
    ctx.strokeRect(bx, by - 42, 42, 42);
    ctx.restore();

    const drawSideEdge = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      t: number,
      pulse: number,
      baseColor: string,
      outNormalX: number,
      outNormalY: number
    ) => {
      if (t <= 0.01) return;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const ex = x1 + dx * t;
      const ey = y1 + dy * t;
      const extendPx = 14 * pulse;
      const sxExt = x1 - ux * extendPx;
      const syExt = y1 - uy * extendPx;
      const exExt = ex + ux * extendPx;
      const eyExt = ey + uy * extendPx;
      const rodOffset = 16 + 8 * pulse;
      const rx1 = sxExt + outNormalX * rodOffset;
      const ry1 = syExt + outNormalY * rodOffset;
      const rx2 = exExt + outNormalX * rodOffset;
      const ry2 = eyExt + outNormalY * rodOffset;

      ctx.save();
      ctx.lineCap = "round";
      if (pulse > 0.05) {
        ctx.save();
        ctx.globalAlpha = enter * 0.38 * pulse;
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = 14 + 18 * pulse;
        ctx.beginPath();
        ctx.moveTo(sxExt, syExt);
        ctx.lineTo(exExt, eyExt);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = pulse > 0.25 ? glowColor : baseColor;
      ctx.lineWidth = 10 + 6 * pulse;
      ctx.beginPath();
      ctx.moveTo(pulse > 0.12 ? sxExt : x1, pulse > 0.12 ? syExt : y1);
      ctx.lineTo(pulse > 0.12 ? exExt : ex, pulse > 0.12 ? eyExt : ey);
      ctx.stroke();

      if (pulse > 0.14 && t > 0.8) {
        ctx.globalAlpha = enter * Math.min(1, pulse * 1.15);
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(rx1, ry1);
        ctx.lineTo(rx2, ry2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.arc(rx1, ry1, 6, 0, Math.PI * 2);
        ctx.arc(rx2, ry2, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    // Congruent 180-deg Rotated Ghost Triangle demonstrating Rectangle Complement
    if (progress > 0.56) {
      const rotGhostP = easeOutCubic(Math.min(1, (progress - 0.56) / 0.28));
      ctx.save();
      ctx.translate(hypMidX, hypMidY);
      ctx.rotate((rotGhostP * Math.PI));
      ctx.translate(-hypMidX, -hypMidY);

      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.lineTo(cxPt, cyPt);
      ctx.closePath();

      ctx.save();
      ctx.globalAlpha = enter * 0.72 * rotGhostP * 0.08 * rotGhostP;
      ctx.fillStyle = palette.secondaryAccent;
      ctx.fill();
      ctx.restore();

      ctx.globalAlpha = enter * 0.72 * rotGhostP;
      ctx.strokeStyle = palette.secondaryAccent;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 8]);
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    drawSideEdge(ax, ay, bx, by, p1t, sideAPulse, palette.ink, -1, 0);
    drawSideEdge(bx, by, cxPt, cyPt, p2t, sideBPulse, palette.ink, 0, 1);
    drawSideEdge(cxPt, cyPt, ax, ay, p3t, sideCPulse, palette.accent, 0.6, -0.8);
    ctx.restore(); // end triangle scale transform

    // Side labels cleanly separated from edges with voice-synced highlight cards
    const sideARoleLabel = roles.sideARole === "opposite" ? "المقابل" : "المجاور";
    const sideBRoleLabel = roles.sideBRole === "opposite" ? "المقابل" : "المجاور";
    const sideCRoleLabel = "الوتر";

    const parsedA = parseTriangleSideLabel(vd.sideA, "a", sideARoleLabel);
    const parsedB = parseTriangleSideLabel(vd.sideB, "b", sideBRoleLabel);
    const parsedC = parseTriangleSideLabel(vd.sideC, "?", sideCRoleLabel);

    const drawSideLabelBox = (
      cxLbl: number,
      cyLbl: number,
      exprStr: string,
      roleTag: string,
      pulse: number,
      defaultColor: string,
      baseSize: number
    ) => {
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.translate(cxLbl, cyLbl);
      ctx.scale(1 + 0.12 * pulse, 1 + 0.12 * pulse);
      drawRoundedRect(ctx, -98, -46, 196, 92, 18);
      ctx.fillStyle = pulse > 0.18 ? "rgba(245, 158, 11, 0.16)" : palette.cardBg;
      ctx.fill();
      ctx.lineWidth = pulse > 0.18 ? 2.5 : 1.5;
      ctx.strokeStyle = pulse > 0.18 ? glowColor : palette.cardBorder;
      ctx.stroke();

      drawRichMath(ctx, exprStr, {
        cx: 0,
        cy: roleTag ? -13 : 0,
        baseSize,
        maxWidth: 168,
        inkColor: pulse > 0.22 ? glowColor : defaultColor,
        accentColor: glowColor,
        notationMode,
      });
      if (roleTag) {
        ctx.fillStyle = pulse > 0.2 ? glowColor : defaultColor === palette.accent ? palette.accent : palette.muted;
        ctx.font = `800 19px ${fontPair.canvasSans}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        ctx.fillText(roleTag, 0, 24);
      }
      ctx.restore();
    };

    drawSideLabelBox(
      192,
      (ay + by) / 2,
      parsedA.expr,
      parsedA.roleLabel,
      sideAPulse,
      palette.ink,
      46
    );
    drawSideLabelBox(
      (bx + cxPt) / 2,
      by + 74,
      parsedB.expr,
      parsedB.roleLabel,
      sideBPulse,
      palette.ink,
      46
    );
    drawSideLabelBox(
      650,
      hypMidY - 102,
      parsedC.expr,
      parsedC.roleLabel,
      sideCPulse,
      palette.accent,
      48
    );

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY + 242,
      baseSize: 64,
      maxWidth: 900,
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
        stageCenterY + 358,
        palette.accentSoft,
        palette.accent,
        palette.accent,
        32,
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "balance_scale") {
    const vd = slide.visualData || {};
    const hasCancellation = Boolean(slide.crossOutPart && slide.crossOutPart.trim());
    const bal = computeBalancePhysicsFrame(slideElapsedSec, duration, hasCancellation);
    const pivotY = stageCenterY + 55;

    ctx.save();
    ctx.globalAlpha = enter;
    // Fulcrum stand + pedestal base
    ctx.fillStyle = palette.muted;
    ctx.beginPath();
    ctx.moveTo(centerX, pivotY);
    ctx.lineTo(centerX - 55, pivotY + 120);
    ctx.lineTo(centerX + 55, pivotY + 120);
    ctx.closePath();
    ctx.fill();
    drawRoundedRect(ctx, centerX - 90, pivotY + 116, 180, 16, 8);
    ctx.fillStyle = palette.ink;
    ctx.fill();

    // Beam
    ctx.save();
    ctx.translate(centerX, pivotY);
    ctx.rotate(bal.tiltRad);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 12;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-320, 0);
    ctx.lineTo(320, 0);
    ctx.stroke();

    // Beam end caps
    [-320, 320].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, 0, 9, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();
    });

    // Left & Right pans with drop-bounce & squash physics
    [-290, 290].forEach((px, i) => {
      const dropY = i === 0 ? bal.leftDropY : bal.rightDropY;
      const scaleY = i === 0 ? bal.leftScaleY : bal.rightScaleY;

      ctx.strokeStyle = i === 0 ? palette.ink : palette.accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, -22 + dropY * 0.45);
      ctx.stroke();

      ctx.save();
      ctx.translate(px, -20 + dropY);
      ctx.scale(1, scaleY);
      ctx.translate(-px, 20);

      if (bal.settledGlowAlpha > 0.05) {
        ctx.shadowColor = i === 0 ? `rgba(16,185,129,${0.25 * bal.settledGlowAlpha})` : palette.accentSoft;
        ctx.shadowBlur = 24;
      }
      ctx.fillStyle = palette.cardBg;
      ctx.strokeStyle = i === 0 ? palette.ink : palette.accent;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, px - 145, -135, 290, 115, 24);
      ctx.fill();
      ctx.shadowBlur = 0;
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
      ctx.restore();

      // Dual-sided simultaneous cancellation lift-off ghost badge
      if (hasCancellation && bal.cancelFadeAlpha > 0.02 && slide.crossOutPart) {
        const gy = -169 - bal.cancelLiftP * 75;
        const gScale = 1 - bal.cancelLiftP * 0.18;
        ctx.save();
        ctx.globalAlpha = enter * bal.cancelFadeAlpha;
        ctx.translate(px, gy);
        ctx.scale(gScale, gScale);
        drawRoundedRect(ctx, -75, -26, 150, 52, 26);
        ctx.fillStyle = "#EF4444";
        ctx.fill();

        drawRichMath(ctx, slide.crossOutPart, {
          cx: 0,
          cy: 0,
          baseSize: 28,
          maxWidth: 125,
          inkColor: "#FFFFFF",
          accentColor: "#FFFFFF",
          notationMode,
        });

        if (bal.cancelSlashP > 0.02) {
          ctx.save();
          ctx.rotate(-0.24);
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = 5;
          ctx.lineCap = "round";
          const halfSpan = 56 * bal.cancelSlashP;
          ctx.beginPath();
          ctx.moveTo(-halfSpan, 0);
          ctx.lineTo(halfSpan, 0);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
    });

    // Center '=' equality pivot badge
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = palette.bg;
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 28px "IBM Plex Mono", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("=", 0, 1);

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
        slide.badgeText,
        centerX,
        stageCenterY + 295,
        palette.badgeBg,
        palette.badgeText,
        undefined,
        38,
        enter,
        notationMode,
        palette.accent
      );
    }
  } else if (slide.layout === "find_mistake") {
    const mistakeIdx = slide.visualData?.mistakeLineIndex ?? 1;
    const revealAt = Math.min(duration * 0.52, 1.75);
    const revealed = slideElapsedSec >= revealAt;
    const sinceReveal = Math.max(0, slideElapsedSec - revealAt);
    const slashAnimP = revealed ? easeOutCubic(Math.min(1, sinceReveal / 0.36)) : 0;
    const mistakeBurst = revealed
      ? computeAnswerBurstFrame(centerX, stageCenterY - 125 + mistakeIdx * 160, sinceReveal / 0.95, 0.85, slideIndex)
      : null;

    drawRichMath(ctx, slide.mainExpression, {
      cx: centerX,
      cy: stageCenterY - 320,
      baseSize: 78,
      inkColor: palette.ink,
      accentColor: palette.accent,
      alpha: enter,
      notationMode,
    });

    if (mistakeBurst && mistakeBurst.active) {
      drawAnswerBurstAt(
        ctx,
        mistakeBurst,
        centerX,
        stageCenterY - 125 + mistakeIdx * 160,
        palette.accent,
        palette.secondaryAccent,
        enter
      );
    }

    const steps = slide.steps && slide.steps.length > 0 ? slide.steps : [];
    const startY = stageCenterY - 125;
    const rowGap = 160;

    steps.forEach((st, idx) => {
      const isMistake = idx === mistakeIdx;
      const shakeX =
        revealed && isMistake && sinceReveal < 0.75
          ? Math.sin(sinceReveal * 34) * 10 * Math.exp(-sinceReveal * 4.5)
          : 0;
      const ry = startY + idx * rowGap;
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.translate(shakeX, 0);
      drawRoundedRect(ctx, 88, ry - 66, CANVAS_WIDTH - 176, 132, 26);
      ctx.fillStyle = revealed && isMistake ? palette.accentSoft : palette.cardBg;
      ctx.fill();
      ctx.lineWidth = revealed && isMistake ? 4 : 2;
      ctx.strokeStyle = revealed && isMistake ? palette.accent : palette.cardBorder;
      ctx.stroke();

      // Step number circle badge
      ctx.beginPath();
      ctx.arc(138, ry, 24, 0, Math.PI * 2);
      ctx.fillStyle = revealed && isMistake ? palette.accent : palette.badgeBg;
      ctx.fill();
      ctx.fillStyle = revealed && isMistake ? "#FFFFFF" : palette.badgeText;
      ctx.font = `800 24px "IBM Plex Mono", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(localizeMathString(String(idx + 1), notationMode), 138, ry + 1);

      drawRichMath(ctx, st.expr, {
        cx: 385,
        cy: ry,
        baseSize: 40,
        maxWidth: 420,
        inkColor: revealed && isMistake ? palette.accent : palette.ink,
        accentColor: palette.accent,
        crossOutPart: revealed && isMistake ? st.expr : undefined,
        crossProgress: revealed && isMistake ? slashAnimP : 0,
        notationMode,
      });

      if (revealed && isMistake && slashAnimP > 0.04) {
        const mBox = measureRichMathBox(ctx, st.expr, {
          baseSize: 40,
          maxWidth: 420,
          notationMode,
        });
        const slX = 385 - Math.min(180, mBox.width * 0.48);
        const slW = Math.min(360, mBox.width * 0.96);
        const ex = slX + slW * slashAnimP;
        const ey = ry + 20 - 40 * slashAnimP;
        ctx.save();
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(slX, ry + 20);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        if (slashAnimP < 0.96) {
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.arc(ex, ey, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      const statusText = revealed
        ? isMistake
          ? "✗ هنا الخطأ!"
          : `✓ ${st.note}`
        : st.note;
      ctx.font = `700 28px ${fontPair.canvasSans}`;
      ctx.fillStyle = revealed
        ? isMistake
          ? palette.accent
          : "#16A34A"
        : palette.muted;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.direction = "rtl";
      ctx.fillText(statusText, CANVAS_WIDTH - 118, ry);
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
        1,
        notationMode,
        "#FFFFFF"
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
        enter,
        notationMode,
        palette.accent
      );
    }
  } else if (slide.layout === "split_compare") {
    const vd = slide.visualData || {};
    const tradLines = vd.traditionalLines || ["الخطوة 1...", "الخطوة 2...", "الخطوة 3..."];
    const shortcut = vd.shortcutLine || slide.mainExpression;
    const smartEnter = easeOutBack(Math.max(0, Math.min(1, (slideElapsedSec - 0.4) / 0.5)));
    const divWipe = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.22) / 0.42)));

    // Top Panel: Traditional Method
    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, 88, stageCenterY - 350, CANVAS_WIDTH - 176, 300, 28);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    drawPill(
      ctx,
      "✗ طريقة مطوّلة",
      214,
      stageCenterY - 302,
      palette.bgSecondary,
      palette.muted,
      undefined,
      20,
      enter,
      notationMode,
      palette.accent,
      fontPair.canvasSans
    );

    ctx.font = `700 30px ${fontPair.canvasDisplay}`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "right";
    ctx.direction = "rtl";
    ctx.fillText(vd.traditionalLabel || "الطريقة التقليدية", CANVAS_WIDTH - 128, stageCenterY - 300);

    tradLines.slice(0, 4).forEach((ln, idx) => {
      drawRichMath(ctx, ln, {
        cx: centerX,
        cy: stageCenterY - 220 + idx * 52,
        baseSize: 38,
        maxWidth: 780,
        inkColor: palette.muted,
        accentColor: palette.accent,
        notationMode,
      });
    });
    ctx.restore();

    // Animated VS Divider Wipe & Emblem
    ctx.save();
    ctx.globalAlpha = enter * 0.78 * divWipe;
    const divW = 904 * divWipe;
    const divGrad = ctx.createLinearGradient(centerX - divW / 2, stageCenterY - 20, centerX + divW / 2, stageCenterY - 20);
    divGrad.addColorStop(0, "rgba(0,0,0,0)");
    divGrad.addColorStop(0.5, palette.accent);
    divGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = divGrad;
    ctx.fillRect(centerX - divW / 2, stageCenterY - 22, divW, 4);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate(centerX, stageCenterY - 20);
    ctx.scale(0.6 + 0.4 * smartEnter, 0.6 + 0.4 * smartEnter);
    ctx.rotate((((1 - Math.min(1, smartEnter)) * -18) * Math.PI) / 180);
    ctx.shadowColor = "rgba(230, 57, 40, 0.34)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    drawRoundedRect(ctx, -42, -26, 84, 52, 26);
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 4;
    ctx.strokeStyle = palette.bg;
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 26px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText("VS", 0, 2);
    ctx.restore();

    // Bottom Panel: Smart Shortcut
    ctx.save();
    ctx.globalAlpha = smartEnter;
    const sScale = 0.92 + 0.08 * smartEnter;
    ctx.translate(centerX, stageCenterY + 144);
    ctx.scale(sScale, sScale);
    ctx.translate(-centerX, -(stageCenterY + 144));
    drawRoundedRect(ctx, 88, stageCenterY + 14, CANVAS_WIDTH - 176, 260, 28);
    ctx.fillStyle = palette.accentSoft;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = palette.accent;
    ctx.stroke();

    drawPill(
      ctx,
      "⚡ أسرع 5× بالذهن",
      228,
      stageCenterY + 66,
      palette.accent,
      "#FFFFFF",
      undefined,
      20,
      smartEnter,
      notationMode,
      "#FFFFFF",
      fontPair.canvasSans
    );

    ctx.font = `800 34px ${fontPair.canvasDisplay}`;
    ctx.fillStyle = palette.accent;
    ctx.textAlign = "right";
    ctx.direction = "rtl";
    ctx.fillText(vd.shortcutLabel || "الطريقة الذهنية السريعة", CANVAS_WIDTH - 128, stageCenterY + 68);

    drawRichMath(ctx, shortcut, {
      cx: centerX,
      cy: stageCenterY + 172,
      baseSize: 54,
      maxWidth: 800,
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
        smartEnter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "challenge_outro") {
    const countdownSec = Math.max(
      2,
      Math.min(6, Math.round(slide.visualData?.challengeCountdownSec || 3))
    );
    const flipStartSec = Math.max(1.2, countdownSec - 0.1);
    const revealDoneSec = countdownSec + 0.05;
    const rollupStartSec = countdownSec + 0.16;
    const rem = Math.max(0, countdownSec - slideElapsedSec);
    const arcFrac = Math.min(1, slideElapsedSec / countdownSec);
    const rawOptions = (slide.visualData?.challengeOptions || [])
      .map((o) => (o || "").trim())
      .filter(Boolean)
      .slice(0, 4);
    const hasOptions = rawOptions.length >= 2;
    const ringY = hasOptions ? stageCenterY - 378 : stageCenterY - 355;
    const useOrbital = !hasOptions && isOrbitalRingCompatible(slide);
    const geom = computeOrbitalRingGeometry(slide.mainExpression, stageCenterY, {
      baseCyOffset: -65,
      minInnerR: 205,
      maxInnerR: 245,
      baseFontPx: 102,
    });

    const challengeAnswer = slide.visualData?.challengeAnswer?.trim() || "";
    const flip3D = challengeAnswer ? computeCardFlip3D(slideElapsedSec, flipStartSec, 0.56) : null;
    const showAnswer = Boolean(
      challengeAnswer && (flip3D ? flip3D.showingBack : slideElapsedSec >= revealDoneSec)
    );
    const rolledChallengeAns = challengeAnswer
      ? (computeRollupDisplayExpression(challengeAnswer, slideElapsedSec, rollupStartSec, 0.55) ??
          challengeAnswer)
      : "";
    const answerPop = showAnswer
      ? easeOutBack(Math.min(1, Math.max(0, slideElapsedSec - revealDoneSec) / 0.45))
      : 1;
    const correctOptionIdx = hasOptions ? matchChallengeOptionIndex(rawOptions, challengeAnswer) : -1;
    const optionLetters = notationMode === "arabic" ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];
    const secondTickBeat = rem > 0.1 ? Math.pow(rem - Math.floor(rem), 2) : 0;

    const cardW = 434;
    const cardH = 102;
    const gapX = 32;
    const gapY = 20;
    const optGridTop = slide.secondaryExpression ? stageCenterY + 6 : stageCenterY - 52;
    const optRows = rawOptions.length <= 2 ? 1 : 2;
    const pillCenterY = hasOptions
      ? optGridTop + optRows * cardH + (optRows - 1) * gapY + 72
      : useOrbital
        ? Math.max(stageCenterY + 342, geom.cy + geom.outerR + 172)
        : stageCenterY + 292;

    const outBurst = showAnswer
      ? computeAnswerBurstFrame(
          centerX,
          pillCenterY,
          Math.min(1, Math.max(0, slideElapsedSec - revealDoneSec) / 1.05),
          isBurstEnhancedMotion(motionStyle) ? 1.25 : 0.95,
          slideIndex + 3
        )
      : null;

    if (outBurst && outBurst.active) {
      drawAnswerBurstAt(ctx, outBurst, centerX, pillCenterY, palette.accent, palette.secondaryAccent, enter);
    }

    ctx.save();
    if (secondTickBeat > 0.02) {
      ctx.globalAlpha = enter * 0.42 * secondTickBeat;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(centerX, ringY, 52 + 12 * secondTickBeat, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = enter * 0.85;
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(centerX, ringY, 52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = palette.accent;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(
      centerX,
      ringY,
      52,
      -Math.PI / 2,
      -Math.PI / 2 + (1 - arcFrac) * Math.PI * 2
    );
    ctx.stroke();

    ctx.fillStyle = palette.ink;
    ctx.font = `800 42px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(rem > 0.1 ? String(Math.ceil(rem)) : "!", centerX, ringY + 2);
    ctx.restore();

    if (useOrbital) {
      drawRadialTicks(
        ctx,
        geom.cx,
        geom.cy,
        geom.innerR,
        geom.outerR,
        28,
        slideElapsedSec * 0.4,
        palette.accent,
        0.55 * enter
      );
    } else {
      const boxTop = hasOptions ? stageCenterY - 295 : stageCenterY - 235;
      const boxH = hasOptions ? 205 : 295;
      const boxBot = boxTop + boxH;
      ctx.save();
      ctx.globalAlpha = 0.78 * enter;
      drawRoundedRect(ctx, 90, boxTop, 900, boxH, 34);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(90, boxTop + 50);
      ctx.lineTo(90, boxTop);
      ctx.lineTo(145, boxTop);
      ctx.moveTo(935, boxBot);
      ctx.lineTo(990, boxBot);
      ctx.lineTo(990, boxBot - 50);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(
      useOrbital ? geom.cx : centerX,
      useOrbital ? geom.cy : hasOptions ? stageCenterY - 192.5 : stageCenterY - 85
    );
    ctx.scale(0.9 + 0.1 * pop, 0.9 + 0.1 * pop);
    drawRichMath(ctx, slide.mainExpression, {
      cx: 0,
      cy: 0,
      baseSize: useOrbital ? geom.exprFontPx : hasOptions ? 82 : 102,
      maxWidth: useOrbital ? geom.exprMaxWidthPx : 820,
      maxHeight: hasOptions ? 160 : undefined,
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
        cy: useOrbital
          ? geom.cy + geom.outerR + 78
          : hasOptions
            ? stageCenterY - 36
            : stageCenterY + 145,
        baseSize: hasOptions ? 36 : 42,
        maxWidth: 860,
        inkColor: palette.muted,
        accentColor: palette.accent,
        alpha: enter,
        notationMode,
      });
    }

    if (hasOptions) {
      rawOptions.forEach((optExpr, idx) => {
        const row = Math.floor(idx / 2);
        const col = idx % 2;
        const isCenteredThird = rawOptions.length === 3 && idx === 2;
        const cardX = isCenteredThird
          ? centerX - cardW / 2
          : notationMode === "arabic"
            ? col === 0
              ? centerX + gapX / 2
              : centerX - gapX / 2 - cardW
            : col === 0
              ? centerX - gapX / 2 - cardW
              : centerX + gapX / 2;
        const cardY = optGridTop + row * (cardH + gapY);
        const optEnter = easeOutCubic(
          Math.max(0, Math.min(1, (slideElapsedSec - (0.18 + idx * 0.08)) / 0.34))
        );
        const isCorrect = showAnswer && correctOptionIdx === idx;
        const isDimmed = showAnswer && correctOptionIdx >= 0 && !isCorrect;
        const cardScale = isCorrect ? 0.96 + 0.08 * answerPop : 0.94 + 0.06 * optEnter;

        ctx.save();
        ctx.globalAlpha = enter * optEnter * (isDimmed ? 0.45 : 1);
        ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
        ctx.scale(cardScale, cardScale);

        if (isCorrect) {
          ctx.shadowColor = "rgba(220, 38, 38, 0.28)";
          ctx.shadowBlur = 24;
          ctx.shadowOffsetY = 8;
        }
        drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 24);
        ctx.fillStyle = isCorrect ? palette.accent : palette.cardBg;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.lineWidth = isCorrect ? 3.5 : 2;
        ctx.strokeStyle = isCorrect ? palette.accent : palette.cardBorder;
        ctx.stroke();

        // Option Letter / Checkmark Badge
        const badgeSize = 46;
        const badgeCenterX =
          notationMode === "arabic"
            ? cardW / 2 - 20 - badgeSize / 2
            : -cardW / 2 + 20 + badgeSize / 2;
        drawRoundedRect(
          ctx,
          badgeCenterX - badgeSize / 2,
          -badgeSize / 2,
          badgeSize,
          badgeSize,
          14
        );
        ctx.fillStyle = isCorrect ? "rgba(255,255,255,0.22)" : palette.accentSoft;
        ctx.fill();

        ctx.fillStyle = isCorrect ? "#FFFFFF" : palette.accent;
        ctx.font = `800 24px ${fontPair.canvasSans}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        ctx.fillText(isCorrect ? "✓" : optionLetters[idx], badgeCenterX, 1);

        const mathCenterX = notationMode === "arabic" ? -32 : 32;
        drawRichMath(ctx, optExpr, {
          cx: mathCenterX,
          cy: 0,
          baseSize: 38,
          maxWidth: 310,
          maxHeight: 80,
          inkColor: isCorrect ? "#FFFFFF" : palette.ink,
          accentColor: isCorrect ? "#FFFFFF" : palette.accent,
          alpha: enter * optEnter * (isDimmed ? 0.45 : 1),
          notationMode,
        });
        ctx.restore();
      });
    }

    const pillY = pillCenterY;

    ctx.save();
    ctx.translate(centerX, pillY);
    const sc = showAnswer ? 0.86 + 0.14 * answerPop : 1;
    if (flip3D) {
      ctx.scale(flip3D.scaleX * sc, sc);
      ctx.transform(1, Math.tan((flip3D.skewYDeg * Math.PI) / 180), 0, 1, 0, 0);
      if (flip3D.highlightRim > 0.15) {
        ctx.shadowColor = palette.accent;
        ctx.shadowBlur = 18 * flip3D.highlightRim;
      }
    } else if (showAnswer) {
      const altSc = 0.82 + 0.18 * answerPop;
      ctx.scale(altSc, altSc);
    }
    drawPill(
      ctx,
      showAnswer
        ? `الإجابة: ${rolledChallengeAns}`
        : slide.badgeText || (hasOptions ? "اختر الإجابة الصحيحة" : "اكتب الإجابة بالتعليقات"),
      0,
      0,
      showAnswer ? palette.accent : palette.badgeBg,
      showAnswer ? "#FFFFFF" : palette.badgeText,
      undefined,
      36,
      enter,
      notationMode,
      showAnswer ? "#FFFFFF" : palette.accent,
      fontPair.canvasSans
    );
    ctx.restore();
  } else if (slide.layout === "animated_diagram") {
    const board = { x: 140, y: stageCenterY - 360, w: 800, h: 560 };
    const frame = computeAnimatedDiagramFrame(slide.visualData?.animatedDiagram, progress, board, {
      riemannEnabled: isCalculusRiemannMotion(motionStyle),
    });
    const resolveDiagramColor = (role: DiagramColorRole) => {
      if (role === "secondary") return palette.secondaryAccent;
      if (role === "muted") return palette.muted;
      if (role === "ink") return palette.ink;
      return palette.accent;
    };

    const boardCx = board.x + board.w / 2;
    const boardCy = board.y + board.h / 2;
    const diagBreath =
      1 +
      0.015 * Math.sin(slideElapsedSec * 2.2) +
      0.02 * Math.max(cueState.activeCue ? cueState.activeCue.strength : 0, liveVoicePulse * 0.45);

    // Board Card Background
    ctx.save();
    ctx.globalAlpha = enter;
    if (cueState.activeCue) {
      ctx.shadowColor = "rgba(245, 158, 11, 0.25)";
      ctx.shadowBlur = 28 * cueState.activeCue.strength;
    }
    drawRoundedRect(ctx, board.x, board.y, board.w, board.h, 28);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = cueState.activeCue ? 3.5 : 2.5;
    ctx.strokeStyle = cueState.activeCue ? palette.accent : palette.cardBorder;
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

    // Living breathing group for curves & shapes
    ctx.save();
    ctx.translate(boardCx, boardCy);
    ctx.scale(diagBreath, diagBreath);
    ctx.translate(-boardCx, -boardCy);

    // Function Curves, Integral Shading, Tangents & Tracer Dots
    frame.curves.forEach((curve, cIdx) => {
      const col = resolveDiagramColor(curve.color);
      const curvePulse = Math.max(
        matchLabelCue(curve.label, cueState),
        curve.tangent ? cueState.cues.tangent : 0,
        curve.areaPolygon ? cueState.cues.area : 0
      );
      const activeCol = curvePulse > 0.25 ? glowColor : col;
      const areaPulse = cueState.cues.area;
      const tangentPulse = cueState.cues.tangent;

      ctx.save();

      if (curve.riemannBars && curve.riemannBars.length > 0) {
        const barCol = areaPulse > 0.2 ? glowColor : col;
        for (const bar of curve.riemannBars) {
          ctx.save();
          drawRoundedRect(ctx, bar.x, bar.y, bar.w, bar.h, 2);
          ctx.globalAlpha = enter * bar.alpha;
          ctx.fillStyle = barCol;
          ctx.fill();
          ctx.globalAlpha = enter * Math.min(0.9, bar.alpha + 0.35);
          ctx.strokeStyle = barCol;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
        if (curve.riemannCount && curve.riemannCount > 0) {
          ctx.save();
          drawRoundedRect(ctx, board.x + board.w - 134, board.y + 18 + cIdx * 42, 116, 34, 12);
          ctx.fillStyle = palette.cardBg;
          ctx.globalAlpha = enter * 0.92;
          ctx.fill();
          ctx.globalAlpha = enter;
          ctx.lineWidth = 2;
          ctx.strokeStyle = col;
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.font = `800 19px "IBM Plex Mono", monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`n = ${curve.riemannCount}`, board.x + board.w - 76, board.y + 35 + cIdx * 42);
          ctx.restore();
        }
      }

      if (curve.areaPolygon && curve.areaPolygon.length >= 4) {
        ctx.save();
        ctx.globalAlpha = enter * (curve.riemannBars && curve.riemannBars.length > 0 ? 0.1 + 0.14 * areaPulse : 0.22 + 0.22 * areaPulse);
        ctx.fillStyle = areaPulse > 0.2 ? glowColor : col;
        ctx.beginPath();
        ctx.moveTo(curve.areaPolygon[0].x, curve.areaPolygon[0].y);
        for (let i = 1; i < curve.areaPolygon.length; i++) {
          ctx.lineTo(curve.areaPolygon[i].x, curve.areaPolygon[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const seg of curve.segments) {
        if (seg.length < 2) continue;
        if (curvePulse > 0.06) {
          ctx.save();
          ctx.globalAlpha = enter * 0.34 * curvePulse;
          ctx.strokeStyle = glowColor;
          ctx.lineWidth = 14 + 12 * curvePulse;
          ctx.beginPath();
          ctx.moveTo(seg[0].x, seg[0].y);
          for (let i = 1; i < seg.length; i++) {
            ctx.lineTo(seg[i].x, seg[i].y);
          }
          ctx.stroke();
          ctx.restore();
        }
        ctx.globalAlpha = enter;
        ctx.strokeStyle = activeCol;
        ctx.lineWidth = 5.5 + 4 * curvePulse;
        ctx.beginPath();
        ctx.moveTo(seg[0].x, seg[0].y);
        for (let i = 1; i < seg.length; i++) {
          ctx.lineTo(seg[i].x, seg[i].y);
        }
        ctx.stroke();
      }

      if (curve.tangent) {
        ctx.save();
        if (tangentPulse > 0.08) {
          ctx.save();
          ctx.globalAlpha = enter * 0.35 * tangentPulse;
          ctx.strokeStyle = glowColor;
          ctx.lineWidth = 12 * tangentPulse;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(curve.tangent.x1, curve.tangent.y1);
          ctx.lineTo(curve.tangent.x2, curve.tangent.y2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.globalAlpha = enter;
        ctx.strokeStyle = tangentPulse > 0.2 ? glowColor : palette.ink;
        ctx.lineWidth = 3.5 + 3.5 * tangentPulse;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(curve.tangent.x1, curve.tangent.y1);
        ctx.lineTo(curve.tangent.x2, curve.tangent.y2);
        ctx.stroke();
        ctx.setLineDash([]);

        drawRoundedRect(ctx, board.x + 18, board.y + 18 + cIdx * 42, 144, 34, 12);
        ctx.fillStyle = tangentPulse > 0.2 ? glowColor : palette.ink;
        ctx.globalAlpha = enter * 0.92;
        ctx.fill();
        ctx.globalAlpha = enter;
        ctx.fillStyle = palette.bg;
        ctx.font = `700 20px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`m = ${curve.tangent.slope}`, board.x + 90, board.y + 35 + cIdx * 42);
        ctx.restore();
      }

      if (curve.label && curve.labelPos) {
        ctx.save();
        ctx.font = `700 21px "IBM Plex Mono", monospace`;
        const lblW = Math.max(112, Math.min(260, ctx.measureText(curve.label).width + 30));
        const lx = Math.max(board.x + lblW / 2 + 10, Math.min(board.x + board.w - lblW / 2 - 10, curve.labelPos.x));
        const ly = Math.max(board.y + 28, Math.min(board.y + board.h - 28, curve.labelPos.y));
        ctx.translate(lx, ly);
        ctx.scale(1 + 0.14 * curvePulse, 1 + 0.14 * curvePulse);
        ctx.translate(-lx, -ly);
        drawRoundedRect(ctx, lx - lblW / 2, ly - 18, lblW, 34, 10);
        ctx.fillStyle = curvePulse > 0.25 ? activeCol : palette.cardBg;
        ctx.globalAlpha = enter * 0.94;
        ctx.fill();
        ctx.globalAlpha = enter;
        ctx.lineWidth = 2 + 1.5 * curvePulse;
        ctx.strokeStyle = activeCol;
        ctx.stroke();
        ctx.fillStyle = curvePulse > 0.25 ? "#FFFFFF" : activeCol;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(curve.label, lx, ly);
        ctx.restore();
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
        ctx.globalAlpha = enter * (0.22 + 0.15 * liveVoicePulse);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 16 + 6 * liveVoicePulse, 0, Math.PI * 2);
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
    });

    // Geometric Elements with Voice-Synced Highlight, Glow & Elongation
    for (const sh of frame.shapes) {
      if (sh.alpha <= 0.01) continue;
      const col = resolveDiagramColor(sh.color);
      const shapePulse = Math.max(
        matchLabelCue(sh.label, cueState),
        sh.kind === "circle" ? cueState.cues.circle * 0.85 : 0,
        sh.kind === "arc" ? cueState.cues.angle * 0.85 : 0,
        sh.kind === "arrow" ? cueState.cues.vector * 0.8 : 0
      );
      const activeCol = shapePulse > 0.25 ? glowColor : col;

      ctx.save();
      ctx.globalAlpha = enter * sh.alpha;
      ctx.strokeStyle = activeCol;
      ctx.fillStyle = activeCol;
      ctx.lineWidth = 4.5 + 3.5 * shapePulse;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (sh.dashed) ctx.setLineDash([10, 8]);

      let labelPos: { x: number; y: number } | null = null;

      if (sh.kind === "line" || sh.kind === "arrow") {
        const rawEx = sh.px + (sh.px2 - sh.px) * sh.drawFraction;
        const rawEy = sh.py + (sh.py2 - sh.py) * sh.drawFraction;
        const angle = Math.atan2(sh.py2 - sh.py, sh.px2 - sh.px);
        const ext = 16 * shapePulse * sh.drawFraction;
        const sxExt = sh.px - Math.cos(angle) * ext * 0.45;
        const syExt = sh.py - Math.sin(angle) * ext * 0.45;
        const ex = rawEx + Math.cos(angle) * ext;
        const ey = rawEy + Math.sin(angle) * ext;
        const midX = (sxExt + ex) / 2;
        const midY = (syExt + ey) / 2;
        const isMostlyVertical = Math.abs(ex - sxExt) < Math.abs(ey - syExt) * 0.45;
        labelPos = isMostlyVertical
          ? { x: midX >= board.x + board.w / 2 ? midX + 38 : midX - 38, y: midY }
          : { x: midX, y: midY > board.y + board.h * 0.62 ? midY + 26 : midY - 24 };

        if (shapePulse > 0.05) {
          ctx.save();
          ctx.setLineDash([]);
          ctx.globalAlpha = enter * sh.alpha * 0.38 * shapePulse;
          ctx.strokeStyle = glowColor;
          ctx.lineWidth = 14 + 14 * shapePulse;
          ctx.beginPath();
          ctx.moveTo(sxExt, syExt);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.restore();
        }

        ctx.lineWidth = 5 + 5.5 * shapePulse;
        ctx.beginPath();
        ctx.moveTo(sxExt, syExt);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        if (sh.kind === "arrow" && sh.drawFraction > 0.12) {
          const headLen = 18 + 6 * shapePulse;
          ctx.setLineDash([]);
          ctx.lineWidth = 5 + 4 * shapePulse;
          ctx.beginPath();
          ctx.moveTo(ex - headLen * Math.cos(angle - Math.PI / 6), ey - headLen * Math.sin(angle - Math.PI / 6));
          ctx.lineTo(ex, ey);
          ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 6), ey - headLen * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        }
      } else if (sh.kind === "circle") {
        const rxCur = sh.rx + 8 * shapePulse;
        const ryCur = sh.ry + 8 * shapePulse;
        labelPos = { x: sh.px, y: sh.py - ryCur - 16 };
        const endArc = sh.drawFraction >= 0.999 ? Math.PI * 2 : -Math.PI / 2 + Math.PI * 2 * sh.drawFraction;
        const startArc = sh.drawFraction >= 0.999 ? 0 : -Math.PI / 2;
        if (shapePulse > 0.05) {
          ctx.save();
          ctx.setLineDash([]);
          ctx.globalAlpha = enter * sh.alpha * 0.35 * shapePulse;
          ctx.strokeStyle = glowColor;
          ctx.lineWidth = 14 * shapePulse;
          ctx.beginPath();
          ctx.ellipse(sh.px, sh.py, rxCur, ryCur, 0, startArc, endArc);
          ctx.stroke();
          ctx.restore();
        }
        if (sh.fill || shapePulse > 0.25) {
          ctx.save();
          ctx.globalAlpha = enter * sh.alpha * ((sh.fill ? sh.fillOpacity : 0.08) * sh.drawFraction + 0.12 * shapePulse);
          ctx.beginPath();
          ctx.ellipse(sh.px, sh.py, rxCur, ryCur, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.lineWidth = 4.5 + 4 * shapePulse;
        ctx.beginPath();
        ctx.ellipse(sh.px, sh.py, rxCur, ryCur, 0, startArc, endArc);
        ctx.stroke();
      } else if (sh.kind === "arc") {
        const rxCur = sh.rx + 10 * shapePulse;
        const ryCur = sh.ry + 10 * shapePulse;
        const anticlockwise = sh.endAngleRad < sh.startAngleRad;
        const midAngle = (sh.startAngleRad + sh.endAngleRad) / 2;
        labelPos = {
          x: sh.px + (rxCur + 28) * Math.cos(midAngle),
          y: sh.py + (ryCur + 28) * Math.sin(midAngle),
        };
        if (shapePulse > 0.05) {
          ctx.save();
          ctx.setLineDash([]);
          ctx.globalAlpha = enter * sh.alpha * 0.38 * shapePulse;
          ctx.strokeStyle = glowColor;
          ctx.lineWidth = 14 * shapePulse;
          ctx.beginPath();
          ctx.ellipse(sh.px, sh.py, rxCur, ryCur, 0, sh.startAngleRad, sh.endAngleRad, anticlockwise);
          ctx.stroke();
          ctx.restore();
        }
        if (sh.fill) {
          ctx.save();
          ctx.globalAlpha = enter * sh.alpha * (sh.fillOpacity + 0.24 * shapePulse);
          ctx.beginPath();
          ctx.moveTo(sh.px, sh.py);
          ctx.ellipse(sh.px, sh.py, rxCur, ryCur, 0, sh.startAngleRad, sh.endAngleRad, anticlockwise);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.lineWidth = 4.5 + 4 * shapePulse;
        ctx.beginPath();
        ctx.ellipse(sh.px, sh.py, rxCur, ryCur, 0, sh.startAngleRad, sh.endAngleRad, anticlockwise);
        ctx.stroke();
      } else if (sh.kind === "rect") {
        labelPos = { x: sh.px, y: sh.py };
        ctx.save();
        ctx.translate(sh.px, sh.py);
        ctx.rotate(sh.rotationRad);
        drawRoundedRect(ctx, -sh.widthPx / 2, -sh.heightPx / 2, sh.widthPx, sh.heightPx, 10);
        if (sh.fill) {
          ctx.save();
          ctx.globalAlpha = enter * sh.alpha * (sh.fillOpacity + 0.14 * shapePulse);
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
          ctx.globalAlpha = enter * sh.alpha * (sh.fillOpacity + 0.12 * liveVoicePulse) * sh.drawFraction;
          ctx.fill();
          ctx.restore();
        }
        ctx.stroke();
      } else if (sh.kind === "right_angle") {
        const sz = Math.max(18, Math.min(48, Math.abs(sh.widthPx) || 26));
        labelPos = { x: sh.px + sz * 0.75, y: sh.py - sz * 0.75 };
        ctx.save();
        ctx.translate(sh.px, sh.py);
        ctx.rotate(sh.rotationRad);
        if (sh.fill) {
          ctx.save();
          ctx.globalAlpha = enter * sh.alpha * (sh.fillOpacity ?? 0.2);
          ctx.fillRect(0, -sz, sz, sz);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz, -sz);
        ctx.lineTo(sz, 0);
        ctx.stroke();
        ctx.restore();
      } else if (sh.kind === "point") {
        labelPos = { x: sh.px + 22, y: sh.py - 18 };
        ctx.save();
        ctx.globalAlpha = enter * sh.alpha * (0.22 + 0.25 * shapePulse);
        ctx.beginPath();
        ctx.arc(sh.px, sh.py, 16 + 8 * shapePulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (sh.openDot) {
          ctx.beginPath();
          ctx.arc(sh.px, sh.py, 9 + 2 * shapePulse, 0, Math.PI * 2);
          ctx.fillStyle = palette.bg;
          ctx.fill();
          ctx.lineWidth = 4.5 + 2 * shapePulse;
          ctx.strokeStyle = activeCol;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(sh.px, sh.py, 8 + 2 * shapePulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(sh.px, sh.py, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (sh.label && labelPos) {
        ctx.setLineDash([]);
        ctx.font = `700 22px ${fontPair.canvasSans}`;
        const lblW = Math.max(48, Math.min(200, ctx.measureText(sh.label).width + 26));
        const lx = Math.max(board.x + lblW / 2 + 8, Math.min(board.x + board.w - lblW / 2 - 8, labelPos.x));
        const ly = Math.max(board.y + 24, Math.min(board.y + board.h - 24, labelPos.y));
        const isLit = shapePulse > 0.22;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.scale(1 + 0.18 * shapePulse, 1 + 0.18 * shapePulse);
        ctx.translate(-lx, -ly);
        drawRoundedRect(ctx, lx - lblW / 2, ly - 17, lblW, 34, 10);
        ctx.fillStyle = isLit ? glowColor : palette.cardBg;
        ctx.globalAlpha = enter * sh.alpha * (isLit ? 0.96 : 0.9);
        ctx.fill();
        ctx.globalAlpha = enter * sh.alpha;
        ctx.lineWidth = isLit ? 2.5 : 1.5;
        ctx.strokeStyle = isLit ? glowColor : col;
        ctx.stroke();
        ctx.fillStyle = isLit ? "#FFFFFF" : col;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = /[\u0600-\u06FF]/.test(sh.label) ? "rtl" : "ltr";
        ctx.fillText(sh.label, lx, ly);
        ctx.restore();
      }

      ctx.restore();
    }

    ctx.restore(); // end breathing diagram group

    // Live Animated Parameter Sliders HUD (Desmos-style)
    if (frame.parameters && frame.parameters.length > 0) {
      const visibleParams = frame.parameters.slice(0, 3);
      const startY = board.y + board.h - 14 - visibleParams.length * 46;
      visibleParams.forEach((pm, pIdx) => {
        const px = board.x + 18;
        const py = startY + pIdx * 46;
        const pw = 268;
        const ph = 40;
        const pct = Math.max(0, Math.min(1, pm.progress));
        ctx.save();
        ctx.globalAlpha = enter * 0.94;
        drawRoundedRect(ctx, px, py, pw, ph, 14);
        ctx.fillStyle = palette.cardBg;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = palette.cardBorder;
        ctx.stroke();

        ctx.font = `700 18px "IBM Plex Mono", monospace`;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillStyle = palette.accent;
        ctx.fillText(pm.label || pm.name, px + 12, py + 14);
        ctx.textAlign = "right";
        ctx.fillStyle = palette.ink;
        ctx.fillText(`${pm.value.toFixed(2)}${pm.unit || ""}`, px + pw - 12, py + 14);

        drawRoundedRect(ctx, px + 12, py + 28, pw - 24, 6, 3);
        ctx.fillStyle = palette.bgSecondary;
        ctx.fill();
        drawRoundedRect(ctx, px + 12, py + 28, Math.max(6, (pw - 24) * pct), 6, 3);
        ctx.fillStyle = palette.accent;
        ctx.fill();

        const thumbX = px + 12 + (pw - 24) * pct;
        ctx.beginPath();
        ctx.arc(thumbX, py + 31, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = palette.accent;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#FFFFFF";
        ctx.stroke();
        ctx.restore();
      });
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
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "geometry_angles") {
    const ga = slide.visualData?.geometryAngles || {
      mode: "triangle_angles" as const,
      angleA: "65°",
      angleB: "45°",
      angleC: "70°",
      labelA: "α",
      labelB: "β",
      labelC: "γ",
      radiusLabel: "r = 5",
      highlightIndex: 2,
      ruleNote: "مجموع زوايا المثلث = 180°",
    };
    const board = { x: 98, y: stageCenterY - 345, w: 884, h: 520 };
    const boardCy = board.y + board.h / 2;

    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, board.x, board.y, board.w, board.h, 32);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.clip();

    // Subtle geometric grid
    ctx.strokeStyle = palette.gridLine;
    ctx.lineWidth = 1;
    for (let gx = board.x + 48; gx < board.x + board.w; gx += 48) {
      ctx.beginPath();
      ctx.moveTo(gx, board.y);
      ctx.lineTo(gx, board.y + board.h);
      ctx.stroke();
    }
    for (let gy = board.y + 48; gy < board.y + board.h; gy += 48) {
      ctx.beginPath();
      ctx.moveTo(board.x, gy);
      ctx.lineTo(board.x + board.w, gy);
      ctx.stroke();
    }

    const lineDraw = easeOutCubic(Math.min(1, progress / 0.36));
    const arcSweep = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.22) / 0.45)));
    const hiIdx = ga.highlightIndex ?? 2;

    if (ga.mode === "parallel_transversal") {
      const yTop = boardCy - 92;
      const yBot = boardCy + 92;
      const xL = board.x + 86;
      const xR = board.x + board.w - 86;

      // Parallel horizontal lines
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      const curXR = xL + (xR - xL) * lineDraw;
      [yTop, yBot].forEach((py) => {
        ctx.beginPath();
        ctx.moveTo(xL, py);
        ctx.lineTo(curXR, py);
        ctx.stroke();
        if (lineDraw > 0.45) {
          // Parallel marker chevrons
          const mx = board.x + 170;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(mx - 12, py - 11);
          ctx.lineTo(mx, py);
          ctx.lineTo(mx - 12, py + 11);
          ctx.stroke();
          ctx.lineWidth = 6;
        }
      });

      // Transversal line
      const tx1 = centerX + 165;
      const ty1 = boardCy - 210;
      const tx2 = centerX - 165;
      const ty2 = boardCy + 210;
      const tDraw = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.1) / 0.35)));
      ctx.strokeStyle = palette.secondaryAccent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(tx1, ty1);
      ctx.lineTo(tx1 + (tx2 - tx1) * tDraw, ty1 + (ty2 - ty1) * tDraw);
      ctx.stroke();

      // Intersections
      const ixTop = centerX + 165 * (92 / 210);
      const ixBot = centerX - 165 * (92 / 210);
      const slopeAng = Math.atan2(ty2 - ty1, tx2 - tx1);

      if (arcSweep > 0.05) {
        // Angle A at upper intersection (acute alternate interior)
        const aRad = 68;
        ctx.save();
        ctx.fillStyle = palette.accentSoft;
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(ixTop, yTop);
        ctx.arc(ixTop, yTop, aRad, slopeAng, Math.PI, false);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ixTop, yTop, aRad, slopeAng, slopeAng + (Math.PI - slopeAng) * arcSweep, false);
        ctx.stroke();

        // Angle B at lower intersection
        ctx.fillStyle = "rgba(2, 132, 199, 0.16)";
        ctx.strokeStyle = palette.secondaryAccent;
        ctx.beginPath();
        ctx.moveTo(ixBot, yBot);
        ctx.arc(ixBot, yBot, aRad, slopeAng - Math.PI, 0, false);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ixBot, yBot, aRad, slopeAng - Math.PI, slopeAng - Math.PI + (Math.PI - slopeAng) * arcSweep, false);
        ctx.stroke();
        ctx.restore();

        drawPill(ctx, localizeMathString(`${ga.labelA || "α"} = ${ga.angleA || "65°"}`, notationMode), ixTop - 135, yTop + 42, palette.accent, "#FFFFFF", undefined, 28, arcSweep);
        drawPill(ctx, localizeMathString(`${ga.labelB || "β"} = ${ga.angleB || "65°"}`, notationMode), ixBot + 135, yBot - 42, palette.secondaryAccent, "#FFFFFF", undefined, 28, arcSweep);
      }
    } else if (ga.mode === "circle_metrics") {
      const cx = centerX;
      const cy = boardCy - 6;
      const rad = 165;

      // Soft inner fill
      ctx.save();
      ctx.globalAlpha = enter * (0.14 + 0.08 * liveVoicePulse);
      ctx.fillStyle = palette.accentSoft;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2 * arcSweep);
      ctx.lineTo(cx, cy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Animated circumference stroke + compass drawing point
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lineDraw);
      ctx.stroke();

      if (lineDraw > 0.04 && lineDraw < 0.98) {
        const cAng = -Math.PI / 2 + lineDraw * Math.PI * 2;
        ctx.fillStyle = palette.secondaryAccent;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(cAng) * rad, cy + Math.sin(cAng) * rad, 9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Animated radius line
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + rad * lineDraw, cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();

      if (ga.radiusLabel) {
        drawPill(ctx, localizeMathString(ga.radiusLabel, notationMode), cx + rad / 2, cy - 36, palette.cardBg, palette.ink, palette.cardBorder, 26, arcSweep);
      }
      if (ga.labelA) {
        drawPill(ctx, localizeMathString(ga.labelA, notationMode), cx - 230, cy - 110, palette.accentSoft, palette.accent, palette.accent, 26, arcSweep);
      }
      if (ga.labelB) {
        drawPill(ctx, localizeMathString(ga.labelB, notationMode), cx + 230, cy + 115, palette.cardBg, palette.secondaryAccent, palette.secondaryAccent, 26, arcSweep);
      }
    } else {
      // triangle_angles
      const P1 = { x: 245, y: boardCy + 145 };
      const P2 = { x: 835, y: boardCy + 145 };
      const P3 = { x: 475, y: boardCy - 175 };
      const verts = [P1, P2, P3];

      ctx.save();
      ctx.globalAlpha = enter * 0.14;
      ctx.fillStyle = palette.accentSoft;
      ctx.beginPath();
      ctx.moveTo(P1.x, P1.y);
      ctx.lineTo(P2.x, P2.y);
      ctx.lineTo(P3.x, P3.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Progressive triangle perimeter draw
      const edges: [{ x: number; y: number }, { x: number; y: number }][] = [
        [P1, P2],
        [P2, P3],
        [P3, P1],
      ];
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 6.5;
      ctx.lineCap = "round";
      edges.forEach(([sPt, ePt], eIdx) => {
        const segP = Math.max(0, Math.min(1, lineDraw * 3 - eIdx));
        if (segP <= 0) return;
        ctx.beginPath();
        ctx.moveTo(sPt.x, sPt.y);
        ctx.lineTo(sPt.x + (ePt.x - sPt.x) * segP, sPt.y + (ePt.y - sPt.y) * segP);
        ctx.stroke();
      });

      const formatTriLabel = (lbl?: string, val?: string, fallback?: string) => {
        const l = (lbl || "").trim();
        const v = (val || "").trim();
        if (v && l && l !== v && v.length <= 8 && l.length <= 4) {
          return `${l} = ${v}`;
        }
        return v || l || fallback || "?";
      };

      const anglesData = [
        { val: formatTriLabel(ga.labelA, ga.angleA, "α"), next: P2, prev: P3 },
        { val: formatTriLabel(ga.labelB, ga.angleB, "β"), next: P3, prev: P1 },
        { val: formatTriLabel(ga.labelC, ga.angleC, "γ"), next: P1, prev: P2 },
      ];

      verts.forEach((v, idx) => {
        const item = anglesData[idx];
        const isHi = idx === hiIdx;
        const a1 = Math.atan2(item.next.y - v.y, item.next.x - v.x);
        let a2 = Math.atan2(item.prev.y - v.y, item.prev.x - v.x);
        let diff = a2 - a1;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        const anticlock = diff < 0;
        const sweepEnd = a1 + diff * arcSweep;
        const arcR = isHi ? 66 : 52;
        const col = isHi ? palette.accent : palette.secondaryAccent;

        if (arcSweep > 0.04) {
          ctx.save();
          ctx.globalAlpha = enter * (isHi ? 0.28 + 0.14 * liveVoicePulse : 0.16);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(v.x, v.y);
          ctx.arc(v.x, v.y, arcR, a1, sweepEnd, anticlock);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          ctx.strokeStyle = col;
          ctx.lineWidth = isHi ? 5 : 3.5;
          ctx.beginPath();
          ctx.arc(v.x, v.y, arcR, a1, sweepEnd, anticlock);
          ctx.stroke();

          const midA = a1 + diff * 0.5;
          const badgeDist = isHi ? 106 : 92;
          const bx = v.x + Math.cos(midA) * badgeDist;
          const by = v.y + Math.sin(midA) * badgeDist;
          const txt = localizeMathString(item.val, notationMode);
          drawPill(
            ctx,
            txt,
            bx,
            by,
            isHi ? palette.accent : palette.cardBg,
            isHi ? "#FFFFFF" : palette.ink,
            isHi ? undefined : col,
            isHi ? 28 : 25,
            arcSweep,
            notationMode,
            isHi ? "#FFFFFF" : palette.accent,
            fontPair.canvasSans
          );
        }
      });
    }
    ctx.restore();

    if (ga.ruleNote) {
      drawPill(ctx, ga.ruleNote, centerX, stageCenterY + 230, palette.cardBg, palette.ink, palette.cardBorder, 30, enter, notationMode, palette.accent, fontPair.canvasSans);
    }
    if (slide.mainExpression) {
      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: stageCenterY + 325,
        baseSize: 54,
        maxWidth: 880,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        alpha: enter,
        notationMode,
      });
    }
    if (slide.badgeText) {
      drawPill(ctx, slide.badgeText, centerX, stageCenterY + 412, palette.accentSoft, palette.accent, palette.accent, 30, enter, notationMode, palette.accent, fontPair.canvasSans);
    }
  } else if (slide.layout === "venn_sets") {
    const vs = slide.visualData?.vennSets || {
      labelA: "المجموعة A",
      labelB: "المجموعة B",
      onlyA: "12",
      intersection: "5",
      onlyB: "8",
      outside: "",
      universalLabel: "U",
      highlightZone: "intersection" as const,
    };
    const box = { x: 96, y: stageCenterY - 325, w: 888, h: 495 };
    const cy = box.y + 265;
    const cAx = centerX - 122;
    const cBx = centerX + 122;
    const rad = 178;
    const popA = easeOutBack(Math.min(1, progress / 0.35));
    const popB = easeOutBack(Math.max(0, Math.min(1, (progress - 0.16) / 0.35)));
    const hiAlpha = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.42) / 0.32)));
    const hz = vs.highlightZone || "intersection";

    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 32);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    if (vs.universalLabel) {
      ctx.font = `800 26px "IBM Plex Mono", sans-serif`;
      ctx.fillStyle = palette.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(vs.universalLabel, box.x + 28, box.y + 34);
    }

    // Highlight zones
    if (hiAlpha > 0.04) {
      ctx.save();
      const pulseOp = (0.28 + 0.14 * liveVoicePulse) * hiAlpha;
      if (hz === "intersection") {
        ctx.beginPath();
        ctx.arc(cAx, cy, rad * popA, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = palette.accent;
        ctx.globalAlpha = pulseOp * 1.25;
        ctx.beginPath();
        ctx.arc(cBx, cy, rad * popB, 0, Math.PI * 2);
        ctx.fill();
      } else if (hz === "onlyA" || hz === "union" || hz === "all") {
        ctx.fillStyle = palette.secondaryAccent;
        ctx.globalAlpha = pulseOp;
        ctx.beginPath();
        ctx.arc(cAx, cy, rad * popA, 0, Math.PI * 2);
        ctx.fill();
        if (hz === "union" || hz === "all") {
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.arc(cBx, cy, rad * popB, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (hz === "onlyB") {
        ctx.fillStyle = palette.accent;
        ctx.globalAlpha = pulseOp;
        ctx.beginPath();
        ctx.arc(cBx, cy, rad * popB, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Circle A stroke + soft tint
    if (popA > 0.05) {
      ctx.save();
      ctx.globalAlpha = enter * 0.12;
      ctx.fillStyle = palette.secondaryAccent;
      ctx.beginPath();
      ctx.arc(cAx, cy, rad * popA, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.lineWidth = 6;
      ctx.strokeStyle = palette.secondaryAccent;
      ctx.stroke();
      ctx.restore();
    }

    // Circle B stroke + soft tint
    if (popB > 0.05) {
      ctx.save();
      ctx.globalAlpha = enter * 0.12;
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(cBx, cy, rad * popB, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.lineWidth = 6;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();
      ctx.restore();
    }

    // Labels above circles
    drawPill(ctx, vs.labelA, cAx - 36, box.y + 52, palette.bgSecondary, palette.secondaryAccent, palette.secondaryAccent, 28, popA, notationMode);
    drawPill(ctx, vs.labelB, cBx + 36, box.y + 52, palette.accentSoft, palette.accent, palette.accent, 28, popB, notationMode);

    // Values inside regions
    drawRichMath(ctx, vs.onlyA, {
      cx: cAx - 82,
      cy,
      baseSize: 48,
      maxWidth: 130,
      inkColor: palette.ink,
      accentColor: palette.secondaryAccent,
      alpha: popA,
      notationMode,
    });
    drawRichMath(ctx, vs.onlyB, {
      cx: cBx + 82,
      cy,
      baseSize: 48,
      maxWidth: 130,
      inkColor: palette.ink,
      accentColor: palette.accent,
      alpha: popB,
      notationMode,
    });
    drawPill(
      ctx,
      localizeMathString(vs.intersection, notationMode),
      centerX,
      cy,
      hz === "intersection" ? palette.accent : palette.cardBg,
      hz === "intersection" ? "#FFFFFF" : palette.ink,
      hz === "intersection" ? undefined : palette.accent,
      40,
      hiAlpha,
      notationMode,
      hz === "intersection" ? "#FFFFFF" : palette.accent,
      fontPair.canvasSans
    );

    if (vs.outside?.trim()) {
      drawPill(ctx, localizeMathString(vs.outside, notationMode), box.x + box.w - 92, box.y + box.h - 46, palette.bgSecondary, palette.muted, palette.cardBorder, 24, enter, notationMode, palette.accent, fontPair.canvasSans);
    }
    ctx.restore();

    if (slide.mainExpression) {
      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: stageCenterY + 255,
        baseSize: 54,
        maxWidth: 880,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        alpha: enter,
        notationMode,
      });
    }
    if (slide.badgeText) {
      drawPill(ctx, slide.badgeText, centerX, stageCenterY + 350, palette.accentSoft, palette.accent, palette.accent, 32, enter, notationMode, palette.accent, fontPair.canvasSans);
    }
  } else if (slide.layout === "sequence_pattern") {
    const sp = slide.visualData?.sequencePattern || {
      terms: ["2", "5", "8", "11", "?"],
      stepRules: ["+3", "+3", "+3", "+3"],
      revealedLast: "14",
      ruleSummary: "نضيف ٣ في كل خطوة",
    };
    const terms = (sp.terms || []).slice(0, 6);
    const rules = sp.stepRules || [];
    const n = Math.max(3, terms.length);
    const gap = n >= 6 ? 20 : 28;
    const tileW = Math.min(168, Math.floor((900 - gap * (n - 1)) / n));
    const tileH = 148;
    const totalW = n * tileW + (n - 1) * gap;
    const startX = centerX - totalW / 2;
    const tileY = stageCenterY - 190;
    const revealFinal = Boolean(sp.revealedLast?.trim()) && progress >= 0.72;

    terms.forEach((rawTerm, i) => {
      const tileP = easeOutBack(Math.max(0, Math.min(1, (progress - i * 0.1) / 0.25)));
      const tx = startX + i * (tileW + gap);
      const tcx = tx + tileW / 2;
      const tcy = tileY + tileH / 2;
      const isLast = i === n - 1;
      const isMystery = isLast && rawTerm.includes("?");
      const displayTerm = isMystery && revealFinal ? sp.revealedLast! : rawTerm;
      const isLit = isLast && (revealFinal || liveVoicePulse > 0.3);

      ctx.save();
      ctx.globalAlpha = tileP;
      ctx.translate(tcx, tcy);
      ctx.scale(0.8 + 0.2 * tileP, 0.8 + 0.2 * tileP);
      ctx.translate(-tcx, -tcy);

      drawRoundedRect(ctx, tx, tileY, tileW, tileH, 24);
      ctx.fillStyle = isLit ? palette.accent : palette.cardBg;
      ctx.fill();
      ctx.lineWidth = isLit ? 4 : 2.5;
      ctx.strokeStyle = isLit ? palette.accent : palette.cardBorder;
      ctx.stroke();

      drawRichMath(ctx, displayTerm, {
        cx: tcx,
        cy: tcy,
        baseSize: tileW < 140 ? 44 : 52,
        maxWidth: tileW - 24,
        inkColor: isLit ? "#FFFFFF" : palette.ink,
        accentColor: isLit ? "#FFFFFF" : palette.accent,
        alpha: tileP,
        notationMode,
      });
      ctx.restore();

      // Jump rule arc below tile i -> i + 1
      if (i < n - 1) {
        const arcP = easeOutCubic(Math.max(0, Math.min(1, (progress - (0.14 + i * 0.11)) / 0.24)));
        if (arcP > 0.05) {
          const x1 = tcx;
          const x2 = tcx + tileW + gap;
          const ay = tileY + tileH + 14;
          const midX = (x1 + x2) / 2;
          const ctrlY = ay + 94;
          ctx.save();
          ctx.globalAlpha = arcP;
          ctx.strokeStyle = palette.accent;
          ctx.lineWidth = 4.5;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x1, ay);
          ctx.quadraticCurveTo(midX, ctrlY, x2, ay);
          ctx.stroke();

          // Small arrowhead on right end
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.moveTo(x2, ay);
          ctx.lineTo(x2 - 12, ay + 6);
          ctx.lineTo(x2 - 4, ay + 15);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          const ruleStr = rules[i] || rules[0] || "";
          if (ruleStr) {
            drawPill(ctx, localizeMathString(ruleStr, notationMode), midX, ay + 62, palette.accentSoft, palette.accent, palette.accent, 24, arcP, notationMode, palette.accent, fontPair.canvasSans);
          }
        }
      }
    });

    if (sp.ruleSummary) {
      drawPill(ctx, sp.ruleSummary, centerX, stageCenterY + 125, palette.cardBg, palette.ink, palette.cardBorder, 32, enter, notationMode, palette.accent, fontPair.canvasSans);
    }
    if (slide.mainExpression) {
      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: stageCenterY + 235,
        baseSize: 52,
        maxWidth: 880,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        alpha: enter,
        notationMode,
      });
    }
    if (slide.badgeText) {
      drawPill(ctx, slide.badgeText, centerX, stageCenterY + 340, palette.accentSoft, palette.accent, palette.accent, 32, enter, notationMode, palette.accent, fontPair.canvasSans);
    }
  } else if (slide.layout === "term_breakdown") {
    const tb = slide.visualData?.termBreakdown || {
      leftTerm: "9x^2",
      operator: "−",
      rightTerm: "25",
      leftRootLabel: "3x × 3x",
      rightRootLabel: "5 × 5",
      leftSubNote: "√(9x²) = 3x",
      rightSubNote: "√25 = 5",
      factoredExpr: "(3x - 5)(3x + 5)",
      finalValue: "",
      mnemonicNote: "فرق مربعين: (الجذر الأول − الثاني)(الجذر الأول + الثاني)",
    };
    const boardPop = easeOutBack(Math.min(1, progress / 0.22));
    const underlineP = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.12) / 0.22)));
    const branchP = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.26) / 0.26)));
    const factorP = easeOutBack(Math.max(0, Math.min(1, (progress - 0.54) / 0.24)));
    const finalP = easeOutBack(Math.max(0, Math.min(1, (progress - 0.74) / 0.22)));
    const boardBg = slide.theme === "dark" ? palette.cardBg : "#1E1C1A";
    const boardBorder = slide.theme === "paper" ? "#D97706" : palette.secondaryAccent;
    const boardY = stageCenterY - 335;

    if (slide.theme === "paper") {
      ctx.save();
      ctx.globalAlpha = boardPop * 0.9;
      ctx.translate(centerX, boardY + 107);
      ctx.rotate((-1.3 * Math.PI) / 180);
      drawRoundedRect(ctx, -440, -107, 880, 215, 32);
      ctx.fillStyle = "#E5DEC9";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();
    }

    // Dark Charcoal Expression Plaque
    ctx.save();
    ctx.globalAlpha = boardPop;
    ctx.translate(centerX, boardY + 107.5);
    ctx.scale(0.92 + 0.08 * boardPop, 0.92 + 0.08 * boardPop);
    ctx.translate(-centerX, -(boardY + 107.5));
    ctx.shadowColor = "rgba(15, 23, 42, 0.22)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    drawRoundedRect(ctx, 92, boardY, 896, 215, 32);
    ctx.fillStyle = boardBg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = boardBorder;
    ctx.stroke();

    // Left Term + Underline
    drawRichMath(ctx, tb.leftTerm, {
      cx: 303,
      cy: boardY + 90,
      baseSize: 68,
      maxWidth: 290,
      inkColor: "#FFFFFF",
      accentColor: "#FFFFFF",
      alpha: boardPop,
      notationMode,
    });
    if (underlineP > 0.04) {
      const uw = 190 * underlineP;
      drawRoundedRect(ctx, 303 - uw / 2, boardY + 148, uw, 6, 3);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
    }

    // Operator Circle
    const opScale = 0.7 + 0.3 * underlineP;
    ctx.save();
    ctx.translate(centerX, boardY + 107.5);
    ctx.scale(opScale, opScale);
    ctx.beginPath();
    ctx.arc(0, 0, 39, 0, Math.PI * 2);
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 48px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tb.operator || "−", 0, 2);
    ctx.restore();

    // Right Term + Amber Underline
    drawRichMath(ctx, tb.rightTerm, {
      cx: 777,
      cy: boardY + 90,
      baseSize: 68,
      maxWidth: 290,
      inkColor: "#F59E0B",
      accentColor: "#F59E0B",
      alpha: boardPop,
      notationMode,
    });
    if (underlineP > 0.04) {
      const uw = 180 * underlineP;
      drawRoundedRect(ctx, 777 - uw / 2, boardY + 148, uw, 6, 3);
      ctx.fillStyle = "#F59E0B";
      ctx.fill();
    }
    ctx.restore();

    // Curved Branching Arrows + Animated Energy Beads
    if (branchP > 0.04) {
      const beadT1 = (slideElapsedSec * 0.95) % 1;
      const beadT2 = (slideElapsedSec * 0.95 + 0.5) % 1;
      const l1 = computeQuadBezierPoint(304, stageCenterY - 114, 255, stageCenterY - 72, 298, stageCenterY - 38, beadT1);
      const r1 = computeQuadBezierPoint(776, stageCenterY - 114, 825, stageCenterY - 72, 782, stageCenterY - 38, beadT1);
      const l2 = computeQuadBezierPoint(304, stageCenterY - 114, 255, stageCenterY - 72, 298, stageCenterY - 38, beadT2);
      const r2 = computeQuadBezierPoint(776, stageCenterY - 114, 825, stageCenterY - 72, 782, stageCenterY - 38, beadT2);
      const glowAmp = isBranchGlowMotion(motionStyle) ? 1 : 0.72;

      ctx.save();
      ctx.globalAlpha = branchP;
      ctx.lineWidth = 5.5;
      ctx.lineCap = "round";

      ctx.strokeStyle = palette.ink;
      ctx.beginPath();
      ctx.moveTo(304, stageCenterY - 114);
      ctx.quadraticCurveTo(255, stageCenterY - 72, 298, stageCenterY - 38);
      ctx.stroke();
      ctx.fillStyle = palette.ink;
      ctx.beginPath();
      ctx.moveTo(298, stageCenterY - 34);
      ctx.lineTo(282, stageCenterY - 48);
      ctx.lineTo(298, stageCenterY - 54);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = branchP * 0.9;
      ctx.fillStyle = palette.secondaryAccent;
      ctx.beginPath();
      ctx.arc(l1.x, l1.y, 6.5 * glowAmp, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = branchP * 0.55;
      ctx.fillStyle = palette.ink;
      ctx.beginPath();
      ctx.arc(l2.x, l2.y, 4.5 * glowAmp, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = branchP;
      ctx.strokeStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(776, stageCenterY - 114);
      ctx.quadraticCurveTo(825, stageCenterY - 72, 782, stageCenterY - 38);
      ctx.stroke();
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(782, stageCenterY - 34);
      ctx.lineTo(782, stageCenterY - 54);
      ctx.lineTo(798, stageCenterY - 48);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = branchP * 0.95;
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(r1.x, r1.y, 7 * glowAmp, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = branchP * 0.65;
      ctx.fillStyle = palette.secondaryAccent;
      ctx.beginPath();
      ctx.arc(r2.x, r2.y, 4.5 * glowAmp, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Two Breakdown Cards
    const cardY = stageCenterY - 32 + (1 - branchP) * 20;
    const drawRootCard = (
      cxCard: number,
      badgeLabel: string,
      rootExpr: string,
      subNote: string | undefined,
      borderCol: string,
      isAccentCard: boolean
    ) => {
      const xCard = cxCard - 209;
      ctx.save();
      ctx.globalAlpha = branchP;
      drawRoundedRect(ctx, xCard, cardY, 418, 198, 28);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = borderCol;
      ctx.stroke();

      drawPill(
        ctx,
        badgeLabel,
        cxCard,
        cardY + 38,
        isAccentCard ? palette.accentSoft : palette.bgSecondary,
        isAccentCard ? palette.accent : palette.ink,
        undefined,
        20,
        branchP
      );

      drawRichMath(ctx, rootExpr, {
        cx: cxCard,
        cy: cardY + 108,
        baseSize: 46,
        maxWidth: 368,
        inkColor: isAccentCard ? palette.accent : palette.ink,
        accentColor: palette.accent,
        alpha: branchP,
        notationMode,
      });

      if (subNote) {
        ctx.fillStyle = palette.muted;
        ctx.font = `600 22px ${fontPair.canvasSans}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        ctx.fillText(localizeMathString(subNote, notationMode), cxCard, cardY + 166, 368);
      }
      ctx.restore();
    };

    drawRootCard(305, "جذر الحد الأول", tb.leftRootLabel, tb.leftSubNote, palette.ink, false);
    drawRootCard(775, "جذر الحد الثاني", tb.rightRootLabel, tb.rightSubNote, palette.accent, true);

    // Factored Result Box
    if (tb.factoredExpr) {
      const fy = stageCenterY + 198;
      const fs = 0.9 + 0.1 * factorP;
      ctx.save();
      ctx.globalAlpha = factorP;
      ctx.translate(centerX, fy + 81);
      ctx.scale(fs, fs);
      ctx.translate(-centerX, -(fy + 81));
      drawRoundedRect(ctx, 92, fy, 896, 162, 30);
      ctx.fillStyle = palette.accentSoft;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();

      ctx.save();
      drawRoundedRect(ctx, 92, fy, 896, 162, 30);
      ctx.clip();
      ctx.fillStyle = palette.accent;
      ctx.fillRect(92, fy, 896, 8);
      ctx.restore();

      drawRichMath(ctx, tb.factoredExpr, {
        cx: centerX,
        cy: fy + 84,
        baseSize: 60,
        maxWidth: 820,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        alpha: factorP,
        notationMode,
      });
      ctx.restore();
    }

    if (tb.finalValue?.trim()) {
      drawPill(ctx, tb.finalValue, centerX, stageCenterY + 422, palette.accent, "#FFFFFF", undefined, 36, finalP, notationMode);
    } else if (tb.mnemonicNote?.trim()) {
      drawPill(ctx, tb.mnemonicNote, centerX, stageCenterY + 422, palette.cardBg, palette.ink, palette.cardBorder, 28, finalP, notationMode);
    }
  } else if (slide.layout === "quadratic_cross") {
    const qc = slide.visualData?.quadraticCross || {
      mode: "scissors" as const,
      expression: "2x^2 + 7x + 3",
      topLeft: "2x",
      bottomLeft: "x",
      topRight: "+1",
      bottomRight: "+3",
      middleCheck: "6x + x = 7x ✓",
      factoredExpr: "(2x + 1)(x + 3)",
      mnemonicSteps: ["علّق", "اضرب", "حلّل", "اقسم"],
    };
    const qMode = qc.mode === "slide_divide" ? "slide_divide" : "scissors";
    const sheetPop = easeOutBack(Math.min(1, progress / 0.22));
    const step1P = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.14) / 0.22)));
    const step2P = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.34) / 0.24)));
    const checkP = easeOutBack(Math.max(0, Math.min(1, (progress - 0.56) / 0.2)));
    const resP = easeOutBack(Math.max(0, Math.min(1, (progress - 0.72) / 0.22)));
    const mnemonics =
      qc.mnemonicSteps && qc.mnemonicSteps.length > 0
        ? qc.mnemonicSteps.slice(0, 4)
        : ["علّق", "اضرب", "حلّل", "اقسم"];

    const sheetX = 88;
    const sheetY = stageCenterY - 355;
    const sheetW = 904;
    const sheetH = 735;

    // Stacked Tilted Backing Papers
    [
      { deg: -1.6, color: slide.theme === "paper" ? "#E2DAC4" : palette.bgSecondary, alpha: 0.85 },
      { deg: 1.0, color: slide.theme === "paper" ? "#EDE6D4" : palette.bgSecondary, alpha: 0.92 },
    ].forEach((b) => {
      ctx.save();
      ctx.globalAlpha = sheetPop * b.alpha;
      ctx.translate(centerX, sheetY + sheetH / 2);
      ctx.rotate((b.deg * Math.PI) / 180);
      drawRoundedRect(ctx, -sheetW / 2, -sheetH / 2, sheetW, sheetH, 34);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();
    });

    // Main Editorial Sheet
    ctx.save();
    ctx.globalAlpha = sheetPop;
    ctx.translate(centerX, sheetY + sheetH / 2);
    ctx.scale(0.94 + 0.06 * sheetPop, 0.94 + 0.06 * sheetPop);
    ctx.translate(-centerX, -(sheetY + sheetH / 2));

    ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    drawRoundedRect(ctx, sheetX, sheetY, sheetW, sheetH, 34);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    // Header strip clipped inside sheet
    ctx.save();
    drawRoundedRect(ctx, sheetX, sheetY, sheetW, sheetH, 34);
    ctx.clip();
    ctx.fillStyle = palette.bgSecondary;
    ctx.fillRect(sheetX, sheetY, sheetW, 52);
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sheetX, sheetY + 52);
    ctx.lineTo(sheetX + sheetW, sheetY + 52);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.font = `700 20px ${fontPair.canvasSans}`;
    ctx.fillStyle = palette.muted;
    ctx.fillText(
      qMode === "slide_divide" ? "تحليل العبارة التربيعية · بدون مقص" : "تحليل العبارة التربيعية · طريقة المقص",
      sheetX + sheetW - 28,
      sheetY + 26
    );
    drawPill(
      ctx,
      qMode === "slide_divide" ? "الطريقة الذكية" : "ضرب تبادلي ×",
      sheetX + 105,
      sheetY + 26,
      palette.accent,
      "#FFFFFF",
      undefined,
      18,
      sheetPop
    );

    // Top Expression Box
    const expY = sheetY + 72;
    drawRoundedRect(ctx, sheetX + 36, expY, sheetW - 72, 112, 22);
    ctx.fillStyle = slide.theme === "paper" ? "#1E1C1A" : palette.bgSecondary;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    drawRichMath(ctx, qc.expression, {
      cx: centerX,
      cy: expY + 56,
      baseSize: 60,
      maxWidth: 780,
      inkColor: slide.theme === "paper" ? "#FFFFFF" : palette.ink,
      accentColor: slide.theme === "paper" ? "#F59E0B" : palette.accent,
      accentPart: slide.accentPart,
      alpha: sheetPop,
      notationMode,
    });

    const diagX = sheetX + 36;
    const diagY = expY + 130;
    const diagW = sheetW - 72;
    const diagH = 340;

    if (qMode === "scissors") {
      ctx.save();
      ctx.setLineDash([10, 8]);
      drawRoundedRect(ctx, diagX, diagY, diagW, diagH, 24);
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.font = `700 20px ${fontPair.canvasSans}`;
      ctx.fillStyle = palette.muted;
      ctx.textAlign = "center";
      ctx.direction = "rtl";
      ctx.fillText("عوامل الحد الأول", diagX + 174, diagY + 26);
      ctx.fillText("عوامل الحد الثابت", diagX + diagW - 174, diagY + 26);

      if (step2P > 0.04) {
        ctx.save();
        ctx.globalAlpha = step2P;
        ctx.lineWidth = 6;
        ctx.lineCap = "round";

        ctx.strokeStyle = palette.accent;
        ctx.beginPath();
        ctx.moveTo(diagX + 276, diagY + 100);
        ctx.lineTo(diagX + 276 + 276 * step2P, diagY + 100 + 132 * step2P);
        ctx.stroke();

        ctx.strokeStyle = palette.secondaryAccent;
        ctx.beginPath();
        ctx.moveTo(diagX + 276, diagY + 232);
        ctx.lineTo(diagX + 276 + 276 * step2P, diagY + 232 - 132 * step2P);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(diagX + 414, diagY + 166, 10 * step2P, 0, Math.PI * 2);
        ctx.fillStyle = palette.ink;
        ctx.fill();
        ctx.restore();
      }

      [
        { val: qc.topLeft, x: diagX + 82, y: diagY + 54, border: palette.ink },
        { val: qc.bottomLeft, x: diagX + 82, y: diagY + 186, border: palette.ink },
        { val: qc.topRight, x: diagX + 562, y: diagY + 54, border: palette.accent },
        { val: qc.bottomRight, x: diagX + 562, y: diagY + 186, border: palette.secondaryAccent },
      ].forEach((tile, tIdx) => {
        const tileFlip = computeCardFlip3D(progress, 0.12 + tIdx * 0.06, 0.22);
        const tileScale = 0.86 + 0.14 * step1P;
        ctx.save();
        ctx.globalAlpha = step1P;
        ctx.translate(tile.x + 92, tile.y + 46);
        ctx.scale(tileFlip.scaleX * tileScale, tileScale);
        ctx.transform(1, Math.tan((tileFlip.skewYDeg * Math.PI) / 180), 0, 1, 0, 0);
        ctx.translate(-(tile.x + 92), -(tile.y + 46));
        drawRoundedRect(ctx, tile.x, tile.y, 184, 92, 20);
        ctx.fillStyle = palette.bgSecondary;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = tile.border;
        ctx.stroke();
        drawRichMath(ctx, tileFlip.showingBack ? tile.val : "?", {
          cx: tile.x + 92,
          cy: tile.y + 46,
          baseSize: 42,
          maxWidth: 156,
          inkColor: tileFlip.showingBack ? palette.ink : palette.muted,
          accentColor: palette.accent,
          alpha: step1P,
          notationMode,
        });
        ctx.restore();
      });

      if (qc.middleCheck) {
        drawPill(ctx, qc.middleCheck, centerX, diagY + 306, palette.accentSoft, palette.accent, palette.accent, 26, checkP, notationMode);
      }
    } else {
      // Slide & Divide mode: 4 mnemonic chips + 4 progressive rows
      const chipGap = 10;
      const chipW = (diagW - chipGap * 3) / 4;
      mnemonics.forEach((word, mIdx) => {
        const active = progress >= 0.14 + mIdx * 0.15;
        // RTL right-to-left order
        const cxChip = diagX + diagW - (mIdx + 1) * chipW - mIdx * chipGap;
        drawRoundedRect(ctx, cxChip, diagY, chipW, 44, 14);
        ctx.fillStyle = active ? palette.accent : palette.bgSecondary;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = active ? palette.accent : palette.cardBorder;
        ctx.stroke();
        ctx.fillStyle = active ? "#FFFFFF" : palette.muted;
        ctx.font = `800 22px ${fontPair.canvasDisplay}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        ctx.fillText(`${mIdx + 1}. ${word}`, cxChip + chipW / 2, diagY + 23);
      });

      const rows = [qc.topLeft, qc.bottomLeft, qc.topRight, qc.bottomRight];
      rows.forEach((rowExpr, rIdx) => {
        const rowP = easeOutCubic(Math.max(0, Math.min(1, (progress - (0.14 + rIdx * 0.14)) / 0.18)));
        const isCurrent = progress >= 0.14 + rIdx * 0.14 && progress < 0.14 + (rIdx + 1) * 0.14;
        const ry = diagY + 56 + rIdx * 70 + (1 - rowP) * 10;
        ctx.save();
        ctx.globalAlpha = rowP;
        drawRoundedRect(ctx, diagX, ry, diagW, 62, 16);
        ctx.fillStyle = isCurrent ? palette.accentSoft : palette.bgSecondary;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = isCurrent ? palette.accent : palette.cardBorder;
        ctx.stroke();

        ctx.fillStyle = palette.accent;
        ctx.font = `700 21px ${fontPair.canvasSans}`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        ctx.fillText(mnemonics[rIdx] || `خطوة ${rIdx + 1}`, diagX + diagW - 20, ry + 31);

        drawRichMath(ctx, rowExpr, {
          cx: diagX + 300,
          cy: ry + 31,
          baseSize: 36,
          maxWidth: 560,
          inkColor: palette.ink,
          accentColor: palette.accent,
          alpha: rowP,
          notationMode,
        });
        ctx.restore();
      });
    }

    // Bottom Factored Result Capsule
    const resY = diagY + diagH + 18;
    ctx.save();
    ctx.globalAlpha = resP;
    ctx.translate(centerX, resY + 66);
    ctx.scale(0.92 + 0.08 * resP, 0.92 + 0.08 * resP);
    ctx.translate(-centerX, -(resY + 66));
    drawRoundedRect(ctx, sheetX + 36, resY, sheetW - 72, 132, 24);
    ctx.fillStyle = palette.accentSoft;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = palette.accent;
    ctx.stroke();
    drawRichMath(ctx, qc.factoredExpr, {
      cx: centerX,
      cy: resY + 66,
      baseSize: 56,
      maxWidth: 780,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      alpha: resP,
      notationMode,
    });
    ctx.restore();
    ctx.restore();
  } else if (slide.layout === "visual_3d_solid") {
    const board = { x: 130, y: stageCenterY - 365, w: 820, h: 530 };
    const solidFrame = compute3DSolidFrame(slide, slideElapsedSec, progress, {
      cx: board.x + board.w / 2,
      cy: board.y + board.h / 2 + 12,
      scale: 82,
    });
    const resolveCol = (role: DiagramColorRole) =>
      role === "secondary"
        ? palette.secondaryAccent
        : role === "muted"
          ? palette.muted
          : role === "ink"
            ? palette.ink
            : palette.accent;

    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, board.x, board.y, board.w, board.h, 30);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    if (solidFrame.sphereOutline) {
      const s = solidFrame.sphereOutline;
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = enter * 0.12;
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.lineWidth = 4;
      ctx.strokeStyle = palette.ink;
      ctx.stroke();
      ctx.restore();
    }

    for (const f of solidFrame.faces) {
      if (f.points.length < 3) continue;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(f.points[0].x, f.points[0].y);
      for (let i = 1; i < f.points.length; i++) ctx.lineTo(f.points[i].x, f.points[i].y);
      ctx.closePath();
      ctx.fillStyle = resolveCol(f.color);
      ctx.globalAlpha = enter * f.fillOpacity;
      ctx.fill();
      if (f.strokeOpacity > 0) {
        ctx.globalAlpha = enter * f.strokeOpacity;
        ctx.strokeStyle = palette.ink;
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const el of solidFrame.ellipses) {
      const col = resolveCol(el.color);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(el.cx, el.cy, Math.max(1, el.rx), Math.max(1, el.ry), 0, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.globalAlpha = enter * (el.fillOpacity ?? 0.15);
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.5;
      if (el.dashedBack) ctx.setLineDash([9, 7]);
      ctx.stroke();
      ctx.restore();
    }

    for (const ln of solidFrame.lines) {
      ctx.save();
      ctx.strokeStyle = resolveCol(ln.color);
      ctx.lineWidth = ln.width || 4;
      ctx.lineCap = "round";
      if (ln.dashed) ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(ln.x1, ln.y1);
      ctx.lineTo(ln.x2, ln.y2);
      ctx.stroke();
      ctx.restore();
    }

    for (const lb of solidFrame.labels) {
      const col = resolveCol(lb.color);
      ctx.save();
      drawRoundedRect(ctx, lb.x - 42, lb.y - 18, 84, 34, 10);
      ctx.fillStyle = palette.cardBg;
      ctx.globalAlpha = enter * 0.94;
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.lineWidth = 2;
      ctx.strokeStyle = col;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = `800 21px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lb.text, lb.x, lb.y);
      ctx.restore();
    }
    ctx.restore();

    if (solidFrame.formulaTop) {
      drawRichMath(ctx, solidFrame.formulaTop, {
        cx: centerX,
        cy: stageCenterY + 260,
        baseSize: 56,
        maxWidth: 860,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        alpha: enter,
        notationMode,
      });
    }
    if (solidFrame.formulaBottom || solidFrame.note) {
      drawPill(
        ctx,
        solidFrame.formulaBottom || solidFrame.note,
        centerX,
        stageCenterY + 365,
        palette.accentSoft,
        palette.accent,
        palette.accent,
        34,
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "visual_proof") {
    const board = { x: 120, y: stageCenterY - 365, w: 840, h: 525 };
    const proofFrame = computeVisualProofFrame(slide, progress, {
      cx: board.x + board.w / 2,
      cy: board.y + board.h / 2 + 18,
      w: board.w - 80,
      h: board.h - 100,
    });
    const resolveCol = (role: DiagramColorRole) =>
      role === "secondary"
        ? palette.secondaryAccent
        : role === "muted"
          ? palette.muted
          : role === "ink"
            ? palette.ink
            : palette.accent;

    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, board.x, board.y, board.w, board.h, 30);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    drawPill(
      ctx,
      proofFrame.stageLabel,
      board.x + 170,
      board.y + 42,
      palette.accentSoft,
      palette.accent,
      undefined,
      24,
      enter,
      notationMode,
      palette.accent,
      fontPair.canvasSans
    );

    for (const blk of proofFrame.blocks) {
      const col = resolveCol(blk.color);
      const cxB = blk.x + blk.w / 2;
      const cyB = blk.y + blk.h / 2;
      ctx.save();
      if (blk.rotationDeg) {
        ctx.translate(cxB, cyB);
        ctx.rotate((blk.rotationDeg * Math.PI) / 180);
        ctx.translate(-cxB, -cyB);
      }
      drawRoundedRect(ctx, blk.x, blk.y, blk.w, blk.h, 10);
      ctx.fillStyle = col;
      ctx.globalAlpha = enter * blk.fillOpacity;
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = col;
      ctx.stroke();
      if (blk.label) {
        ctx.fillStyle = palette.ink;
        ctx.font = `800 26px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(blk.label, cxB, cyB);
      }
      ctx.restore();
    }

    for (const wg of proofFrame.wedges) {
      const col = resolveCol(wg.color);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(wg.cx, wg.cy);
      ctx.arc(wg.cx, wg.cy, wg.r, wg.startAngleRad, wg.endAngleRad);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.globalAlpha = enter * wg.fillOpacity;
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = palette.ink;
      ctx.stroke();
      ctx.restore();
    }

    if (proofFrame.trianglePoints && proofFrame.trianglePoints.length >= 3) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(proofFrame.trianglePoints[0].x, proofFrame.trianglePoints[0].y);
      for (let i = 1; i < proofFrame.trianglePoints.length; i++) {
        ctx.lineTo(proofFrame.trianglePoints[i].x, proofFrame.trianglePoints[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = enter * 0.12;
      ctx.fill();
      ctx.globalAlpha = enter;
      ctx.lineWidth = 4.5;
      ctx.lineJoin = "round";
      ctx.strokeStyle = palette.ink;
      ctx.stroke();
      ctx.restore();
    }

    if (proofFrame.parallelLine && proofFrame.parallelLine.opacity > 0.02) {
      const pl = proofFrame.parallelLine;
      ctx.save();
      ctx.globalAlpha = enter * pl.opacity;
      ctx.strokeStyle = palette.secondaryAccent;
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(pl.x1, pl.y1);
      ctx.lineTo(pl.x2, pl.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (pl.label) {
        drawPill(
          ctx,
          pl.label,
          pl.x2 - 115,
          pl.y1 - 30,
          palette.cardBg,
          palette.secondaryAccent,
          palette.secondaryAccent,
          20,
          pl.opacity,
          notationMode,
          palette.secondaryAccent,
          fontPair.canvasSans
        );
      }
      ctx.restore();
    }

    if (proofFrame.angleArcs && proofFrame.angleArcs.length > 0) {
      for (const arc of proofFrame.angleArcs) {
        const col = arc.customColor || resolveCol(arc.color);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(arc.cx, arc.cy);
        ctx.arc(arc.cx, arc.cy, arc.r, arc.startAngleRad, arc.endAngleRad, false);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.globalAlpha = enter * arc.fillOpacity;
        ctx.fill();
        ctx.globalAlpha = enter * (arc.strokeOpacity ?? 1);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = col;
        ctx.stroke();
        if (arc.label && arc.labelX !== undefined && arc.labelY !== undefined) {
          ctx.fillStyle = col;
          ctx.font = `800 28px ${fontPair.canvasSans}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(localizeMathString(arc.label, notationMode), arc.labelX, arc.labelY);
        }
        ctx.restore();
      }
    }

    if (proofFrame.semicircleHighlight && proofFrame.semicircleHighlight.opacity > 0.04) {
      const sh = proofFrame.semicircleHighlight;
      ctx.save();
      ctx.globalAlpha = enter * sh.opacity;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(sh.cx, sh.cy, sh.r, 0, Math.PI, false);
      ctx.stroke();
      if (sh.label) {
        drawPill(
          ctx,
          localizeMathString(sh.label, notationMode),
          sh.cx,
          sh.cy - 68,
          palette.accent,
          "#FFFFFF",
          undefined,
          24,
          sh.opacity,
          notationMode,
          "#FFFFFF",
          fontPair.canvasSans
        );
      }
      ctx.restore();
    }

    if (proofFrame.vertexLabels && proofFrame.vertexLabels.length > 0) {
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.fillStyle = palette.ink;
      ctx.font = `800 24px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const vl of proofFrame.vertexLabels) {
        ctx.fillText(vl.text, vl.x, vl.y);
      }
      ctx.restore();
    }
    ctx.restore();

    if (proofFrame.formulaMain) {
      drawRichMath(ctx, proofFrame.formulaMain, {
        cx: centerX,
        cy: stageCenterY + 260,
        baseSize: 54,
        maxWidth: 860,
        inkColor: palette.ink,
        accentColor: palette.accent,
        accentPart: slide.accentPart,
        alpha: enter,
        notationMode,
      });
    }
    if (proofFrame.note) {
      drawPill(
        ctx,
        proofFrame.note,
        centerX,
        stageCenterY + 365,
        palette.accentSoft,
        palette.accent,
        palette.accent,
        32,
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  } else if (slide.layout === "stats_chart") {
    const chart = resolveStatsChartData(slide);
    const board = { x: 110, y: stageCenterY - 360, w: 860, h: 525 };
    const growP = easeOutCubic(Math.min(1, progress / 0.58));
    const resolveCol = (role?: DiagramColorRole) =>
      role === "secondary"
        ? palette.secondaryAccent
        : role === "ink"
          ? palette.ink
          : role === "muted"
            ? palette.muted
            : palette.accent;

    ctx.save();
    ctx.globalAlpha = enter;
    drawRoundedRect(ctx, board.x, board.y, board.w, board.h, 30);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    if (chart.mode === "bar_chart") {
      const items = (chart.items && chart.items.length > 0 ? chart.items : [{ label: "أ", value: 10 }, { label: "ب", value: 18 }]).slice(0, 6);
      const maxVal = Math.max(1, ...items.map((it) => Number(it.value) || 0));
      const meanVal = items.reduce((s, it) => s + (Number(it.value) || 0), 0) / items.length;
      const baseY = board.y + board.h - 76;
      const maxBarH = board.h - 165;
      const slotW = (board.w - 110) / items.length;
      const barW = Math.min(92, slotW * 0.58);
      const meanY = baseY - (meanVal / maxVal) * maxBarH;

      ctx.strokeStyle = palette.muted;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(board.x + 55, baseY);
      ctx.lineTo(board.x + board.w - 55, baseY);
      ctx.stroke();

      items.forEach((it, idx) => {
        const val = Number(it.value) || 0;
        const h = Math.max(4, (val / maxVal) * maxBarH * growP);
        const bx = board.x + 55 + idx * slotW + (slotW - barW) / 2;
        const by = baseY - h;
        const col = resolveCol(it.colorRole || (idx % 2 === 0 ? "accent" : "secondary"));
        ctx.save();
        drawRoundedRect(ctx, bx, by, barW, h, 12);
        ctx.fillStyle = col;
        ctx.globalAlpha = enter * 0.86;
        ctx.fill();
        ctx.globalAlpha = enter;
        ctx.fillStyle = col;
        ctx.font = `800 24px "IBM Plex Mono", monospace`;
        ctx.textAlign = "center";
        ctx.fillText(String(Math.round(val * growP * 10) / 10), bx + barW / 2, by - 14);
        ctx.fillStyle = palette.ink;
        ctx.font = `700 24px ${fontPair.canvasSans}`;
        ctx.fillText(it.label, bx + barW / 2, baseY + 34);
        ctx.restore();
      });

      if (chart.showMeanLine && progress > 0.4) {
        const mp = easeOutCubic((progress - 0.4) / 0.2);
        ctx.save();
        ctx.globalAlpha = enter * mp;
        ctx.strokeStyle = "#EF4444";
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 7]);
        ctx.beginPath();
        ctx.moveTo(board.x + 55, meanY);
        ctx.lineTo(board.x + board.w - 55, meanY);
        ctx.stroke();
        ctx.setLineDash([]);
        drawRoundedRect(ctx, board.x + board.w - 235, meanY - 34, 175, 30, 10);
        ctx.fillStyle = "#EF4444";
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `800 18px ${fontPair.canvasSans}`;
        ctx.textAlign = "center";
        ctx.fillText(`المتوسط: ${meanVal.toFixed(1)}`, board.x + board.w - 147, meanY - 14);
        ctx.restore();
      }
    } else if (chart.mode === "pie_chart") {
      const items = (chart.items && chart.items.length > 0 ? chart.items : [{ label: "أ", value: 50 }, { label: "ب", value: 50 }]).slice(0, 5);
      const total = Math.max(1, items.reduce((s, it) => s + Math.max(0.1, Number(it.value) || 0), 0));
      const cxP = board.x + board.w * 0.34;
      const cyP = board.y + board.h * 0.5;
      const r = 168;
      const pieCols = [palette.accent, palette.secondaryAccent, palette.ink, "#10B981", "#F59E0B"];
      let curA = -Math.PI / 2;
      const sweepMax = Math.PI * 2 * growP;

      items.forEach((it, idx) => {
        const frac = Math.max(0.01, Number(it.value) || 0) / total;
        const span = frac * sweepMax;
        const col = pieCols[idx % pieCols.length];
        ctx.beginPath();
        ctx.moveTo(cxP, cyP);
        ctx.arc(cxP, cyP, r, curA, curA + span);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = palette.cardBg;
        ctx.stroke();
        curA += span;

        const ly = board.y + 100 + idx * 72;
        const lx = board.x + board.w * 0.62;
        const pct = Math.round(((Number(it.value) || 0) / total) * 100);
        drawRoundedRect(ctx, lx, ly, 280, 56, 16);
        ctx.fillStyle = palette.bgSecondary;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = palette.cardBorder;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(lx + 252, ly + 28, 8, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.fillStyle = palette.ink;
        ctx.font = `700 22px ${fontPair.canvasSans}`;
        ctx.textAlign = "right";
        ctx.fillText(it.label, lx + 234, ly + 30);
        ctx.fillStyle = col;
        ctx.font = `800 22px "IBM Plex Mono", monospace`;
        ctx.textAlign = "left";
        ctx.fillText(`${pct}%`, lx + 18, ly + 30);
      });
      ctx.beginPath();
      ctx.arc(cxP, cyP, 72, 0, Math.PI * 2);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
    } else if (chart.mode === "probability_tree") {
      const branches = (chart.treeBranches || []).slice(0, 2);
      const rootX = board.x + 120;
      const rootY = board.y + board.h / 2;
      const midX = board.x + 410;
      const leafX = board.x + 715;
      const midOffsets = [-115, 115];
      const leafOffsets = [-55, 55];

      ctx.beginPath();
      ctx.arc(rootX, rootY, 38, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `800 22px ${fontPair.canvasSans}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(chart.treeRootLabel || "البداية", rootX, rootY);

      branches.forEach((br, bIdx) => {
        const my = rootY + (midOffsets[bIdx] ?? 0);
        const brCol = bIdx === 0 ? palette.accent : palette.secondaryAccent;
        const p1 = easeOutCubic(Math.min(1, progress / 0.35));
        const mxCur = rootX + (midX - rootX) * p1;
        const myCur = rootY + (my - rootY) * p1;
        ctx.strokeStyle = brCol;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(rootX + 38, rootY);
        ctx.lineTo(mxCur, myCur);
        ctx.stroke();

        drawRoundedRect(ctx, (rootX + midX) / 2 - 36, (rootY + my) / 2 - 18, 72, 32, 10);
        ctx.fillStyle = palette.cardBg;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = brCol;
        ctx.stroke();
        ctx.fillStyle = brCol;
        ctx.font = `800 20px "IBM Plex Mono", monospace`;
        ctx.fillText(br.prob, (rootX + midX) / 2, (rootY + my) / 2);

        if (p1 > 0.65) {
          drawRoundedRect(ctx, midX - 58, my - 26, 116, 52, 16);
          ctx.fillStyle = palette.bgSecondary;
          ctx.fill();
          ctx.strokeStyle = brCol;
          ctx.stroke();
          ctx.fillStyle = palette.ink;
          ctx.font = `800 22px ${fontPair.canvasSans}`;
          ctx.fillText(br.label, midX, my);
        }

        (br.children || []).slice(0, 2).forEach((ch, cIdx) => {
          const ly = my + (leafOffsets[cIdx] ?? 0);
          const p2 = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.35) / 0.4)));
          if (p2 <= 0.05) return;
          ctx.save();
          ctx.globalAlpha = enter * p2;
          ctx.strokeStyle = palette.muted;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(midX + 58, my);
          ctx.lineTo(midX + 58 + (leafX - (midX + 58)) * p2, my + (ly - my) * p2);
          ctx.stroke();
          ctx.fillStyle = palette.muted;
          ctx.font = `700 19px "IBM Plex Mono", monospace`;
          ctx.fillText(ch.prob, (midX + 58 + leafX) / 2, (my + ly) / 2 - 14);
          if (p2 > 0.7) {
            drawRoundedRect(ctx, leafX - 58, ly - 22, 128, 44, 14);
            ctx.fillStyle = palette.accentSoft;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = brCol;
            ctx.stroke();
            ctx.fillStyle = palette.ink;
            ctx.font = `800 20px "IBM Plex Mono", monospace`;
            ctx.fillText(ch.outcome || ch.label, leafX + 6, ly);
          }
          ctx.restore();
        });
      });
    } else {
      const m = chart.matrixA || [["3", "2"], ["1", "4"]];
      const diag1P = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.18) / 0.28)));
      const diag2P = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.42) / 0.28)));
      const cxM = board.x + board.w / 2;
      const cyM = board.y + board.h * 0.44;
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cxM - 155, cyM - 135);
      ctx.lineTo(cxM - 185, cyM - 135);
      ctx.lineTo(cxM - 185, cyM + 135);
      ctx.lineTo(cxM - 155, cyM + 135);
      ctx.moveTo(cxM + 155, cyM - 135);
      ctx.lineTo(cxM + 185, cyM - 135);
      ctx.lineTo(cxM + 185, cyM + 135);
      ctx.lineTo(cxM + 155, cyM + 135);
      ctx.stroke();

      if (diag1P > 0.05) {
        ctx.save();
        ctx.globalAlpha = enter * 0.28 * diag1P;
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 24;
        ctx.beginPath();
        ctx.moveTo(cxM - 90, cyM - 65);
        ctx.lineTo(cxM + 90, cyM + 65);
        ctx.stroke();
        ctx.restore();
      }
      if (diag2P > 0.05) {
        ctx.save();
        ctx.globalAlpha = enter * 0.28 * diag2P;
        ctx.strokeStyle = palette.secondaryAccent;
        ctx.lineWidth = 24;
        ctx.beginPath();
        ctx.moveTo(cxM + 90, cyM - 65);
        ctx.lineTo(cxM - 90, cyM + 65);
        ctx.stroke();
        ctx.restore();
      }
      ctx.font = `800 68px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = r === c ? palette.accent : palette.secondaryAccent;
          ctx.fillText(m[r]?.[c] ?? "0", cxM + (c === 0 ? -90 : 90), cyM + (r === 0 ? -52 : 66));
        }
      }
      if (chart.matrixOpLabel) {
        drawPill(ctx, chart.matrixOpLabel, cxM - 120, board.y + board.h - 68, palette.bgSecondary, palette.ink, palette.cardBorder, 28, enter, notationMode, palette.accent, fontPair.canvasSans);
      }
      if (chart.matrixResult && progress > 0.65) {
        drawPill(ctx, `= ${chart.matrixResult}`, cxM + 200, board.y + board.h - 68, palette.accent, "#FFFFFF", undefined, 32, enter, notationMode, "#FFFFFF", fontPair.canvasSans);
      }
    }
    ctx.restore();

    if (slide.mainExpression) {
      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: stageCenterY + 255,
        baseSize: 52,
        maxWidth: 860,
        inkColor: palette.ink,
        accentColor: palette.accent,
        alpha: enter,
        notationMode,
      });
    }
    if (chart.note) {
      drawPill(ctx, chart.note, centerX, stageCenterY + 360, palette.accentSoft, palette.accent, palette.accent, 32, enter, notationMode, palette.accent, fontPair.canvasSans);
    }
  } else if (slide.layout === "viral_puzzle") {
    const vp = resolveViralPuzzleData(slide);
    const revealAns = progress >= 0.72;
    const revealPop = easeOutBack(Math.max(0, Math.min(1, (progress - 0.72) / 0.2)));
    const baseTop = stageCenterY - 350;

    if (vp.mode === "pemdas_trap") {
      drawRoundedRect(ctx, 96, baseTop, CANVAS_WIDTH - 192, 180, 34);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();
      drawRichMath(ctx, vp.rows?.[0]?.expr || slide.mainExpression || "6 \\div 2(1+2)", {
        cx: centerX,
        cy: baseTop + 90,
        baseSize: 76,
        maxWidth: 780,
        inkColor: palette.ink,
        accentColor: palette.accent,
        alpha: enter,
        notationMode,
      });

      const trapP = easeOutCubic(Math.min(1, (progress - 0.25) / 0.22));
      // Right card (Trap) & Left card (Correct)
      ctx.save();
      ctx.globalAlpha = enter * trapP;
      drawRoundedRect(ctx, 560, baseTop + 215, 424, 195, 28);
      ctx.fillStyle = "#FEF2F2";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#EF4444";
      ctx.stroke();
      ctx.fillStyle = "#DC2626";
      ctx.font = `800 28px ${fontPair.canvasSans}`;
      ctx.textAlign = "center";
      ctx.fillText("الفخ الشائع ❌", 772, baseTop + 265);
      ctx.fillStyle = "#991B1B";
      ctx.font = `800 64px "IBM Plex Mono", monospace`;
      ctx.fillText(vp.trapAnswer || "1", 772, baseTop + 345);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = enter * (revealAns ? 1 : 0.45);
      drawRoundedRect(ctx, 96, baseTop + 215, 424, 195, 28);
      ctx.fillStyle = revealAns ? "#ECFDF5" : palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = revealAns ? "#10B981" : palette.cardBorder;
      ctx.stroke();
      ctx.fillStyle = revealAns ? "#059669" : palette.muted;
      ctx.font = `800 28px ${fontPair.canvasSans}`;
      ctx.textAlign = "center";
      ctx.fillText("الحل الصحيح ✅", 308, baseTop + 265);
      ctx.fillStyle = revealAns ? "#065F46" : palette.muted;
      ctx.font = `800 64px "IBM Plex Mono", monospace`;
      ctx.fillText(revealAns ? vp.correctAnswer : "?", 308, baseTop + 345);
      ctx.restore();
    } else if (vp.mode === "matchstick_riddle") {
      drawRoundedRect(ctx, 96, baseTop, CANVAS_WIDTH - 192, 410, 34);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = palette.muted;
      ctx.font = `700 26px ${fontPair.canvasSans}`;
      ctx.fillText("قبل التحريك", centerX, baseTop + 56);
      ctx.fillStyle = "#F59E0B";
      ctx.font = `800 84px "IBM Plex Mono", monospace`;
      ctx.fillText(vp.matchBefore || "6 + 4 = 4", centerX, baseTop + 135);

      if (vp.matchMoveNote) {
        drawPill(ctx, vp.matchMoveNote, centerX, baseTop + 220, palette.accentSoft, palette.accent, palette.accent, 28, enter, notationMode, palette.accent, fontPair.canvasSans);
      }

      ctx.save();
      ctx.globalAlpha = enter * (revealAns ? 1 : 0.28);
      ctx.fillStyle = "#10B981";
      ctx.font = `700 26px ${fontPair.canvasSans}`;
      ctx.fillText("الحل ✅", centerX, baseTop + 292);
      ctx.font = `800 80px "IBM Plex Mono", monospace`;
      ctx.fillText(revealAns ? (vp.matchAfter || vp.correctAnswer) : "? ? ?", centerX, baseTop + 362);
      ctx.restore();
    } else {
      const rows = (vp.rows || []).slice(0, 4);
      rows.forEach((row, rIdx) => {
        const rowP = easeOutCubic(Math.max(0, Math.min(1, (progress - rIdx * 0.14) / 0.22)));
        const ry = baseTop + rIdx * 116 + (1 - rowP) * 16;
        const showRes = row.isQuestion && revealAns ? vp.correctAnswer : row.result;
        ctx.save();
        ctx.globalAlpha = enter * rowP;
        drawRoundedRect(ctx, 96, ry, CANVAS_WIDTH - 192, 98, 26);
        ctx.fillStyle = row.isQuestion ? palette.accentSoft : palette.cardBg;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = row.isQuestion ? palette.accent : palette.cardBorder;
        ctx.stroke();

        ctx.font = `800 50px "IBM Plex Mono", monospace`;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillStyle = palette.ink;
        ctx.fillText(row.expr, 134, ry + 49);
        ctx.textAlign = "right";
        ctx.fillStyle = palette.accent;
        ctx.fillText(`= ${showRes}`, CANVAS_WIDTH - 134, ry + 49);
        ctx.restore();
      });
    }

    if (vp.debateHint) {
      drawPill(ctx, vp.debateHint, centerX, baseTop + 495, palette.cardBg, palette.ink, palette.cardBorder, 30, enter * (0.9 + 0.1 * revealPop), notationMode, palette.accent, fontPair.canvasSans);
    }
  } else if (slide.layout === "pause_challenge") {
    const pc = resolvePauseChallengeData(slide);
    const ph = computePauseChallengePhase(progress);
    const freezeScale = 1 + 0.045 * ph.freezePulse;
    const baseTop = stageCenterY - 340;

    ctx.save();
    if (ph.phase === "pause_freeze") {
      ctx.translate(centerX, baseTop + 36);
      ctx.scale(freezeScale, freezeScale);
      ctx.translate(-centerX, -(baseTop + 36));
    }
    drawPill(
      ctx,
      ph.phase === "reveal" ? "✅ الإجابة الصحيحة" : `⏸️ ${pc.pausePrompt || "أوقف الفيديو الآن واحسبها!"}`,
      centerX,
      baseTop + 36,
      ph.phase === "pause_freeze" ? "#EF4444" : ph.phase === "reveal" ? "#10B981" : palette.accent,
      "#FFFFFF",
      undefined,
      34,
      enter,
      notationMode,
      "#FFFFFF",
      fontPair.canvasDisplay
    );
    ctx.restore();

    drawRoundedRect(ctx, 96, baseTop + 95, CANVAS_WIDTH - 192, 240, 34);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ph.phase === "pause_freeze" ? "#EF4444" : palette.cardBorder;
    ctx.stroke();

    drawRichMath(ctx, pc.questionExpr, {
      cx: centerX,
      cy: baseTop + (ph.phase === "pause_freeze" ? 180 : 215),
      baseSize: 82,
      maxWidth: 780,
      inkColor: palette.ink,
      accentColor: palette.accent,
      accentPart: slide.accentPart,
      alpha: enter,
      notationMode,
    });

    if (ph.phase === "pause_freeze") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(centerX, baseTop + 280, 48, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(239,68,68,0.12)";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#EF4444";
      ctx.stroke();
      ctx.fillStyle = "#EF4444";
      ctx.font = `800 52px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(ph.countdownDigit), centerX, baseTop + 282);
      ctx.restore();
    }

    if (ph.phase === "reveal") {
      ctx.save();
      ctx.globalAlpha = ph.revealAlpha;
      drawRoundedRect(ctx, 96, baseTop + 370, CANVAS_WIDTH - 192, 185, 28);
      ctx.fillStyle = "#ECFDF5";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#10B981";
      ctx.stroke();
      drawRichMath(ctx, pc.revealAnswer, {
        cx: centerX,
        cy: baseTop + 435,
        baseSize: 64,
        maxWidth: 760,
        inkColor: "#065F46",
        accentColor: "#059669",
        alpha: ph.revealAlpha,
        notationMode,
      });
      if (pc.revealRule) {
        ctx.fillStyle = "#047857";
        ctx.font = `700 28px ${fontPair.canvasSans}`;
        ctx.textAlign = "center";
        ctx.fillText(pc.revealRule, centerX, baseTop + 515);
      }
      ctx.restore();
    }
  } else if (slide.layout === "geometry_construction" && slide.visualData?.geometryConstruction) {
    const gc = slide.visualData.geometryConstruction;
    const board = { x: 64, y: stageCenterY - 385, w: 952, h: 660 };
    drawGeometryConstructionBoard(ctx, {
      board,
      data: gc,
      progress,
      elapsedSec: slideElapsedSec,
      palette,
      visualStyle,
      lang: visualStyle?.studioLanguage || "ar",
      fontSans: fontPair.canvasSans,
    });
    if (slide.mainExpression) {
      drawRichMath(ctx, slide.mainExpression, {
        cx: centerX,
        cy: stageCenterY + 325,
        baseSize: 50,
        maxWidth: 880,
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
        stageCenterY + 410,
        palette.accentSoft,
        palette.accent,
        palette.accent,
        32,
        enter,
        notationMode,
        palette.accent,
        fontPair.canvasSans
      );
    }
  }

  ctx.restore();

  // 3B. Impact Reveal Micro-Flash Overlay
  if (impactShake.flashAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = impactShake.flashAlpha;
    ctx.fillStyle = isDarkStage ? "#FFFFFF" : palette.accent;
    ctx.fillRect(0, 0, spec.width, spec.height);
    ctx.restore();
  }

  // 3C. Audio-Reactive 16-Bar Studio Equalizer
  if (shouldShowAudioSpectrum(motionStyle, visualStyle?.audioVisualizer)) {
    const spectrumBars = computeAudioSpectrumBars(liveVoicePulse, ambientT, 16);
    const isVert = spec.id === "9:16";
    const eqW = isVert ? 390 : 320;
    const eqH = isVert ? 54 : 28;
    const eqTop = isVert ? 1692 : 988;
    const eqLeft = (spec.width - eqW) / 2 + 8;
    const usableW = eqW - 16;
    const barW = isVert ? 12 : 9;
    const maxBarH = isVert ? 50 : 24;
    const step = (usableW - barW) / 15;
    const centerY = eqTop + eqH / 2;

    ctx.save();
    spectrumBars.forEach((val, bIdx) => {
      const barH = Math.max(6, Math.round(val * maxBarH));
      const bx = eqLeft + bIdx * step;
      const by = centerY - barH / 2;
      const isMid = bIdx >= 5 && bIdx <= 10;
      const barCol = isMid ? palette.accent : palette.secondaryAccent;
      ctx.globalAlpha = 0.45 + 0.55 * val;
      if (val > 0.62) {
        ctx.shadowColor = barCol;
        ctx.shadowBlur = 10;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fillStyle = barCol;
      drawRoundedRect(ctx, bx, by, barW, barH, barW / 2);
      ctx.fill();
    });
    ctx.restore();
  }

  // 4. Synchronized Word-by-Word Arabic Captions (Optional & Customizable)
  if (overlay.showCaptions && !slide.hideCaption) {
    drawKaraokeCaptions(ctx, slide.narration, cueState.activeWordIdx, palette, spec, {
      ...overlay,
      isPaperDarkCapsule: slide.theme === "paper" && !brand.customTheme?.enabled,
      sansFont: fontPair.canvasSans,
    });
  }

  // 5. Overall Progress Bar: Continuous Bottom, Segmented Top Story Bars, or Top Thin Line + Chapter Ticks
  if (overlay.showProgressBar) {
    ctx.save();
    const showChapterTicks = visualStyle?.showChapterBumpers !== false && totalSlides > 2;
    const drawTicksOnLinearBar = (barX: number, barY: number, barW: number, barH: number) => {
      if (!showChapterTicks) return;
      const durations = (allSlides || []).map((s) =>
        Math.max(0.5, getEffectiveSlideDuration(s, brand.audioSettings))
      );
      const totalD = durations.reduce((a, b) => a + b, 0) || totalSlides;
      let acc = 0;
      for (let i = 0; i < totalSlides - 1; i++) {
        acc += durations[i] ?? 1;
        const frac = allSlides?.length ? acc / totalD : (i + 1) / totalSlides;
        const tx = barX + barW * frac;
        ctx.fillStyle = palette.bg;
        ctx.fillRect(tx - 2, barY - 2, 4, barH + 4);
      }
    };

    if (overlay.progressBarStyle === "segments") {
      const segCount = Math.max(1, totalSlides);
      const gap = segCount > 14 ? 5 : 9;
      const trackW = spec.width - spec.progressMarginX * 2;
      const segW = Math.max(8, (trackW - gap * (segCount - 1)) / segCount);
      const barY = spec.id === "9:16" ? 34 : 18;
      for (let i = 0; i < segCount; i++) {
        const sx = spec.progressMarginX + i * (segW + gap);
        drawRoundedRect(ctx, sx, barY, segW, 8, 4);
        ctx.fillStyle = palette.cardBorder;
        ctx.fill();

        const ratio = i < slideIndex ? 1 : i === slideIndex ? progress : 0;
        if (ratio > 0) {
          drawRoundedRect(ctx, sx, barY, Math.max(4, segW * ratio), 8, 4);
          ctx.fillStyle = palette.accent;
          ctx.fill();
        }
      }
    } else if (overlay.progressBarStyle === "top_line") {
      const trackW = spec.width - spec.progressMarginX * 2;
      const barY = spec.id === "9:16" ? 34 : 18;
      const overallProgress = (slideIndex + progress) / Math.max(1, totalSlides);
      drawRoundedRect(ctx, spec.progressMarginX, barY, trackW, 7, 3.5);
      ctx.fillStyle = palette.cardBorder;
      ctx.fill();
      const fillW = Math.max(7, trackW * overallProgress);
      drawRoundedRect(ctx, spec.progressMarginX, barY, fillW, 7, 3.5);
      ctx.fillStyle = palette.accent;
      ctx.fill();
      drawTicksOnLinearBar(spec.progressMarginX, barY, trackW, 7);
    } else {
      const trackW = spec.width - spec.progressMarginX * 2;
      ctx.fillStyle = palette.cardBorder;
      ctx.fillRect(spec.progressMarginX, spec.progressY, trackW, 6);
      ctx.fillStyle = palette.accent;
      const overallProgress = (slideIndex + progress) / Math.max(1, totalSlides);
      ctx.fillRect(spec.progressMarginX, spec.progressY, trackW * overallProgress, 6);
      drawTicksOnLinearBar(spec.progressMarginX, spec.progressY, trackW, 6);
    }
    ctx.restore();
  }

  // 5B. Chapter Bumper Pill on New Section Entry (first ~1.2s)
  if (visualStyle?.showChapterBumpers !== false && totalSlides >= 3) {
    const prevKicker = slideIndex > 0 ? (allSlides?.[slideIndex - 1]?.kicker || "").trim() : "";
    const curKicker = (slide.kicker || slide.title || "").trim();
    const isChapterBoundary =
      slideIndex === 0 ||
      (curKicker && curKicker !== prevKicker) ||
      slide.layout === "pause_challenge" ||
      slide.layout === "find_mistake" ||
      slide.layout === "challenge_outro";

    if (isChapterBoundary && slideElapsedSec <= 1.25 && curKicker) {
      const bumpIn = easeOutCubic(Math.min(1, slideElapsedSec / 0.28));
      const bumpOut = slideElapsedSec > 0.92 ? 1 - easeOutCubic((slideElapsedSec - 0.92) / 0.33) : 1;
      const bumpAlpha = Math.max(0, Math.min(1, bumpIn * bumpOut));
      if (bumpAlpha > 0.02) {
        const chapterLabel = `الفصل ${String(slideIndex + 1).padStart(2, "0")} • ${curKicker}`;
        const bumpY = (spec.id === "9:16" ? 76 : 46) - (1 - bumpIn) * 18;
        drawPill(
          ctx,
          chapterLabel,
          spec.width / 2,
          bumpY,
          palette.cardBg,
          palette.accent,
          palette.accent,
          spec.id === "16:9" ? 20 : 22,
          bumpAlpha * 0.95,
          notationMode,
          palette.accent,
          fontPair.canvasDisplay
        );
      }
    }
  }

  // 5C. Pinned Core Rule / Given Equation Badge across middle solving slides
  if (
    visualStyle?.showPinnedFormula &&
    allSlides &&
    slideIndex >= 1 &&
    slide.layout !== "hero_hook" &&
    slide.layout !== "challenge_outro" &&
    slide.layout !== "pause_challenge"
  ) {
    const refSlide =
      allSlides
        .slice(0, Math.min(2, slideIndex))
        .find((s) => (s.mainExpression || "").trim().length > 0) || null;
    const pinnedExpr = (refSlide?.mainExpression || "").trim();
    if (pinnedExpr && pinnedExpr !== (slide.mainExpression || "").trim()) {
      const logoPos = brand.logoSettings?.position || "top_left";
      const badgeW = spec.id === "16:9" ? 370 : 320;
      const badgeH = spec.id === "16:9" ? 96 : 92;
      const pinX = spec.id === "16:9" ? 44 : 40;
      const pinY =
        spec.id === "16:9"
          ? logoPos === "top_left"
            ? 122
            : 112
          : logoPos === "top_left"
            ? 248
            : 132;

      ctx.save();
      ctx.globalAlpha = 0.92 * enter;
      drawRoundedRect(ctx, pinX, pinY, badgeW, badgeH, 20);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();

      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.direction = "rtl";
      ctx.font = `700 17px ${fontPair.canvasSans}`;
      ctx.fillStyle = palette.accent;
      ctx.fillText("📌 القاعدة المرجعية", pinX + badgeW - 18, pinY + 24, badgeW - 36);

      drawRichMath(ctx, pinnedExpr, {
        cx: pinX + badgeW / 2,
        cy: pinY + 62,
        baseSize: 28,
        maxWidth: badgeW - 32,
        inkColor: palette.ink,
        accentColor: palette.accent,
        alpha: 0.95 * enter,
        notationMode,
      });
      ctx.restore();
    }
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
        Math.min(1, callPop),
        notationMode,
        palette.badgeText,
        fontPair.canvasDisplay
      );
    }

    ctx.restore();
  }

  // 6B. Teacher Freehand Pen / Laser Annotations Overlay
  if (slide.freehandStrokes && slide.freehandStrokes.length > 0) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const st of slide.freehandStrokes) {
      if (!st.points || st.points.length < 2) continue;
      if (st.isLaser) {
        ctx.save();
        ctx.globalAlpha = 0.32;
        ctx.strokeStyle = st.color;
        ctx.lineWidth = (st.width || 8) + 12;
        ctx.beginPath();
        ctx.moveTo((st.points[0].xPct / 100) * spec.width, (st.points[0].yPct / 100) * spec.height);
        for (let i = 1; i < st.points.length; i++) {
          ctx.lineTo((st.points[i].xPct / 100) * spec.width, (st.points[i].yPct / 100) * spec.height);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width || 8;
      ctx.beginPath();
      ctx.moveTo((st.points[0].xPct / 100) * spec.width, (st.points[0].yPct / 100) * spec.height);
      for (let i = 1; i < st.points.length; i++) {
        ctx.lineTo((st.points[i].xPct / 100) * spec.width, (st.points[i].yPct / 100) * spec.height);
      }
      ctx.stroke();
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

  // 8. Teacher PiP Corner Bubble Overlay
  if (brand.visualStyle?.pipOverlay?.enabled && pipMediaElement) {
    const pip = brand.visualStyle.pipOverlay;
    const sizePx = Math.round(spec.width * (Math.max(14, Math.min(34, pip.sizePct || 22)) / 100));
    const pad = 44;
    const px =
      pip.position === "top_left" || pip.position === "bottom_left"
        ? pad
        : spec.width - pad - sizePx;
    const py =
      pip.position === "top_left" || pip.position === "top_right"
        ? pad + 70
        : spec.height - pad - 120 - sizePx;

    ctx.save();
    if (pip.borderGlow !== false) {
      ctx.shadowColor = palette.accent;
      ctx.shadowBlur = 20;
    }
    drawRoundedRect(
      ctx,
      px,
      py,
      sizePx,
      sizePx,
      pip.shape === "rounded" ? 28 : sizePx / 2
    );
    ctx.save();
    ctx.clip();
    try {
      ctx.drawImage(pipMediaElement, px, py, sizePx, sizePx);
    } catch {
      // Ignore unready video frame
    }
    ctx.restore();
    ctx.lineWidth = 4;
    ctx.strokeStyle = palette.accent;
    ctx.stroke();
    ctx.restore();
  }

  // 9. Seamless Loop End-of-Last-Slide Bridge (fallback vignette when no scratch canvas crossfade runs)
  if (brand.visualStyle?.seamlessLoop && slideIndex === totalSlides - 1 && progress > 0.88) {
    const bridgeAlpha = ((progress - 0.88) / 0.12) * 0.25;
    ctx.save();
    ctx.globalAlpha = bridgeAlpha;
    const g = ctx.createRadialGradient(
      spec.width / 2,
      spec.height / 2,
      spec.width * 0.28,
      spec.width / 2,
      spec.height / 2,
      spec.width * 0.72
    );
    g.addColorStop(0, "transparent");
    g.addColorStop(1, palette.bg);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, spec.width, spec.height);
    ctx.restore();
  }
}

export function renderYoutubeEndScreenFrame(
  ctx: CanvasRenderingContext2D,
  lastSlide: MathSlide | undefined,
  brand: ChannelBrand,
  elapsedSec: number,
  totalEndDur: number,
  avatarImage?: HTMLImageElement | null,
  aspectRatio?: VideoAspectRatio
) {
  const spec = getAspectRatioSpec(aspectRatio || "16:9");
  const palette = resolveSlidePalette(
    lastSlide?.theme || "navy",
    brand.customTheme,
    brand.visualStyle
  );
  const fontPair = resolveFontFamilies(brand.visualStyle?.fontPreset);
  const enter = easeOutCubic(Math.min(1, elapsedSec / 0.5));
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.4);

  // 1. Background
  const grad = ctx.createLinearGradient(0, 0, spec.width, spec.height);
  grad.addColorStop(0, palette.bg);
  grad.addColorStop(1, palette.bgSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, spec.width, spec.height);

  // Subtle ambient glow orbs
  ctx.save();
  const g1 = ctx.createRadialGradient(spec.width * 0.22, spec.height * 0.25, 20, spec.width * 0.22, spec.height * 0.25, 620);
  g1.addColorStop(0, palette.accentSoft);
  g1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, spec.width, spec.height);

  const g2 = ctx.createRadialGradient(spec.width * 0.78, spec.height * 0.75, 20, spec.width * 0.78, spec.height * 0.75, 620);
  g2.addColorStop(0, palette.accentSoft);
  g2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, spec.width, spec.height);
  ctx.restore();

  // 2. Top Channel Header & Thank You
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  ctx.font = `800 54px ${fontPair.canvasDisplay}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText("شكراً لمتابعتك • واصل رحلة الإتقان", spec.width / 2, 118);

  ctx.font = `600 28px ${fontPair.canvasSans}`;
  ctx.fillStyle = palette.muted;
  ctx.fillText(
    `${brand.channelName?.trim() || "استوديو الرياضيات"} — اختر خطوتك القادمة`,
    spec.width / 2,
    176
  );
  ctx.restore();

  // 3. Two YouTube 16:9 End Screen Element Slots (safe coordinates matching YouTube Studio End Screen)
  const cardW = 590;
  const cardH = 332;
  const cardY = 278;
  const leftCardX = 110;
  const rightCardX = spec.width - 110 - cardW;

  const drawEndCard = (x: number, title: string, subtitle: string, badge: string) => {
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.shadowColor = "rgba(15, 23, 42, 0.25)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    drawRoundedRect(ctx, x, cardY, cardW, cardH, 28);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = 3;
    ctx.strokeStyle = palette.accent;
    ctx.stroke();

    // Corner inner frame indicating drop zone for YouTube video element
    ctx.save();
    ctx.setLineDash([12, 10]);
    drawRoundedRect(ctx, x + 18, cardY + 18, cardW - 36, cardH - 36, 20);
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    drawPill(
      ctx,
      badge,
      x + cardW / 2,
      cardY + 68,
      palette.accentSoft,
      palette.accent,
      palette.accent,
      20,
      enter,
      brand.notationMode || "latin",
      palette.accent,
      fontPair.canvasSans
    );

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.font = `800 32px ${fontPair.canvasDisplay}`;
    ctx.fillStyle = palette.ink;
    ctx.fillText(title, x + cardW / 2, cardY + cardH / 2 + 12, cardW - 64);

    ctx.font = `600 22px ${fontPair.canvasSans}`;
    ctx.fillStyle = palette.muted;
    ctx.fillText(subtitle, x + cardW / 2, cardY + cardH / 2 + 64, cardW - 64);
    ctx.restore();
  };

  drawEndCard(leftCardX, "فيديو مقترح لك", "يُضاف تلقائياً من يوتيوب هنا", "▶ الدرس التالي");
  drawEndCard(rightCardX, "قائمة الدروس الكاملة", "جميع شروحات الرياضيات بالترتيب", "📚 السلسلة");

  // 4. Center Subscribe Circle Element Safe Zone
  const subCx = spec.width / 2;
  const subCy = 776;
  const subR = 108 + pulse * 4;
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.beginPath();
  ctx.arc(subCx, subCy, subR + 14, 0, Math.PI * 2);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 4;
  ctx.globalAlpha = (0.35 + 0.4 * pulse) * enter;
  ctx.stroke();

  ctx.globalAlpha = enter;
  ctx.beginPath();
  ctx.arc(subCx, subCy, 98, 0, Math.PI * 2);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = palette.accent;
  ctx.stroke();

  if (avatarImage && avatarImage.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(subCx, subCy, 90, 0, Math.PI * 2);
    ctx.clip();
    const fit = Math.max(180 / avatarImage.naturalWidth, 180 / avatarImage.naturalHeight);
    const dw = avatarImage.naturalWidth * fit;
    const dh = avatarImage.naturalHeight * fit;
    ctx.drawImage(avatarImage, subCx - dw / 2, subCy - dh / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 54px "IBM Plex Mono", monospace`;
    ctx.fillStyle = palette.accent;
    ctx.fillText((brand.avatarText || "M").slice(0, 3).toUpperCase(), subCx, subCy + 2);
  }

  drawPill(
    ctx,
    "🔔 اشترك في القناة الآن",
    subCx,
    subCy + 142,
    palette.accent,
    "#FFFFFF",
    undefined,
    24,
    enter,
    brand.notationMode || "latin",
    "#FFFFFF",
    fontPair.canvasDisplay
  );

  // Subtle end-screen countdown bar
  const remainFrac = Math.max(0, 1 - elapsedSec / Math.max(0.5, totalEndDur));
  drawRoundedRect(ctx, spec.width / 2 - 220, spec.height - 52, 440, 8, 4);
  ctx.fillStyle = palette.cardBorder;
  ctx.fill();
  drawRoundedRect(ctx, spec.width / 2 - 220, spec.height - 52, Math.max(8, 440 * remainFrac), 8, 4);
  ctx.fillStyle = palette.accent;
  ctx.fill();
  ctx.restore();
}

