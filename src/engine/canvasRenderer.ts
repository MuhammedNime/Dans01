import type { ChannelBrand, MathSlide, SlideTheme } from "../types";
import { drawRichMath, localizeMathString } from "./mathNotation";
import { computeMorphFrame } from "./morphTimeline";

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;

interface ThemePalette {
  bg: string;
  bgSecondary: string;
  ink: string;
  muted: string;
  subtle: string;
  accent: string;
  accentSoft: string;
  secondaryAccent: string;
  cardBg: string;
  cardBorder: string;
  badgeBg: string;
  badgeText: string;
  gridLine: string;
}

const PALETTES: Record<SlideTheme, ThemePalette> = {
  light: {
    bg: "#F2F2F0",
    bgSecondary: "#E6E6E2",
    ink: "#111214",
    muted: "#64676E",
    subtle: "#9CA0A8",
    accent: "#E63928",
    accentSoft: "rgba(230, 57, 40, 0.12)",
    secondaryAccent: "#0284C7",
    cardBg: "#FFFFFF",
    cardBorder: "rgba(17, 18, 20, 0.1)",
    badgeBg: "#E63928",
    badgeText: "#FFFFFF",
    gridLine: "rgba(17, 18, 20, 0.04)",
  },
  dark: {
    bg: "#111214",
    bgSecondary: "#1A1C20",
    ink: "#F8FAFC",
    muted: "#94A3B8",
    subtle: "#475569",
    accent: "#FF453A",
    accentSoft: "rgba(255, 69, 58, 0.16)",
    secondaryAccent: "#38BDF8",
    cardBg: "#1C1E22",
    cardBorder: "rgba(255, 255, 255, 0.12)",
    badgeBg: "#FF453A",
    badgeText: "#FFFFFF",
    gridLine: "rgba(255, 255, 255, 0.035)",
  },
  navy: {
    bg: "#0B192C",
    bgSecondary: "#132944",
    ink: "#FFFFFF",
    muted: "#94B3D1",
    subtle: "#476A8F",
    accent: "#FF5A36",
    accentSoft: "rgba(255, 90, 54, 0.18)",
    secondaryAccent: "#10B981",
    cardBg: "rgba(255, 255, 255, 0.07)",
    cardBorder: "rgba(255, 255, 255, 0.16)",
    badgeBg: "#10B981",
    badgeText: "#052E16",
    gridLine: "rgba(255, 255, 255, 0.04)",
  },
};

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
  palette: ThemePalette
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
  ctx.font = `700 44px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";

  const gap = 18;
  const widths = visibleWords.map((w) => ctx.measureText(w).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, visibleWords.length - 1);

  const drawWordRow = (rowWords: string[], rowStartIdx: number, rowY: number) => {
    const rw = rowWords.map((w) => ctx.measureText(w).width);
    const rTotal = rw.reduce((a, b) => a + b, 0) + gap * Math.max(0, rowWords.length - 1);
    let rightCursor = CANVAS_WIDTH / 2 + rTotal / 2;

    rowWords.forEach((word, i) => {
      const globalI = rowStartIdx + i;
      const w = rw[i];
      const wordCenterX = rightCursor - w / 2;
      ctx.textAlign = "center";

      if (globalI === localActive) {
        ctx.fillStyle = palette.ink;
        ctx.globalAlpha = 1;
      } else if (globalI < localActive) {
        ctx.fillStyle = palette.muted;
        ctx.globalAlpha = 0.85;
      } else {
        ctx.fillStyle = palette.muted;
        ctx.globalAlpha = 0.42;
      }

      ctx.fillText(word, wordCenterX, rowY);
      rightCursor -= w + gap;
    });
  };

  if (totalW <= 880 || visibleWords.length <= 3) {
    drawWordRow(visibleWords, 0, 1540);
  } else {
    const mid = Math.ceil(visibleWords.length / 2);
    drawWordRow(visibleWords.slice(0, mid), 0, 1506);
    drawWordRow(visibleWords.slice(mid), mid, 1574);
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
  avatarImage?: HTMLImageElement | null
) {
  const duration = Math.max(1.5, slide.audioDurationSec || slide.durationSec || 4);
  const progress = Math.max(0, Math.min(1, slideElapsedSec / duration));
  const enter = easeOutCubic(Math.min(1, slideElapsedSec / 0.45));
  const pop = easeOutBack(Math.min(1, slideElapsedSec / 0.55));
  const crossProgress = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.55) / 0.4)));
  const palette = PALETTES[slide.theme] || PALETTES.light;
  const notationMode = brand.notationMode || "latin";

  // 1. Background
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  grad.addColorStop(0, palette.bg);
  grad.addColorStop(1, palette.bgSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle geometric grid
  ctx.save();
  ctx.strokeStyle = palette.gridLine;
  ctx.lineWidth = 1.5;
  const cell = 72;
  for (let x = 0; x <= CANVAS_WIDTH; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= CANVAS_HEIGHT; y += cell) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_WIDTH, y);
    ctx.stroke();
  }
  ctx.restore();

  const overlay = brand.overlaySettings || {
    showHeader: true,
    showCounter: true,
    showCaptions: true,
    showProgressBar: true,
  };

  // 2. Top Header Bar (Optional)
  if (overlay.showHeader) {
    const headerY = 175;
    ctx.save();
    const avatarX = 112;
    const avatarR = 30;
    ctx.beginPath();
    ctx.arc(avatarX, headerY, avatarR, 0, Math.PI * 2);
    ctx.fillStyle = palette.accent;
    ctx.fill();

    if (avatarImage && avatarImage.complete && avatarImage.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(avatarX, headerY, avatarR, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImage, avatarX - avatarR, headerY - avatarR, avatarR * 2, avatarR * 2);
      ctx.restore();
    } else {
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `700 24px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((brand.avatarText || "AT").slice(0, 2).toUpperCase(), avatarX, headerY + 1);
    }

    ctx.fillStyle = palette.ink;
    ctx.font = `700 32px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText(brand.channelName || "ai.toolkit", avatarX + 46, headerY + 2);
    ctx.restore();
  }

  ctx.save();
  const rightX = CANVAS_WIDTH - 86;
  if (overlay.showCounter) {
    const counterStr = `${String(slideIndex + 1).padStart(2, "0")} / ${String(totalSlides).padStart(2, "0")}`;
    ctx.font = `600 26px "IBM Plex Mono", monospace`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText(counterStr, rightX, 145);
  }

  if (slide.kicker) {
    ctx.font = `600 30px "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(slide.kicker, rightX, 205);
  }

  if (slide.title) {
    ctx.font = `800 54px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillStyle = palette.ink;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(slide.title, rightX, 272);
  }
  ctx.restore();

  // 3. Central Motion Graphics Stage
  const centerX = CANVAS_WIDTH / 2;
  const stageCenterY = 860;
  const slideOffsetY = (1 - enter) * 44;

  ctx.save();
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
  }

  ctx.restore();

  // 4. Synchronized Word-by-Word Arabic Captions (Optional)
  if (overlay.showCaptions) {
    drawKaraokeCaptions(ctx, slide.narration, progress, palette);
  }

  // 5. Thin bottom overall progress bar (Optional)
  if (overlay.showProgressBar) {
    ctx.save();
    ctx.fillStyle = palette.cardBorder;
    ctx.fillRect(96, 1790, CANVAS_WIDTH - 192, 6);
    ctx.fillStyle = palette.accent;
    const overallProgress = (slideIndex + progress) / Math.max(1, totalSlides);
    ctx.fillRect(96, 1790, (CANVAS_WIDTH - 192) * overallProgress, 6);
    ctx.restore();
  }
}
