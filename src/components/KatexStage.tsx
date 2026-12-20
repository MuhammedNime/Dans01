import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { computeAnimatedDiagramFrame } from "../engine/animatedDiagram";
import { getAspectRatioSpec } from "../engine/aspectRatio";
import { computeLogoPlacement } from "../engine/brandLogoLayout";
import {
  localizeMathString,
  matchChallengeOptionIndex,
  measureRichMathTokenX,
} from "../engine/mathNotation";
import { isPureArabicText } from "../engine/katexLatex";
import { computeLiveSolveFrame } from "../engine/liveSolveTimeline";
import { computeLongDivisionFrame } from "../engine/longDivisionTimeline";
import { computeSticksMathFrame } from "../engine/sticksMathTimeline";
import { computeVerticalArithmeticFrame } from "../engine/verticalArithmeticTimeline";
import { computeMorphFrame } from "../engine/morphTimeline";
import {
  computeNarrationCueState,
  matchLabelCue,
  matchStepCue,
  parseTriangleSideLabel,
  resolveTriangleSideRoles,
} from "../engine/narrationCue";
import {
  computeOrbitalRingGeometry,
  isOrbitalRingCompatible,
  resolveCardTone,
  resolveHookStyle,
} from "../engine/hookVariants";
import { getEffectiveSlideDuration, getSpeechWindowRatio } from "../engine/slideTiming";
import { isHexLight, resolveSlidePalette } from "../engine/themePalette";
import {
  resolveEffectiveBackgroundPattern,
  resolveEffectiveMotionStyle,
  resolveFontFamilies,
} from "../engine/visualDirector";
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
  computeTransitionFx,
  isBranchGlowMotion,
  isBurstEnhancedMotion,
  isCalculusRiemannMotion,
  shouldEnablePenWriting,
  shouldShowAudioSpectrum,
  type AnswerBurstFrame,
} from "../engine/stageMotionFx";
import {
  compute3DSolidFrame,
  computePauseChallengePhase,
  computeVisualProofFrame,
  resolvePauseChallengeData,
  resolveStatsChartData,
  resolveViralPuzzleData,
} from "../engine/visual3dAndProofs";
import type {
  ChannelBrand,
  DiagramColorRole,
  FreehandStroke,
  MathSlide,
  VideoAspectRatio,
} from "../types";
import { KatexMath, SemanticMathContext } from "./KatexMath";
import { GeometryStageCanvas } from "./GeometryStageCanvas";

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

function RadialTicksSvg({
  cx,
  cy,
  innerR,
  outerR,
  count,
  rotationRad,
  color,
  opacity,
}: {
  cx: number;
  cy: number;
  innerR: number;
  outerR: number;
  count: number;
  rotationRad: number;
  color: string;
  opacity: number;
}) {
  return (
    <g opacity={opacity}>
      {Array.from({ length: count }).map((_, i) => {
        const angle = rotationRad + (i / count) * Math.PI * 2;
        const isMajor = i % 2 === 0;
        const r2 = isMajor ? outerR : outerR - 14;
        return (
          <line
            key={i}
            x1={cx + Math.cos(angle) * innerR}
            y1={cy + Math.sin(angle) * innerR}
            x2={cx + Math.cos(angle) * r2}
            y2={cy + Math.sin(angle) * r2}
            stroke={color}
            strokeWidth={isMajor ? 5 : 3}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

function PenNibSvg({
  accentColor,
  isLightBoard,
}: {
  accentColor: string;
  isLightBoard: boolean;
}) {
  return (
    <div style={{ position: "relative", width: "46px", height: "54px" }}>
      <div
        style={{
          position: "absolute",
          left: "-4px",
          bottom: "-5px",
          width: "12px",
          height: "12px",
          borderRadius: "9999px",
          backgroundColor: accentColor,
          boxShadow: `0 0 14px ${accentColor}`,
        }}
      />
      <svg width="46" height="54" viewBox="0 0 46 54" fill="none">
        <path
          d="M4 50 L14 34 L36 6 C38 3 42 4 43 7 C44 9 43 12 41 14 L19 40 Z"
          fill={isLightBoard ? "#0F172A" : "#F8FAFC"}
          stroke={accentColor}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M4 50 L14 34 L19 40 Z" fill={accentColor} />
      </svg>
    </div>
  );
}

function AnswerBurstSvg({
  burst,
  cx,
  cy,
  accentColor,
  secondaryColor,
}: {
  burst: AnswerBurstFrame;
  cx: number;
  cy: number;
  accentColor: string;
  secondaryColor: string;
}) {
  if (!burst.active) return null;
  return (
    <g>
      {burst.ring1Alpha > 0.02 && (
        <circle
          cx={cx}
          cy={cy}
          r={burst.ring1Radius}
          fill="none"
          stroke={accentColor}
          strokeWidth={5}
          opacity={burst.ring1Alpha}
        />
      )}
      {burst.ring2Alpha > 0.02 && (
        <circle
          cx={cx}
          cy={cy}
          r={burst.ring2Radius}
          fill="none"
          stroke={secondaryColor}
          strokeWidth={3.5}
          strokeDasharray="10 8"
          opacity={burst.ring2Alpha}
        />
      )}
      {burst.particles.map((pt, i) => (
        <circle
          key={i}
          cx={pt.x}
          cy={pt.y}
          r={Math.max(1.5, pt.radius)}
          fill={pt.useSecondary ? secondaryColor : accentColor}
          opacity={pt.alpha}
        />
      ))}
    </g>
  );
}

function StagePill({
  text,
  bgColor,
  textColor,
  borderColor,
  fontSize = 36,
  notationMode,
  accentColor,
}: {
  text: string;
  bgColor: string;
  textColor: string;
  borderColor?: string;
  fontSize?: number;
  notationMode: "latin" | "arabic";
  accentColor: string;
}) {
  if (!text.trim()) return null;
  const localized = localizeMathString(text, notationMode);
  return (
    <div
      style={{
        backgroundColor: bgColor,
        color: textColor,
        border: borderColor ? `3px solid ${borderColor}` : undefined,
        borderRadius: "9999px",
        padding: "18px 44px",
        maxWidth: "920px",
        fontSize: `${fontSize}px`,
      }}
      className="inline-flex items-center justify-center font-bold text-center shadow-sm"
    >
      <KatexMath
        expr={localized}
        notationMode={notationMode}
        accentColor={accentColor}
        displayMode={false}
        fontSizePx={fontSize}
        color={textColor}
      />
    </div>
  );
}

interface KatexStageProps {
  slide: MathSlide;
  slideIndex: number;
  totalSlides: number;
  allSlides?: MathSlide[];
  brand: ChannelBrand;
  aspectRatio?: VideoAspectRatio;
  slideElapsedSec: number;
  globalElapsedSec?: number;
  audioAmplitude?: number;
  onDragLogo?: (customX: number, customY: number) => void;
  drawMode?: {
    enabled: boolean;
    color: string;
    isLaser?: boolean;
    width?: number;
  };
  onAddFreehandStroke?: (stroke: FreehandStroke) => void;
  onMoveGeometryVertex?: (nodeId: string, x: number, y: number) => void;
}

export function KatexStage({
  slide,
  slideIndex,
  totalSlides,
  allSlides,
  brand,
  aspectRatio,
  slideElapsedSec,
  globalElapsedSec,
  audioAmplitude = 0,
  onDragLogo,
  drawMode,
  onAddFreehandStroke,
  onMoveGeometryVertex,
}: KatexStageProps) {
  const spec = getAspectRatioSpec(aspectRatio);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingLogoRef = useRef(false);
  const drawingActiveRef = useRef(false);
  const draftPtsRef = useRef<{ xPct: number; yPct: number }[]>([]);
  const [draftPoints, setDraftPoints] = useState<{ xPct: number; yPct: number }[]>([]);
  const [scale, setScale] = useState(320 / spec.width);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / spec.width);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [spec.width]);

  const visualStyle = brand.visualStyle;
  const palette = resolveSlidePalette(slide.theme, brand.customTheme, visualStyle);
  const fontPair = resolveFontFamilies(visualStyle?.fontPreset);
  const bgPattern = resolveEffectiveBackgroundPattern(slide.theme, visualStyle);
  const cardStyle = visualStyle?.cardStyle || "auto";
  const motionStyle = resolveEffectiveMotionStyle(slide.theme, visualStyle);
  const ambientT = globalElapsedSec ?? slideElapsedSec;
  const isDarkStage = brand.customTheme?.enabled
    ? !isHexLight(palette.bg)
    : slide.theme === "dark" || slide.theme === "navy" || slide.theme === "chalkboard";
  const notationMode = brand.notationMode || "latin";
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

  const duration = getEffectiveSlideDuration(slide, brand.audioSettings);
  const progress = Math.max(0, Math.min(1, slideElapsedSec / duration));
  const enter =
    motionStyle === "kinetic_pop"
      ? easeOutCubic(Math.min(1, slideElapsedSec / 0.34))
      : easeOutCubic(Math.min(1, slideElapsedSec / 0.45));
  const pop = easeOutBack(Math.min(1, slideElapsedSec / (motionStyle === "kinetic_pop" ? 0.44 : 0.55)));
  const crossActive = slideElapsedSec >= 0.55;
  const slideOffsetX = motionStyle === "handwriting_flow" ? (1 - enter) * 28 : 0;
  const slideOffsetY =
    motionStyle === "kinetic_pop"
      ? (1 - enter) * 30
      : motionStyle === "handwriting_flow"
        ? (1 - enter) * 14
        : (1 - enter) * 44;
  const stageMotionScale = motionStyle === "kinetic_pop" ? 0.94 + 0.06 * pop : 1;

  // Captions logic matching 6-word karaoke window + Voice-Synced Cue Engine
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
  const liveVoicePulse = Math.max(cueState.voicePulse, Math.min(1, audioAmplitude * 1.45));

  const transType = overlay.transition || "none";
  const prevSlide = slideIndex > 0 && allSlides ? allSlides[slideIndex - 1] : null;
  const transFx = computeTransitionFx(transType, slideElapsedSec, Boolean(prevSlide));
  const showAudioBars = shouldShowAudioSpectrum(motionStyle, visualStyle?.audioVisualizer);
  const spectrumBars = showAudioBars ? computeAudioSpectrumBars(liveVoicePulse, ambientT, 16) : [];
  const impactShake = computeImpactShakeFrame({
    slide,
    motionStyle,
    slideElapsedSec,
    duration,
    cameraMode: visualStyle?.cameraMotion || "auto",
  });

  const words = cueState.words;
  const activeWordIdx = cueState.activeWordIdx;
  const windowSize = 6;
  const windowStart = Math.floor(activeWordIdx / windowSize) * windowSize;
  const visibleWords = words.slice(windowStart, windowStart + windowSize);
  const localActive = activeWordIdx - windowStart;

  const overallProgress = (slideIndex + progress) / Math.max(1, totalSlides);
  const stageCenterY = 860;

  const morphFrameForCam =
    slide.layout === "equation_morph"
      ? computeMorphFrame(
          slide,
          slideElapsedSec,
          duration,
          540,
          stageCenterY,
          (expr, tok, fSize, cx, maxW) => measureRichMathTokenX(expr, tok, fSize, cx, maxW, notationMode)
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

  const logoTime = globalElapsedSec ?? slideElapsedSec;
  const logoPlacement = computeLogoPlacement(brand, logoTime, spec.width, spec.height);
  const logoCfg = logoPlacement.settings;
  const showAnyLogo = overlay.showHeader && (logoCfg.showImage || logoCfg.showName);
  const logoBadgeColor = logoCfg.badgeColor || palette.accent;
  const isVerticalLogo = logoCfg.layoutDirection === "vertical";
  const swapLogoOrder = Boolean(logoCfg.swapOrder);

  const handleLogoPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!onDragLogo) return;
    e.stopPropagation();
    draggingLogoRef.current = true;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handleLogoPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingLogoRef.current || !onDragLogo || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.round(Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.round(Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100)));
    onDragLogo(xPct, yPct);
  };

  const handleLogoPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingLogoRef.current) return;
    draggingLogoRef.current = false;
    try {
      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const logoTranslateX =
    logoPlacement.align === "left"
      ? "0%"
      : logoPlacement.align === "right"
        ? "-100%"
        : "-50%";

  const logoBorderRadius =
    logoCfg.shape === "circle"
      ? "9999px"
      : logoCfg.shape === "rounded"
        ? "18px"
        : logoCfg.shape === "square"
          ? "4px"
          : "0px";

  const isLightTheme = !isDarkStage;
  const backdropStyle =
    logoCfg.backdrop === "glass"
      ? {
          backgroundColor: isLightTheme ? "rgba(255,255,255,0.72)" : "rgba(15,23,42,0.62)",
          border: `2px solid ${palette.cardBorder}`,
          backdropFilter: "blur(8px)",
          padding: "14px 24px",
          borderRadius: isVerticalLogo ? "28px" : "9999px",
        }
      : logoCfg.backdrop === "pill"
        ? {
            backgroundColor: logoBadgeColor,
            padding: "14px 26px",
            borderRadius: isVerticalLogo ? "28px" : "9999px",
          }
        : undefined;

  const logoTextMode = logoCfg.textColorMode || "auto";
  const logoTextColor =
    logoTextMode === "light"
      ? "#FFFFFF"
      : logoTextMode === "dark"
        ? "#0F172A"
        : logoTextMode === "accent"
          ? palette.accent
          : logoCfg.backdrop === "pill"
            ? "#FFFFFF"
            : palette.ink;
  const logoSubColor =
    logoTextMode === "light"
      ? "rgba(255,255,255,0.82)"
      : logoTextMode === "dark"
        ? "#475569"
        : logoTextMode === "accent"
          ? palette.muted
          : logoCfg.backdrop === "pill"
            ? "rgba(255,255,255,0.85)"
            : palette.muted;

  const stageBackground = (() => {
    const baseGrad = `linear-gradient(180deg, ${palette.bg} 0%, ${palette.bgSecondary} 100%)`;
    const spot = `radial-gradient(circle at 50% 45%, ${palette.accentSoft} 0%, transparent 62%)`;
    if (bgPattern === "dots") {
      return {
        backgroundImage: `${spot}, radial-gradient(${palette.gridLine} 2.2px, transparent 2.2px), ${baseGrad}`,
        backgroundSize: "100% 100%, 48px 48px, 100% 100%",
      };
    }
    if (bgPattern === "grid") {
      return {
        backgroundImage: `${spot}, linear-gradient(to right, ${palette.gridLine} 1.5px, transparent 1.5px), linear-gradient(to bottom, ${palette.gridLine} 1.5px, transparent 1.5px), ${baseGrad}`,
        backgroundSize: "100% 100%, 72px 72px, 72px 72px, 100% 100%",
      };
    }
    if (bgPattern === "notebook") {
      return {
        backgroundImage: `${spot}, linear-gradient(to bottom, ${palette.gridLine} 1.5px, transparent 1.5px), ${baseGrad}`,
        backgroundSize: "100% 100%, 100% 64px, 100% 100%",
      };
    }
    if (bgPattern === "diagonal") {
      return {
        backgroundImage: `${spot}, repeating-linear-gradient(45deg, ${palette.gridLine} 0px, ${palette.gridLine} 1.5px, transparent 1.5px, transparent 48px), ${baseGrad}`,
        backgroundSize: "100% 100%, 100% 100%, 100% 100%",
      };
    }
    if (bgPattern === "aurora_mesh") {
      const orb1XPct = (80 + 6 * Math.sin(ambientT * 0.55)).toFixed(2);
      const orb1YPct = (18 + 5 * Math.cos(ambientT * 0.45)).toFixed(2);
      const orb2XPct = (18 + 6 * Math.cos(ambientT * 0.5)).toFixed(2);
      const orb2YPct = (80 + 5 * Math.sin(ambientT * 0.42)).toFixed(2);
      return {
        backgroundImage: `radial-gradient(circle at ${orb1XPct}% ${orb1YPct}%, ${palette.accentSoft} 0%, transparent 48%), radial-gradient(circle at ${orb2XPct}% ${orb2YPct}%, ${palette.secondaryAccent}26 0%, transparent 52%), ${baseGrad}`,
        backgroundSize: "100% 100%, 100% 100%, 100% 100%",
      };
    }
    return {
      backgroundImage: `${spot}, ${baseGrad}`,
      backgroundSize: "100% 100%, 100% 100%",
    };
  })();

  const mathWatermarkSymbols = ["π", "∑", "√", "∞", "∫", "Δ", "θ", "≈", "÷", "×"];
  const semanticColorsEnabled = visualStyle?.semanticColorCoding !== false;
  const spotlightActiveEnabled = visualStyle?.spotlightActiveStep !== false;

  return (
    <SemanticMathContext.Provider value={{ semanticColors: semanticColorsEnabled, isDarkStage }}>
    <div ref={containerRef} dir="ltr" className="absolute inset-0 overflow-hidden select-none">
      <div
        dir="ltr"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: `${spec.width}px`,
          height: `${spec.height}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          backgroundColor: palette.bg,
          color: palette.ink,
          ["--font-display" as string]: fontPair.displayCss,
          ["--font-sans" as string]: fontPair.sansCss,
          fontFamily: fontPair.sansCss,
          ...stageBackground,
        }}
        className="overflow-hidden"
      >
        {/* Notebook margin rule */}
        {bgPattern === "notebook" && (
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: "104px",
              width: "2.5px",
              backgroundColor: palette.accent,
              opacity: 0.22,
              pointerEvents: "none",
            }}
          />
        )}

        {/* Isometric, Concentric, or Math Watermark Vector Backdrop */}
        {(bgPattern === "isometric" || bgPattern === "concentric" || bgPattern === "math_watermark") && (
          <svg
            width={spec.width}
            height={spec.height}
            viewBox={`0 0 ${spec.width} ${spec.height}`}
            style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
          >
            {bgPattern === "concentric" &&
              Array.from({ length: 9 }).map((_, ringIdx) => {
                const pulseOffset = (ambientT * 20) % 130;
                const r = 130 * ringIdx + pulseOffset;
                if (r < 24) return null;
                return (
                  <circle
                    key={ringIdx}
                    cx={spec.width * 0.5}
                    cy={spec.height * 0.45}
                    r={r}
                    fill="none"
                    stroke={palette.gridLine}
                    strokeWidth={2}
                  />
                );
              })}

            {bgPattern === "isometric" &&
              Array.from({ length: 28 }).map((_, idx) => {
                const offset = -spec.height + idx * 110;
                return (
                  <g key={idx} stroke={palette.gridLine} strokeWidth={1.4}>
                    <line x1={0} y1={offset} x2={spec.width} y2={offset + spec.width * 0.577} />
                    <line x1={spec.width} y1={offset} x2={0} y2={offset + spec.width * 0.577} />
                  </g>
                );
              })}

            {bgPattern === "math_watermark" &&
              Array.from({ length: 5 }).map((_, row) =>
                Array.from({ length: 4 }).map((__, col) => {
                  const idx = row * 4 + col;
                  const sym = mathWatermarkSymbols[idx % mathWatermarkSymbols.length];
                  const driftY = Math.sin(ambientT * 0.85 + idx * 0.9) * 14;
                  const tilt = Math.sin(ambientT * 0.55 + idx * 1.1) * 4;
                  const sx = ((col + 0.55) / 4) * spec.width + (row % 2 === 0 ? -24 : 24);
                  const sy = ((row + 0.5) / 5) * spec.height + driftY;
                  return (
                    <text
                      key={`${row}-${col}`}
                      x={sx}
                      y={sy}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={palette.ink}
                      opacity={isDarkStage ? 0.048 : 0.058}
                      fontSize={72}
                      fontWeight={800}
                      transform={`rotate(${(idx % 2 === 0 ? -1 : 1) * 14 + tilt} ${sx} ${sy})`}
                    >
                      {sym}
                    </text>
                  );
                })
              )}
          </svg>
        )}

        {/* Stage Vignette */}
        {(isDarkStage || slide.theme === "paper") && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              background: isDarkStage
                ? "radial-gradient(circle at 50% 45%, transparent 45%, rgba(0,0,0,0.32) 100%)"
                : "radial-gradient(circle at 50% 45%, transparent 52%, rgba(30,28,26,0.09) 100%)",
            }}
          />
        )}

        {/* Card Style Stage Architectural Frame Accents */}
        {cardStyle === "sharp_editorial" && (
          <div
            style={{
              position: "absolute",
              inset: "22px",
              border: `1.5px solid ${palette.cardBorder}`,
              pointerEvents: "none",
            }}
          >
            <span style={{ position: "absolute", top: -2, left: -2, width: 28, height: 28, borderTop: `4px solid ${palette.accent}`, borderLeft: `4px solid ${palette.accent}` }} />
            <span style={{ position: "absolute", top: -2, right: -2, width: 28, height: 28, borderTop: `4px solid ${palette.accent}`, borderRight: `4px solid ${palette.accent}` }} />
            <span style={{ position: "absolute", bottom: -2, left: -2, width: 28, height: 28, borderBottom: `4px solid ${palette.accent}`, borderLeft: `4px solid ${palette.accent}` }} />
            <span style={{ position: "absolute", bottom: -2, right: -2, width: 28, height: 28, borderBottom: `4px solid ${palette.accent}`, borderRight: `4px solid ${palette.accent}` }} />
          </div>
        )}
        {(cardStyle === "neon_glow" || motionStyle === "neon_pulse" || motionStyle === "cinematic_burst") && (
          <div
            style={{
              position: "absolute",
              inset: "20px",
              borderRadius: "28px",
              border: `${motionStyle === "neon_pulse" || motionStyle === "cinematic_burst" ? 2 + 1.2 * (0.5 + 0.5 * Math.sin(ambientT * 3.1)) : 2}px solid ${palette.accent}`,
              boxShadow: `inset 0 0 ${motionStyle === "neon_pulse" ? 28 + 14 * (0.5 + 0.5 * Math.sin(ambientT * 3.1)) : 28}px ${palette.accentSoft}, 0 0 ${motionStyle === "neon_pulse" ? 22 + 16 * (0.5 + 0.5 * Math.sin(ambientT * 3.1)) : 24}px ${palette.accentSoft}`,
              opacity:
                motionStyle === "neon_pulse"
                  ? Math.min(0.95, 0.48 + 0.28 * (0.5 + 0.5 * Math.sin(ambientT * 3.1)) + 0.22 * liveVoicePulse)
                  : motionStyle === "cinematic_burst"
                    ? 0.42 + 0.24 * liveVoicePulse
                    : 0.65,
              pointerEvents: "none",
            }}
          />
        )}
        {cardStyle === "glass" && (
          <div
            style={{
              position: "absolute",
              inset: "18px",
              borderRadius: "32px",
              border: `1.5px solid ${isDarkStage ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.1)"}`,
              pointerEvents: "none",
            }}
          />
        )}
        {cardStyle === "paper_stack" && (
          <div
            style={{
              position: "absolute",
              inset: "22px",
              border: `2px solid ${palette.cardBorder}`,
              boxShadow: `8px 8px 0px ${palette.cardBorder}`,
              pointerEvents: "none",
            }}
          />
        )}

        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: transFx.opacity,
            transform:
              transFx.translateX !== 0 ||
              transFx.translateY !== 0 ||
              transFx.scale !== 1 ||
              transFx.skewXDeg !== 0
                ? `translate(${transFx.translateX}px, ${transFx.translateY}px) scale(${transFx.scale}) skewX(${transFx.skewXDeg}deg)`
                : undefined,
            clipPath:
              transFx.irisRadiusPct !== null
                ? `circle(${transFx.irisRadiusPct}% at 50% 48%)`
                : undefined,
            transformOrigin: "center center",
          }}
        >
        {/* Configurable Counter, Kicker & Title (right / center / left) */}
        {(() => {
          const showCounter = overlay.showCounter !== false;
          const showKicker = overlay.showKicker !== false;
          const showSlideTitle = overlay.showSlideTitle !== false;
          const headerAlign = overlay.slideHeaderAlign || "right";
          if (!showCounter && !(showKicker && slide.kicker) && !(showSlideTitle && slide.title)) {
            return null;
          }
          const headerPositionStyle =
            headerAlign === "center"
              ? {
                  left: "50%",
                  top: `${spec.headerTop}px`,
                  maxWidth: `${spec.headerMaxWidth}px`,
                  transform: `translateX(-50%) scale(${spec.headerScale})`,
                  transformOrigin: "top center",
                }
              : headerAlign === "left"
                ? {
                    left: `${spec.headerRight}px`,
                    top: `${spec.headerTop}px`,
                    maxWidth: `${spec.headerMaxWidth}px`,
                    transform: `scale(${spec.headerScale})`,
                    transformOrigin: "top left",
                  }
                : {
                    right: `${spec.headerRight}px`,
                    top: `${spec.headerTop}px`,
                    maxWidth: `${spec.headerMaxWidth}px`,
                    transform: `scale(${spec.headerScale})`,
                    transformOrigin: "top right",
                  };
          const headerAlignClass =
            headerAlign === "center"
              ? "items-center text-center"
              : headerAlign === "left"
                ? "items-start text-left"
                : "items-end text-right";

          return (
            <div
              style={{
                position: "absolute",
                ...headerPositionStyle,
              }}
              className={`flex flex-col ${headerAlignClass}`}
            >
              {showCounter && (
                <div
                  style={{
                    fontSize: "26px",
                    color: palette.muted,
                    fontFamily: "var(--font-mono)",
                    marginBottom: "18px",
                  }}
                  className="font-semibold"
                >
                  {String(slideIndex + 1).padStart(2, "0")} / {String(totalSlides).padStart(2, "0")}
                </div>
              )}
              {showKicker && slide.kicker && (
                <div
                  dir="rtl"
                  style={{
                    fontSize: "30px",
                    color: palette.muted,
                    fontFamily: "var(--font-sans)",
                    marginBottom: "10px",
                  }}
                  className="font-semibold"
                >
                  {slide.kicker}
                </div>
              )}
              {showSlideTitle && slide.title && (
                <div
                  dir="rtl"
                  style={{
                    fontSize: "52px",
                    color: palette.ink,
                    fontFamily: "var(--font-display)",
                    lineHeight: 1.2,
                  }}
                  className="font-extrabold"
                >
                  {slide.title}
                </div>
              )}
              {(motionStyle === "manim_glow" ||
                motionStyle === "chalk_sketch" ||
                motionStyle === "handwriting_flow" ||
                motionStyle === "pen_strike" ||
                motionStyle === "branch_cascade") && (
                <div
                  style={{
                    width: `${Math.round(240 * easeOutCubic(Math.min(1, slideElapsedSec / 0.55)))}px`,
                    height: motionStyle === "chalk_sketch" ? "4px" : "3px",
                    marginTop: "14px",
                    borderRadius: "9999px",
                    background:
                      motionStyle === "chalk_sketch"
                        ? `repeating-linear-gradient(to right, ${palette.accent} 0px, ${palette.accent} 12px, transparent 12px, transparent 20px)`
                        : motionStyle === "manim_glow" || motionStyle === "branch_cascade"
                          ? palette.secondaryAccent
                          : palette.accent,
                    boxShadow:
                      motionStyle === "manim_glow" || motionStyle === "branch_cascade"
                        ? `0 0 14px ${palette.secondaryAccent}`
                        : undefined,
                  }}
                />
              )}
            </div>
          );
        })()}

        {/* Widescreen 16:9 Broadcast Wing Cards */}
        {spec.id === "16:9" && (() => {
          const maxVisible = 7;
          const startIdx = Math.max(0, Math.min(Math.max(0, totalSlides - maxVisible), slideIndex - 3));
          const endIdx = Math.min(totalSlides, startIdx + maxVisible);
          const focusExpr = (slide.mainExpression || slide.secondaryExpression || slide.badgeText || "").trim();
          const barCount = 12;

          return (
            <>
              {/* Left Wing: Active Scene Summary + Formula + Equalizer */}
              <div
                dir="rtl"
                style={{
                  position: "absolute",
                  left: "44px",
                  top: "225px",
                  width: "454px",
                  height: "610px",
                  borderRadius: "28px",
                  backgroundColor: palette.cardBg,
                  border: `2px solid ${palette.cardBorder}`,
                  boxShadow: "0 12px 32px rgba(15, 23, 42, 0.14)",
                  opacity: 0.94 * enter,
                  padding: "18px 26px 24px",
                }}
                className="flex flex-col justify-between pointer-events-none"
              >
                <div className="flex flex-col gap-3">
                  <div
                    style={{
                      width: "100%",
                      height: "6px",
                      borderRadius: "3px",
                      backgroundColor: palette.accent,
                    }}
                  />
                  <div className="flex flex-col gap-1 pt-1">
                    <span
                      style={{ fontSize: "20px", color: palette.muted, fontFamily: "var(--font-sans)" }}
                      className="font-bold truncate"
                    >
                      {slide.kicker || "ملخص المشهد"}
                    </span>
                    <span
                      style={{ fontSize: "28px", color: palette.ink, fontFamily: "var(--font-display)" }}
                      className="font-extrabold leading-tight line-clamp-2"
                    >
                      {slide.title || `المشهد ${slideIndex + 1}`}
                    </span>
                  </div>

                  <div
                    dir="ltr"
                    style={{
                      height: "256px",
                      borderRadius: "20px",
                      backgroundColor: palette.bgSecondary,
                      border: `1.5px solid ${palette.cardBorder}`,
                    }}
                    className="flex flex-col items-center justify-center gap-3 px-4 overflow-hidden"
                  >
                    {focusExpr && (
                      <KatexMath
                        expr={focusExpr}
                        notationMode={notationMode}
                        accentPart={slide.accentPart}
                        accentColor={palette.accent}
                        fontSizePx={38}
                        maxWidthPx={362}
                        color={palette.ink}
                      />
                    )}
                    {slide.badgeText && slide.mainExpression && (
                      <StagePill
                        text={slide.badgeText}
                        bgColor={palette.accentSoft}
                        textColor={palette.accent}
                        borderColor={palette.accent}
                        fontSize={20}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                      />
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-3 pt-2">
                  <div
                    style={{ fontSize: "18px", color: palette.muted, fontFamily: "var(--font-sans)" }}
                    className="font-semibold truncate"
                  >
                    {brand.channelName?.trim() || "استوديو الرياضيات"}
                  </div>
                  <div dir="ltr" className="flex items-center justify-between h-[48px] px-2">
                    {Array.from({ length: barCount }).map((_, b) => {
                      const waveShape = 0.45 + 0.55 * Math.sin(b * 0.9 + liveVoicePulse * 6.2);
                      const barH = Math.round(10 + waveShape * (12 + 34 * liveVoicePulse));
                      return (
                        <div
                          key={b}
                          style={{
                            width: "10px",
                            height: `${barH}px`,
                            borderRadius: "5px",
                            backgroundColor: liveVoicePulse > 0.15 ? palette.accent : palette.cardBorder,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Wing: Numbered Lesson Roadmap */}
              <div
                dir="rtl"
                style={{
                  position: "absolute",
                  right: "44px",
                  top: "225px",
                  width: "454px",
                  height: "610px",
                  borderRadius: "28px",
                  backgroundColor: palette.cardBg,
                  border: `2px solid ${palette.cardBorder}`,
                  boxShadow: "0 12px 32px rgba(15, 23, 42, 0.14)",
                  opacity: 0.94 * enter,
                  padding: "24px 22px",
                }}
                className="flex flex-col gap-4 pointer-events-none"
              >
                <div className="flex items-center justify-between px-1">
                  <span
                    style={{ fontSize: "24px", color: palette.ink, fontFamily: "var(--font-display)" }}
                    className="font-extrabold"
                  >
                    خريطة خطوات الدرس
                  </span>
                  <span
                    dir="ltr"
                    style={{ fontSize: "20px", color: palette.accent, fontFamily: "var(--font-mono)" }}
                    className="font-bold"
                  >
                    {slideIndex + 1}/{totalSlides}
                  </span>
                </div>

                <div className="flex flex-col gap-[13px]">
                  {Array.from({ length: endIdx - startIdx }).map((_, slot) => {
                    const i = startIdx + slot;
                    const isCurrent = i === slideIndex;
                    const isPast = i < slideIndex;
                    const item = allSlides?.[i];
                    const rowLabel = (item?.title || item?.kicker || `المشهد ${i + 1}`).trim();
                    return (
                      <div
                        key={i}
                        style={{
                          height: "58px",
                          borderRadius: "16px",
                          backgroundColor: isCurrent ? palette.accentSoft : palette.bgSecondary,
                          border: `${isCurrent ? 2.5 : 1.2}px solid ${isCurrent ? palette.accent : palette.cardBorder}`,
                        }}
                        className="flex items-center gap-3 px-4"
                      >
                        <div
                          style={{
                            width: "34px",
                            height: "34px",
                            borderRadius: "9999px",
                            backgroundColor: isCurrent ? palette.accent : isPast ? "#10B981" : palette.cardBg,
                            border: !isCurrent && !isPast ? `1.5px solid ${palette.cardBorder}` : undefined,
                            color: isCurrent || isPast ? "#FFFFFF" : palette.muted,
                            fontFamily: "var(--font-mono)",
                            fontSize: "17px",
                          }}
                          className="flex items-center justify-center font-bold shrink-0"
                        >
                          {isPast ? "✓" : i + 1}
                        </div>
                        <span
                          style={{
                            fontSize: "21px",
                            color: isCurrent ? palette.ink : isPast ? palette.muted : palette.ink,
                            fontFamily: "var(--font-sans)",
                          }}
                          className={`${isCurrent ? "font-extrabold" : "font-semibold"} truncate`}
                        >
                          {rowLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          );
        })()}

        {/* Central Motion Stage (scaled uniformly from 1080x1920 virtual layout + Smart Camera Pan/Zoom + Impact Shake) */}
        <div
          style={{
            position: "absolute",
            left: `${spec.stageOffsetX}px`,
            top: `${spec.stageOffsetY}px`,
            width: "1080px",
            height: "1920px",
            transform: `scale(${spec.stageScale}) translate(${slideOffsetX + cameraFrame.translateX + impactShake.shakeX}px, ${slideOffsetY + cameraFrame.translateY + impactShake.shakeY}px) scale(${stageMotionScale * cameraFrame.zoom}) rotate(${impactShake.shakeRotDeg}deg)`,
            transformOrigin: "center 44.8%",
            opacity: enter,
          }}
          className="pointer-events-none"
        >
          {slide.layout === "hero_hook" && (() => {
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
              return (
                <>
                  <svg width="1080" height="1920" className="absolute inset-0">
                    <circle
                      cx={geom.cx}
                      cy={geom.cy}
                      r={geom.innerR - 14}
                      fill={palette.cardBg}
                      fillOpacity={0.55}
                      stroke={palette.cardBorder}
                      strokeWidth={2}
                    />
                    <RadialTicksSvg
                      cx={geom.cx}
                      cy={geom.cy}
                      innerR={geom.innerR}
                      outerR={geom.outerR}
                      count={24}
                      rotationRad={slideElapsedSec * 0.25}
                      color={palette.accent}
                      opacity={0.58 * enter}
                    />
                  </svg>
                  <div
                    style={{
                      position: "absolute",
                      left: `${geom.cx - geom.exprMaxWidthPx / 2}px`,
                      width: `${geom.exprMaxWidthPx}px`,
                      top: `${geom.cy - 145}px`,
                      height: "290px",
                      opacity: stamp.opacity,
                      transform: `scale(${(0.88 + 0.12 * pop) * stamp.scale})`,
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={slide.mainExpression}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      crossOutPart={slide.crossOutPart}
                      accentColor={palette.accent}
                      crossActive={crossActive}
                      fontSizePx={geom.exprFontPx}
                      maxWidthPx={geom.exprMaxWidthPx}
                      color={palette.ink}
                    />
                  </div>
                  {slide.secondaryExpression && (
                    <div
                      style={{
                        position: "absolute",
                        left: "80px",
                        right: "80px",
                        top: `${geom.secondaryY - 48}px`,
                        height: "96px",
                      }}
                      className="flex items-center justify-center"
                    >
                      <KatexMath
                        expr={slide.secondaryExpression}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                        fontSizePx={46}
                        maxWidthPx={880}
                        color={palette.muted}
                      />
                    </div>
                  )}
                  {slide.badgeText && (
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: `${geom.badgeY - 38}px`,
                      }}
                      className="flex justify-center"
                    >
                      <StagePill
                        text={slide.badgeText}
                        bgColor={palette.cardBg}
                        textColor={palette.ink}
                        borderColor={palette.cardBorder}
                        fontSize={34}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                      />
                    </div>
                  )}
                </>
              );
            }

            if (hookStyle === "versus_split") {
              const secReveal = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.18) / 0.45)));
              return (
                <>
                  {/* Top Primary Question/Equation Card */}
                  <div
                    style={{
                      position: "absolute",
                      left: "88px",
                      right: "88px",
                      top: `${stageCenterY - 295}px`,
                      height: "255px",
                      backgroundColor: palette.cardBg,
                      border: `2.5px solid ${palette.cardBorder}`,
                      borderRadius: "34px",
                      overflow: "hidden",
                      opacity: stamp.opacity,
                      transform: `scale(${(0.92 + 0.08 * pop) * stamp.scale})`,
                    }}
                    className="flex items-center justify-center px-8"
                  >
                    {stamp.sheenVisible && (
                      <div
                        style={{
                          position: "absolute",
                          top: "-20%",
                          bottom: "-20%",
                          left: `${stamp.sheenPct}%`,
                          width: "26%",
                          background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.28), transparent)",
                          transform: "skewX(-20deg)",
                          pointerEvents: "none",
                        }}
                      />
                    )}
                    <div
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        right: 0,
                        width: "12px",
                        backgroundColor: palette.accent,
                      }}
                    />
                    <KatexMath
                      expr={slide.mainExpression}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      crossOutPart={slide.crossOutPart}
                      accentColor={palette.accent}
                      crossActive={crossActive}
                      fontSizePx={90}
                      maxWidthPx={810}
                      color={palette.ink}
                    />
                  </div>

                  {/* Animated Bridge Circle */}
                  <div
                    style={{
                      position: "absolute",
                      left: "506px",
                      top: `${stageCenterY - 36}px`,
                      width: "68px",
                      height: "68px",
                      borderRadius: "9999px",
                      backgroundColor: palette.accent,
                      color: "#FFFFFF",
                      transform: `scale(${pop})`,
                      boxShadow: `0 10px 28px ${palette.accentSoft}`,
                    }}
                    className="flex items-center justify-center z-10 font-extrabold text-3xl"
                  >
                    ↓
                  </div>

                  {/* Bottom Contrast / Trap / Answer Card */}
                  {slide.secondaryExpression && (
                    <div
                      style={{
                        position: "absolute",
                        left: "118px",
                        right: "118px",
                        top: `${stageCenterY + 46}px`,
                        height: "185px",
                        backgroundColor: palette.accentSoft,
                        border: `2.5px dashed ${palette.accent}`,
                        borderRadius: "30px",
                        opacity: secReveal,
                        transform: `translateY(${(1 - secReveal) * 18}px)`,
                      }}
                      className="flex items-center justify-center px-8"
                    >
                      <KatexMath
                        expr={slide.secondaryExpression}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                        fontSizePx={46}
                        maxWidthPx={770}
                        color={palette.ink}
                      />
                    </div>
                  )}

                  {slide.badgeText && (
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: `${stageCenterY + 282}px`,
                      }}
                      className="flex justify-center"
                    >
                      <StagePill
                        text={slide.badgeText}
                        bgColor={palette.badgeBg}
                        textColor={palette.badgeText}
                        fontSize={34}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                      />
                    </div>
                  )}
                </>
              );
            }

            if (hookStyle === "blueprint_grid") {
              const tracerX = 140 + ((Math.sin(slideElapsedSec * 1.4) + 1) * 0.5) * 800;
              return (
                <>
                  <svg width="1080" height="1920" className="absolute inset-0">
                    <defs>
                      <pattern id="bpSubGrid" width="48" height="48" patternUnits="userSpaceOnUse">
                        <path d="M 48 0 L 0 0 0 48" fill="none" stroke={palette.cardBorder} strokeWidth="1" opacity="0.55" />
                      </pattern>
                    </defs>
                    <rect
                      x={88}
                      y={stageCenterY - 260}
                      width={904}
                      height={350}
                      rx={28}
                      fill={palette.cardBg}
                      fillOpacity={0.58}
                    />
                    <rect
                      x={88}
                      y={stageCenterY - 260}
                      width={904}
                      height={350}
                      rx={28}
                      fill="url(#bpSubGrid)"
                    />
                    {/* 4 Corner Reticles */}
                    <g stroke={palette.accent} strokeWidth={7} strokeLinecap="round" fill="none" opacity={enter}>
                      <polyline points={`88,${stageCenterY - 208} 88,${stageCenterY - 260} 142,${stageCenterY - 260}`} />
                      <polyline points={`938,${stageCenterY - 260} 992,${stageCenterY - 260} 992,${stageCenterY - 208}`} />
                      <polyline points={`88,${stageCenterY + 38} 88,${stageCenterY + 90} 142,${stageCenterY + 90}`} />
                      <polyline points={`938,${stageCenterY + 90} 992,${stageCenterY + 90} 992,${stageCenterY + 38}`} />
                    </g>
                    {/* Bottom Horizontal Ruler & Gliding Marker */}
                    <line
                      x1={140}
                      y1={stageCenterY + 90}
                      x2={940}
                      y2={stageCenterY + 90}
                      stroke={palette.cardBorder}
                      strokeWidth={3}
                    />
                    {Array.from({ length: 17 }).map((_, ti) => {
                      const tx = 140 + ti * 50;
                      const h = ti % 4 === 0 ? 18 : 10;
                      return (
                        <line
                          key={ti}
                          x1={tx}
                          y1={stageCenterY + 90 - h / 2}
                          x2={tx}
                          y2={stageCenterY + 90 + h / 2}
                          stroke={palette.accent}
                          strokeWidth={ti % 4 === 0 ? 3 : 2}
                          opacity={0.7}
                        />
                      );
                    })}
                    <circle cx={tracerX} cy={stageCenterY + 90} r={9} fill={palette.secondaryAccent} />
                  </svg>

                  <div
                    style={{
                      position: "absolute",
                      left: "110px",
                      right: "110px",
                      top: `${stageCenterY - 230}px`,
                      height: "280px",
                      opacity: stamp.opacity,
                      transform: `scale(${(0.9 + 0.1 * pop) * stamp.scale})`,
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={slide.mainExpression}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      crossOutPart={slide.crossOutPart}
                      accentColor={palette.accent}
                      crossActive={crossActive}
                      fontSizePx={96}
                      maxWidthPx={820}
                      color={palette.ink}
                    />
                  </div>

                  {slide.secondaryExpression && (
                    <div
                      style={{
                        position: "absolute",
                        left: "90px",
                        right: "90px",
                        top: `${stageCenterY + 132}px`,
                        height: "100px",
                      }}
                      className="flex items-center justify-center"
                    >
                      <KatexMath
                        expr={slide.secondaryExpression}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                        fontSizePx={46}
                        maxWidthPx={860}
                        color={palette.muted}
                      />
                    </div>
                  )}

                  {slide.badgeText && (
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: `${stageCenterY + 278}px`,
                      }}
                      className="flex justify-center"
                    >
                      <StagePill
                        text={slide.badgeText}
                        bgColor={palette.cardBg}
                        textColor={palette.ink}
                        borderColor={palette.accent}
                        fontSize={34}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                      />
                    </div>
                  )}
                </>
              );
            }

            if (hookStyle === "spotlight_question") {
              const barW = Math.round(540 * lineSweep);
              return (
                <>
                  <svg width="1080" height="1920" className="absolute inset-0">
                    <defs>
                      <radialGradient id="hookSpotlightGrad" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor={palette.accent} stopOpacity="0.22" />
                        <stop offset="65%" stopColor={palette.accent} stopOpacity="0.06" />
                        <stop offset="100%" stopColor={palette.accent} stopOpacity="0" />
                      </radialGradient>
                    </defs>
                    <circle cx={540} cy={stageCenterY - 85} r={390} fill="url(#hookSpotlightGrad)" />
                    {/* Sweeping accent laser bar under main expression */}
                    <line
                      x1={540 - barW / 2}
                      y1={stageCenterY + 72}
                      x2={540 + barW / 2}
                      y2={stageCenterY + 72}
                      stroke={palette.accent}
                      strokeWidth={7}
                      strokeLinecap="round"
                      opacity={0.9 * enter}
                    />
                    <circle
                      cx={540 + barW / 2}
                      cy={stageCenterY + 72}
                      r={10}
                      fill={palette.secondaryAccent}
                      opacity={lineSweep}
                    />
                  </svg>

                  <div
                    style={{
                      position: "absolute",
                      left: "70px",
                      right: "70px",
                      top: `${stageCenterY - 245}px`,
                      height: "300px",
                      opacity: stamp.opacity,
                      transform: `scale(${(0.88 + 0.12 * pop) * stamp.scale})`,
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={slide.mainExpression}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      crossOutPart={slide.crossOutPart}
                      accentColor={palette.accent}
                      crossActive={crossActive}
                      fontSizePx={108}
                      maxWidthPx={890}
                      color={palette.ink}
                    />
                  </div>

                  {slide.secondaryExpression && (
                    <div
                      style={{
                        position: "absolute",
                        left: "100px",
                        right: "100px",
                        top: `${stageCenterY + 115}px`,
                        height: "110px",
                      }}
                      className="flex items-center justify-center"
                    >
                      <KatexMath
                        expr={slide.secondaryExpression}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                        fontSizePx={46}
                        maxWidthPx={860}
                        color={palette.muted}
                      />
                    </div>
                  )}

                  {slide.badgeText && (
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: `${stageCenterY + 275}px`,
                      }}
                      className="flex justify-center"
                    >
                      <StagePill
                        text={slide.badgeText}
                        bgColor={palette.badgeBg}
                        textColor={palette.badgeText}
                        fontSize={34}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                      />
                    </div>
                  )}
                </>
              );
            }

            // Default / "framed_card": Elevated Spotlight Card with Accent Bar (Zero Circle Collision)
            return (
              <>
                <svg width="1080" height="1920" className="absolute inset-0">
                  <defs>
                    <radialGradient id="hookCardAura" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor={palette.accent} stopOpacity="0.16" />
                      <stop offset="100%" stopColor={palette.accent} stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <circle cx={540} cy={stageCenterY - 80} r={420} fill="url(#hookCardAura)" />
                </svg>

                <div
                  style={{
                    position: "absolute",
                    left: "84px",
                    right: "84px",
                    top: `${stageCenterY - 255}px`,
                    height: "335px",
                    backgroundColor: palette.cardBg,
                    border: `2.5px solid ${palette.cardBorder}`,
                    borderRadius: "36px",
                    overflow: "hidden",
                    opacity: stamp.opacity,
                    transform: `scale(${(0.9 + 0.1 * pop) * stamp.scale})`,
                    boxShadow: "0 18px 42px rgba(15, 23, 42, 0.08)",
                  }}
                  className="flex items-center justify-center px-8"
                >
                  {stamp.sheenVisible && (
                    <div
                      style={{
                        position: "absolute",
                        top: "-20%",
                        bottom: "-20%",
                        left: `${stamp.sheenPct}%`,
                        width: "26%",
                        background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.32), transparent)",
                        transform: "skewX(-20deg)",
                        pointerEvents: "none",
                      }}
                    />
                  )}
                  {/* Top glowing accent ribbon */}
                  <div
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      right: 0,
                      height: "10px",
                      backgroundColor: palette.accent,
                    }}
                  />
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    crossOutPart={slide.crossOutPart}
                    accentColor={palette.accent}
                    crossActive={crossActive}
                    fontSizePx={100}
                    maxWidthPx={830}
                    color={palette.ink}
                  />
                </div>

                {slide.secondaryExpression && (
                  <div
                    style={{
                      position: "absolute",
                      left: "120px",
                      right: "120px",
                      top: `${stageCenterY + 120}px`,
                      height: "110px",
                      backgroundColor: palette.accentSoft,
                      border: `2px solid ${palette.cardBorder}`,
                      borderRadius: "24px",
                    }}
                    className="flex items-center justify-center px-6"
                  >
                    <KatexMath
                      expr={slide.secondaryExpression}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                      fontSizePx={44}
                      maxWidthPx={780}
                      color={palette.ink}
                    />
                  </div>
                )}

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 278}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.cardBg}
                      textColor={palette.ink}
                      borderColor={palette.cardBorder}
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "step_equation" && (() => {
            const cardTone = resolveCardTone(slide, slideIndex);
            const secReveal = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.25) / 0.45)));
            const isEditorial = cardTone === "editorial";
            const isTech = cardTone === "tech_grid";
            const pen1 = computeStepWritingState(0, slideElapsedSec, motionStyle, 0.06, 0.52);
            const pen2 = computeStepWritingState(1, slideElapsedSec, motionStyle, 0.34, 0.56);
            const isRtl1 = isPureArabicText(localizeMathString(slide.mainExpression, notationMode));
            const isRtl2 = isPureArabicText(localizeMathString(slide.secondaryExpression || "", notationMode));
            const clip1 = pen1.enabled
              ? isRtl1
                ? `inset(-12px 0px -12px ${(1 - pen1.revealP) * 100}%)`
                : `inset(-12px ${(1 - pen1.revealP) * 100}% -12px 0px)`
              : undefined;
            const clip2 = pen2.enabled
              ? isRtl2
                ? `inset(-12px 0px -12px ${(1 - pen2.revealP) * 100}%)`
                : `inset(-12px ${(1 - pen2.revealP) * 100}% -12px 0px)`
              : undefined;
            const slashP = slide.crossOutPart && crossActive ? easeOutCubic(Math.min(1, (slideElapsedSec - 0.55) / 0.35)) : 0;

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "96px",
                    right: "96px",
                    top: `${stageCenterY - 315}px`,
                    minHeight: "205px",
                    backgroundColor: palette.cardBg,
                    border: `2.5px solid ${palette.cardBorder}`,
                    borderRadius: isTech ? "22px" : "32px",
                    padding: "24px 36px",
                    overflow: "hidden",
                  }}
                  className="flex items-center justify-center"
                >
                  {isEditorial && (
                    <div
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        right: 0,
                        width: "10px",
                        backgroundColor: palette.secondaryAccent,
                      }}
                    />
                  )}
                  <div className="relative inline-flex items-center justify-center">
                    <div style={{ clipPath: clip1 }}>
                      <KatexMath
                        expr={slide.mainExpression}
                        notationMode={notationMode}
                        accentPart={slide.accentPart}
                        crossOutPart={slide.crossOutPart}
                        accentColor={palette.accent}
                        crossActive={crossActive}
                        fontSizePx={72}
                        maxWidthPx={810}
                        color={palette.ink}
                      />
                    </div>
                    {pen1.penActive && (
                      <div
                        style={{
                          position: "absolute",
                          left: `${isRtl1 ? (1 - pen1.revealP) * 100 : pen1.revealP * 100}%`,
                          top: "50%",
                          transform: `translate(-4px, calc(-100% + ${pen1.penBobY}px))`,
                        }}
                      >
                        <PenNibSvg accentColor={palette.accent} isLightBoard={!isDarkStage} />
                      </div>
                    )}
                    {slashP > 0.04 && shouldEnablePenWriting(motionStyle) && (
                      <svg
                        width="100%"
                        height="100%"
                        viewBox="0 0 240 80"
                        preserveAspectRatio="none"
                        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
                      >
                        <line
                          x1="28"
                          y1="62"
                          x2={28 + 184 * slashP}
                          y2={62 - 44 * slashP}
                          stroke={palette.accent}
                          strokeWidth="5"
                          strokeLinecap="round"
                          opacity={0.78}
                        />
                      </svg>
                    )}
                  </div>
                </div>

                <svg width="1080" height="1920" className="absolute inset-0">
                  <g opacity={enter * 0.85} stroke={palette.accent} strokeWidth={6} strokeLinecap="round" fill="none">
                    <line x1="540" y1={stageCenterY - 82} x2="540" y2={stageCenterY + 6} />
                    <polyline points={`518,${stageCenterY - 18} 540,${stageCenterY + 8} 562,${stageCenterY - 18}`} />
                  </g>
                </svg>

                {slide.secondaryExpression && (
                  <div
                    style={{
                      position: "absolute",
                      left: "96px",
                      right: "96px",
                      top: `${stageCenterY + 34}px`,
                      minHeight: "215px",
                      backgroundColor: isTech ? palette.cardBg : palette.accentSoft,
                      border: `3px ${isTech ? "dashed" : "solid"} ${palette.accent}`,
                      borderRadius: isTech ? "24px" : "34px",
                      padding: "22px 36px",
                      opacity: secReveal,
                      transform: `scale(${0.95 + 0.05 * secReveal})`,
                      overflow: "hidden",
                    }}
                    className="flex items-center justify-center"
                  >
                    <div
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        height: "8px",
                        backgroundColor: palette.accent,
                        opacity: cardTone === "bold_accent" ? 1 : 0.45,
                      }}
                    />
                    <div className="relative inline-flex items-center justify-center">
                      <div style={{ clipPath: clip2 }}>
                        <KatexMath
                          expr={slide.secondaryExpression}
                          notationMode={notationMode}
                          accentPart={slide.accentPart}
                          accentColor={palette.accent}
                          fontSizePx={72}
                          maxWidthPx={820}
                          color={palette.ink}
                        />
                      </div>
                      {pen2.penActive && (
                        <div
                          style={{
                            position: "absolute",
                            left: `${isRtl2 ? (1 - pen2.revealP) * 100 : pen2.revealP * 100}%`,
                            top: "50%",
                            transform: `translate(-4px, calc(-100% + ${pen2.penBobY}px))`,
                          }}
                        >
                          <PenNibSvg accentColor={palette.accent} isLightBoard={!isDarkStage} />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 305}px`,
                      opacity: secReveal,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.accentSoft}
                      textColor={palette.accent}
                      borderColor={palette.accent}
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "equation_morph" && (() => {
            const m = morphFrameForCam!;
            const quizMasked = Boolean(slide.visualData?.stepQuizMode) && progress < 0.7;
            const arrowAngle = Math.atan2(m.endY - m.ctrlY, m.endX - m.ctrlX);
            const arrowSize = 18;
            const ax1 = m.endX - arrowSize * Math.cos(arrowAngle - Math.PI / 6);
            const ay1 = m.endY - arrowSize * Math.sin(arrowAngle - Math.PI / 6);
            const ax2 = m.endX - arrowSize * Math.cos(arrowAngle + Math.PI / 6);
            const ay2 = m.endY - arrowSize * Math.sin(arrowAngle + Math.PI / 6);

            return (
              <>
                {/* Top Within-Slide Stage Progress Segments */}
                <div
                  style={{
                    position: "absolute",
                    left: "96px",
                    right: "96px",
                    top: "420px",
                  }}
                  className="flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      dir="rtl"
                      style={{
                        fontSize: "26px",
                        color: palette.muted,
                        fontFamily: "var(--font-sans)",
                      }}
                      className="font-bold"
                    >
                      الحل خطوة بخطوة ({m.transIdx + 1} / {m.stages.length - 1})
                    </span>
                    <span
                      style={{
                        fontSize: "24px",
                        color: palette.accent,
                        fontFamily: "var(--font-mono)",
                      }}
                      className="font-bold"
                    >
                      {m.relationFlipped
                        ? "عكس المتراجحة!"
                        : m.motionType === "to_exponent"
                          ? "رفع للأس"
                          : m.motionType === "flip_sign" || m.motionType === "cross_equals"
                            ? m.relationSymbol === "="
                              ? "نقل عبر ="
                              : `نقل عبر ${m.relationSymbol}`
                            : m.motionType === "cancel_merge"
                              ? "اختصار وتبسيط"
                              : "خطوة تالية"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {m.stages.map((_, stIdx) => {
                      const done = stIdx <= m.transIdx + (m.localP >= 0.68 ? 1 : 0);
                      const isCurrent = stIdx === m.transIdx + (m.localP >= 0.48 ? 1 : 0);
                      return (
                        <div
                          key={stIdx}
                          style={{
                            height: "8px",
                            backgroundColor: isCurrent
                              ? palette.accent
                              : done
                                ? palette.ink
                                : palette.cardBorder,
                            opacity: done || isCurrent ? 1 : 0.45,
                            borderRadius: "4px",
                          }}
                          className="flex-1 transition-colors"
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Downward Connector Arrows + Step Reasons Between Lines */}
                {m.connectors.map((conn) => {
                  if (conn.opacity <= 0.02) return null;
                  return (
                    <div
                      key={conn.index}
                      style={{
                        position: "absolute",
                        left: "100px",
                        right: "100px",
                        top: `${conn.fromY}px`,
                        height: `${Math.max(24, conn.toY - conn.fromY)}px`,
                        opacity: conn.opacity,
                      }}
                      className="flex items-center justify-center gap-4"
                    >
                      <div
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "9999px",
                          backgroundColor: conn.isActive ? palette.accent : palette.accentSoft,
                          color: conn.isActive ? "#FFFFFF" : palette.accent,
                          fontSize: "24px",
                        }}
                        className="flex items-center justify-center font-extrabold shrink-0"
                      >
                        ↓
                      </div>
                      {conn.note && (
                        <div
                          dir="rtl"
                          style={{
                            fontSize: m.stages.length >= 4 ? "26px" : "29px",
                            color: conn.isActive ? palette.accent : palette.muted,
                            fontFamily: "var(--font-sans)",
                            backgroundColor: conn.isActive ? palette.accentSoft : palette.cardBg,
                            border: `1.5px solid ${conn.isActive ? palette.accent : palette.cardBorder}`,
                            borderRadius: "14px",
                            padding: "6px 20px",
                          }}
                          className="font-bold text-right truncate max-w-[760px]"
                        >
                          {conn.note}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Progressive Equation Lines Stacked Vertically */}
                {m.rows.map((row) => {
                  if (row.opacity <= 0.02) return null;
                  const scale = 0.94 + 0.06 * Math.min(1.08, row.revealP);
                  const borderColor = row.isFinalAnswer
                    ? palette.accent
                    : row.isActiveTarget
                      ? palette.accent
                      : row.isSource
                        ? palette.ink
                        : palette.cardBorder;
                  const bgColor = row.isFinalAnswer ? palette.accentSoft : palette.cardBg;

                  return (
                    <div
                      key={row.index}
                      style={{
                        position: "absolute",
                        left: "84px",
                        right: "84px",
                        top: `${row.topY}px`,
                        height: `${row.height}px`,
                        backgroundColor: bgColor,
                        border: `${row.isFinalAnswer || row.isActiveTarget ? 3.5 : 2}px solid ${borderColor}`,
                        borderRadius: "26px",
                        opacity: row.opacity * (row.isCompleted && !row.isSource && !row.isActiveTarget ? 0.86 : 1),
                        transform: `scale(${scale})`,
                        padding: "8px 32px",
                        boxShadow: row.isFinalAnswer ? "0 14px 36px rgba(230, 57, 40, 0.16)" : undefined,
                      }}
                      className="flex items-center justify-center overflow-hidden"
                    >
                      {(() => {
                        const hideRowForQuiz = quizMasked && row.index === m.stages.length - 1;
                        return (
                          <KatexMath
                            expr={hideRowForQuiz ? "؟" : row.stage.expr}
                            notationMode={notationMode}
                            accentPart={hideRowForQuiz ? undefined : row.highlightToken}
                            crossOutPart={hideRowForQuiz ? undefined : row.crossToken}
                            accentColor={palette.accent}
                            crossActive={row.crossActive && !hideRowForQuiz}
                            displayMode={false}
                            fontSizePx={row.fontSizePx}
                            maxWidthPx={830}
                            maxHeightPx={Math.max(46, row.height - 18)}
                            color={row.isFinalAnswer || hideRowForQuiz ? palette.accent : palette.ink}
                          />
                        );
                      })()}
                    </div>
                  );
                })}

                {/* Animated Bezier Curved Path, Trail Particles & Landing Ring */}
                <svg width="1080" height="1920" className="absolute inset-0">
                  {m.movingToken && m.arcDrawP > 0.02 && (
                    <>
                      <path
                        d={`M ${m.startX} ${m.startY} Q ${m.ctrlX} ${m.ctrlY} ${m.endX} ${m.endY}`}
                        fill="none"
                        stroke={palette.accent}
                        strokeWidth={4}
                        strokeDasharray="12 10"
                        opacity={0.42 * m.arcDrawP * (m.phase === "settle" ? 0.3 : 1)}
                        strokeLinecap="round"
                      />
                      <path
                        d={`M ${m.startX} ${m.startY} Q ${m.ctrlX} ${m.ctrlY} ${m.endX} ${m.endY}`}
                        fill="none"
                        stroke={palette.accent}
                        strokeWidth={6}
                        pathLength={1}
                        strokeDasharray="1"
                        strokeDashoffset={1 - m.flightT}
                        opacity={m.phase === "settle" ? 0.35 : 0.92}
                        strokeLinecap="round"
                      />
                      {m.flightT > 0.72 && (
                        <polyline
                          points={`${ax1},${ay1} ${m.endX},${m.endY} ${ax2},${ay2}`}
                          fill="none"
                          stroke={palette.accent}
                          strokeWidth={6}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={m.phase === "settle" ? 0.4 : 0.95}
                        />
                      )}
                    </>
                  )}

                  {m.trailPoints.map((tp, idx) => (
                    <circle
                      key={`tp-${idx}`}
                      cx={tp.x}
                      cy={tp.y}
                      r={tp.radius}
                      fill={idx % 2 === 0 ? palette.accent : palette.secondaryAccent}
                      opacity={tp.alpha}
                    />
                  ))}

                  {m.landRingP > 0 && (
                    <circle
                      cx={m.endX}
                      cy={m.endY}
                      r={18 + 46 * m.landRingP}
                      fill="none"
                      stroke={palette.accent}
                      strokeWidth={5}
                      opacity={(1 - m.landRingP) * 0.85}
                    />
                  )}
                </svg>

                {/* Physically Flying KaTeX Token with Mid-Air Sign/Operator Flip Aura */}
                {m.showFlight && m.displayFlyingToken && m.flyOpacity > 0.02 && (
                  <div
                    style={{
                      position: "absolute",
                      left: `${m.flyX}px`,
                      top: `${m.flyY}px`,
                      transform: `translate(-50%, -50%) scale(${m.flyScale * (1 + m.midFlipStrength * 0.16)}, ${m.flyScale * (1 - m.midFlipStrength * 0.14)})`,
                      opacity: m.flyOpacity,
                      backgroundColor: m.midFlipStrength > 0.45 ? palette.secondaryAccent : palette.accent,
                      color: "#FFFFFF",
                      borderRadius: "16px",
                      padding: "6px 18px",
                      boxShadow: `0 12px 28px ${m.midFlipStrength > 0.45 ? "rgba(245, 158, 11, 0.48)" : "rgba(230, 57, 40, 0.34)"}`,
                    }}
                    className="flex flex-col items-center justify-center gap-0.5"
                  >
                    <KatexMath
                      expr={m.displayFlyingToken}
                      notationMode={notationMode}
                      displayMode={false}
                      fontSizePx={32}
                      color="#FFFFFF"
                    />
                    {m.midFlipStrength > 0.42 && (
                      <span
                        dir="rtl"
                        style={{ fontSize: "15px", fontFamily: "var(--font-sans)" }}
                        className="font-extrabold text-white/95 whitespace-nowrap leading-none pb-0.5"
                      >
                        {m.relationFlipped ? "عكس الإشارة!" : `عبر ${m.relationSymbol}`}
                      </span>
                    )}
                  </div>
                )}

                {/* Bottom Active Summary / Answer Pill */}
                {m.activeNote && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${m.bottomNoteY}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={m.activeNote}
                      bgColor={m.phase === "settle" && m.transIdx === m.stages.length - 2 ? palette.badgeBg : palette.accentSoft}
                      textColor={m.phase === "settle" && m.transIdx === m.stages.length - 2 ? palette.badgeText : palette.accent}
                      borderColor={palette.accent}
                      fontSize={31}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "live_solve" && (() => {
            const m = liveSolveFrameForCam!;
            const activeRow = m.rows[m.activeStepIndex];
            const isLightBoard = slide.theme === "light";
            const sheetSurface = isLightBoard ? "rgba(255,255,255,0.92)" : palette.cardBg;
            const rulingColor = isLightBoard ? "rgba(15, 23, 42, 0.06)" : "rgba(255, 255, 255, 0.07)";
            const ruleStep = 58;
            const rulingLines: number[] = [];
            for (let y = 52; y < m.sheetHeight + 520; y += ruleStep) {
              rulingLines.push(y);
            }

            return (
              <>
                {/* Pinned Original Question Box */}
                <div
                  style={{
                    position: "absolute",
                    left: "72px",
                    right: "72px",
                    top: `${m.questionTop}px`,
                    height: `${m.questionHeight}px`,
                    backgroundColor: palette.cardBg,
                    border: `2px solid ${palette.cardBorder}`,
                    borderRadius: "24px",
                    opacity: m.questionRevealP,
                    transform: `translateY(${(1 - m.questionRevealP) * 14}px)`,
                    padding: "14px 32px",
                  }}
                  className="flex flex-col items-center justify-center gap-2 overflow-hidden"
                >
                  <div
                    dir="rtl"
                    style={{
                      position: "absolute",
                      top: "12px",
                      right: "22px",
                      fontSize: "20px",
                      color: palette.accent,
                      fontFamily: "var(--font-sans)",
                    }}
                    className="font-extrabold tracking-tight"
                  >
                    السؤال
                  </div>
                  <div className="flex items-center justify-center pt-2">
                    <KatexMath
                      expr={m.question}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                      fontSizePx={54}
                      maxWidthPx={760}
                      maxHeightPx={96}
                      color={palette.ink}
                      displayMode={false}
                    />
                  </div>
                  <div
                    style={{
                      width: `${Math.round(460 * m.questionUnderlineP)}px`,
                      height: "4px",
                      borderRadius: "9999px",
                      backgroundColor: palette.accent,
                      opacity: 0.78,
                    }}
                  />
                </div>

                {/* Live Handwritten Solving Sheet */}
                <div
                  style={{
                    position: "absolute",
                    left: "72px",
                    right: "72px",
                    top: `${m.sheetTop}px`,
                    height: `${m.sheetHeight}px`,
                    backgroundColor: sheetSurface,
                    border: `2px solid ${palette.cardBorder}`,
                    borderRadius: "28px",
                    overflow: "hidden",
                  }}
                >
                  {/* Scrolling Inner Sheet */}
                  <div
                    style={{
                      position: "relative",
                      width: "100%",
                      height: "100%",
                      transform: `translateY(-${m.scrollOffsetY}px)`,
                    }}
                  >
                    {/* Faint Notebook / Chalkboard Ruling Lines */}
                    {rulingLines.map((ry, rIdx) => (
                      <div
                        key={rIdx}
                        style={{
                          position: "absolute",
                          left: "28px",
                          right: "28px",
                          top: `${ry}px`,
                          height: "1.5px",
                          backgroundColor: rulingColor,
                        }}
                      />
                    ))}

                    {m.rows.map((row) => {
                      if (!row.started || row.rowOpacity <= 0.01) return null;
                      const localizedExpr = localizeMathString(row.step.expr, notationMode);
                      const isRtlExpr = isPureArabicText(localizedExpr);
                      const propText = (row.step.propertyLabel || row.step.note || "").trim();
                      const relTop = row.topY - m.sheetTop;
                      const relExprTop = row.exprCenterY - row.topY;
                      const relPropTop = row.propertyY - row.topY;
                      const penXPercent = isRtlExpr ? (1 - row.writeP) * 100 : row.writeP * 100;
                      const clipPath = isRtlExpr
                        ? `inset(-12px 0px -12px ${(1 - row.writeP) * 100}%)`
                        : `inset(-12px ${(1 - row.writeP) * 100}% -12px 0px)`;
                      const boxW = 796;
                      const boxH = row.height - 12;
                      const perimeter = 2 * (boxW + boxH);
                      const spotDim =
                        spotlightActiveEnabled && m.activeStepIndex >= 0 && !row.isActive && !row.isFinalAnswer
                          ? 0.62
                          : 1;

                      return (
                        <div
                          key={row.index}
                          style={{
                            position: "absolute",
                            left: "20px",
                            right: "20px",
                            top: `${relTop}px`,
                            height: `${row.height}px`,
                            opacity: row.rowOpacity * spotDim,
                          }}
                        >
                          {/* Subtle active row highlight */}
                          {row.isActive && !row.isFinalAnswer && (
                            <div
                              style={{
                                position: "absolute",
                                inset: "4px 6px",
                                borderRadius: "20px",
                                backgroundColor: palette.accentSoft,
                                opacity: 0.45,
                              }}
                            />
                          )}

                          {/* Final Answer Animated Frame + Celebration Burst */}
                          {row.isFinalAnswer && row.finalBoxP > 0.02 && (() => {
                            const ansBurst = computeAnswerBurstFrame(
                              boxW / 2,
                              boxH / 2,
                              row.finalBoxP,
                              isBurstEnhancedMotion(motionStyle) ? 1.15 : 0.75,
                              row.index
                            );
                            return (
                            <>
                              <div
                                style={{
                                  position: "absolute",
                                  inset: "4px 6px",
                                  borderRadius: "22px",
                                  backgroundColor: palette.accentSoft,
                                  opacity: 0.55 * row.finalBoxP,
                                }}
                              />
                              <svg
                                width="100%"
                                height="100%"
                                viewBox={`0 0 ${boxW} ${boxH}`}
                                style={{ position: "absolute", inset: "4px 6px", width: "calc(100% - 12px)", height: "calc(100% - 8px)", overflow: "visible" }}
                              >
                                <AnswerBurstSvg
                                  burst={ansBurst}
                                  cx={boxW / 2}
                                  cy={boxH / 2}
                                  accentColor={palette.accent}
                                  secondaryColor={palette.secondaryAccent}
                                />
                                <rect
                                  x="2"
                                  y="2"
                                  width={boxW - 4}
                                  height={boxH - 4}
                                  rx="20"
                                  fill="none"
                                  stroke={palette.accent}
                                  strokeWidth="4"
                                  strokeDasharray={perimeter}
                                  strokeDashoffset={perimeter * (1 - row.finalBoxP)}
                                />
                              </svg>
                              <div
                                dir="rtl"
                                style={{
                                  position: "absolute",
                                  top: "12px",
                                  left: "24px",
                                  fontSize: "20px",
                                  color: palette.accent,
                                  fontFamily: "var(--font-sans)",
                                  opacity: row.finalBoxP,
                                }}
                                className="font-extrabold"
                              >
                                ✓ النتيجة
                              </div>
                            </>
                            );
                          })()}

                          {/* Step Number Badge on Right */}
                          <div
                            style={{
                              position: "absolute",
                              right: "16px",
                              top: `${relExprTop - 21}px`,
                              width: "42px",
                              height: "42px",
                              borderRadius: "12px",
                              backgroundColor:
                                row.isActive || row.isFinalAnswer ? palette.accent : palette.accentSoft,
                              color: row.isActive || row.isFinalAnswer ? "#FFFFFF" : palette.accent,
                              fontFamily: "var(--font-mono)",
                              fontSize: "22px",
                            }}
                            className="flex items-center justify-center font-extrabold"
                          >
                            {row.index + 1}
                          </div>

                          {/* Centered Writing Area with Progressive Clip & Moving Pen Nib */}
                          {(() => {
                            const writeBoxH = Math.max(88, Math.round(row.height * 0.58));
                            return (
                              <div
                                style={{
                                  position: "absolute",
                                  left: "36px",
                                  right: "76px",
                                  top: `${relExprTop - writeBoxH / 2}px`,
                                  height: `${writeBoxH}px`,
                                }}
                                className="flex items-center justify-center"
                              >
                                <div className="relative inline-flex items-center justify-center">
                                  <div style={{ clipPath }}>
                                    <KatexMath
                                      expr={row.step.expr}
                                      notationMode={notationMode}
                                      accentPart={row.step.accentPart}
                                      crossOutPart={row.step.crossOutPart}
                                      accentColor={palette.accent}
                                      crossActive={row.crossP > 0.35}
                                      fontSizePx={row.exprFontSize}
                                      maxWidthPx={680}
                                      maxHeightPx={writeBoxH - 4}
                                      color={row.isFinalAnswer ? palette.accent : palette.ink}
                                      displayMode={false}
                                    />
                                  </div>

                              {/* Animated Pen / Chalk Nib Following Live Stroke Front */}
                              {row.penActive && (
                                <div
                                  style={{
                                    position: "absolute",
                                    left: `${penXPercent}%`,
                                    top: "50%",
                                    transform: `translate(-4px, calc(-100% + ${row.penBobY}px))`,
                                    pointerEvents: "none",
                                  }}
                                >
                                  {/* Glowing Ink Drop at Nib Tip */}
                                  <div
                                    style={{
                                      position: "absolute",
                                      left: "-4px",
                                      bottom: "-5px",
                                      width: "12px",
                                      height: "12px",
                                      borderRadius: "9999px",
                                      backgroundColor: palette.accent,
                                      boxShadow: `0 0 14px ${palette.accent}`,
                                    }}
                                  />
                                  {/* Sleek Tilted Pen / Chalk Silhouette */}
                                  <svg width="46" height="54" viewBox="0 0 46 54" fill="none">
                                    <path
                                      d="M4 50 L14 34 L36 6 C38 3 42 4 43 7 C44 9 43 12 41 14 L19 40 Z"
                                      fill={isLightBoard ? "#0F172A" : "#F8FAFC"}
                                      stroke={palette.accent}
                                      strokeWidth="2.5"
                                      strokeLinejoin="round"
                                    />
                                    <path d="M4 50 L14 34 L19 40 Z" fill={palette.accent} />
                                  </svg>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                          {/* Applied Mathematical Property / Rule Tag */}
                          {propText && row.propertyP > 0.02 && (
                            <div
                              dir="rtl"
                              style={{
                                position: "absolute",
                                left: "36px",
                                right: "76px",
                                top: `${relPropTop - 20}px`,
                                opacity: row.propertyP,
                                transform: `translateY(${(1 - row.propertyP) * 8}px)`,
                              }}
                              className="flex items-center justify-center"
                            >
                              <div
                                style={{
                                  fontSize: "23px",
                                  color: row.isActive || row.isFinalAnswer ? palette.accent : palette.muted,
                                  fontFamily: "var(--font-sans)",
                                  backgroundColor:
                                    row.isActive || row.isFinalAnswer ? palette.accentSoft : "transparent",
                                  border: `1.5px solid ${
                                    row.isActive || row.isFinalAnswer ? palette.accent : palette.cardBorder
                                  }`,
                                  borderRadius: "9999px",
                                  padding: "3px 18px",
                                }}
                                className="font-bold truncate max-w-[660px]"
                              >
                                {propText}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Active Property / Step Caption Pill */}
                {m.activeNoteText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${m.sheetBottom + 18}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={m.activeNoteText}
                      bgColor={activeRow?.isFinalAnswer ? palette.badgeBg : palette.accentSoft}
                      textColor={activeRow?.isFinalAnswer ? palette.badgeText : palette.accent}
                      borderColor={palette.accent}
                      fontSize={29}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "long_division" && (() => {
            const m = computeLongDivisionFrame(slide, slideElapsedSec, duration);
            const fmtDigits = (raw: string) =>
              notationMode === "arabic"
                ? raw.replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)] ?? d)
                : raw;
            const isLightBoard = slide.theme === "light";
            const sheetSurface = isLightBoard ? "rgba(255,255,255,0.94)" : palette.cardBg;
            const opTabs: { id: typeof m.activeOpPhase; label: string }[] = [
              { id: "divide", label: "١. اقسم ÷" },
              { id: "multiply", label: "٢. اضرب ×" },
              { id: "subtract", label: "٣. اطرح −" },
              { id: "bring_down", label: "٤. أنزل ↓" },
            ];
            const activeCyc = m.cycles[m.activeCycleIndex]?.cycle;
            const digitFontSize = m.cellW >= 86 ? 60 : m.cellW >= 80 ? 54 : 48;
            const headerProblem = `${fmtDigits(m.data.dividend)} ÷ ${fmtDigits(m.data.divisor)}`;
            const bracketX = m.dividendStartX - 16;
            const bracketTopY = m.dividendY - m.rowStepY * 0.48;
            const bracketBottomY = m.dividendY + m.rowStepY * 0.56;
            const bracketRightX = m.dividendStartX + m.data.dividend.length * m.cellW + 16;

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: `${m.boardLeft}px`,
                    top: `${m.boardTop}px`,
                    width: `${m.boardWidth}px`,
                    height: `${m.boardHeight}px`,
                    backgroundColor: sheetSurface,
                    border: `2px solid ${palette.cardBorder}`,
                    borderRadius: "28px",
                    overflow: "hidden",
                  }}
                >
                  {/* Top Operation Tracker + Problem Header */}
                  <div
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      right: 0,
                      height: "126px",
                      borderBottom: `1.5px solid ${palette.cardBorder}`,
                      padding: "16px 26px 10px",
                    }}
                    className="flex flex-col items-center justify-between"
                  >
                    <div dir="rtl" className="w-full flex items-center justify-center gap-2.5">
                      {opTabs.map((tab) => {
                        const isOpActive = m.activeOpPhase === tab.id;
                        return (
                          <div
                            key={tab.id}
                            style={{
                              fontSize: "23px",
                              fontFamily: "var(--font-sans)",
                              backgroundColor: isOpActive ? palette.accent : "transparent",
                              color: isOpActive ? "#FFFFFF" : palette.muted,
                              border: `1.5px solid ${isOpActive ? palette.accent : palette.cardBorder}`,
                              borderRadius: "9999px",
                              padding: "5px 18px",
                            }}
                            className="font-extrabold whitespace-nowrap transition-colors"
                          >
                            {tab.label}
                          </div>
                        );
                      })}
                    </div>

                    <div
                      dir="ltr"
                      style={{
                        fontSize: "30px",
                        color: palette.ink,
                        fontFamily: "var(--font-mono)",
                      }}
                      className="font-extrabold tracking-wide"
                    >
                      {headerProblem}
                      {m.finalAnswerP > 0.1 ? ` = ${fmtDigits(m.data.quotient)}` : ""}
                    </div>
                  </div>

                  {/* Clipped Scrolling Long-Division Tableau */}
                  <div
                    style={{
                      position: "absolute",
                      top: "126px",
                      left: 0,
                      right: 0,
                      bottom: 0,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        position: "relative",
                        width: "100%",
                        height: "100%",
                        transform: `translateY(${-(m.boardTop + 126) - m.scrollOffsetY}px)`,
                      }}
                    >
                      {/* SVG Vector Layer: Bracket + Subtraction Lines + Bring-down Arrows */}
                      <svg
                        width="1080"
                        height="2200"
                        className="absolute left-0 top-0 pointer-events-none"
                      >
                        {/* Classic Long Division Bracket (Vertical + Horizontal Top Bar) */}
                        <line
                          x1={bracketX}
                          y1={bracketTopY}
                          x2={bracketX}
                          y2={bracketTopY + (bracketBottomY - bracketTopY) * m.bracketRevealP}
                          stroke={palette.ink}
                          strokeWidth="5.5"
                          strokeLinecap="round"
                        />
                        <line
                          x1={bracketX}
                          y1={bracketTopY}
                          x2={bracketX + (bracketRightX - bracketX) * m.bracketRevealP}
                          y2={bracketTopY}
                          stroke={palette.ink}
                          strokeWidth="5.5"
                          strokeLinecap="round"
                        />

                        {/* Active Highlight Column Wash Behind Initial Partial Dividend */}
                        {activeCyc && activeCyc.index === 0 && m.activeOpPhase === "divide" && (
                          <rect
                            x={m.dividendStartX + activeCyc.startCol * m.cellW + 4}
                            y={m.dividendY - m.rowStepY * 0.4}
                            width={(activeCyc.endCol - activeCyc.startCol + 1) * m.cellW - 8}
                            height={m.rowStepY * 0.8}
                            rx="14"
                            fill={palette.accentSoft}
                          />
                        )}

                        {/* Subtraction Horizontal Bars & Bring-Down Arrows per Cycle */}
                        {m.cycles.map((cycF) => {
                          if (!cycF.started) return null;
                          const c = cycF.cycle;
                          const prodY = m.dividendY + (c.index * 2 + 1) * m.rowStepY;
                          const lineY = prodY + m.rowStepY * 0.48;
                          const leftMostCol = Math.min(c.startCol, c.endCol - c.product.length + 1);
                          const lineX1 = m.dividendStartX + leftMostCol * m.cellW - 14;
                          const lineX2 = m.dividendStartX + (c.endCol + 1) * m.cellW + 10;
                          const remY = prodY + m.rowStepY;

                          const arrowX =
                            c.bringDownCol !== null
                              ? m.dividendStartX + c.bringDownCol * m.cellW + m.cellW / 2
                              : 0;
                          const arrowStartY = m.dividendY + m.rowStepY * 0.44;
                          const arrowEndY = remY - m.rowStepY * 0.44;

                          return (
                            <g key={c.index}>
                              {cycF.subtractP > 0.02 && (
                                <line
                                  x1={lineX1}
                                  y1={lineY}
                                  x2={lineX1 + (lineX2 - lineX1) * cycF.subtractP}
                                  y2={lineY}
                                  stroke={palette.ink}
                                  strokeWidth="4"
                                  strokeLinecap="round"
                                />
                              )}

                              {c.bringDownCol !== null && cycF.bringDownP > 0.02 && (
                                <>
                                  <line
                                    x1={arrowX}
                                    y1={arrowStartY}
                                    x2={arrowX}
                                    y2={arrowStartY + (arrowEndY - arrowStartY) * cycF.bringDownP}
                                    stroke={palette.accent}
                                    strokeWidth="3.5"
                                    strokeDasharray="8 6"
                                    strokeLinecap="round"
                                  />
                                  {cycF.bringDownP > 0.5 && (
                                    <polygon
                                      points={`${arrowX - 8},${arrowEndY - 12} ${arrowX + 8},${arrowEndY - 12} ${arrowX},${arrowEndY + 2}`}
                                      fill={palette.accent}
                                      opacity={Math.min(1, (cycF.bringDownP - 0.5) * 2)}
                                    />
                                  )}
                                </>
                              )}
                            </g>
                          );
                        })}
                      </svg>

                      {/* Divisor Cell */}
                      <div
                        style={{
                          position: "absolute",
                          left: `${m.tableauStartX}px`,
                          top: `${m.dividendY - m.rowStepY / 2}px`,
                          width: `${m.divisorAreaWidth}px`,
                          height: `${m.rowStepY}px`,
                          fontSize: `${digitFontSize}px`,
                          fontFamily: "var(--font-mono)",
                          color:
                            m.activeOpPhase === "divide" || m.activeOpPhase === "multiply"
                              ? palette.accent
                              : palette.ink,
                          transform:
                            m.activeOpPhase === "divide" || m.activeOpPhase === "multiply"
                              ? "scale(1.08)"
                              : undefined,
                        }}
                        className="flex items-center justify-center font-extrabold"
                      >
                        {fmtDigits(m.data.divisor)}
                      </div>

                      {/* Dividend Digits Row */}
                      {m.data.dividend.split("").map((digit, dIdx) => {
                        const dx = m.dividendStartX + dIdx * m.cellW;
                        const isBringTarget =
                          m.activeOpPhase === "bring_down" && activeCyc?.bringDownCol === dIdx;
                        return (
                          <div
                            key={`div-${dIdx}`}
                            style={{
                              position: "absolute",
                              left: `${dx}px`,
                              top: `${m.dividendY - m.rowStepY / 2}px`,
                              width: `${m.cellW}px`,
                              height: `${m.rowStepY}px`,
                              fontSize: `${digitFontSize}px`,
                              fontFamily: "var(--font-mono)",
                              color: isBringTarget ? palette.accent : palette.ink,
                            }}
                            className="flex items-center justify-center font-extrabold"
                          >
                            {fmtDigits(digit)}
                          </div>
                        );
                      })}

                      {/* Final Quotient Highlight Wash */}
                      {m.finalAnswerP > 0.05 && m.cycles.length > 0 && (
                        <div
                          style={{
                            position: "absolute",
                            left: `${m.dividendStartX + m.cycles[0].cycle.endCol * m.cellW - 4}px`,
                            top: `${m.quotientY - m.rowStepY * 0.44}px`,
                            width: `${(m.cycles[m.cycles.length - 1].cycle.endCol - m.cycles[0].cycle.endCol + 1) * m.cellW + 8}px`,
                            height: `${m.rowStepY * 0.84}px`,
                            borderRadius: "16px",
                            backgroundColor: palette.accentSoft,
                            border: `2.5px solid ${palette.accent}`,
                            opacity: m.finalAnswerP,
                          }}
                        />
                      )}

                      {/* Quotient Digits, Subtraction Rows, Remainder Rows & Bring-Down Animation */}
                      {m.cycles.map((cycF) => {
                        if (!cycF.started) return null;
                        const c = cycF.cycle;
                        const prodY = m.dividendY + (c.index * 2 + 1) * m.rowStepY;
                        const remY = prodY + m.rowStepY;
                        const pDigits = c.product.split("");
                        const rDigits = c.remainder.split("");
                        const isLastCycle = c.index === m.cycles.length - 1;
                        const remHighlight =
                          isLastCycle && c.bringDownCol === null && cycF.subtractP > 0.7;

                        return (
                          <div key={`cyc-${c.index}`}>
                            {/* Quotient Digit */}
                            {cycF.divideP > 0.02 && (
                              <div
                                style={{
                                  position: "absolute",
                                  left: `${m.dividendStartX + c.endCol * m.cellW}px`,
                                  top: `${m.quotientY - m.rowStepY / 2}px`,
                                  width: `${m.cellW}px`,
                                  height: `${m.rowStepY}px`,
                                  fontSize: `${digitFontSize}px`,
                                  fontFamily: "var(--font-mono)",
                                  color:
                                    cycF.isActive && m.activeOpPhase === "divide"
                                      ? palette.accent
                                      : m.finalAnswerP > 0.1
                                        ? palette.accent
                                        : palette.ink,
                                  opacity: cycF.divideP,
                                  transform: `scale(${0.72 + 0.28 * cycF.divideP})`,
                                }}
                                className="flex items-center justify-center font-extrabold"
                              >
                                {fmtDigits(c.quotientDigit)}
                              </div>
                            )}

                            {/* Minus Sign & Product Digits */}
                            {cycF.multiplyP > 0.02 && (
                              <>
                                <div
                                  style={{
                                    position: "absolute",
                                    left: `${
                                      m.dividendStartX +
                                      (c.endCol - pDigits.length + 1) * m.cellW -
                                      m.cellW * 0.52
                                    }px`,
                                    top: `${prodY - m.rowStepY / 2}px`,
                                    width: `${m.cellW * 0.5}px`,
                                    height: `${m.rowStepY}px`,
                                    fontSize: `${Math.round(digitFontSize * 0.85)}px`,
                                    fontFamily: "var(--font-mono)",
                                    color: palette.accent,
                                    opacity: cycF.multiplyP,
                                  }}
                                  className="flex items-center justify-center font-extrabold"
                                >
                                  −
                                </div>
                                {pDigits.map((pd, pIdx) => {
                                  const col = c.endCol - pDigits.length + 1 + pIdx;
                                  return (
                                    <div
                                      key={`prod-${c.index}-${pIdx}`}
                                      style={{
                                        position: "absolute",
                                        left: `${m.dividendStartX + col * m.cellW}px`,
                                        top: `${prodY - m.rowStepY / 2}px`,
                                        width: `${m.cellW}px`,
                                        height: `${m.rowStepY}px`,
                                        fontSize: `${digitFontSize}px`,
                                        fontFamily: "var(--font-mono)",
                                        color:
                                          cycF.isActive && m.activeOpPhase === "multiply"
                                            ? palette.accent
                                            : palette.muted,
                                        opacity: cycF.multiplyP,
                                      }}
                                      className="flex items-center justify-center font-extrabold"
                                    >
                                      {fmtDigits(pd)}
                                    </div>
                                  );
                                })}
                              </>
                            )}

                            {/* Remainder Digits */}
                            {cycF.subtractP > 0.2 &&
                              rDigits.map((rd, rIdx) => {
                                const col = c.endCol - rDigits.length + 1 + rIdx;
                                const remAlpha = Math.min(1, (cycF.subtractP - 0.2) * 1.4);
                                return (
                                  <div
                                    key={`rem-${c.index}-${rIdx}`}
                                    style={{
                                      position: "absolute",
                                      left: `${m.dividendStartX + col * m.cellW}px`,
                                      top: `${remY - m.rowStepY / 2}px`,
                                      width: `${m.cellW}px`,
                                      height: `${m.rowStepY}px`,
                                      fontSize: `${digitFontSize}px`,
                                      fontFamily: "var(--font-mono)",
                                      color: remHighlight ? palette.accent : palette.ink,
                                      opacity: remAlpha,
                                    }}
                                    className="flex items-center justify-center font-extrabold"
                                  >
                                    {fmtDigits(rd)}
                                  </div>
                                );
                              })}

                            {/* Falling Bring-Down Digit */}
                            {c.bringDownCol !== null &&
                              c.bringDownDigit !== undefined &&
                              cycF.bringDownP > 0.02 && (
                                <div
                                  style={{
                                    position: "absolute",
                                    left: `${m.dividendStartX + c.bringDownCol * m.cellW}px`,
                                    top: `${
                                      m.dividendY +
                                      (remY - m.dividendY) * cycF.bringDownP -
                                      m.rowStepY / 2
                                    }px`,
                                    width: `${m.cellW}px`,
                                    height: `${m.rowStepY}px`,
                                    fontSize: `${digitFontSize}px`,
                                    fontFamily: "var(--font-mono)",
                                    color:
                                      cycF.bringDownP < 0.96 ? palette.accent : palette.ink,
                                    opacity: Math.min(1, cycF.bringDownP * 2),
                                  }}
                                  className="flex items-center justify-center font-extrabold"
                                >
                                  {fmtDigits(c.bringDownDigit)}
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Live Operation / Final Result Pill Safely Above Bottom Captions */}
                {m.statusBannerText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${m.boardBottom + 18}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={m.statusBannerText}
                      bgColor={m.activeOpPhase === "done" ? palette.badgeBg : palette.accentSoft}
                      textColor={m.activeOpPhase === "done" ? palette.badgeText : palette.accent}
                      borderColor={palette.accent}
                      fontSize={29}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "vertical_arithmetic" && (() => {
            const v = computeVerticalArithmeticFrame(slide, slideElapsedSec, duration);
            const fmtDigits = (txt: string) => localizeMathString(txt, notationMode);
            const digitFontSize = v.data.totalCols >= 5 ? 60 : v.data.totalCols === 4 ? 68 : 76;
            const smallFontSize = Math.round(digitFontSize * 0.56);
            const extraCarryLeft = v.data.extraCarryCol0;
            const isMulMulti = v.data.op === "mul" && v.data.mulPartialRows.length > 1;

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: `${v.boardLeft}px`,
                    top: `${v.boardTop}px`,
                    width: `${v.boardWidth}px`,
                    height: `${v.boardHeight}px`,
                    backgroundColor: palette.cardBg,
                    border: `2.5px solid ${palette.cardBorder}`,
                    borderRadius: "36px",
                    opacity: enter,
                    overflow: "hidden",
                    boxShadow: "0 20px 50px rgba(15, 23, 42, 0.08)",
                  }}
                >
                  {/* Subtle horizontal notebook guide lines */}
                  {Array.from({ length: 11 }).map((_, lIdx) => (
                    <div
                      key={lIdx}
                      style={{
                        position: "absolute",
                        left: "28px",
                        right: "28px",
                        top: `${128 + lIdx * 72}px`,
                        height: "1px",
                        backgroundColor: palette.cardBorder,
                        opacity: 0.35,
                      }}
                    />
                  ))}

                  {/* Top Pinned Problem Strip */}
                  <div
                    dir="rtl"
                    style={{
                      position: "absolute",
                      left: "32px",
                      right: "32px",
                      top: "24px",
                      minHeight: "88px",
                      padding: "12px 24px",
                      borderRadius: "22px",
                      backgroundColor: palette.accentSoft,
                      border: `2px solid ${palette.accent}`,
                    }}
                    className="flex items-center justify-between gap-4"
                  >
                    <span
                      style={{
                        fontSize: "24px",
                        fontFamily: "var(--font-sans)",
                        color: palette.accent,
                      }}
                      className="font-bold shrink-0"
                    >
                      {v.data.op === "add"
                        ? "الجمع العمودي"
                        : v.data.op === "sub"
                          ? "الطرح العمودي"
                          : "الضرب العمودي"}
                    </span>
                    <span
                      dir="ltr"
                      style={{
                        fontSize: "40px",
                        fontFamily: "var(--font-mono)",
                        color: palette.ink,
                      }}
                      className="font-extrabold"
                    >
                      {fmtDigits(
                        `${v.data.operandA} ${v.data.opSymbol} ${v.data.operandB}${v.allDone ? ` = ${v.data.result}` : ""}`
                      )}
                    </span>
                  </div>

                  {/* Active Column Spotlight */}
                  {v.activeAddSubCol !== null && (
                    <div
                      style={{
                        position: "absolute",
                        left: `${v.gridStartX + v.activeAddSubCol * v.cellW + 6}px`,
                        top: `${v.topCarryY - 38}px`,
                        width: `${v.cellW - 12}px`,
                        height: `${v.firstResultY - v.topCarryY + v.rowStepY * 0.92}px`,
                        borderRadius: "20px",
                        backgroundColor: palette.accentSoft,
                        border: `2px dashed ${palette.accent}`,
                        opacity: 0.85,
                      }}
                    />
                  )}

                  {/* SVG Horizontal Bars & Borrow Cross-outs */}
                  <svg
                    width={v.boardWidth}
                    height={v.boardHeight}
                    viewBox={`0 0 ${v.boardWidth} ${v.boardHeight}`}
                    style={{
                      position: "absolute",
                      inset: 0,
                      pointerEvents: "none",
                    }}
                  >
                    {/* Main horizontal bar */}
                    {v.lineRevealP > 0.02 && (
                      <line
                        x1={v.opColX - v.boardLeft - 10}
                        y1={v.rule1Y - v.boardTop}
                        x2={
                          v.opColX -
                          v.boardLeft -
                          10 +
                          ((v.data.totalCols + 1) * v.cellW + 24) * v.lineRevealP
                        }
                        y2={v.rule1Y - v.boardTop}
                        stroke={palette.ink}
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                    )}

                    {/* Second sum bar for multi-digit multiplication */}
                    {v.rule2Y !== null && v.finalSumRevealP > 0.02 && (
                      <line
                        x1={v.opColX - v.boardLeft - 10}
                        y1={v.rule2Y - v.boardTop}
                        x2={
                          v.opColX -
                          v.boardLeft -
                          10 +
                          ((v.data.totalCols + 1) * v.cellW + 24) * Math.min(1, v.finalSumRevealP * 1.6)
                        }
                        y2={v.rule2Y - v.boardTop}
                        stroke={palette.ink}
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                    )}

                    {/* Diagonal strike-through slashes for borrowed digits */}
                    {Array.from(v.crossedTopCols).map((col) => {
                      const cx = v.gridStartX - v.boardLeft + col * v.cellW + v.cellW / 2;
                      const cy = v.rowAY - v.boardTop;
                      return (
                        <line
                          key={`cross-${col}`}
                          x1={cx - 26}
                          y1={cy + 24}
                          x2={cx + 26}
                          y2={cy - 24}
                          stroke={palette.accent}
                          strokeWidth="4.5"
                          strokeLinecap="round"
                        />
                      );
                    })}
                  </svg>

                  {/* Top Carry Badges (Addition) or Borrowed Values (Subtraction) */}
                  {Array.from(v.activeCarries.entries()).map(([col, info]) => (
                    <div
                      key={`carry-${col}`}
                      style={{
                        position: "absolute",
                        left: `${v.gridStartX - v.boardLeft + col * v.cellW + v.cellW / 2 - 22}px`,
                        top: `${v.topCarryY - v.boardTop - 22}px`,
                        width: "44px",
                        height: "44px",
                        borderRadius: "999px",
                        backgroundColor: palette.accent,
                        color: "#FFFFFF",
                        fontSize: `${smallFontSize}px`,
                        fontFamily: "var(--font-mono)",
                        opacity: info.alpha,
                        transform: `scale(${0.75 + 0.25 * info.alpha})`,
                      }}
                      className="flex items-center justify-center font-extrabold shadow-sm"
                    >
                      +{fmtDigits(info.value)}
                    </div>
                  ))}

                  {Array.from(v.borrowedTopOverrides.entries()).map(([col, info]) => (
                    <div
                      key={`borrow-${col}`}
                      style={{
                        position: "absolute",
                        left: `${v.gridStartX - v.boardLeft + col * v.cellW}px`,
                        top: `${v.topCarryY - v.boardTop - 28}px`,
                        width: `${v.cellW}px`,
                        height: "56px",
                        fontSize: `${Math.round(smallFontSize * 1.15)}px`,
                        fontFamily: "var(--font-mono)",
                        color: palette.accent,
                        opacity: info.alpha,
                      }}
                      className="flex items-center justify-center font-extrabold"
                    >
                      {fmtDigits(info.value)}
                    </div>
                  ))}

                  {/* Operand A Digits */}
                  {v.data.paddedA.map((digit, col) => {
                    if (!digit) return null;
                    const isCrossed = v.crossedTopCols.has(col);
                    return (
                      <div
                        key={`va-a-${col}`}
                        style={{
                          position: "absolute",
                          left: `${v.gridStartX - v.boardLeft + col * v.cellW}px`,
                          top: `${v.rowAY - v.boardTop - v.rowStepY / 2}px`,
                          width: `${v.cellW}px`,
                          height: `${v.rowStepY}px`,
                          fontSize: `${digitFontSize}px`,
                          fontFamily: "var(--font-mono)",
                          color: isCrossed ? palette.muted : palette.ink,
                          opacity: isCrossed ? 0.52 : 1,
                        }}
                        className="flex items-center justify-center font-extrabold"
                      >
                        {fmtDigits(digit)}
                      </div>
                    );
                  })}

                  {/* Operator Symbol */}
                  <div
                    style={{
                      position: "absolute",
                      left: `${v.opColX - v.boardLeft}px`,
                      top: `${v.rowBY - v.boardTop - v.rowStepY / 2}px`,
                      width: `${v.cellW}px`,
                      height: `${v.rowStepY}px`,
                      fontSize: `${digitFontSize}px`,
                      fontFamily: "var(--font-mono)",
                      color: palette.accent,
                    }}
                    className="flex items-center justify-center font-extrabold"
                  >
                    {v.data.opSymbol}
                  </div>

                  {/* Operand B Digits */}
                  {v.data.paddedB.map((digit, col) => {
                    if (!digit) return null;
                    return (
                      <div
                        key={`va-b-${col}`}
                        style={{
                          position: "absolute",
                          left: `${v.gridStartX - v.boardLeft + col * v.cellW}px`,
                          top: `${v.rowBY - v.boardTop - v.rowStepY / 2}px`,
                          width: `${v.cellW}px`,
                          height: `${v.rowStepY}px`,
                          fontSize: `${digitFontSize}px`,
                          fontFamily: "var(--font-mono)",
                          color: palette.ink,
                        }}
                        className="flex items-center justify-center font-extrabold"
                      >
                        {fmtDigits(digit)}
                      </div>
                    );
                  })}

                  {/* Final Box Highlight around Result */}
                  {v.finalBoxP > 0.05 && (
                    <div
                      style={{
                        position: "absolute",
                        left: `${
                          v.gridStartX -
                          v.boardLeft +
                          (v.data.totalCols - v.data.result.length) * v.cellW -
                          12
                        }px`,
                        top: `${
                          (v.finalSumY ?? v.firstResultY) - v.boardTop - v.rowStepY * 0.45
                        }px`,
                        width: `${v.data.result.length * v.cellW + 24}px`,
                        height: `${v.rowStepY * 0.9}px`,
                        borderRadius: "20px",
                        backgroundColor: palette.accentSoft,
                        border: `3px solid ${palette.accent}`,
                        opacity: v.finalBoxP,
                      }}
                    />
                  )}

                  {/* Add/Sub Result Digits */}
                  {(v.data.op === "add" || v.data.op === "sub") &&
                    v.data.finalSumCols.map((digit, col) => {
                      if (!digit || !v.revealedResultCols.has(col)) return null;
                      const alpha = v.resultColAlphas.get(col) ?? 1;
                      const isActiveCol = v.activeAddSubCol === col;
                      return (
                        <div
                          key={`va-res-${col}`}
                          style={{
                            position: "absolute",
                            left: `${v.gridStartX - v.boardLeft + col * v.cellW}px`,
                            top: `${v.firstResultY - v.boardTop - v.rowStepY / 2}px`,
                            width: `${v.cellW}px`,
                            height: `${v.rowStepY}px`,
                            fontSize: `${digitFontSize}px`,
                            fontFamily: "var(--font-mono)",
                            color: isActiveCol || v.finalBoxP > 0.2 ? palette.accent : palette.ink,
                            opacity: alpha,
                            transform: `scale(${0.76 + 0.24 * alpha})`,
                          }}
                          className="flex items-center justify-center font-extrabold"
                        >
                          {fmtDigits(digit)}
                        </div>
                      );
                    })}

                  {/* Addition extra final carry digit when result is wider than operands */}
                  {v.data.op === "add" &&
                    extraCarryLeft &&
                    v.revealedResultCols.has(0) && (
                      <span style={{ display: "none" }} />
                    )}

                  {/* Multiplication Partial Product Rows & Final Sum */}
                  {v.data.op === "mul" &&
                    v.data.mulPartialRows.map((pRow, rIdx) => {
                      const p = v.partialRowProgress[rIdx] || 0;
                      if (p <= 0.02) return null;
                      const ry = v.firstResultY - v.boardTop + rIdx * v.rowStepY;
                      return (
                        <div key={`mul-row-${rIdx}`}>
                          {isMulMulti && rIdx === 1 && (
                            <div
                              style={{
                                position: "absolute",
                                left: `${v.opColX - v.boardLeft}px`,
                                top: `${ry - v.rowStepY / 2}px`,
                                width: `${v.cellW}px`,
                                height: `${v.rowStepY}px`,
                                fontSize: `${Math.round(digitFontSize * 0.85)}px`,
                                fontFamily: "var(--font-mono)",
                                color: palette.accent,
                                opacity: p,
                              }}
                              className="flex items-center justify-center font-extrabold"
                            >
                              +
                            </div>
                          )}
                          {pRow.colsRightAligned.map((pd, col) => {
                            if (!pd) return null;
                            return (
                              <div
                                key={`mul-d-${rIdx}-${col}`}
                                style={{
                                  position: "absolute",
                                  left: `${v.gridStartX - v.boardLeft + col * v.cellW}px`,
                                  top: `${ry - v.rowStepY / 2}px`,
                                  width: `${v.cellW}px`,
                                  height: `${v.rowStepY}px`,
                                  fontSize: `${digitFontSize}px`,
                                  fontFamily: "var(--font-mono)",
                                  color:
                                    v.activePartialRowIdx === rIdx
                                      ? palette.accent
                                      : !isMulMulti && v.finalBoxP > 0.2
                                        ? palette.accent
                                        : palette.ink,
                                  opacity: p,
                                }}
                                className="flex items-center justify-center font-extrabold"
                              >
                                {fmtDigits(pd)}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                  {isMulMulti &&
                    v.finalSumY !== null &&
                    v.finalSumRevealP > 0.02 &&
                    v.data.finalSumCols.map((digit, col) => {
                      if (!digit) return null;
                      return (
                        <div
                          key={`mul-sum-${col}`}
                          style={{
                            position: "absolute",
                            left: `${v.gridStartX - v.boardLeft + col * v.cellW}px`,
                            top: `${v.finalSumY! - v.boardTop - v.rowStepY / 2}px`,
                            width: `${v.cellW}px`,
                            height: `${v.rowStepY}px`,
                            fontSize: `${digitFontSize}px`,
                            fontFamily: "var(--font-mono)",
                            color: v.finalBoxP > 0.2 ? palette.accent : palette.ink,
                            opacity: v.finalSumRevealP,
                          }}
                          className="flex items-center justify-center font-extrabold"
                        >
                          {fmtDigits(digit)}
                        </div>
                      );
                    })}
                </div>

                {v.statusBannerText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${v.boardBottom + 18}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={v.statusBannerText}
                      bgColor={v.allDone ? palette.badgeBg : palette.accentSoft}
                      textColor={v.allDone ? palette.badgeText : palette.accent}
                      borderColor={palette.accent}
                      fontSize={28}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "sticks_math" && (() => {
            const sm = computeSticksMathFrame(slide, slideElapsedSec, duration);
            const fmtDigits = (txt: string) => localizeMathString(txt, notationMode);

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: `${sm.boardLeft}px`,
                    top: `${sm.boardTop}px`,
                    width: `${sm.boardWidth}px`,
                    height: `${sm.boardHeight}px`,
                    backgroundColor: palette.cardBg,
                    border: `2.5px solid ${palette.cardBorder}`,
                    borderRadius: "36px",
                    opacity: enter,
                    overflow: "hidden",
                    boxShadow: "0 20px 50px rgba(15, 23, 42, 0.08)",
                  }}
                >
                  {/* Top Header Strip */}
                  <div
                    dir="rtl"
                    style={{
                      position: "absolute",
                      left: "32px",
                      right: "32px",
                      top: "24px",
                      minHeight: "86px",
                      padding: "12px 24px",
                      borderRadius: "22px",
                      backgroundColor: palette.accentSoft,
                      border: `2px solid ${palette.accent}`,
                    }}
                    className="flex items-center justify-between gap-4"
                  >
                    <span
                      style={{
                        fontSize: "24px",
                        fontFamily: "var(--font-sans)",
                        color: palette.accent,
                      }}
                      className="font-bold shrink-0"
                    >
                      {sm.mode === "japanese_multiply" ? "الضرب بالعصي اليابانية" : "الحساب بالعصي"}
                    </span>
                    <span
                      dir="ltr"
                      style={{
                        fontSize: "40px",
                        fontFamily: "var(--font-mono)",
                        color: palette.ink,
                      }}
                      className="font-extrabold"
                    >
                      {fmtDigits(`${sm.equationHeader}${sm.finalBoxP > 0.2 ? ` = ${sm.result}` : " = ?"}`)}
                    </span>
                  </div>

                  {sm.mode === "japanese_multiply" ? (
                    <>
                      <svg
                        width={sm.boardWidth}
                        height={sm.boardHeight}
                        viewBox={`0 0 ${sm.boardWidth} ${sm.boardHeight}`}
                        style={{
                          position: "absolute",
                          inset: 0,
                          pointerEvents: "none",
                        }}
                      >
                        {/* Zone separation dashed curves */}
                        {sm.zones.length >= 2 &&
                          sm.zones.slice(0, -1).map((z, idx) => {
                            const nextZ = sm.zones[idx + 1];
                            const midX = (z.cx + nextZ.cx) / 2 - sm.boardLeft;
                            return (
                              <line
                                key={`zdiv-${idx}`}
                                x1={midX}
                                y1={145}
                                x2={midX}
                                y2={sm.boardHeight - 175}
                                stroke={palette.cardBorder}
                                strokeWidth="3"
                                strokeDasharray="10 10"
                                opacity={0.8}
                              />
                            );
                          })}

                        {/* Diagonal intersecting stick bundles */}
                        {sm.lines.map((ln, lIdx) => {
                          if (ln.revealP <= 0.01) return null;
                          const x1 = ln.x1 - sm.boardLeft;
                          const y1 = ln.y1 - sm.boardTop;
                          const x2 = ln.x1 - sm.boardLeft + (ln.x2 - ln.x1) * ln.revealP;
                          const y2 = ln.y1 - sm.boardTop + (ln.y2 - ln.y1) * ln.revealP;
                          const strokeCol = ln.dashedZero
                            ? palette.muted
                            : ln.group === "A"
                              ? palette.accent
                              : palette.secondaryAccent;
                          return (
                            <line
                              key={`sln-${lIdx}`}
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke={strokeCol}
                              strokeWidth={ln.dashedZero ? "3.5" : "7"}
                              strokeDasharray={ln.dashedZero ? "9 8" : undefined}
                              strokeLinecap="round"
                              opacity={ln.dashedZero ? 0.55 : 0.92}
                            />
                          );
                        })}

                        {/* Animated intersection dots */}
                        {sm.dots.map((dot, dIdx) => {
                          if (dot.revealP <= 0.02) return null;
                          const r = 10 * (0.4 + 0.6 * dot.revealP);
                          const fillCol =
                            dot.zone === "right"
                              ? palette.accent
                              : dot.zone === "middle"
                                ? palette.secondaryAccent
                                : palette.ink;
                          return (
                            <g key={`sdot-${dIdx}`} opacity={dot.revealP}>
                              <circle
                                cx={dot.x - sm.boardLeft}
                                cy={dot.y - sm.boardTop}
                                r={r + 3}
                                fill={palette.cardBg}
                              />
                              <circle
                                cx={dot.x - sm.boardLeft}
                                cy={dot.y - sm.boardTop}
                                r={r}
                                fill={fillCol}
                              />
                            </g>
                          );
                        })}
                      </svg>

                      {/* Zone digit summary badges */}
                      {sm.zones.map((z) => {
                        if (z.countRevealP <= 0.05) return null;
                        return (
                          <div
                            key={z.zone}
                            style={{
                              position: "absolute",
                              left: `${z.cx - sm.boardLeft - 90}px`,
                              top: `${z.countY - sm.boardTop - 22}px`,
                              width: "180px",
                              padding: "8px 12px",
                              borderRadius: "18px",
                              backgroundColor: z.isActive || sm.finalBoxP > 0.2 ? palette.accentSoft : palette.bg,
                              border: `2px solid ${z.isActive || sm.finalBoxP > 0.2 ? palette.accent : palette.cardBorder}`,
                              opacity: z.countRevealP,
                            }}
                            className="flex flex-col items-center justify-center gap-0.5"
                          >
                            <span
                              style={{
                                fontSize: "19px",
                                fontFamily: "var(--font-sans)",
                                color: palette.muted,
                              }}
                              className="font-bold"
                            >
                              {z.labelAr} ({fmtDigits(String(z.rawCount))})
                            </span>
                            <span
                              dir="ltr"
                              style={{
                                fontSize: "42px",
                                fontFamily: "var(--font-mono)",
                                color: palette.ink,
                              }}
                              className="font-extrabold leading-none"
                            >
                              {fmtDigits(z.writtenDigit)}
                            </span>
                          </div>
                        );
                      })}
                    </>
                  ) : (
                    <>
                      {/* Counting Sticks SVG */}
                      <svg
                        width={sm.boardWidth}
                        height={sm.boardHeight}
                        viewBox={`0 0 ${sm.boardWidth} ${sm.boardHeight}`}
                        style={{
                          position: "absolute",
                          inset: 0,
                          pointerEvents: "none",
                        }}
                      >
                        {sm.countingSticks.map((st, stIdx) => {
                          if (st.revealP <= 0.02) return null;
                          const sx = st.x - sm.boardLeft;
                          const sy1 = st.y1 - sm.boardTop;
                          const sy2 = sy1 + (st.y2 - st.y1) * st.revealP;
                          const col =
                            st.group === "B"
                              ? palette.secondaryAccent
                              : st.group === "bundle"
                                ? (st.bundleIndex || 0) % 2 === 0
                                  ? palette.accent
                                  : palette.secondaryAccent
                                : palette.accent;
                          return (
                            <g key={`cst-${stIdx}`} opacity={st.crossedP > 0.3 ? 0.38 : 1}>
                              <line
                                x1={sx}
                                y1={sy1}
                                x2={sx}
                                y2={sy2}
                                stroke={col}
                                strokeWidth="14"
                                strokeLinecap="round"
                              />
                              {st.crossedP > 0.05 && (
                                <line
                                  x1={sx - 16}
                                  y1={(sy1 + st.y2 - sm.boardTop) / 2 + 28}
                                  x2={sx - 16 + 32 * st.crossedP}
                                  y2={(sy1 + st.y2 - sm.boardTop) / 2 + 28 - 56 * st.crossedP}
                                  stroke="#DC2626"
                                  strokeWidth="5.5"
                                  strokeLinecap="round"
                                />
                              )}
                            </g>
                          );
                        })}
                      </svg>

                      {sm.countingGroupSummary && (
                        <div
                          dir="rtl"
                          style={{
                            position: "absolute",
                            left: "40px",
                            right: "40px",
                            bottom: "38px",
                            fontSize: "34px",
                            fontFamily: "var(--font-sans)",
                            color: palette.ink,
                          }}
                          className="text-center font-extrabold"
                        >
                          {fmtDigits(sm.countingGroupSummary)}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {sm.statusBannerText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${sm.boardBottom + 18}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={sm.statusBannerText}
                      bgColor={sm.finalBoxP > 0.2 ? palette.badgeBg : palette.accentSoft}
                      textColor={sm.finalBoxP > 0.2 ? palette.badgeText : palette.accent}
                      borderColor={palette.accent}
                      fontSize={28}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "steps_list" && (() => {
            const stepCount = slide.steps?.length || 0;
            const isDense = stepCount >= 5;
            const isSix = stepCount >= 6;
            const isCompact = stepCount === 4;
            const mainTop = isDense ? 356 : isCompact ? 388 : stageCenterY - 405;
            const startY = isSix ? 482 : isDense ? 492 : isCompact ? 534 : stageCenterY - 220;
            const rowH = isSix ? 94 : isDense ? 104 : isCompact ? 114 : 134;
            const rowGap = isSix ? 108 : isDense ? 118 : isCompact ? 130 : 158;
            const exprFont = isSix ? 30 : isDense ? 33 : isCompact ? 36 : 40;
            const noteFont = isSix ? "21px" : isDense ? "23px" : isCompact ? "25px" : "27px";
            const pillTop = Math.min(1235, startY + Math.max(1, stepCount) * rowGap + 24);
            const showCascadeSpine = isBranchGlowMotion(motionStyle) && stepCount >= 2;
            const spineProgress = easeOutCubic(Math.min(1, slideElapsedSec / Math.max(0.8, stepCount * 0.45)));

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${mainTop}px`,
                    height: isDense ? "112px" : "126px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    crossOutPart={slide.crossOutPart}
                    accentColor={palette.accent}
                    crossActive={crossActive}
                    fontSizePx={isDense ? 62 : isCompact ? 70 : 80}
                    maxWidthPx={900}
                    maxHeightPx={isDense ? 106 : 116}
                    color={palette.ink}
                  />
                </div>

                {/* Branch Cascade Glowing Vertical Spine behind step cards */}
                {showCascadeSpine && (
                  <svg width="1080" height="1920" className="absolute inset-0">
                    {(() => {
                      const sx = 948;
                      const sy1 = startY + rowH / 2;
                      const sy2 = startY + (stepCount - 1) * rowGap + rowH / 2;
                      const curY = sy1 + (sy2 - sy1) * spineProgress;
                      return (
                        <g>
                          <line x1={sx} y1={sy1} x2={sx} y2={sy2} stroke={palette.cardBorder} strokeWidth={4} strokeDasharray="8 8" opacity={0.45} />
                          <line x1={sx} y1={sy1} x2={sx} y2={curY} stroke={palette.accent} strokeWidth={5} strokeLinecap="round" opacity={0.85} />
                          {spineProgress < 0.99 && (
                            <circle cx={sx} cy={curY} r={8} fill={palette.accent} />
                          )}
                        </g>
                      );
                    })()}
                  </svg>
                )}

                {(slide.steps || []).map((step, idx) => {
                  const stepDelay = idx * 0.45;
                  const stepEnter = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - stepDelay) / 0.45)));
                  const ry = startY + idx * rowGap + (1 - stepEnter) * 24;
                  const isLast = idx === (slide.steps?.length || 1) - 1;
                  const hideStepForQuiz = Boolean(slide.visualData?.stepQuizMode) && isLast && progress < 0.7;
                  const stepPulse = matchStepCue(step.note, step.expr, cueState);
                  const isSpokenActive = stepPulse > 0.16;
                  const anySpokenActive =
                    spotlightActiveEnabled &&
                    (slide.steps || []).some((st) => matchStepCue(st.note, st.expr, cueState) > 0.16);
                  const spotDim = anySpokenActive && !isSpokenActive ? 0.62 : 1;
                  const rowPen = computeStepWritingState(idx, slideElapsedSec, motionStyle, stepDelay + 0.08, 0.48);
                  const stepExprStr = hideStepForQuiz ? "؟" : step.expr;
                  const isRtlStep = isPureArabicText(localizeMathString(stepExprStr, notationMode));
                  const stepClip = rowPen.enabled && !hideStepForQuiz
                    ? isRtlStep
                      ? `inset(-10px 0px -10px ${(1 - rowPen.revealP) * 100}%)`
                      : `inset(-10px ${(1 - rowPen.revealP) * 100}% -10px 0px)`
                    : undefined;

                  return (
                    <div
                      key={idx}
                      style={{
                        position: "absolute",
                        left: "88px",
                        right: "88px",
                        top: `${ry}px`,
                        height: `${rowH}px`,
                        backgroundColor: isSpokenActive ? palette.accentSoft : palette.cardBg,
                        border: `${isSpokenActive ? 3.5 : 2}px solid ${isSpokenActive ? palette.accent : palette.cardBorder}`,
                        borderRadius: isDense ? "22px" : "26px",
                        opacity: stepEnter * spotDim,
                        transform: `scale(${1 + 0.028 * stepPulse})`,
                        boxShadow: isSpokenActive
                          ? `0 12px 30px rgba(245, 158, 11, ${0.22 * stepPulse})`
                          : undefined,
                        padding: isDense ? "6px 24px" : "8px 26px",
                      }}
                      className="flex items-center justify-between gap-3 overflow-hidden"
                    >
                      <div
                        style={{
                          position: "absolute",
                          top: 0,
                          bottom: 0,
                          left: 0,
                          width: "8px",
                          backgroundColor: isLast || isSpokenActive ? palette.accent : palette.cardBorder,
                        }}
                      />
                      <div className="flex-1 flex items-center justify-center overflow-hidden pl-2">
                        <div className="relative inline-flex items-center justify-center">
                          <div style={{ clipPath: stepClip }}>
                            <KatexMath
                              expr={stepExprStr}
                              notationMode={notationMode}
                              accentPart={hideStepForQuiz ? undefined : step.accentPart}
                              crossOutPart={hideStepForQuiz ? undefined : step.crossOutPart}
                              accentColor={palette.accent}
                              crossActive={crossActive && !hideStepForQuiz}
                              fontSizePx={exprFont}
                              maxWidthPx={440}
                              maxHeightPx={rowH - 14}
                              color={isLast ? palette.accent : palette.ink}
                              displayMode={false}
                            />
                          </div>
                          {rowPen.penActive && !hideStepForQuiz && (
                            <div
                              style={{
                                position: "absolute",
                                left: `${isRtlStep ? (1 - rowPen.revealP) * 100 : rowPen.revealP * 100}%`,
                                top: "50%",
                                transform: `translate(-4px, calc(-100% + ${rowPen.penBobY}px)) scale(0.76)`,
                              }}
                            >
                              <PenNibSvg accentColor={palette.accent} isLightBoard={!isDarkStage} />
                            </div>
                          )}
                          {!hideStepForQuiz && step.crossOutPart && rowPen.slashP > 0.05 && (
                            <svg
                              width="100%"
                              height="100%"
                              viewBox="0 0 200 60"
                              preserveAspectRatio="none"
                              style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
                            >
                              <line
                                x1="16"
                                y1="48"
                                x2={16 + 168 * rowPen.slashP}
                                y2={48 - 36 * rowPen.slashP}
                                stroke={palette.accent}
                                strokeWidth="4.5"
                                strokeLinecap="round"
                                opacity={0.82}
                              />
                            </svg>
                          )}
                        </div>
                      </div>
                      <div
                        dir="rtl"
                        style={{
                          fontSize: noteFont,
                          color: palette.muted,
                          fontFamily: "var(--font-sans)",
                          maxWidth: "310px",
                        }}
                        className="font-semibold text-right shrink-0 line-clamp-2 overflow-hidden"
                      >
                        {hideStepForQuiz ? "فكّر بالنتيجة النهائية..." : step.note}
                      </div>
                      <div
                        style={{
                          width: isDense ? "38px" : "44px",
                          height: isDense ? "38px" : "44px",
                          borderRadius: "13px",
                          backgroundColor: isSpokenActive || isLast ? palette.accent : palette.accentSoft,
                          color: isSpokenActive || isLast ? "#FFFFFF" : palette.accent,
                          fontFamily: "var(--font-mono)",
                          fontSize: isDense ? "20px" : "22px",
                        }}
                        className="shrink-0 flex items-center justify-center font-extrabold"
                      >
                        {idx + 1}
                      </div>
                    </div>
                  );
                })}

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${pillTop}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.badgeBg}
                      textColor={palette.badgeText}
                      fontSize={32}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "radial_answer" && (() => {
            const ansExpr = slide.secondaryExpression || slide.accentPart || slide.mainExpression;
            const geom = computeOrbitalRingGeometry(ansExpr, stageCenterY, {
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
            const rolledAnsExpr = computeRollupDisplayExpression(ansExpr, slideElapsedSec, 0.1, 0.62);
            const displayAnsExpr = rolledAnsExpr ?? ansExpr;
            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 415}px`,
                    height: "110px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                    fontSizePx={60}
                    maxWidthPx={880}
                    color={palette.muted}
                  />
                </div>

                <svg width="1080" height="1920" className="absolute inset-0">
                  <AnswerBurstSvg
                    burst={ansBurst}
                    cx={geom.cx}
                    cy={geom.cy}
                    accentColor={palette.accent}
                    secondaryColor={palette.secondaryAccent}
                  />
                  <circle
                    cx={geom.cx}
                    cy={geom.cy}
                    r={geom.innerR - 14}
                    fill={palette.cardBg}
                    fillOpacity={0.65}
                    stroke={palette.cardBorder}
                    strokeWidth={2.5}
                  />
                  <RadialTicksSvg
                    cx={geom.cx}
                    cy={geom.cy}
                    innerR={geom.innerR}
                    outerR={geom.outerR}
                    count={24}
                    rotationRad={slideElapsedSec * 0.35}
                    color={palette.accent}
                    opacity={0.85 * enter}
                  />
                </svg>

                <div
                  style={{
                    position: "absolute",
                    left: `${geom.cx - geom.exprMaxWidthPx / 2}px`,
                    width: `${geom.exprMaxWidthPx}px`,
                    top: `${geom.cy - 150}px`,
                    height: "300px",
                    transform: `scale(${0.82 + 0.18 * pop})`,
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={displayAnsExpr}
                    notationMode={notationMode}
                    accentPart={rolledAnsExpr ? undefined : (slide.accentPart || ".")}
                    accentColor={palette.accent}
                    fontSizePx={geom.exprFontPx}
                    maxWidthPx={geom.exprMaxWidthPx}
                    color={palette.ink}
                  />
                </div>

                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${Math.max(stageCenterY + 295, geom.cy + geom.outerR + 36)}px`,
                  }}
                  className="flex justify-center"
                >
                  <StagePill
                    text={slide.badgeText || "الإجابة النهائية"}
                    bgColor={palette.badgeBg}
                    textColor={palette.badgeText}
                    fontSize={36}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                  />
                </div>
              </>
            );
          })()}

          {slide.layout === "number_strip" && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: "80px",
                  right: "80px",
                  top: `${stageCenterY - 295}px`,
                  height: "170px",
                }}
                className="flex items-center justify-center"
              >
                <KatexMath
                  expr={slide.mainExpression}
                  notationMode={notationMode}
                  accentPart={slide.accentPart}
                  accentColor={palette.accent}
                  fontSizePx={98}
                  maxWidthPx={900}
                  color={palette.ink}
                />
              </div>

              {slide.secondaryExpression && (
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 100}px`,
                    height: "120px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.secondaryExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={44}
                    maxWidthPx={880}
                    color={palette.muted}
                  />
                </div>
              )}

              {(slide.stripItems || []).length > 0 && (
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY + 135}px`,
                  }}
                  className="flex items-center justify-between gap-3"
                >
                  {(slide.stripItems || []).map((item, idx) => {
                    const size = item.active ? 96 : 78;
                    return (
                      <div key={idx} className="flex flex-col items-center gap-[14px]">
                        <div
                          style={{
                            width: `${size}px`,
                            height: `${size}px`,
                            backgroundColor: item.active ? palette.accent : palette.cardBg,
                            border: item.active ? "none" : `2.5px solid ${palette.cardBorder}`,
                          }}
                          className="rounded-full flex items-center justify-center"
                        >
                          <KatexMath
                            expr={item.label}
                            notationMode={notationMode}
                            displayMode={false}
                            fontSizePx={item.active ? 34 : 28}
                            color={item.active ? "#FFFFFF" : palette.ink}
                          />
                        </div>
                        <KatexMath
                          expr={item.sub}
                          notationMode={notationMode}
                          displayMode={false}
                          fontSizePx={24}
                          color={item.active ? palette.accent : palette.muted}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {slide.layout === "fraction_circle" && (() => {
            const num = Math.max(0, slide.visualData?.numerator ?? 3);
            const den = Math.max(1, Math.min(24, slide.visualData?.denominator ?? 4));
            const fillRatio = Math.min(1, num / den);
            const animFill = fillRatio * easeOutCubic(Math.min(1, slideElapsedSec / 0.9));
            const pieX = 540;
            const pieY = stageCenterY - 120;
            const pieR = 205;
            const numPulse = cueState.cues.numerator;
            const denPulse = cueState.cues.denominator;
            const pieScale =
              1 +
              0.022 * Math.sin(slideElapsedSec * 2.2) +
              0.035 * Math.max(numPulse, denPulse, liveVoicePulse * 0.35);
            const endAngle = -Math.PI / 2 + animFill * Math.PI * 2;
            const largeArc = animFill > 0.5 ? 1 : 0;
            const wedgeEndX = pieX + Math.cos(endAngle) * (pieR - 3);
            const wedgeEndY = pieY + Math.sin(endAngle) * (pieR - 3);

            return (
              <>
                <svg width="1080" height="1920" className="absolute inset-0">
                  <g transform={`translate(${pieX}, ${pieY}) scale(${pieScale}) translate(${-pieX}, ${-pieY})`}>
                    {denPulse > 0.08 && (
                      <circle
                        cx={pieX}
                        cy={pieY}
                        r={pieR + 12 * denPulse}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth={10 * denPulse}
                        opacity={0.45 * denPulse}
                      />
                    )}
                    <circle
                      cx={pieX}
                      cy={pieY}
                      r={pieR}
                      fill={palette.cardBg}
                      stroke={denPulse > 0.2 ? "#F59E0B" : palette.cardBorder}
                      strokeWidth={4 + 4 * denPulse}
                    />
                    {animFill >= 0.999 ? (
                      <circle cx={pieX} cy={pieY} r={pieR - 3} fill={palette.accent} />
                    ) : animFill > 0.001 ? (
                      <>
                        {numPulse > 0.08 && (
                          <path
                            d={`M ${pieX} ${pieY} L ${pieX} ${pieY - (pieR + 10 * numPulse)} A ${pieR + 10 * numPulse} ${pieR + 10 * numPulse} 0 ${largeArc} 1 ${pieX + Math.cos(endAngle) * (pieR + 10 * numPulse)} ${pieY + Math.sin(endAngle) * (pieR + 10 * numPulse)} Z`}
                            fill="#F59E0B"
                            opacity={0.4 * numPulse}
                          />
                        )}
                        <path
                          d={`M ${pieX} ${pieY} L ${pieX} ${pieY - (pieR - 3)} A ${pieR - 3} ${pieR - 3} 0 ${largeArc} 1 ${wedgeEndX} ${wedgeEndY} Z`}
                          fill={numPulse > 0.28 ? "#F59E0B" : palette.accent}
                        />
                      </>
                    ) : null}
                    {Array.from({ length: den }).map((_, i) => {
                      const a = -Math.PI / 2 + (i / den) * Math.PI * 2;
                      const cutP = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - i * 0.04) / 0.35)));
                      return (
                        <line
                          key={i}
                          x1={pieX}
                          y1={pieY}
                          x2={pieX + Math.cos(a) * pieR * cutP}
                          y2={pieY + Math.sin(a) * pieR * cutP}
                          stroke={denPulse > 0.25 ? "#F59E0B" : palette.bg}
                          strokeWidth={6 + 3 * denPulse}
                        />
                      );
                    })}
                    {animFill > 0.03 && animFill < 0.995 && slideElapsedSec < 1.15 && (
                      <line
                        x1={pieX}
                        y1={pieY}
                        x2={wedgeEndX}
                        y2={wedgeEndY}
                        stroke="#FFFFFF"
                        strokeWidth={5}
                        strokeLinecap="round"
                        opacity={0.78}
                      />
                    )}
                    <circle
                      cx={pieX}
                      cy={pieY}
                      r={pieR * 0.88}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth={3}
                      opacity={0.26}
                    />
                    <circle
                      cx={pieX}
                      cy={pieY}
                      r={10}
                      fill={palette.bg}
                      stroke={denPulse > 0.2 ? "#F59E0B" : palette.ink}
                      strokeWidth={4}
                    />
                  </g>
                </svg>

                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY + 125}px`,
                    height: "150px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={88}
                    maxWidthPx={900}
                    color={palette.ink}
                  />
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 300}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.cardBg}
                      textColor={palette.ink}
                      borderColor={palette.cardBorder}
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "area_model" && (() => {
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
            const gx = 540 - gridW / 2 + 28;
            const gy = stageCenterY - gridH / 2 + 10;
            const splitX = hasTopB ? gridW * 0.56 : gridW;
            const splitY = hasSideB ? gridH * 0.56 : gridH;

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

            return (
              <>
                {/* Top Labels */}
                <div
                  style={{
                    position: "absolute",
                    left: `${gx}px`,
                    top: `${gy - 74}px`,
                    width: `${splitX}px`,
                    height: "60px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath expr={vd.topLabelA || "a"} notationMode={notationMode} fontSizePx={42} color={palette.ink} />
                </div>
                {hasTopB && (
                  <>
                    <div
                      style={{
                        position: "absolute",
                        left: `${gx + splitX - 24}px`,
                        top: `${gy - 74}px`,
                        width: "48px",
                        height: "60px",
                        fontSize: "34px",
                        color: palette.muted,
                      }}
                      className="flex items-center justify-center font-extrabold"
                    >
                      +
                    </div>
                    <div
                      style={{
                        position: "absolute",
                        left: `${gx + splitX}px`,
                        top: `${gy - 74}px`,
                        width: `${gridW - splitX}px`,
                        height: "60px",
                      }}
                      className="flex items-center justify-center"
                    >
                      <KatexMath expr={vd.topLabelB || "b"} notationMode={notationMode} fontSizePx={42} color={palette.accent} />
                    </div>
                  </>
                )}

                {/* Side Labels */}
                <div
                  style={{
                    position: "absolute",
                    left: `${gx - 105}px`,
                    top: `${gy}px`,
                    width: "88px",
                    height: `${splitY}px`,
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath expr={vd.sideLabelA || vd.topLabelA || "a"} notationMode={notationMode} fontSizePx={42} color={palette.ink} />
                </div>
                {hasSideB && (
                  <>
                    <div
                      style={{
                        position: "absolute",
                        left: `${gx - 105}px`,
                        top: `${gy + splitY - 24}px`,
                        width: "88px",
                        height: "48px",
                        fontSize: "34px",
                        color: palette.muted,
                      }}
                      className="flex items-center justify-center font-extrabold"
                    >
                      +
                    </div>
                    <div
                      style={{
                        position: "absolute",
                        left: `${gx - 105}px`,
                        top: `${gy + splitY}px`,
                        width: "88px",
                        height: `${gridH - splitY}px`,
                      }}
                      className="flex items-center justify-center"
                    >
                      <KatexMath expr={vd.sideLabelB || "b"} notationMode={notationMode} fontSizePx={42} color={palette.accent} />
                    </div>
                  </>
                )}

                {/* Construction Ruler Dimension Brackets along Top & Side */}
                <svg width="1080" height="1920" className="absolute inset-0">
                  {(() => {
                    const rulerP = easeOutCubic(Math.min(1, slideElapsedSec / 0.55));
                    return (
                      <g stroke={palette.muted} strokeWidth={2.5} opacity={0.62 * rulerP} fill="none">
                        <line x1={gx} y1={gy - 16} x2={gx + gridW * rulerP} y2={gy - 16} />
                        <line x1={gx} y1={gy - 24} x2={gx} y2={gy - 8} />
                        {hasTopB && rulerP > 0.5 && <line x1={gx + splitX} y1={gy - 24} x2={gx + splitX} y2={gy - 8} />}
                        {rulerP > 0.92 && <line x1={gx + gridW} y1={gy - 24} x2={gx + gridW} y2={gy - 8} />}
                        <line x1={gx - 18} y1={gy} x2={gx - 18} y2={gy + gridH * rulerP} />
                        <line x1={gx - 26} y1={gy} x2={gx - 10} y2={gy} />
                        {hasSideB && rulerP > 0.5 && <line x1={gx - 26} y1={gy + splitY} x2={gx - 10} y2={gy + splitY} />}
                        {rulerP > 0.92 && <line x1={gx - 26} y1={gy + gridH} x2={gx - 10} y2={gy + gridH} />}
                      </g>
                    );
                  })()}
                </svg>

                {/* Area Quadrants / Rectangle with Cut-and-Snap Slide + Algebra Tiles + Shimmer Sweep */}
                {boxes.map((b, idx) => {
                  const boxEnter = easeOutBack(Math.max(0, Math.min(1, (slideElapsedSec - b.delay) / 0.45)));
                  const slideDx = boxes.length === 1 ? 0 : idx % 2 === 0 ? -28 : 28;
                  const slideDy = boxes.length === 1 ? 18 : idx < 2 ? -24 : 24;
                  const clampedEnter = Math.min(1, boxEnter);
                  const sweepX = ((slideElapsedSec - b.delay) / 0.72) * 140 - 20;
                  const showSweep = slideElapsedSec > b.delay && slideElapsedSec < b.delay + 0.85;
                  const tileProg = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - (b.delay + 0.12)) / 0.55)));
                  const tileCols = isSingleRect ? 4 : idx === 0 ? 3 : idx === 1 ? 3 : idx === 2 ? 2 : 3;
                  const tileRows = isSingleRect ? (isSameSquare ? 4 : 3) : idx === 0 ? 3 : idx === 1 ? 1 : idx === 2 ? 3 : 2;
                  const totalSubTiles = tileCols * tileRows;
                  return (
                    <div
                      key={idx}
                      style={{
                        position: "absolute",
                        left: `${b.x}px`,
                        top: `${b.y}px`,
                        width: `${b.w}px`,
                        height: `${b.h}px`,
                        backgroundColor: b.fill,
                        border: `3px solid ${isSingleRect ? palette.accent : palette.cardBorder}`,
                        borderRadius: "20px",
                        opacity: clampedEnter,
                        transform: `translate(${(1 - clampedEnter) * slideDx}px, ${(1 - clampedEnter) * slideDy}px) scale(${0.86 + 0.14 * boxEnter})`,
                        overflow: "hidden",
                      }}
                      className="flex items-center justify-center px-2"
                    >
                      {/* Animated Algebra Unit Sub-Tiles Grid */}
                      <div
                        style={{
                          position: "absolute",
                          inset: "12px",
                          display: "grid",
                          gridTemplateColumns: `repeat(${tileCols}, 1fr)`,
                          gridTemplateRows: `repeat(${tileRows}, 1fr)`,
                          gap: "7px",
                          pointerEvents: "none",
                        }}
                      >
                        {Array.from({ length: totalSubTiles }).map((_, ti) => {
                          const subP = Math.max(
                            0,
                            Math.min(1, tileProg * totalSubTiles - ti * 0.72)
                          );
                          return (
                            <div
                              key={ti}
                              style={{
                                borderRadius: "8px",
                                border: `1.5px solid ${b.isHighlight ? "#FFFFFF" : palette.accent}`,
                                backgroundColor: b.isHighlight ? "#FFFFFF" : palette.accent,
                                opacity: 0.12 * subP,
                                transform: `scale(${0.7 + 0.3 * subP})`,
                              }}
                            />
                          );
                        })}
                      </div>

                      {showSweep && (
                        <div
                          style={{
                            position: "absolute",
                            top: 0,
                            bottom: 0,
                            left: `${sweepX}%`,
                            width: "42%",
                            background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.28), transparent)",
                            transform: "skewX(-18deg)",
                          }}
                        />
                      )}
                      <div
                        style={{
                          position: "relative",
                          zIndex: 2,
                          padding: "6px 14px",
                          borderRadius: "14px",
                          backgroundColor: b.isHighlight ? "rgba(0,0,0,0.14)" : "transparent",
                        }}
                      >
                        <KatexMath
                          expr={b.label}
                          notationMode={notationMode}
                          fontSizePx={isSingleRect ? 54 : 48}
                          maxWidthPx={b.w - 32}
                          color={b.color}
                          displayMode={false}
                        />
                      </div>
                    </div>
                  );
                })}

                <div
                  style={{
                    position: "absolute",
                    left: "60px",
                    right: "60px",
                    top: `${gy + gridH + 38}px`,
                    height: "110px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={58}
                    maxWidthPx={920}
                    color={palette.ink}
                  />
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${gy + gridH + 155}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.cardBg}
                      textColor={palette.ink}
                      borderColor={palette.cardBorder}
                      fontSize={32}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "number_line" && (() => {
            const vd = slide.visualData || {};
            const minV = vd.lineMin ?? 9;
            const maxV = vd.lineMax ?? 10;
            const span = Math.max(0.001, maxV - minV);
            const targetV = vd.markerValue ?? (minV + maxV) / 2;
            const ratio = Math.max(0, Math.min(1, (targetV - minV) / span));
            const slideRatio = ratio * easeOutCubic(Math.min(1, Math.max(0, (slideElapsedSec - 0.2) / 0.9)));

            const lineY = stageCenterY + 40;
            const leftX = 140;
            const rightX = 940;
            const lineW = rightX - leftX;
            const markerX = leftX + slideRatio * lineW;
            const mLabel = vd.markerLabel || String(targetV);

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 320}px`,
                    height: "150px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={86}
                    maxWidthPx={900}
                    color={palette.ink}
                  />
                </div>

                <svg width="1080" height="1920" className="absolute inset-0">
                  <line
                    x1={leftX}
                    y1={lineY}
                    x2={rightX}
                    y2={lineY}
                    stroke={palette.ink}
                    strokeWidth={8}
                    strokeLinecap="round"
                  />
                  {Array.from({ length: 11 }).map((_, i) => {
                    const tx = leftX + (i / 10) * lineW;
                    const isEnd = i === 0 || i === 10 || i === 5;
                    return (
                      <line
                        key={i}
                        x1={tx}
                        y1={lineY - (isEnd ? 26 : 14)}
                        x2={tx}
                        y2={lineY + (isEnd ? 26 : 14)}
                        stroke={isEnd ? palette.ink : palette.muted}
                        strokeWidth={isEnd ? 6 : 3}
                      />
                    );
                  })}
                  <circle
                    cx={markerX}
                    cy={lineY}
                    r={24}
                    fill={palette.accent}
                    stroke={palette.bg}
                    strokeWidth={6}
                  />
                </svg>

                {/* Marker Floating KaTeX Label */}
                <div
                  style={{
                    position: "absolute",
                    left: `${markerX}px`,
                    top: `${lineY - 125}px`,
                    transform: "translateX(-50%)",
                  }}
                >
                  <StagePill
                    text={mLabel}
                    bgColor={palette.accent}
                    textColor="#FFFFFF"
                    fontSize={32}
                    notationMode={notationMode}
                    accentColor="#FFFFFF"
                  />
                </div>

                {/* Min & Max KaTeX Labels */}
                <div
                  style={{
                    position: "absolute",
                    left: `${leftX}px`,
                    top: `${lineY + 42}px`,
                    transform: "translateX(-50%)",
                  }}
                >
                  <KatexMath expr={String(minV)} notationMode={notationMode} fontSizePx={40} color={palette.ink} displayMode={false} />
                </div>
                <div
                  style={{
                    position: "absolute",
                    left: `${rightX}px`,
                    top: `${lineY + 42}px`,
                    transform: "translateX(-50%)",
                  }}
                >
                  <KatexMath expr={String(maxV)} notationMode={notationMode} fontSizePx={40} color={palette.ink} displayMode={false} />
                </div>

                {slide.secondaryExpression && (
                  <div
                    style={{
                      position: "absolute",
                      left: "80px",
                      right: "80px",
                      top: `${stageCenterY + 210}px`,
                      height: "110px",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={slide.secondaryExpression}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                      fontSizePx={46}
                      maxWidthPx={880}
                      color={palette.muted}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "right_triangle" && (() => {
            const vd = slide.visualData || {};
            const ax = 340;
            const ay = stageCenterY - 300;
            const bx = 340;
            const by = stageCenterY + 20;
            const cxPt = 770;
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
            const triScale = 1 + 0.015 * Math.sin(slideElapsedSec * 2.2) + 0.024 * Math.max(maxCue, liveVoicePulse * 0.4);

            // Progressive edge endpoints
            const p1t = Math.min(1, drawP * 2);
            const p2t = Math.max(0, Math.min(1, (drawP - 0.3) / 0.4));
            const p3t = Math.max(0, Math.min(1, (drawP - 0.6) / 0.4));

            // Thales auxiliary circumcircle centered on hypotenuse midpoint
            const hypMidX = (ax + cxPt) / 2;
            const hypMidY = (ay + cyPt) / 2;
            const hypR = Math.hypot(cxPt - ax, cyPt - ay) / 2;
            const circDraw = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.14) / 0.35)));
            const rodDraw = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.28) / 0.35)));

            // Acute angle theta arc geometry (keep start/end in same continuous radian branch so thetaMid stays inside wedge)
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
            const tSx = thetaCx + thetaR * Math.cos(thetaStartRad);
            const tSy = thetaCy + thetaR * Math.sin(thetaStartRad);
            const tEx = thetaCx + thetaR * Math.cos(thetaEndRad);
            const tEy = thetaCy + thetaR * Math.sin(thetaEndRad);
            const thetaMid = (thetaStartRad + thetaEndRad) / 2;
            const thetaSweep = roles.acuteVertex === "bottom_right" ? 1 : 0;

            const glowColor = "#F59E0B";
            const sideARoleLabel = roles.sideARole === "opposite" ? "المقابل" : "المجاور";
            const sideBRoleLabel = roles.sideBRole === "opposite" ? "المقابل" : "المجاور";
            const sideCRoleLabel = "الوتر";

            const parsedA = parseTriangleSideLabel(vd.sideA, "a", sideARoleLabel);
            const parsedB = parseTriangleSideLabel(vd.sideB, "b", sideBRoleLabel);
            const parsedC = parseTriangleSideLabel(vd.sideC, "?", sideCRoleLabel);

            // Helper to render each edge + glowing aura + elongating measurement rod
            const renderSideEdge = (
              key: string,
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
              if (t <= 0.01) return null;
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

              const activeColor = pulse > 0.25 ? glowColor : baseColor;

              return (
                <g key={key}>
                  {pulse > 0.05 && (
                    <line
                      x1={sxExt}
                      y1={syExt}
                      x2={exExt}
                      y2={eyExt}
                      stroke={glowColor}
                      strokeWidth={14 + 18 * pulse}
                      strokeLinecap="round"
                      opacity={0.38 * pulse}
                    />
                  )}
                  <line
                    x1={pulse > 0.12 ? sxExt : x1}
                    y1={pulse > 0.12 ? syExt : y1}
                    x2={pulse > 0.12 ? exExt : ex}
                    y2={pulse > 0.12 ? eyExt : ey}
                    stroke={activeColor}
                    strokeWidth={10 + 6 * pulse}
                    strokeLinecap="round"
                  />
                  {pulse > 0.14 && t > 0.8 && (
                    <g opacity={Math.min(1, pulse * 1.15)}>
                      <line
                        x1={rx1}
                        y1={ry1}
                        x2={rx2}
                        y2={ry2}
                        stroke={glowColor}
                        strokeWidth={4}
                        strokeDasharray="10 6"
                        strokeLinecap="round"
                      />
                      <circle cx={rx1} cy={ry1} r={6} fill={glowColor} />
                      <circle cx={rx2} cy={ry2} r={6} fill={glowColor} />
                    </g>
                  )}
                </g>
              );
            };

            const sideCardSurface = (pulse: number) => ({
              backgroundColor: pulse > 0.18 ? "rgba(245, 158, 11, 0.16)" : palette.cardBg,
              border: pulse > 0.18 ? `2.5px solid ${glowColor}` : `1.5px solid ${palette.cardBorder}`,
              borderRadius: "18px",
              boxShadow: pulse > 0.18 ? "0 6px 18px rgba(245, 158, 11, 0.16)" : "0 4px 12px rgba(15, 23, 42, 0.06)",
            });

            return (
              <>
                <svg width="1080" height="1920" className="absolute inset-0">
                  <g transform={`translate(${triCx}, ${triCy}) scale(${triScale}) translate(${-triCx}, ${-triCy})`}>
                    {/* Auxiliary Thales circumcircle with Moving Compass Sweep Point */}
                    {circDraw > 0.02 && (
                      <g>
                        {circlePulse > 0.08 && (
                          <circle
                            cx={hypMidX}
                            cy={hypMidY}
                            r={hypR}
                            fill="none"
                            stroke={glowColor}
                            strokeWidth={12 * circlePulse}
                            opacity={0.32 * circlePulse}
                          />
                        )}
                        <circle
                          cx={hypMidX}
                          cy={hypMidY}
                          r={hypR}
                          fill={circlePulse > 0.15 ? glowColor : "none"}
                          fillOpacity={circlePulse > 0.15 ? 0.06 * circlePulse : 0}
                          stroke={circlePulse > 0.2 ? glowColor : palette.muted}
                          strokeWidth={circlePulse > 0.2 ? 4 : 2}
                          strokeDasharray={circDraw < 0.99 ? "1" : "10 10"}
                          pathLength={circDraw < 0.99 ? 1 : undefined}
                          strokeDashoffset={circDraw < 0.99 ? 1 - circDraw : undefined}
                          opacity={0.18 + 0.58 * circlePulse}
                        />
                        {circDraw > 0.05 && circDraw < 0.98 && (() => {
                          const tipAng = -Math.PI / 2 + circDraw * Math.PI * 2;
                          return (
                            <circle
                              cx={hypMidX + Math.cos(tipAng) * hypR}
                              cy={hypMidY + Math.sin(tipAng) * hypR}
                              r={8}
                              fill={palette.accent}
                            />
                          );
                        })()}
                      </g>
                    )}

                    {/* Breathing translucent triangle interior */}
                    {drawP > 0.7 && (
                      <polygon
                        points={`${ax},${ay} ${bx},${by} ${cxPt},${cyPt}`}
                        fill={palette.accent}
                        fillOpacity={0.08 + 0.06 * liveVoicePulse}
                      />
                    )}

                    {/* Auxiliary median/radius rod from hypotenuse center to right angle */}
                    {rodDraw > 0.02 && (
                      <g opacity={0.28 + 0.65 * Math.max(vectorPulse, circlePulse)}>
                        {vectorPulse > 0.15 && (
                          <line
                            x1={hypMidX}
                            y1={hypMidY}
                            x2={hypMidX + (bx - hypMidX) * rodDraw}
                            y2={hypMidY + (by - hypMidY) * rodDraw}
                            stroke={glowColor}
                            strokeWidth={12 * vectorPulse}
                            strokeLinecap="round"
                            opacity={0.35 * vectorPulse}
                          />
                        )}
                        <line
                          x1={hypMidX}
                          y1={hypMidY}
                          x2={hypMidX + (bx - hypMidX) * rodDraw}
                          y2={hypMidY + (by - hypMidY) * rodDraw}
                          stroke={vectorPulse > 0.2 ? glowColor : palette.secondaryAccent}
                          strokeWidth={3.5 + 3 * vectorPulse}
                          strokeDasharray="10 7"
                          strokeLinecap="round"
                        />
                        <circle cx={hypMidX} cy={hypMidY} r={6 + 3 * circlePulse} fill={palette.secondaryAccent} />
                      </g>
                    )}

                    {/* Acute angle θ sector + arc */}
                    {drawP > 0.45 && (
                      <g>
                        {anglePulse > 0.08 && (
                          <path
                            d={`M ${thetaCx} ${thetaCy} L ${tSx} ${tSy} A ${thetaR + 10} ${thetaR + 10} 0 0 ${thetaSweep} ${tEx} ${tEy} Z`}
                            fill={glowColor}
                            opacity={0.28 * anglePulse}
                          />
                        )}
                        <path
                          d={`M ${thetaCx} ${thetaCy} L ${tSx} ${tSy} A ${thetaR} ${thetaR} 0 0 ${thetaSweep} ${tEx} ${tEy} Z`}
                          fill={anglePulse > 0.2 ? glowColor : palette.accent}
                          fillOpacity={0.18 + 0.24 * anglePulse}
                        />
                        <path
                          d={`M ${tSx} ${tSy} A ${thetaR} ${thetaR} 0 0 ${thetaSweep} ${tEx} ${tEy}`}
                          fill="none"
                          stroke={anglePulse > 0.2 ? glowColor : palette.accent}
                          strokeWidth={4 + 4 * anglePulse}
                          strokeLinecap="round"
                        />
                        <text
                          x={thetaCx + (thetaR + 28) * Math.cos(thetaMid)}
                          y={thetaCy + (thetaR + 28) * Math.sin(thetaMid) + 10}
                          textAnchor="middle"
                          fill={anglePulse > 0.2 ? glowColor : palette.accent}
                          fontSize={anglePulse > 0.2 ? "38" : "32"}
                          fontFamily="var(--font-mono)"
                          fontWeight="800"
                        >
                          θ
                        </text>
                      </g>
                    )}

                    {/* Right-angle square marker */}
                    <rect
                      x={bx}
                      y={by - 42}
                      width={42}
                      height={42}
                      fill={rightAnglePulse > 0.15 ? glowColor : "none"}
                      fillOpacity={rightAnglePulse > 0.15 ? 0.24 * rightAnglePulse : 0}
                      stroke={rightAnglePulse > 0.2 ? glowColor : palette.accent}
                      strokeWidth={5 + 4 * rightAnglePulse}
                    />

                    {/* Congruent 180-deg Rotated Ghost Triangle demonstrating Rectangle Complement */}
                    {progress > 0.56 && (() => {
                      const rotGhostP = easeOutCubic(Math.min(1, (progress - 0.56) / 0.28));
                      return (
                        <g
                          transform={`rotate(${rotGhostP * 180} ${hypMidX} ${hypMidY})`}
                          opacity={0.72 * rotGhostP}
                        >
                          <polygon
                            points={`${ax},${ay} ${bx},${by} ${cxPt},${cyPt}`}
                            fill={palette.secondaryAccent}
                            fillOpacity={0.08 * rotGhostP}
                            stroke={palette.secondaryAccent}
                            strokeWidth={3.5}
                            strokeDasharray="10 8"
                            strokeLinejoin="round"
                          />
                        </g>
                      );
                    })()}

                    {/* Individual voice-synced glowing & elongating edges */}
                    {renderSideEdge("sideA", ax, ay, bx, by, p1t, sideAPulse, palette.ink, -1, 0)}
                    {renderSideEdge("sideB", bx, by, cxPt, cyPt, p2t, sideBPulse, palette.ink, 0, 1)}
                    {renderSideEdge(
                      "sideC",
                      cxPt,
                      cyPt,
                      ax,
                      ay,
                      p3t,
                      sideCPulse,
                      palette.accent,
                      0.60,
                      -0.80
                    )}
                  </g>
                </svg>

                {/* Side A Label Card (left vertical leg) */}
                <div
                  style={{
                    position: "absolute",
                    left: "94px",
                    top: `${(ay + by) / 2 - 46}px`,
                    width: "196px",
                    height: "92px",
                    transform: `scale(${1 + 0.12 * sideAPulse})`,
                    transition: "transform 90ms ease-out",
                    ...sideCardSurface(sideAPulse),
                  }}
                  className="flex flex-col items-center justify-center gap-0.5 px-2.5 overflow-hidden"
                >
                  <KatexMath
                    expr={parsedA.expr}
                    notationMode={notationMode}
                    fontSizePx={46}
                    maxWidthPx={168}
                    noWrap
                    color={sideAPulse > 0.22 ? glowColor : palette.ink}
                    displayMode={false}
                  />
                  {parsedA.roleLabel && (
                    <span
                      dir="rtl"
                      style={{
                        fontSize: "19px",
                        lineHeight: 1.15,
                        color: sideAPulse > 0.2 ? glowColor : palette.muted,
                        fontFamily: "var(--font-sans)",
                      }}
                      className="font-extrabold whitespace-nowrap"
                    >
                      {parsedA.roleLabel}
                    </span>
                  )}
                </div>

                {/* Side B Label Card (bottom horizontal leg) */}
                <div
                  style={{
                    position: "absolute",
                    left: `${(bx + cxPt) / 2 - 98}px`,
                    top: `${by + 28}px`,
                    width: "196px",
                    height: "92px",
                    transform: `scale(${1 + 0.12 * sideBPulse})`,
                    transition: "transform 90ms ease-out",
                    ...sideCardSurface(sideBPulse),
                  }}
                  className="flex flex-col items-center justify-center gap-0.5 px-2.5 overflow-hidden"
                >
                  <KatexMath
                    expr={parsedB.expr}
                    notationMode={notationMode}
                    fontSizePx={46}
                    maxWidthPx={168}
                    noWrap
                    color={sideBPulse > 0.22 ? glowColor : palette.ink}
                    displayMode={false}
                  />
                  {parsedB.roleLabel && (
                    <span
                      dir="rtl"
                      style={{
                        fontSize: "19px",
                        lineHeight: 1.15,
                        color: sideBPulse > 0.2 ? glowColor : palette.muted,
                        fontFamily: "var(--font-sans)",
                      }}
                      className="font-extrabold whitespace-nowrap"
                    >
                      {parsedB.roleLabel}
                    </span>
                  )}
                </div>

                {/* Side C Label Card (hypotenuse, safely offset along outward normal) */}
                <div
                  style={{
                    position: "absolute",
                    left: "552px",
                    top: `${hypMidY - 148}px`,
                    width: "196px",
                    height: "92px",
                    transform: `scale(${1 + 0.12 * sideCPulse})`,
                    transition: "transform 90ms ease-out",
                    ...sideCardSurface(sideCPulse),
                  }}
                  className="flex flex-col items-center justify-center gap-0.5 px-2.5 overflow-hidden"
                >
                  <KatexMath
                    expr={parsedC.expr}
                    notationMode={notationMode}
                    fontSizePx={48}
                    maxWidthPx={168}
                    noWrap
                    color={sideCPulse > 0.22 ? glowColor : palette.accent}
                    displayMode={false}
                  />
                  {parsedC.roleLabel && (
                    <span
                      dir="rtl"
                      style={{
                        fontSize: "19px",
                        lineHeight: 1.15,
                        color: sideCPulse > 0.2 ? glowColor : palette.accent,
                        fontFamily: "var(--font-sans)",
                      }}
                      className="font-extrabold whitespace-nowrap"
                    >
                      {parsedC.roleLabel}
                    </span>
                  )}
                </div>

                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY + 185}px`,
                    height: "115px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={64}
                    maxWidthPx={900}
                    color={palette.ink}
                  />
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 322}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.accentSoft}
                      textColor={palette.accent}
                      borderColor={palette.accent}
                      fontSize={32}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "balance_scale" && (() => {
            const vd = slide.visualData || {};
            const hasCancellation = Boolean(slide.crossOutPart && slide.crossOutPart.trim());
            const bal = computeBalancePhysicsFrame(slideElapsedSec, duration, hasCancellation);
            const pivotY = stageCenterY + 55;

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 335}px`,
                    height: "150px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    crossOutPart={slide.crossOutPart}
                    accentColor={palette.accent}
                    crossActive={crossActive}
                    fontSizePx={78}
                    maxWidthPx={900}
                    color={palette.ink}
                  />
                </div>

                {/* Fulcrum triangle + pedestal */}
                <svg width="1080" height="1920" className="absolute inset-0">
                  <polygon
                    points={`540,${pivotY} 485,${pivotY + 120} 595,${pivotY + 120}`}
                    fill={palette.muted}
                  />
                  <rect
                    x={540 - 90}
                    y={pivotY + 116}
                    width={180}
                    height={16}
                    rx={8}
                    fill={palette.ink}
                  />
                </svg>

                {/* Rotating Beam + Drop-Bounce KaTeX Pans + Dual Cancellation Ghost Tags */}
                <div
                  style={{
                    position: "absolute",
                    left: "540px",
                    top: `${pivotY}px`,
                    width: "0px",
                    height: "0px",
                    transform: `rotate(${bal.tiltRad}rad)`,
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      left: "-320px",
                      top: "-6px",
                      width: "640px",
                      height: "12px",
                      backgroundColor: palette.ink,
                      borderRadius: "9999px",
                    }}
                  />
                  {/* Left Pan Stem & End Cap */}
                  <div
                    style={{
                      position: "absolute",
                      left: "-329px",
                      top: "-9px",
                      width: "18px",
                      height: "18px",
                      borderRadius: "9999px",
                      backgroundColor: palette.accent,
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      left: "-293px",
                      top: "-22px",
                      width: "6px",
                      height: "22px",
                      backgroundColor: palette.ink,
                      transform: `translateY(${bal.leftDropY * 0.45}px)`,
                    }}
                  />
                  {/* Right Pan Stem & End Cap */}
                  <div
                    style={{
                      position: "absolute",
                      left: "311px",
                      top: "-9px",
                      width: "18px",
                      height: "18px",
                      borderRadius: "9999px",
                      backgroundColor: palette.accent,
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      left: "287px",
                      top: "-22px",
                      width: "6px",
                      height: "22px",
                      backgroundColor: palette.accent,
                      transform: `translateY(${bal.rightDropY * 0.45}px)`,
                    }}
                  />
                  {/* Left Pan */}
                  <div
                    style={{
                      position: "absolute",
                      left: "-435px",
                      top: "-135px",
                      width: "290px",
                      height: "115px",
                      backgroundColor: palette.cardBg,
                      border: `4px solid ${palette.ink}`,
                      borderRadius: "24px",
                      transform: `translateY(${bal.leftDropY}px) scaleY(${bal.leftScaleY})`,
                      transformOrigin: "center bottom",
                      boxShadow: bal.settledGlowAlpha > 0.05 ? `0 8px 26px rgba(16,185,129,${0.18 * bal.settledGlowAlpha})` : undefined,
                    }}
                    className="flex items-center justify-center px-3"
                  >
                    <KatexMath
                      expr={vd.leftPan || "2x + 4"}
                      notationMode={notationMode}
                      crossOutPart={slide.crossOutPart}
                      accentColor={palette.accent}
                      crossActive={crossActive}
                      fontSizePx={48}
                      maxWidthPx={250}
                      color={palette.ink}
                      displayMode={false}
                    />
                  </div>
                  {/* Right Pan */}
                  <div
                    style={{
                      position: "absolute",
                      left: "145px",
                      top: "-135px",
                      width: "290px",
                      height: "115px",
                      backgroundColor: palette.cardBg,
                      border: `4px solid ${palette.accent}`,
                      borderRadius: "24px",
                      transform: `translateY(${bal.rightDropY}px) scaleY(${bal.rightScaleY})`,
                      transformOrigin: "center bottom",
                      boxShadow: bal.settledGlowAlpha > 0.05 ? `0 8px 26px ${palette.accentSoft}` : undefined,
                    }}
                    className="flex items-center justify-center px-3"
                  >
                    <KatexMath
                      expr={vd.rightPan || "14"}
                      notationMode={notationMode}
                      crossOutPart={slide.crossOutPart}
                      accentColor={palette.accent}
                      crossActive={crossActive}
                      fontSizePx={48}
                      maxWidthPx={250}
                      color={palette.accent}
                      displayMode={false}
                    />
                  </div>

                  {/* Simultaneous Symmetric Term Cancellation Lift-Off Ghosts */}
                  {hasCancellation && bal.cancelFadeAlpha > 0.02 && (
                    <>
                      {[-290, 290].map((ghostX, gIdx) => (
                        <div
                          key={gIdx}
                          style={{
                            position: "absolute",
                            left: `${ghostX - 75}px`,
                            top: `${-195 - bal.cancelLiftP * 75}px`,
                            width: "150px",
                            height: "52px",
                            borderRadius: "9999px",
                            backgroundColor: "#EF4444",
                            color: "#FFFFFF",
                            opacity: bal.cancelFadeAlpha,
                            transform: `scale(${1 - bal.cancelLiftP * 0.18})`,
                            boxShadow: "0 8px 22px rgba(239,68,68,0.34)",
                            overflow: "hidden",
                          }}
                          className="flex items-center justify-center px-3"
                        >
                          <KatexMath
                            expr={slide.crossOutPart!}
                            notationMode={notationMode}
                            fontSizePx={28}
                            maxWidthPx={125}
                            color="#FFFFFF"
                            displayMode={false}
                          />
                          <div
                            style={{
                              position: "absolute",
                              left: "12%",
                              top: "50%",
                              width: `${Math.round(76 * bal.cancelSlashP)}%`,
                              height: "5px",
                              backgroundColor: "#FFFFFF",
                              borderRadius: "9999px",
                              transform: "translateY(-50%) rotate(-14deg)",
                            }}
                          />
                        </div>
                      ))}
                    </>
                  )}

                  {/* Center '=' pivot hub */}
                  <div
                    style={{
                      position: "absolute",
                      left: "-24px",
                      top: "-24px",
                      width: "48px",
                      height: "48px",
                      borderRadius: "9999px",
                      backgroundColor: palette.accent,
                      border: `4px solid ${palette.bg}`,
                      color: "#FFFFFF",
                      fontSize: "28px",
                    }}
                    className="flex items-center justify-center font-black"
                  >
                    =
                  </div>
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 255}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.badgeBg}
                      textColor={palette.badgeText}
                      fontSize={36}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "find_mistake" && (() => {
            const mistakeIdx = slide.visualData?.mistakeLineIndex ?? 1;
            const revealAt = Math.min(duration * 0.52, 1.75);
            const revealed = slideElapsedSec >= revealAt;
            const steps = slide.steps || [];
            const secLeft = Math.max(1, Math.ceil(revealAt - slideElapsedSec));
            const sinceReveal = Math.max(0, slideElapsedSec - revealAt);
            const slashAnimP = revealed ? easeOutCubic(Math.min(1, sinceReveal / 0.36)) : 0;
            const mistakeBurst = revealed
              ? computeAnswerBurstFrame(540, stageCenterY - 125 + mistakeIdx * 160, sinceReveal / 0.95, 0.85, slideIndex)
              : null;

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 395}px`,
                    height: "150px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                    fontSizePx={74}
                    color={palette.ink}
                  />
                </div>

                {mistakeBurst && mistakeBurst.active && (
                  <svg width="1080" height="1920" className="absolute inset-0">
                    <AnswerBurstSvg
                      burst={mistakeBurst}
                      cx={540}
                      cy={stageCenterY - 125 + mistakeIdx * 160}
                      accentColor={palette.accent}
                      secondaryColor={palette.secondaryAccent}
                    />
                  </svg>
                )}

                {steps.map((st, idx) => {
                  const isMistake = idx === mistakeIdx;
                  const shakeX =
                    revealed && isMistake && sinceReveal < 0.75
                      ? Math.sin(sinceReveal * 34) * 10 * Math.exp(-sinceReveal * 4.5)
                      : 0;
                  const ry = stageCenterY - 191 + idx * 160;
                  const statusText = revealed
                    ? isMistake
                      ? "✗ هنا الخطأ!"
                      : `✓ ${st.note}`
                    : st.note;
                  return (
                    <div
                      key={idx}
                      style={{
                        position: "absolute",
                        left: "88px",
                        right: "88px",
                        top: `${ry}px`,
                        height: "132px",
                        backgroundColor: revealed && isMistake ? palette.accentSoft : palette.cardBg,
                        border: `${revealed && isMistake ? 4 : 2}px solid ${
                          revealed && isMistake ? palette.accent : palette.cardBorder
                        }`,
                        borderRadius: "26px",
                        padding: "10px 28px",
                        transform: shakeX !== 0 ? `translateX(${shakeX}px)` : undefined,
                      }}
                      className="flex items-center justify-between gap-4 overflow-hidden"
                    >
                      <div
                        style={{
                          width: "48px",
                          height: "48px",
                          borderRadius: "9999px",
                          backgroundColor: revealed && isMistake ? palette.accent : palette.badgeBg,
                          color: revealed && isMistake ? "#FFFFFF" : palette.badgeText,
                          fontSize: "24px",
                        }}
                        className="flex items-center justify-center font-extrabold shrink-0 font-mono-num"
                      >
                        {localizeMathString(String(idx + 1), notationMode)}
                      </div>
                      <div className="flex-1 flex items-center justify-center overflow-hidden">
                        <div className="relative inline-flex items-center justify-center">
                          <KatexMath
                            expr={st.expr}
                            notationMode={notationMode}
                            accentColor={palette.accent}
                            crossOutPart={revealed && isMistake ? st.expr : undefined}
                            crossActive={revealed && isMistake && slashAnimP > 0.35}
                            fontSizePx={38}
                            maxWidthPx={410}
                            maxHeightPx={108}
                            color={revealed && isMistake ? palette.accent : palette.ink}
                            displayMode={false}
                          />
                          {revealed && isMistake && slashAnimP > 0.04 && (
                            <svg
                              width="100%"
                              height="100%"
                              viewBox="0 0 220 68"
                              preserveAspectRatio="none"
                              style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
                            >
                              <line
                                x1="18"
                                y1="54"
                                x2={18 + 184 * slashAnimP}
                                y2={54 - 40 * slashAnimP}
                                stroke={palette.accent}
                                strokeWidth="6"
                                strokeLinecap="round"
                              />
                              {slashAnimP < 0.96 && (
                                <circle
                                  cx={18 + 184 * slashAnimP}
                                  cy={54 - 40 * slashAnimP}
                                  r="7"
                                  fill={palette.accent}
                                />
                              )}
                            </svg>
                          )}
                        </div>
                      </div>
                      <div
                        dir="rtl"
                        style={{
                          fontSize: "28px",
                          color: revealed ? (isMistake ? palette.accent : "#16A34A") : palette.muted,
                          fontFamily: "var(--font-sans)",
                          maxWidth: "330px",
                        }}
                        className="font-bold text-right shrink-0 line-clamp-2 overflow-hidden"
                      >
                        {statusText}
                      </div>
                    </div>
                  );
                })}

                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${stageCenterY - 95 + Math.max(1, steps.length) * 160}px`,
                  }}
                  className="flex justify-center"
                >
                  {revealed && slide.visualData?.correctionText ? (
                    <StagePill
                      text={slide.visualData.correctionText}
                      bgColor={palette.accent}
                      textColor="#FFFFFF"
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor="#FFFFFF"
                    />
                  ) : !revealed ? (
                    <StagePill
                      text={`اكتشف الخطأ خلال ${secLeft}...`}
                      bgColor={palette.cardBg}
                      textColor={palette.ink}
                      borderColor={palette.cardBorder}
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  ) : null}
                </div>
              </>
            );
          })()}

          {slide.layout === "split_compare" && (() => {
            const vd = slide.visualData || {};
            const tradLines = vd.traditionalLines || ["الخطوة 1...", "الخطوة 2...", "الخطوة 3..."];
            const shortcut = vd.shortcutLine || slide.mainExpression;
            const smartEnter = easeOutBack(Math.max(0, Math.min(1, (slideElapsedSec - 0.4) / 0.5)));
            const divWipe = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.22) / 0.42)));

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "88px",
                    right: "88px",
                    top: `${stageCenterY - 350}px`,
                    height: "300px",
                    backgroundColor: palette.cardBg,
                    border: `2px solid ${palette.cardBorder}`,
                    borderRadius: "28px",
                    padding: "26px 40px",
                  }}
                  className="flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      dir="rtl"
                      style={{
                        fontSize: "20px",
                        backgroundColor: palette.bgSecondary,
                        color: palette.muted,
                        fontFamily: "var(--font-sans)",
                      }}
                      className="px-3 py-1 rounded-full font-bold"
                    >
                      ✗ طريقة مطوّلة
                    </span>
                    <div
                      dir="rtl"
                      style={{
                        fontSize: "30px",
                        color: palette.muted,
                        fontFamily: "var(--font-display)",
                      }}
                      className="font-bold text-right"
                    >
                      {vd.traditionalLabel || "الطريقة التقليدية"}
                    </div>
                  </div>
                  <div className="flex-1 flex flex-col items-center justify-center gap-2">
                    {tradLines.slice(0, 4).map((ln, idx) => (
                      <KatexMath
                        key={idx}
                        expr={ln}
                        notationMode={notationMode}
                        fontSizePx={38}
                        maxWidthPx={780}
                        color={palette.muted}
                        displayMode={false}
                      />
                    ))}
                  </div>
                </div>

                {/* Animated VS Divider Wipe & Emblem */}
                <div
                  style={{
                    position: "absolute",
                    left: "88px",
                    right: "88px",
                    top: `${stageCenterY - 46}px`,
                    height: "52px",
                  }}
                  className="flex items-center justify-center"
                >
                  <div
                    style={{
                      width: `${Math.round(904 * divWipe)}px`,
                      height: "4px",
                      background: `linear-gradient(90deg, transparent, ${palette.accent}, transparent)`,
                      opacity: 0.78 * divWipe,
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      width: "84px",
                      height: "52px",
                      borderRadius: "9999px",
                      backgroundColor: palette.accent,
                      border: `4px solid ${palette.bg}`,
                      color: "#FFFFFF",
                      fontFamily: "var(--font-mono)",
                      fontSize: "26px",
                      transform: `scale(${0.6 + 0.4 * smartEnter}) rotate(${(1 - Math.min(1, smartEnter)) * -18}deg)`,
                      boxShadow: `0 8px 22px rgba(230, 57, 40, 0.34)`,
                    }}
                    className="flex items-center justify-center font-extrabold tracking-wider"
                  >
                    VS
                  </div>
                </div>

                <div
                  style={{
                    position: "absolute",
                    left: "88px",
                    right: "88px",
                    top: `${stageCenterY + 14}px`,
                    height: "260px",
                    backgroundColor: palette.accentSoft,
                    border: `3.5px solid ${palette.accent}`,
                    borderRadius: "28px",
                    padding: "26px 40px",
                    opacity: smartEnter,
                    transform: `scale(${0.92 + 0.08 * smartEnter})`,
                  }}
                  className="flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      dir="rtl"
                      style={{
                        fontSize: "20px",
                        backgroundColor: palette.accent,
                        color: "#FFFFFF",
                        fontFamily: "var(--font-sans)",
                      }}
                      className="px-3.5 py-1 rounded-full font-extrabold"
                    >
                      ⚡ أسرع 5× بالذهن
                    </span>
                    <div
                      dir="rtl"
                      style={{
                        fontSize: "34px",
                        color: palette.accent,
                        fontFamily: "var(--font-display)",
                      }}
                      className="font-extrabold text-right"
                    >
                      {vd.shortcutLabel || "الطريقة الذهنية السريعة"}
                    </div>
                  </div>
                  <div className="flex-1 flex items-center justify-center">
                    <KatexMath
                      expr={shortcut}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                      fontSizePx={54}
                      maxWidthPx={800}
                      color={palette.ink}
                    />
                  </div>
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 318}px`,
                      opacity: smartEnter,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.badgeBg}
                      textColor={palette.badgeText}
                      fontSize={36}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "challenge_outro" && (() => {
            const countdownSec = Math.max(
              2,
              Math.min(6, Math.round(slide.visualData?.challengeCountdownSec || 3))
            );
            const flipStartSec = Math.max(1.2, countdownSec - 0.1);
            const revealDoneSec = countdownSec + 0.05;
            const rollupStartSec = countdownSec + 0.16;
            const rem = Math.max(0, countdownSec - slideElapsedSec);
            const arcFrac = Math.min(1, slideElapsedSec / countdownSec);
            const r = 52;
            const circ = 2 * Math.PI * r;
            const rawOptions = (slide.visualData?.challengeOptions || [])
              .map((o) => (o || "").trim())
              .filter(Boolean)
              .slice(0, 4);
            const hasOptions = rawOptions.length >= 2;
            const ringY = hasOptions ? stageCenterY - 378 : stageCenterY - 355;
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

            const useOrbital = !hasOptions && isOrbitalRingCompatible(slide);
            const geom = computeOrbitalRingGeometry(slide.mainExpression, stageCenterY, {
              baseCyOffset: -65,
              minInnerR: 205,
              maxInnerR: 245,
              baseFontPx: 102,
            });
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
                  540,
                  pillCenterY,
                  Math.min(1, Math.max(0, slideElapsedSec - revealDoneSec) / 1.05),
                  isBurstEnhancedMotion(motionStyle) ? 1.25 : 0.95,
                  slideIndex + 3
                )
              : null;

            return (
              <>
                <svg width="1080" height="1920" className="absolute inset-0">
                  {outBurst && outBurst.active && (
                    <AnswerBurstSvg
                      burst={outBurst}
                      cx={540}
                      cy={pillCenterY}
                      accentColor={palette.accent}
                      secondaryColor={palette.secondaryAccent}
                    />
                  )}
                  <circle
                    cx={540}
                    cy={ringY}
                    r={r + 12 * secondTickBeat}
                    fill="none"
                    stroke={palette.accent}
                    strokeWidth={3}
                    opacity={0.42 * secondTickBeat}
                  />
                  <circle
                    cx={540}
                    cy={ringY}
                    r={r}
                    fill="none"
                    stroke={palette.cardBorder}
                    strokeWidth={10}
                  />
                  <circle
                    cx={540}
                    cy={ringY}
                    r={r}
                    fill="none"
                    stroke={palette.accent}
                    strokeWidth={10}
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={circ * arcFrac}
                    transform={`rotate(-90 540 ${ringY})`}
                  />
                  {useOrbital ? (
                    <RadialTicksSvg
                      cx={geom.cx}
                      cy={geom.cy}
                      innerR={geom.innerR}
                      outerR={geom.outerR}
                      count={28}
                      rotationRad={slideElapsedSec * 0.4}
                      color={palette.accent}
                      opacity={0.55 * enter}
                    />
                  ) : (
                    <g opacity={enter}>
                      <rect
                        x={90}
                        y={hasOptions ? stageCenterY - 295 : stageCenterY - 235}
                        width={900}
                        height={hasOptions ? 205 : 295}
                        rx={34}
                        fill={palette.cardBg}
                        fillOpacity={0.78}
                        stroke={palette.cardBorder}
                        strokeWidth={2.5}
                      />
                      <g stroke={palette.accent} strokeWidth={7} strokeLinecap="round" fill="none">
                        <polyline
                          points={`90,${(hasOptions ? stageCenterY - 295 : stageCenterY - 235) + 50} 90,${hasOptions ? stageCenterY - 295 : stageCenterY - 235} 145,${hasOptions ? stageCenterY - 295 : stageCenterY - 235}`}
                        />
                        <polyline
                          points={`935,${(hasOptions ? stageCenterY - 90 : stageCenterY + 60)} 990,${(hasOptions ? stageCenterY - 90 : stageCenterY + 60)} 990,${(hasOptions ? stageCenterY - 90 : stageCenterY + 60) - 50}`}
                        />
                      </g>
                    </g>
                  )}
                </svg>

                <div
                  style={{
                    position: "absolute",
                    left: "488px",
                    top: `${ringY - 52}px`,
                    width: "104px",
                    height: "104px",
                    fontSize: "42px",
                    color: palette.ink,
                    fontFamily: "var(--font-mono)",
                  }}
                  className="flex items-center justify-center font-extrabold"
                >
                  {rem > 0.1 ? String(Math.ceil(rem)) : "!"}
                </div>

                <div
                  style={{
                    position: "absolute",
                    left: useOrbital ? `${geom.cx - geom.exprMaxWidthPx / 2}px` : "110px",
                    width: useOrbital ? `${geom.exprMaxWidthPx}px` : "860px",
                    top: useOrbital
                      ? `${geom.cy - 140}px`
                      : hasOptions
                        ? `${stageCenterY - 280}px`
                        : `${stageCenterY - 215}px`,
                    height: hasOptions ? "175px" : "260px",
                    transform: `scale(${0.9 + 0.1 * pop})`,
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart || "?"}
                    accentColor={palette.accent}
                    fontSizePx={useOrbital ? geom.exprFontPx : hasOptions ? 82 : 102}
                    maxWidthPx={useOrbital ? geom.exprMaxWidthPx : 820}
                    maxHeightPx={hasOptions ? 160 : undefined}
                    color={palette.ink}
                  />
                </div>

                {slide.secondaryExpression && (
                  <div
                    style={{
                      position: "absolute",
                      left: "80px",
                      right: "80px",
                      top: `${
                        useOrbital
                          ? geom.cy + geom.outerR + 28
                          : hasOptions
                            ? stageCenterY - 68
                            : stageCenterY + 95
                      }px`,
                      height: hasOptions ? "64px" : "100px",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={slide.secondaryExpression}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                      fontSizePx={hasOptions ? 36 : 42}
                      maxWidthPx={860}
                      color={palette.muted}
                    />
                  </div>
                )}

                {hasOptions &&
                  rawOptions.map((optExpr, idx) => {
                    const row = Math.floor(idx / 2);
                    const col = idx % 2;
                    const isCenteredThird = rawOptions.length === 3 && idx === 2;
                    const cardX = isCenteredThird
                      ? 540 - cardW / 2
                      : notationMode === "arabic"
                        ? col === 0
                          ? 540 + gapX / 2
                          : 540 - gapX / 2 - cardW
                        : col === 0
                          ? 540 - gapX / 2 - cardW
                          : 540 + gapX / 2;
                    const cardY = optGridTop + row * (cardH + gapY);
                    const optEnter = easeOutCubic(
                      Math.max(0, Math.min(1, (slideElapsedSec - (0.18 + idx * 0.08)) / 0.34))
                    );
                    const isCorrect = showAnswer && correctOptionIdx === idx;
                    const isDimmed = showAnswer && correctOptionIdx >= 0 && !isCorrect;
                    const cardScale = isCorrect
                      ? 0.96 + 0.08 * answerPop
                      : 0.94 + 0.06 * optEnter;

                    return (
                      <div
                        key={idx}
                        dir={notationMode === "arabic" ? "rtl" : "ltr"}
                        style={{
                          position: "absolute",
                          left: `${cardX}px`,
                          top: `${cardY}px`,
                          width: `${cardW}px`,
                          height: `${cardH}px`,
                          borderRadius: "24px",
                          backgroundColor: isCorrect ? palette.accent : palette.cardBg,
                          border: `${isCorrect ? 3.5 : 2}px solid ${
                            isCorrect ? palette.accent : palette.cardBorder
                          }`,
                          opacity: enter * optEnter * (isDimmed ? 0.45 : 1),
                          transform: `scale(${cardScale})`,
                          boxShadow: isCorrect
                            ? `0 12px 28px rgba(220, 38, 38, 0.28)`
                            : "0 4px 12px rgba(15, 23, 42, 0.05)",
                          padding: "0 20px",
                        }}
                        className="flex items-center justify-between gap-3 overflow-hidden"
                      >
                        <div
                          style={{
                            width: "46px",
                            height: "46px",
                            borderRadius: "14px",
                            backgroundColor: isCorrect ? "rgba(255,255,255,0.22)" : palette.accentSoft,
                            color: isCorrect ? "#FFFFFF" : palette.accent,
                            fontSize: "24px",
                            fontFamily: "var(--font-sans)",
                          }}
                          className="flex items-center justify-center font-extrabold shrink-0"
                        >
                          {isCorrect ? "✓" : optionLetters[idx]}
                        </div>
                        <div className="flex-1 flex items-center justify-center min-w-0 overflow-hidden">
                          <KatexMath
                            expr={optExpr}
                            notationMode={notationMode}
                            fontSizePx={38}
                            maxWidthPx={310}
                            maxHeightPx={80}
                            color={isCorrect ? "#FFFFFF" : palette.ink}
                            accentColor={isCorrect ? "#FFFFFF" : palette.accent}
                            displayMode={false}
                          />
                        </div>
                      </div>
                    );
                  })}

                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${pillCenterY - 36}px`,
                    transform: flip3D
                      ? `perspective(900px) scaleX(${flip3D.scaleX}) skewY(${flip3D.skewYDeg}deg) scale(${showAnswer ? 0.86 + 0.14 * answerPop : 1})`
                      : showAnswer
                        ? `scale(${0.82 + 0.18 * answerPop})`
                        : undefined,
                    filter:
                      flip3D && flip3D.highlightRim > 0.15
                        ? `drop-shadow(0 0 ${Math.round(18 * flip3D.highlightRim)}px ${palette.accent})`
                        : undefined,
                  }}
                  className="flex justify-center"
                >
                  <StagePill
                    text={
                      showAnswer
                        ? `الإجابة: ${rolledChallengeAns}`
                        : slide.badgeText || (hasOptions ? "اختر الإجابة الصحيحة" : "اكتب الإجابة بالتعليقات")
                    }
                    bgColor={showAnswer ? palette.accent : palette.badgeBg}
                    textColor={showAnswer ? "#FFFFFF" : palette.badgeText}
                    fontSize={36}
                    notationMode={notationMode}
                    accentColor={showAnswer ? "#FFFFFF" : palette.accent}
                  />
                </div>
              </>
            );
          })()}

          {slide.layout === "animated_diagram" && (() => {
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
            const clipId = `diag-board-clip-${slide.id}`;
            const boardCx = board.x + board.w / 2;
            const boardCy = board.y + board.h / 2;
            const diagBreath =
              1 +
              0.015 * Math.sin(slideElapsedSec * 2.2) +
              0.02 * Math.max(cueState.activeCue ? cueState.activeCue.strength : 0, liveVoicePulse * 0.45);
            const glowColor = "#F59E0B";

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: `${board.x}px`,
                    top: `${board.y}px`,
                    width: `${board.w}px`,
                    height: `${board.h}px`,
                    backgroundColor: palette.cardBg,
                    border: `${cueState.activeCue ? 3.5 : 2.5}px solid ${
                      cueState.activeCue ? palette.accent : palette.cardBorder
                    }`,
                    borderRadius: "28px",
                    boxShadow: cueState.activeCue
                      ? `0 0 34px rgba(245, 158, 11, ${0.22 * cueState.activeCue.strength})`
                      : undefined,
                  }}
                />

                <svg width="1080" height="1920" className="absolute inset-0">
                  <defs>
                    <clipPath id={clipId}>
                      <rect x={board.x} y={board.y} width={board.w} height={board.h} rx={28} ry={28} />
                    </clipPath>
                  </defs>

                  <g clipPath={`url(#${clipId})`}>
                    {/* Grid */}
                    {frame.showGrid && (
                      <g opacity={0.14}>
                        {frame.gridX.map((gx, idx) => (
                          <line
                            key={`gx-${idx}`}
                            x1={gx}
                            y1={board.y}
                            x2={gx}
                            y2={board.y + board.h}
                            stroke={palette.muted}
                            strokeWidth={1.5}
                          />
                        ))}
                        {frame.gridY.map((gy, idx) => (
                          <line
                            key={`gy-${idx}`}
                            x1={board.x}
                            y1={gy}
                            x2={board.x + board.w}
                            y2={gy}
                            stroke={palette.muted}
                            strokeWidth={1.5}
                          />
                        ))}
                      </g>
                    )}

                    {/* Coordinate Axes + Ticks */}
                    {frame.showAxes && (
                      <g>
                        <line
                          x1={board.x}
                          y1={frame.originPx.y}
                          x2={board.x + board.w}
                          y2={frame.originPx.y}
                          stroke={palette.muted}
                          strokeWidth={2.5}
                        />
                        <line
                          x1={frame.originPx.x}
                          y1={board.y}
                          x2={frame.originPx.x}
                          y2={board.y + board.h}
                          stroke={palette.muted}
                          strokeWidth={2.5}
                        />
                        {frame.xTicks.map((t, i) => (
                          <g key={`xt-${i}`}>
                            <line
                              x1={t.px}
                              y1={frame.originPx.y - 6}
                              x2={t.px}
                              y2={frame.originPx.y + 6}
                              stroke={palette.muted}
                              strokeWidth={2}
                            />
                            <text
                              x={t.px}
                              y={Math.min(board.y + board.h - 14, frame.originPx.y + 24)}
                              textAnchor="middle"
                              fill={palette.muted}
                              fontSize="18"
                              fontFamily="var(--font-mono)"
                              fontWeight="600"
                            >
                              {t.label}
                            </text>
                          </g>
                        ))}
                        {frame.yTicks.map((t, i) => (
                          <g key={`yt-${i}`}>
                            <line
                              x1={frame.originPx.x - 6}
                              y1={t.py}
                              x2={frame.originPx.x + 6}
                              y2={t.py}
                              stroke={palette.muted}
                              strokeWidth={2}
                            />
                            <text
                              x={Math.max(board.x + 28, frame.originPx.x - 14)}
                              y={t.py + 6}
                              textAnchor="end"
                              fill={palette.muted}
                              fontSize="18"
                              fontFamily="var(--font-mono)"
                              fontWeight="600"
                            >
                              {t.label}
                            </text>
                          </g>
                        ))}
                      </g>
                    )}

                    {/* Living breathing container for curves & geometric shapes */}
                    <g transform={`translate(${boardCx}, ${boardCy}) scale(${diagBreath}) translate(${-boardCx}, ${-boardCy})`}>
                      {/* Animated Function Curves, Integral Shading, Tangents & Tracer Dots */}
                      {frame.curves.map((curve, cIdx) => {
                        const col = resolveDiagramColor(curve.color);
                        const curvePulse = Math.max(
                          matchLabelCue(curve.label, cueState),
                          curve.tangent ? cueState.cues.tangent : 0,
                          curve.areaPolygon ? cueState.cues.area : 0
                        );
                        const activeCol = curvePulse > 0.25 ? glowColor : col;
                        const areaPulse = cueState.cues.area;
                        const tangentPulse = cueState.cues.tangent;

                        return (
                          <g key={`curve-${cIdx}`}>
                            {curve.riemannBars && curve.riemannBars.length > 0 && (
                              <g>
                                {curve.riemannBars.map((bar, rIdx) => (
                                  <rect
                                    key={`rm-${rIdx}`}
                                    x={bar.x}
                                    y={bar.y}
                                    width={bar.w}
                                    height={bar.h}
                                    rx={2}
                                    fill={areaPulse > 0.2 ? glowColor : col}
                                    fillOpacity={bar.alpha}
                                    stroke={areaPulse > 0.2 ? glowColor : col}
                                    strokeOpacity={Math.min(0.9, bar.alpha + 0.35)}
                                    strokeWidth={1.6}
                                  />
                                ))}
                                {curve.riemannCount && curve.riemannCount > 0 && (
                                  <g>
                                    <rect
                                      x={board.x + board.w - 134}
                                      y={board.y + 18 + cIdx * 42}
                                      width={116}
                                      height={34}
                                      rx={12}
                                      fill={palette.cardBg}
                                      fillOpacity={0.92}
                                      stroke={col}
                                      strokeWidth={2}
                                    />
                                    <text
                                      x={board.x + board.w - 76}
                                      y={board.y + 41 + cIdx * 42}
                                      textAnchor="middle"
                                      fill={col}
                                      fontSize="19"
                                      fontFamily="var(--font-mono)"
                                      fontWeight="800"
                                    >
                                      n = {curve.riemannCount}
                                    </text>
                                  </g>
                                )}
                              </g>
                            )}

                            {curve.areaPolygon && curve.areaPolygon.length >= 4 && (
                              <polygon
                                points={curve.areaPolygon
                                  .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                                  .join(" ")}
                                fill={areaPulse > 0.2 ? glowColor : col}
                                fillOpacity={curve.riemannBars && curve.riemannBars.length > 0 ? 0.1 + 0.14 * areaPulse : 0.22 + 0.22 * areaPulse}
                              />
                            )}

                            {curve.segments.map((seg, sIdx) => {
                              const d = seg
                                .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                                .join(" ");
                              return (
                                <g key={sIdx}>
                                  {curvePulse > 0.06 && (
                                    <path
                                      d={d}
                                      fill="none"
                                      stroke={glowColor}
                                      strokeWidth={14 + 12 * curvePulse}
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      opacity={0.34 * curvePulse}
                                    />
                                  )}
                                  <path
                                    d={d}
                                    fill="none"
                                    stroke={activeCol}
                                    strokeWidth={5.5 + 4 * curvePulse}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </g>
                              );
                            })}

                            {curve.tangent && (
                              <g>
                                {tangentPulse > 0.08 && (
                                  <line
                                    x1={curve.tangent.x1}
                                    y1={curve.tangent.y1}
                                    x2={curve.tangent.x2}
                                    y2={curve.tangent.y2}
                                    stroke={glowColor}
                                    strokeWidth={12 * tangentPulse}
                                    strokeLinecap="round"
                                    opacity={0.35 * tangentPulse}
                                  />
                                )}
                                <line
                                  x1={curve.tangent.x1}
                                  y1={curve.tangent.y1}
                                  x2={curve.tangent.x2}
                                  y2={curve.tangent.y2}
                                  stroke={tangentPulse > 0.2 ? glowColor : palette.ink}
                                  strokeWidth={3.5 + 3.5 * tangentPulse}
                                  strokeDasharray="10 6"
                                  strokeLinecap="round"
                                />
                                <rect
                                  x={board.x + 18}
                                  y={board.y + 18 + cIdx * 42}
                                  width={144}
                                  height={34}
                                  rx={12}
                                  fill={tangentPulse > 0.2 ? glowColor : palette.ink}
                                  fillOpacity={0.92}
                                />
                                <text
                                  x={board.x + 90}
                                  y={board.y + 41 + cIdx * 42}
                                  textAnchor="middle"
                                  fill={palette.bg}
                                  fontSize="20"
                                  fontFamily="var(--font-mono)"
                                  fontWeight="700"
                                >
                                  m = {curve.tangent.slope}
                                </text>
                              </g>
                            )}

                            {curve.label && curve.labelPos && (() => {
                              const lblW = Math.max(112, Math.min(260, curve.label.length * 15 + 30));
                              const lx = Math.max(board.x + lblW / 2 + 10, Math.min(board.x + board.w - lblW / 2 - 10, curve.labelPos.x));
                              const ly = Math.max(board.y + 28, Math.min(board.y + board.h - 28, curve.labelPos.y));
                              return (
                                <g transform={`translate(${lx}, ${ly}) scale(${1 + 0.14 * curvePulse}) translate(${-lx}, ${-ly})`}>
                                  <rect
                                    x={lx - lblW / 2}
                                    y={ly - 18}
                                    width={lblW}
                                    height={34}
                                    rx={10}
                                    fill={curvePulse > 0.25 ? activeCol : palette.cardBg}
                                    fillOpacity={0.94}
                                    stroke={activeCol}
                                    strokeWidth={2 + 1.5 * curvePulse}
                                  />
                                  <text
                                    x={lx}
                                    y={ly + 5}
                                    textAnchor="middle"
                                    fill={curvePulse > 0.25 ? "#FFFFFF" : activeCol}
                                    fontSize="21"
                                    fontFamily="var(--font-mono)"
                                    fontWeight="700"
                                  >
                                    {curve.label}
                                  </text>
                                </g>
                              );
                            })()}

                            {curve.dot && (() => {
                              const d = curve.dot;
                              const pillX = Math.max(board.x + 84, Math.min(board.x + board.w - 84, d.x));
                              const pillY = d.y - 34 < board.y + 24 ? d.y + 34 : d.y - 34;
                              return (
                                <g>
                                  <line
                                    x1={d.x}
                                    y1={d.y}
                                    x2={d.x}
                                    y2={d.axisY}
                                    stroke={col}
                                    strokeWidth={2}
                                    strokeDasharray="8 6"
                                    opacity={0.6}
                                  />
                                  <line
                                    x1={d.x}
                                    y1={d.y}
                                    x2={d.axisX}
                                    y2={d.y}
                                    stroke={col}
                                    strokeWidth={2}
                                    strokeDasharray="8 6"
                                    opacity={0.6}
                                  />
                                  <circle cx={d.x} cy={d.y} r={16 + 6 * liveVoicePulse} fill={col} opacity={0.22 + 0.15 * liveVoicePulse} />
                                  <circle cx={d.x} cy={d.y} r={8.5} fill={col} />
                                  <circle cx={d.x} cy={d.y} r={3.5} fill="#FFFFFF" />
                                  <rect
                                    x={pillX - 66}
                                    y={pillY - 17}
                                    width={132}
                                    height={34}
                                    rx={17}
                                    fill={col}
                                  />
                                  <text
                                    x={pillX}
                                    y={pillY + 6}
                                    textAnchor="middle"
                                    fill="#FFFFFF"
                                    fontSize="20"
                                    fontFamily="var(--font-mono)"
                                    fontWeight="700"
                                  >
                                    ({d.mathX}, {d.mathY})
                                  </text>
                                </g>
                              );
                            })()}
                          </g>
                        );
                      })}

                      {/* Animated Geometric Shapes with Voice-Synced Highlight, Glow & Elongation */}
                      {frame.shapes.map((sh, idx) => {
                        if (sh.alpha <= 0.01) return null;
                        const col = resolveDiagramColor(sh.color);
                        const shapePulse = Math.max(
                          matchLabelCue(sh.label, cueState),
                          sh.kind === "circle" ? cueState.cues.circle * 0.85 : 0,
                          sh.kind === "arc" ? cueState.cues.angle * 0.85 : 0,
                          sh.kind === "arrow" ? cueState.cues.vector * 0.8 : 0
                        );
                        const activeCol = shapePulse > 0.25 ? glowColor : col;
                        const dashAttr = sh.dashed ? "10 8" : undefined;
                        let labelPos: { x: number; y: number } | null = null;

                        let shapeEl: React.ReactNode = null;
                        if (sh.kind === "line" || sh.kind === "arrow") {
                          const rawEx = sh.px + (sh.px2 - sh.px) * sh.drawFraction;
                          const rawEy = sh.py + (sh.py2 - sh.py) * sh.drawFraction;
                          const angle = Math.atan2(sh.py2 - sh.py, sh.px2 - sh.px);
                          const ext = 16 * shapePulse * sh.drawFraction;
                          const sxExt = sh.px - Math.cos(angle) * ext * 0.45;
                          const syExt = sh.py - Math.sin(angle) * ext * 0.45;
                          const ex = rawEx + Math.cos(angle) * ext;
                          const ey = rawEy + Math.sin(angle) * ext;
                          const headLen = 18 + 6 * shapePulse;
                          const ax1 = ex - headLen * Math.cos(angle - Math.PI / 6);
                          const ay1 = ey - headLen * Math.sin(angle - Math.PI / 6);
                          const ax2 = ex - headLen * Math.cos(angle + Math.PI / 6);
                          const ay2 = ey - headLen * Math.sin(angle + Math.PI / 6);
                          const midX = (sxExt + ex) / 2;
                          const midY = (syExt + ey) / 2;
                          const isMostlyVertical = Math.abs(ex - sxExt) < Math.abs(ey - syExt) * 0.45;
                          labelPos = isMostlyVertical
                            ? { x: midX >= board.x + board.w / 2 ? midX + 38 : midX - 38, y: midY }
                            : { x: midX, y: midY > board.y + board.h * 0.62 ? midY + 26 : midY - 24 };
                          shapeEl = (
                            <g>
                              {shapePulse > 0.05 && (
                                <line
                                  x1={sxExt}
                                  y1={syExt}
                                  x2={ex}
                                  y2={ey}
                                  stroke={glowColor}
                                  strokeWidth={14 + 14 * shapePulse}
                                  strokeLinecap="round"
                                  opacity={0.38 * shapePulse}
                                />
                              )}
                              <line
                                x1={sxExt}
                                y1={syExt}
                                x2={ex}
                                y2={ey}
                                stroke={activeCol}
                                strokeWidth={5 + 5.5 * shapePulse}
                                strokeLinecap="round"
                                strokeDasharray={dashAttr}
                              />
                              {sh.kind === "arrow" && sh.drawFraction > 0.12 && (
                                <path
                                  d={`M ${ax1.toFixed(1)} ${ay1.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)} L ${ax2.toFixed(1)} ${ay2.toFixed(1)}`}
                                  fill="none"
                                  stroke={activeCol}
                                  strokeWidth={5 + 4 * shapePulse}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              )}
                            </g>
                          );
                        } else if (sh.kind === "circle") {
                          const rxCur = sh.rx + 8 * shapePulse;
                          const ryCur = sh.ry + 8 * shapePulse;
                          labelPos = { x: sh.px, y: sh.py - ryCur - 16 };
                          shapeEl = (
                            <g>
                              {shapePulse > 0.05 && (
                                <ellipse
                                  cx={sh.px}
                                  cy={sh.py}
                                  rx={rxCur}
                                  ry={ryCur}
                                  fill="none"
                                  stroke={glowColor}
                                  strokeWidth={14 * shapePulse}
                                  opacity={0.35 * shapePulse}
                                />
                              )}
                              {(sh.fill || shapePulse > 0.25) && (
                                <ellipse
                                  cx={sh.px}
                                  cy={sh.py}
                                  rx={rxCur}
                                  ry={ryCur}
                                  fill={activeCol}
                                  fillOpacity={(sh.fill ? sh.fillOpacity : 0.08) * sh.drawFraction + 0.12 * shapePulse}
                                />
                              )}
                              <ellipse
                                cx={sh.px}
                                cy={sh.py}
                                rx={rxCur}
                                ry={ryCur}
                                fill="none"
                                stroke={activeCol}
                                strokeWidth={4.5 + 4 * shapePulse}
                                strokeDasharray={sh.drawFraction < 0.999 ? "1" : dashAttr}
                                pathLength={sh.drawFraction < 0.999 ? 1 : undefined}
                                strokeDashoffset={sh.drawFraction < 0.999 ? 1 - sh.drawFraction : undefined}
                              />
                            </g>
                          );
                        } else if (sh.kind === "arc") {
                          const rxCur = sh.rx + 10 * shapePulse;
                          const ryCur = sh.ry + 10 * shapePulse;
                          const sx = sh.px + rxCur * Math.cos(sh.startAngleRad);
                          const sy = sh.py + ryCur * Math.sin(sh.startAngleRad);
                          const ex = sh.px + rxCur * Math.cos(sh.endAngleRad);
                          const ey = sh.py + ryCur * Math.sin(sh.endAngleRad);
                          const deltaRad = sh.startAngleRad - sh.endAngleRad;
                          const largeArc = Math.abs(deltaRad) > Math.PI ? 1 : 0;
                          const sweep = deltaRad >= 0 ? 0 : 1;
                          const midAngle = (sh.startAngleRad + sh.endAngleRad) / 2;
                          labelPos = {
                            x: sh.px + (rxCur + 28) * Math.cos(midAngle),
                            y: sh.py + (ryCur + 28) * Math.sin(midAngle),
                          };
                          const arcPath = `M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${rxCur.toFixed(1)} ${ryCur.toFixed(1)} 0 ${largeArc} ${sweep} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
                          const sectorPath = `M ${sh.px.toFixed(1)} ${sh.py.toFixed(1)} L ${sx.toFixed(1)} ${sy.toFixed(1)} A ${rxCur.toFixed(1)} ${ryCur.toFixed(1)} 0 ${largeArc} ${sweep} ${ex.toFixed(1)} ${ey.toFixed(1)} Z`;
                          shapeEl = (
                            <g>
                              {shapePulse > 0.05 && (
                                <path
                                  d={arcPath}
                                  fill="none"
                                  stroke={glowColor}
                                  strokeWidth={14 * shapePulse}
                                  strokeLinecap="round"
                                  opacity={0.38 * shapePulse}
                                />
                              )}
                              {sh.fill && (
                                <path
                                  d={sectorPath}
                                  fill={activeCol}
                                  fillOpacity={sh.fillOpacity + 0.24 * shapePulse}
                                />
                              )}
                              <path
                                d={arcPath}
                                fill="none"
                                stroke={activeCol}
                                strokeWidth={4.5 + 4 * shapePulse}
                                strokeLinecap="round"
                                strokeDasharray={dashAttr}
                              />
                            </g>
                          );
                        } else if (sh.kind === "rect") {
                          const rotDeg = (sh.rotationRad * 180) / Math.PI;
                          labelPos = { x: sh.px, y: sh.py };
                          shapeEl = (
                            <rect
                              x={sh.px - sh.widthPx / 2}
                              y={sh.py - sh.heightPx / 2}
                              width={sh.widthPx}
                              height={sh.heightPx}
                              rx={10}
                              fill={sh.fill ? activeCol : "none"}
                              fillOpacity={sh.fill ? sh.fillOpacity + 0.14 * shapePulse : 0}
                              stroke={activeCol}
                              strokeWidth={4.5 + 3.5 * shapePulse}
                              strokeDasharray={dashAttr}
                              transform={`rotate(${rotDeg} ${sh.px} ${sh.py})`}
                            />
                          );
                        } else if (sh.kind === "polygon" && sh.pointsPx.length >= 2) {
                          const ptsAttr = sh.pointsPx.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
                          const cxPoly = sh.pointsPx.reduce((s, p) => s + p.x, 0) / sh.pointsPx.length;
                          const cyPoly = sh.pointsPx.reduce((s, p) => s + p.y, 0) / sh.pointsPx.length;
                          labelPos = { x: cxPoly, y: cyPoly };
                          shapeEl = (
                            <polygon
                              points={ptsAttr}
                              fill={sh.fill ? activeCol : "none"}
                              fillOpacity={sh.fill ? (sh.fillOpacity + 0.12 * liveVoicePulse) * sh.drawFraction : 0}
                              stroke={activeCol}
                              strokeWidth={4.5 + 3 * shapePulse}
                              strokeLinejoin="round"
                              strokeDasharray={sh.drawFraction < 0.999 ? "1" : dashAttr}
                              pathLength={sh.drawFraction < 0.999 ? 1 : undefined}
                              strokeDashoffset={sh.drawFraction < 0.999 ? 1 - sh.drawFraction : undefined}
                            />
                          );
                        } else if (sh.kind === "right_angle") {
                          const sz = Math.max(18, Math.min(48, Math.abs(sh.widthPx) || 26));
                          const rotDeg = (sh.rotationRad * 180) / Math.PI;
                          labelPos = { x: sh.px + sz * 0.75, y: sh.py - sz * 0.75 };
                          shapeEl = (
                            <g transform={`translate(${sh.px}, ${sh.py}) rotate(${rotDeg})`}>
                              {sh.fill && (
                                <rect
                                  x={0}
                                  y={-sz}
                                  width={sz}
                                  height={sz}
                                  fill={activeCol}
                                  fillOpacity={sh.fillOpacity ?? 0.2}
                                />
                              )}
                              <polyline
                                points={`0,${-sz} ${sz},${-sz} ${sz},0`}
                                fill="none"
                                stroke={activeCol}
                                strokeWidth={4.5 + 3.5 * shapePulse}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeDasharray={dashAttr}
                              />
                            </g>
                          );
                        } else if (sh.kind === "point") {
                          labelPos = { x: sh.px + 22, y: sh.py - 18 };
                          shapeEl = (
                            <g>
                              <circle cx={sh.px} cy={sh.py} r={16 + 8 * shapePulse} fill={activeCol} opacity={0.22 + 0.25 * shapePulse} />
                              {sh.openDot ? (
                                <circle
                                  cx={sh.px}
                                  cy={sh.py}
                                  r={9 + 2 * shapePulse}
                                  fill={palette.bg}
                                  stroke={activeCol}
                                  strokeWidth={4.5 + 2 * shapePulse}
                                />
                              ) : (
                                <>
                                  <circle cx={sh.px} cy={sh.py} r={8 + 2 * shapePulse} fill={activeCol} />
                                  <circle cx={sh.px} cy={sh.py} r={3} fill="#FFFFFF" />
                                </>
                              )}
                            </g>
                          );
                        }

                        return (
                          <g key={`sh-${idx}`} opacity={sh.alpha}>
                            {shapeEl}
                            {sh.label && labelPos && (() => {
                              const lblW = Math.max(48, Math.min(200, sh.label.length * 16 + 26));
                              const lx = Math.max(board.x + lblW / 2 + 8, Math.min(board.x + board.w - lblW / 2 - 8, labelPos.x));
                              const ly = Math.max(board.y + 24, Math.min(board.y + board.h - 24, labelPos.y));
                              const isLit = shapePulse > 0.22;
                              return (
                                <g transform={`translate(${lx}, ${ly}) scale(${1 + 0.18 * shapePulse}) translate(${-lx}, ${-ly})`}>
                                  <rect
                                    x={lx - lblW / 2}
                                    y={ly - 17}
                                    width={lblW}
                                    height={34}
                                    rx={10}
                                    fill={isLit ? glowColor : palette.cardBg}
                                    fillOpacity={isLit ? 0.96 : 0.9}
                                    stroke={isLit ? glowColor : col}
                                    strokeOpacity={isLit ? 1 : 0.35}
                                    strokeWidth={isLit ? 2.5 : 1.5}
                                  />
                                  <text
                                    x={lx}
                                    y={ly + 6}
                                    textAnchor="middle"
                                    fill={isLit ? "#FFFFFF" : col}
                                    fontSize="22"
                                    fontFamily="var(--font-sans), var(--font-mono)"
                                    fontWeight="700"
                                  >
                                    {sh.label}
                                  </text>
                                </g>
                              );
                            })()}
                          </g>
                        );
                      })}
                    </g>
                  </g>
                </svg>

                {/* Live Animated Parameter Sliders HUD (Desmos-style) */}
                {frame.parameters && frame.parameters.length > 0 && (
                  <div
                    dir="ltr"
                    style={{
                      position: "absolute",
                      left: `${board.x + 18}px`,
                      top: `${board.y + board.h - 14 - frame.parameters.slice(0, 3).length * 46}px`,
                      width: "268px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    {frame.parameters.slice(0, 3).map((pm, pIdx) => {
                      const pct = Math.max(0, Math.min(100, Math.round(pm.progress * 100)));
                      return (
                        <div
                          key={`${pm.name}-${pIdx}`}
                          style={{
                            backgroundColor: palette.cardBg,
                            border: `2px solid ${palette.cardBorder}`,
                            borderRadius: "14px",
                            padding: "6px 12px",
                            opacity: 0.94,
                          }}
                        >
                          <div className="flex items-center justify-between text-[19px] font-bold mb-1" style={{ fontFamily: "var(--font-mono)", color: palette.ink }}>
                            <span style={{ color: palette.accent }}>{pm.label || pm.name}</span>
                            <span>{pm.value.toFixed(2)}{pm.unit || ""}</span>
                          </div>
                          <div style={{ height: "6px", borderRadius: "9999px", backgroundColor: palette.bgSecondary, position: "relative" }}>
                            <div style={{ width: `${pct}%`, height: "100%", borderRadius: "9999px", backgroundColor: palette.accent }} />
                            <div
                              style={{
                                position: "absolute",
                                left: `calc(${pct}% - 7px)`,
                                top: "-4px",
                                width: "14px",
                                height: "14px",
                                borderRadius: "9999px",
                                backgroundColor: palette.accent,
                                border: "2px solid #FFFFFF",
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {slide.mainExpression && (
                  <div
                    style={{
                      position: "absolute",
                      left: "80px",
                      right: "80px",
                      top: `${stageCenterY + 215}px`,
                      height: "110px",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={slide.mainExpression}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      accentColor={palette.accent}
                      fontSizePx={54}
                      maxWidthPx={860}
                      color={palette.ink}
                    />
                  </div>
                )}

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 330}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.accentSoft}
                      textColor={palette.accent}
                      borderColor={palette.accent}
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "geometry_angles" && (() => {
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
            const lineDraw = easeOutCubic(Math.min(1, progress / 0.36));
            const arcSweep = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.22) / 0.45)));
            const hiIdx = ga.highlightIndex ?? 2;

            return (
              <>
                <svg
                  width="1080"
                  height="1920"
                  viewBox="0 0 1080 1920"
                  style={{ position: "absolute", inset: 0 }}
                >
                  <defs>
                    <clipPath id={`ga-clip-${slide.id}`}>
                      <rect x={board.x} y={board.y} width={board.w} height={board.h} rx={32} />
                    </clipPath>
                  </defs>

                  <rect
                    x={board.x}
                    y={board.y}
                    width={board.w}
                    height={board.h}
                    rx={32}
                    fill={palette.cardBg}
                    stroke={palette.cardBorder}
                    strokeWidth={2.5}
                  />

                  <g clipPath={`url(#ga-clip-${slide.id})`}>
                    {Array.from({ length: 18 }).map((_, gi) => {
                      const gx = board.x + 48 * (gi + 1);
                      return gx < board.x + board.w ? (
                        <line key={`vx-${gi}`} x1={gx} y1={board.y} x2={gx} y2={board.y + board.h} stroke={palette.gridLine} strokeWidth={1} />
                      ) : null;
                    })}
                    {Array.from({ length: 11 }).map((_, gi) => {
                      const gy = board.y + 48 * (gi + 1);
                      return gy < board.y + board.h ? (
                        <line key={`vy-${gi}`} x1={board.x} y1={gy} x2={board.x + board.w} y2={gy} stroke={palette.gridLine} strokeWidth={1} />
                      ) : null;
                    })}

                    {ga.mode === "parallel_transversal" && (() => {
                      const yTop = boardCy - 92;
                      const yBot = boardCy + 92;
                      const xL = board.x + 86;
                      const xR = board.x + board.w - 86;
                      const curXR = xL + (xR - xL) * lineDraw;
                      const tx1 = 540 + 165;
                      const ty1 = boardCy - 210;
                      const tx2 = 540 - 165;
                      const ty2 = boardCy + 210;
                      const tDraw = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.1) / 0.35)));
                      const ixTop = 540 + 165 * (92 / 210);
                      const ixBot = 540 - 165 * (92 / 210);
                      const slopeAng = Math.atan2(ty2 - ty1, tx2 - tx1);
                      const aRad = 68;
                      const topStart = { x: ixTop + aRad * Math.cos(slopeAng), y: yTop + aRad * Math.sin(slopeAng) };
                      const topEndAng = slopeAng + (Math.PI - slopeAng) * arcSweep;
                      const topEnd = { x: ixTop + aRad * Math.cos(topEndAng), y: yTop + aRad * Math.sin(topEndAng) };
                      const botStartAng = slopeAng - Math.PI;
                      const botEndAng = botStartAng + (Math.PI - slopeAng) * arcSweep;
                      const botStart = { x: ixBot + aRad * Math.cos(botStartAng), y: yBot + aRad * Math.sin(botStartAng) };
                      const botEnd = { x: ixBot + aRad * Math.cos(botEndAng), y: yBot + aRad * Math.sin(botEndAng) };

                      return (
                        <g>
                          <line x1={xL} y1={yTop} x2={curXR} y2={yTop} stroke={palette.ink} strokeWidth={6} strokeLinecap="round" />
                          <line x1={xL} y1={yBot} x2={curXR} y2={yBot} stroke={palette.ink} strokeWidth={6} strokeLinecap="round" />
                          {lineDraw > 0.45 && (
                            <>
                              <path d={`M ${board.x + 158} ${yTop - 11} L ${board.x + 170} ${yTop} L ${board.x + 158} ${yTop + 11}`} fill="none" stroke={palette.ink} strokeWidth={4} />
                              <path d={`M ${board.x + 158} ${yBot - 11} L ${board.x + 170} ${yBot} L ${board.x + 158} ${yBot + 11}`} fill="none" stroke={palette.ink} strokeWidth={4} />
                            </>
                          )}
                          <line
                            x1={tx1}
                            y1={ty1}
                            x2={tx1 + (tx2 - tx1) * tDraw}
                            y2={ty1 + (ty2 - ty1) * tDraw}
                            stroke={palette.secondaryAccent}
                            strokeWidth={6}
                            strokeLinecap="round"
                          />
                          {arcSweep > 0.05 && (
                            <>
                              <path
                                d={`M ${ixTop} ${yTop} L ${topStart.x} ${topStart.y} A ${aRad} ${aRad} 0 0 1 ${topEnd.x} ${topEnd.y} Z`}
                                fill={palette.accentSoft}
                                stroke={palette.accent}
                                strokeWidth={4}
                              />
                              <path
                                d={`M ${ixBot} ${yBot} L ${botStart.x} ${botStart.y} A ${aRad} ${aRad} 0 0 1 ${botEnd.x} ${botEnd.y} Z`}
                                fill="rgba(2, 132, 199, 0.16)"
                                stroke={palette.secondaryAccent}
                                strokeWidth={4}
                              />
                            </>
                          )}
                        </g>
                      );
                    })()}

                    {ga.mode === "circle_metrics" && (() => {
                      const cx = 540;
                      const cy = boardCy - 6;
                      const rad = 165;
                      const circ = 2 * Math.PI * rad;
                      return (
                        <g>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={rad}
                            fill={palette.accentSoft}
                            fillOpacity={(0.14 + 0.08 * liveVoicePulse) * arcSweep}
                          />
                          <circle
                            cx={cx}
                            cy={cy}
                            r={rad}
                            fill="none"
                            stroke={palette.accent}
                            strokeWidth={8}
                            strokeLinecap="round"
                            strokeDasharray={circ}
                            strokeDashoffset={circ * (1 - lineDraw)}
                            transform={`rotate(-90 ${cx} ${cy})`}
                          />
                          {lineDraw > 0.04 && lineDraw < 0.98 && (() => {
                            const cAng = -Math.PI / 2 + lineDraw * Math.PI * 2;
                            return (
                              <circle
                                cx={cx + Math.cos(cAng) * rad}
                                cy={cy + Math.sin(cAng) * rad}
                                r={9}
                                fill={palette.secondaryAccent}
                              />
                            );
                          })()}
                          <line x1={cx} y1={cy} x2={cx + rad * lineDraw} y2={cy} stroke={palette.ink} strokeWidth={5} strokeLinecap="round" />
                          <circle cx={cx} cy={cy} r={8} fill={palette.accent} />
                        </g>
                      );
                    })()}

                    {ga.mode !== "parallel_transversal" && ga.mode !== "circle_metrics" && (() => {
                      const P1 = { x: 245, y: boardCy + 145 };
                      const P2 = { x: 835, y: boardCy + 145 };
                      const P3 = { x: 475, y: boardCy - 175 };
                      const verts = [P1, P2, P3];
                      const edges: [{ x: number; y: number }, { x: number; y: number }][] = [[P1, P2], [P2, P3], [P3, P1]];
                      const anglesData = [
                        { val: ga.angleA || "65°", next: P2, prev: P3 },
                        { val: ga.angleB || "45°", next: P3, prev: P1 },
                        { val: ga.angleC || "?", next: P1, prev: P2 },
                      ];

                      return (
                        <g>
                          <polygon points={`${P1.x},${P1.y} ${P2.x},${P2.y} ${P3.x},${P3.y}`} fill={palette.accentSoft} fillOpacity={0.14} />
                          {edges.map(([sPt, ePt], eIdx) => {
                            const segP = Math.max(0, Math.min(1, lineDraw * 3 - eIdx));
                            if (segP <= 0) return null;
                            return (
                              <line
                                key={eIdx}
                                x1={sPt.x}
                                y1={sPt.y}
                                x2={sPt.x + (ePt.x - sPt.x) * segP}
                                y2={sPt.y + (ePt.y - sPt.y) * segP}
                                stroke={palette.ink}
                                strokeWidth={6.5}
                                strokeLinecap="round"
                              />
                            );
                          })}
                          {verts.map((v, idx) => {
                            if (arcSweep <= 0.04) return null;
                            const item = anglesData[idx];
                            const isHi = idx === hiIdx;
                            const a1 = Math.atan2(item.next.y - v.y, item.next.x - v.x);
                            const a2 = Math.atan2(item.prev.y - v.y, item.prev.x - v.x);
                            let diff = a2 - a1;
                            while (diff < -Math.PI) diff += Math.PI * 2;
                            while (diff > Math.PI) diff -= Math.PI * 2;
                            const sweepFlag = diff < 0 ? 0 : 1;
                            const sweepEnd = a1 + diff * arcSweep;
                            const arcR = isHi ? 66 : 52;
                            const col = isHi ? palette.accent : palette.secondaryAccent;
                            const sx = v.x + arcR * Math.cos(a1);
                            const sy = v.y + arcR * Math.sin(a1);
                            const ex = v.x + arcR * Math.cos(sweepEnd);
                            const ey = v.y + arcR * Math.sin(sweepEnd);
                            const largeArc = Math.abs(diff * arcSweep) > Math.PI ? 1 : 0;

                            return (
                              <g key={idx}>
                                <path
                                  d={`M ${v.x} ${v.y} L ${sx} ${sy} A ${arcR} ${arcR} 0 ${largeArc} ${sweepFlag} ${ex} ${ey} Z`}
                                  fill={col}
                                  fillOpacity={isHi ? 0.28 + 0.14 * liveVoicePulse : 0.16}
                                />
                                <path
                                  d={`M ${sx} ${sy} A ${arcR} ${arcR} 0 ${largeArc} ${sweepFlag} ${ex} ${ey}`}
                                  fill="none"
                                  stroke={col}
                                  strokeWidth={isHi ? 5 : 3.5}
                                />
                              </g>
                            );
                          })}
                        </g>
                      );
                    })()}
                  </g>
                </svg>

                {/* Angle/Label Badges */}
                {ga.mode === "parallel_transversal" && arcSweep > 0.05 && (
                  <>
                    <div
                      style={{ position: "absolute", left: `${540 + 165 * (92 / 210) - 135}px`, top: `${boardCy - 92 + 42}px`, transform: "translate(-50%, -50%)", opacity: arcSweep }}
                    >
                      <StagePill text={`${ga.labelA || "α"} = ${ga.angleA || "65°"}`} bgColor={palette.accent} textColor="#FFFFFF" fontSize={28} notationMode={notationMode} accentColor={palette.accent} />
                    </div>
                    <div
                      style={{ position: "absolute", left: `${540 - 165 * (92 / 210) + 135}px`, top: `${boardCy + 92 - 42}px`, transform: "translate(-50%, -50%)", opacity: arcSweep }}
                    >
                      <StagePill text={`${ga.labelB || "β"} = ${ga.angleB || "65°"}`} bgColor={palette.secondaryAccent} textColor="#FFFFFF" fontSize={28} notationMode={notationMode} accentColor={palette.secondaryAccent} />
                    </div>
                  </>
                )}

                {ga.mode === "circle_metrics" && (
                  <>
                    {ga.radiusLabel && (
                      <div style={{ position: "absolute", left: `${540 + 82}px`, top: `${boardCy - 42}px`, transform: "translate(-50%, -50%)", opacity: arcSweep }}>
                        <StagePill text={ga.radiusLabel} bgColor={palette.cardBg} textColor={palette.ink} borderColor={palette.cardBorder} fontSize={26} notationMode={notationMode} accentColor={palette.accent} />
                      </div>
                    )}
                    {ga.labelA && (
                      <div style={{ position: "absolute", left: "310px", top: `${boardCy - 116}px`, transform: "translate(-50%, -50%)", opacity: arcSweep }}>
                        <StagePill text={ga.labelA} bgColor={palette.accentSoft} textColor={palette.accent} borderColor={palette.accent} fontSize={26} notationMode={notationMode} accentColor={palette.accent} />
                      </div>
                    )}
                    {ga.labelB && (
                      <div style={{ position: "absolute", left: "770px", top: `${boardCy + 109}px`, transform: "translate(-50%, -50%)", opacity: arcSweep }}>
                        <StagePill text={ga.labelB} bgColor={palette.cardBg} textColor={palette.secondaryAccent} borderColor={palette.secondaryAccent} fontSize={26} notationMode={notationMode} accentColor={palette.secondaryAccent} />
                      </div>
                    )}
                  </>
                )}

                {ga.mode !== "parallel_transversal" && ga.mode !== "circle_metrics" && arcSweep > 0.04 && (() => {
                  const P1 = { x: 245, y: boardCy + 145 };
                  const P2 = { x: 835, y: boardCy + 145 };
                  const P3 = { x: 475, y: boardCy - 175 };
                  const verts = [P1, P2, P3];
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
                  return verts.map((v, idx) => {
                    const item = anglesData[idx];
                    const isHi = idx === hiIdx;
                    const a1 = Math.atan2(item.next.y - v.y, item.next.x - v.x);
                    const a2 = Math.atan2(item.prev.y - v.y, item.prev.x - v.x);
                    let diff = a2 - a1;
                    while (diff < -Math.PI) diff += Math.PI * 2;
                    while (diff > Math.PI) diff -= Math.PI * 2;
                    const midA = a1 + diff * 0.5;
                    const dist = isHi ? 106 : 92;
                    const col = isHi ? palette.accent : palette.secondaryAccent;
                    return (
                      <div
                        key={idx}
                        style={{
                          position: "absolute",
                          left: `${v.x + Math.cos(midA) * dist}px`,
                          top: `${v.y + Math.sin(midA) * dist}px`,
                          transform: "translate(-50%, -50%)",
                          opacity: arcSweep,
                        }}
                      >
                        <StagePill
                          text={item.val}
                          bgColor={isHi ? palette.accent : palette.cardBg}
                          textColor={isHi ? "#FFFFFF" : palette.ink}
                          borderColor={isHi ? undefined : col}
                          fontSize={isHi ? 28 : 25}
                          notationMode={notationMode}
                          accentColor={palette.accent}
                        />
                      </div>
                    );
                  });
                })()}

                {ga.ruleNote && (
                  <div style={{ position: "absolute", left: 0, right: 0, top: `${stageCenterY + 205}px` }} className="flex justify-center">
                    <StagePill text={ga.ruleNote} bgColor={palette.cardBg} textColor={palette.ink} borderColor={palette.cardBorder} fontSize={30} notationMode={notationMode} accentColor={palette.accent} />
                  </div>
                )}

                {slide.mainExpression && (
                  <div style={{ position: "absolute", left: "80px", right: "80px", top: `${stageCenterY + 280}px`, height: "95px" }} className="flex items-center justify-center">
                    <KatexMath expr={slide.mainExpression} notationMode={notationMode} accentPart={slide.accentPart} accentColor={palette.accent} fontSizePx={54} maxWidthPx={880} color={palette.ink} />
                  </div>
                )}

                {slide.badgeText && (
                  <div style={{ position: "absolute", left: 0, right: 0, top: `${stageCenterY + 382}px` }} className="flex justify-center">
                    <StagePill text={slide.badgeText} bgColor={palette.accentSoft} textColor={palette.accent} borderColor={palette.accent} fontSize={30} notationMode={notationMode} accentColor={palette.accent} />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "venn_sets" && (() => {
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
            const cAx = 540 - 122;
            const cBx = 540 + 122;
            const rad = 178;
            const popA = easeOutBack(Math.min(1, progress / 0.35));
            const popB = easeOutBack(Math.max(0, Math.min(1, (progress - 0.16) / 0.35)));
            const hiAlpha = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.42) / 0.32)));
            const hz = vs.highlightZone || "intersection";
            const pulseOp = (0.28 + 0.14 * liveVoicePulse) * hiAlpha;

            return (
              <>
                <svg width="1080" height="1920" viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
                  <defs>
                    <clipPath id={`venn-clipA-${slide.id}`}>
                      <circle cx={cAx} cy={cy} r={Math.max(1, rad * popA)} />
                    </clipPath>
                  </defs>
                  <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={32} fill={palette.cardBg} stroke={palette.cardBorder} strokeWidth={2.5} />
                  {vs.universalLabel && (
                    <text x={box.x + 28} y={box.y + 42} fill={palette.muted} fontSize="26" fontWeight="800" fontFamily="var(--font-mono)">
                      {vs.universalLabel}
                    </text>
                  )}
                  {hiAlpha > 0.04 && (
                    <g>
                      {hz === "intersection" && (
                        <g clipPath={`url(#venn-clipA-${slide.id})`}>
                          <circle cx={cBx} cy={cy} r={Math.max(1, rad * popB)} fill={palette.accent} fillOpacity={pulseOp * 1.25} />
                        </g>
                      )}
                      {(hz === "onlyA" || hz === "union" || hz === "all") && (
                        <circle cx={cAx} cy={cy} r={Math.max(1, rad * popA)} fill={palette.secondaryAccent} fillOpacity={pulseOp} />
                      )}
                      {(hz === "onlyB" || hz === "union" || hz === "all") && (
                        <circle cx={cBx} cy={cy} r={Math.max(1, rad * popB)} fill={palette.accent} fillOpacity={pulseOp} />
                      )}
                    </g>
                  )}
                  {popA > 0.05 && (
                    <circle cx={cAx} cy={cy} r={rad * popA} fill={palette.secondaryAccent} fillOpacity={0.12} stroke={palette.secondaryAccent} strokeWidth={6} />
                  )}
                  {popB > 0.05 && (
                    <circle cx={cBx} cy={cy} r={rad * popB} fill={palette.accent} fillOpacity={0.12} stroke={palette.accent} strokeWidth={6} />
                  )}
                </svg>

                <div style={{ position: "absolute", left: `${cAx - 36}px`, top: `${box.y + 52}px`, transform: "translate(-50%, -50%)", opacity: popA }}>
                  <StagePill text={vs.labelA} bgColor={palette.bgSecondary} textColor={palette.secondaryAccent} borderColor={palette.secondaryAccent} fontSize={28} notationMode={notationMode} accentColor={palette.secondaryAccent} />
                </div>
                <div style={{ position: "absolute", left: `${cBx + 36}px`, top: `${box.y + 52}px`, transform: "translate(-50%, -50%)", opacity: popB }}>
                  <StagePill text={vs.labelB} bgColor={palette.accentSoft} textColor={palette.accent} borderColor={palette.accent} fontSize={28} notationMode={notationMode} accentColor={palette.accent} />
                </div>

                <div style={{ position: "absolute", left: `${cAx - 82}px`, top: `${cy}px`, transform: "translate(-50%, -50%)", opacity: popA }}>
                  <KatexMath expr={vs.onlyA} notationMode={notationMode} accentColor={palette.secondaryAccent} fontSizePx={48} maxWidthPx={130} color={palette.ink} />
                </div>
                <div style={{ position: "absolute", left: `${cBx + 82}px`, top: `${cy}px`, transform: "translate(-50%, -50%)", opacity: popB }}>
                  <KatexMath expr={vs.onlyB} notationMode={notationMode} accentColor={palette.accent} fontSizePx={48} maxWidthPx={130} color={palette.ink} />
                </div>
                <div style={{ position: "absolute", left: "540px", top: `${cy}px`, transform: "translate(-50%, -50%)", opacity: hiAlpha }}>
                  <StagePill
                    text={vs.intersection}
                    bgColor={hz === "intersection" ? palette.accent : palette.cardBg}
                    textColor={hz === "intersection" ? "#FFFFFF" : palette.ink}
                    borderColor={hz === "intersection" ? undefined : palette.accent}
                    fontSize={40}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                  />
                </div>

                {vs.outside?.trim() && (
                  <div style={{ position: "absolute", left: `${box.x + box.w - 92}px`, top: `${box.y + box.h - 46}px`, transform: "translate(-50%, -50%)" }}>
                    <StagePill text={vs.outside} bgColor={palette.bgSecondary} textColor={palette.muted} borderColor={palette.cardBorder} fontSize={24} notationMode={notationMode} accentColor={palette.accent} />
                  </div>
                )}

                {slide.mainExpression && (
                  <div style={{ position: "absolute", left: "80px", right: "80px", top: `${stageCenterY + 210}px`, height: "95px" }} className="flex items-center justify-center">
                    <KatexMath expr={slide.mainExpression} notationMode={notationMode} accentPart={slide.accentPart} accentColor={palette.accent} fontSizePx={54} maxWidthPx={880} color={palette.ink} />
                  </div>
                )}
                {slide.badgeText && (
                  <div style={{ position: "absolute", left: 0, right: 0, top: `${stageCenterY + 318}px` }} className="flex justify-center">
                    <StagePill text={slide.badgeText} bgColor={palette.accentSoft} textColor={palette.accent} borderColor={palette.accent} fontSize={32} notationMode={notationMode} accentColor={palette.accent} />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "sequence_pattern" && (() => {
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
            const startX = 540 - totalW / 2;
            const tileY = stageCenterY - 190;
            const revealFinal = Boolean(sp.revealedLast?.trim()) && progress >= 0.72;

            return (
              <>
                <svg width="1080" height="1920" viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
                  {terms.map((_, i) => {
                    if (i >= n - 1) return null;
                    const arcP = easeOutCubic(Math.max(0, Math.min(1, (progress - (0.14 + i * 0.11)) / 0.24)));
                    if (arcP <= 0.05) return null;
                    const tcx = startX + i * (tileW + gap) + tileW / 2;
                    const x1 = tcx;
                    const x2 = tcx + tileW + gap;
                    const ay = tileY + tileH + 14;
                    const midX = (x1 + x2) / 2;
                    const ctrlY = ay + 94;
                    return (
                      <g key={i} opacity={arcP}>
                        <path
                          d={`M ${x1} ${ay} Q ${midX} ${ctrlY} ${x2} ${ay}`}
                          fill="none"
                          stroke={palette.accent}
                          strokeWidth={4.5}
                          strokeLinecap="round"
                        />
                        <polygon
                          points={`${x2},${ay} ${x2 - 12},${ay + 6} ${x2 - 4},${ay + 15}`}
                          fill={palette.accent}
                        />
                      </g>
                    );
                  })}
                </svg>

                {terms.map((rawTerm, i) => {
                  const tileP = easeOutBack(Math.max(0, Math.min(1, (progress - i * 0.1) / 0.25)));
                  const tx = startX + i * (tileW + gap);
                  const tcx = tx + tileW / 2;
                  const isLast = i === n - 1;
                  const isMystery = isLast && rawTerm.includes("?");
                  const displayTerm = isMystery && revealFinal ? sp.revealedLast! : rawTerm;
                  const isLit = isLast && (revealFinal || liveVoicePulse > 0.3);
                  const ruleStr = i < n - 1 ? rules[i] || rules[0] || "" : "";
                  const arcP = easeOutCubic(Math.max(0, Math.min(1, (progress - (0.14 + i * 0.11)) / 0.24)));

                  return (
                    <div key={i}>
                      <div
                        style={{
                          position: "absolute",
                          left: `${tx}px`,
                          top: `${tileY}px`,
                          width: `${tileW}px`,
                          height: `${tileH}px`,
                          borderRadius: "24px",
                          backgroundColor: isLit ? palette.accent : palette.cardBg,
                          border: `${isLit ? 4 : 2.5}px solid ${isLit ? palette.accent : palette.cardBorder}`,
                          transform: `scale(${0.8 + 0.2 * tileP})`,
                          opacity: tileP,
                        }}
                        className="flex items-center justify-center px-2"
                      >
                        <KatexMath
                          expr={displayTerm}
                          notationMode={notationMode}
                          accentColor={isLit ? "#FFFFFF" : palette.accent}
                          fontSizePx={tileW < 140 ? 44 : 52}
                          maxWidthPx={tileW - 24}
                          color={isLit ? "#FFFFFF" : palette.ink}
                        />
                      </div>

                      {ruleStr && arcP > 0.05 && (
                        <div
                          style={{
                            position: "absolute",
                            left: `${tcx + (tileW + gap) / 2}px`,
                            top: `${tileY + tileH + 76}px`,
                            transform: "translate(-50%, -50%)",
                            opacity: arcP,
                          }}
                        >
                          <StagePill
                            text={ruleStr}
                            bgColor={palette.accentSoft}
                            textColor={palette.accent}
                            borderColor={palette.accent}
                            fontSize={24}
                            notationMode={notationMode}
                            accentColor={palette.accent}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}

                {sp.ruleSummary && (
                  <div style={{ position: "absolute", left: 0, right: 0, top: `${stageCenterY + 95}px` }} className="flex justify-center">
                    <StagePill text={sp.ruleSummary} bgColor={palette.cardBg} textColor={palette.ink} borderColor={palette.cardBorder} fontSize={32} notationMode={notationMode} accentColor={palette.accent} />
                  </div>
                )}

                {slide.mainExpression && (
                  <div style={{ position: "absolute", left: "80px", right: "80px", top: `${stageCenterY + 190}px`, height: "95px" }} className="flex items-center justify-center">
                    <KatexMath expr={slide.mainExpression} notationMode={notationMode} accentPart={slide.accentPart} accentColor={palette.accent} fontSizePx={52} maxWidthPx={880} color={palette.ink} />
                  </div>
                )}

                {slide.badgeText && (
                  <div style={{ position: "absolute", left: 0, right: 0, top: `${stageCenterY + 308}px` }} className="flex justify-center">
                    <StagePill text={slide.badgeText} bgColor={palette.accentSoft} textColor={palette.accent} borderColor={palette.accent} fontSize={32} notationMode={notationMode} accentColor={palette.accent} />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "term_breakdown" && (() => {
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

            return (
              <>
                {/* Stacked backing sheet for editorial feel */}
                {slide.theme === "paper" && (
                  <div
                    style={{
                      position: "absolute",
                      left: "100px",
                      top: `${stageCenterY - 325}px`,
                      width: "880px",
                      height: "215px",
                      borderRadius: "32px",
                      backgroundColor: "#E5DEC9",
                      border: `2px solid ${palette.cardBorder}`,
                      transform: "rotate(-1.3deg)",
                      opacity: boardPop * 0.9,
                    }}
                  />
                )}

                {/* Dark Charcoal Expression Plaque */}
                <div
                  dir="ltr"
                  style={{
                    position: "absolute",
                    left: "92px",
                    top: `${stageCenterY - 335}px`,
                    width: "896px",
                    height: "215px",
                    borderRadius: "32px",
                    backgroundColor: boardBg,
                    border: `3px solid ${boardBorder}`,
                    boxShadow: "0 18px 40px rgba(15, 23, 42, 0.22)",
                    transform: `scale(${0.92 + 0.08 * boardPop})`,
                    opacity: boardPop,
                  }}
                  className="relative flex items-center justify-center"
                >
                  {/* Left Term + Animated Underline */}
                  <div
                    style={{
                      position: "absolute",
                      left: "56px",
                      width: "310px",
                      top: "30px",
                      height: "145px",
                    }}
                    className="flex flex-col items-center justify-center gap-3"
                  >
                    <KatexMath
                      expr={tb.leftTerm}
                      notationMode={notationMode}
                      accentColor="#FFFFFF"
                      fontSizePx={68}
                      maxWidthPx={290}
                      color="#FFFFFF"
                    />
                    <div
                      style={{
                        width: `${Math.round(190 * underlineP)}px`,
                        height: "6px",
                        borderRadius: "9999px",
                        backgroundColor: "#FFFFFF",
                        opacity: 0.9,
                      }}
                    />
                  </div>

                  {/* Operator Ring Badge */}
                  <div
                    style={{
                      width: "78px",
                      height: "78px",
                      borderRadius: "9999px",
                      backgroundColor: palette.accent,
                      border: "4px solid rgba(255,255,255,0.28)",
                      color: "#FFFFFF",
                      fontSize: "48px",
                      fontFamily: "var(--font-mono)",
                      transform: `scale(${0.7 + 0.3 * underlineP})`,
                      boxShadow: `0 0 24px ${palette.accent}`,
                    }}
                    className="flex items-center justify-center font-extrabold shrink-0"
                  >
                    {tb.operator || "−"}
                  </div>

                  {/* Right Term + Animated Amber Underline */}
                  <div
                    style={{
                      position: "absolute",
                      right: "56px",
                      width: "310px",
                      top: "30px",
                      height: "145px",
                    }}
                    className="flex flex-col items-center justify-center gap-3"
                  >
                    <KatexMath
                      expr={tb.rightTerm}
                      notationMode={notationMode}
                      accentColor="#F59E0B"
                      fontSizePx={68}
                      maxWidthPx={290}
                      color="#F59E0B"
                    />
                    <div
                      style={{
                        width: `${Math.round(180 * underlineP)}px`,
                        height: "6px",
                        borderRadius: "9999px",
                        backgroundColor: "#F59E0B",
                        opacity: 0.95,
                      }}
                    />
                  </div>
                </div>

                {/* Curved Branching Arrows SVG + Animated Energy Beads */}
                <svg width="1080" height="1920" viewBox="0 0 1080 1920" className="absolute inset-0">
                  {branchP > 0.04 && (() => {
                    const beadT1 = (slideElapsedSec * 0.95) % 1;
                    const beadT2 = (slideElapsedSec * 0.95 + 0.5) % 1;
                    const l1 = computeQuadBezierPoint(304, stageCenterY - 114, 255, stageCenterY - 72, 298, stageCenterY - 38, beadT1);
                    const r1 = computeQuadBezierPoint(776, stageCenterY - 114, 825, stageCenterY - 72, 782, stageCenterY - 38, beadT1);
                    const l2 = computeQuadBezierPoint(304, stageCenterY - 114, 255, stageCenterY - 72, 298, stageCenterY - 38, beadT2);
                    const r2 = computeQuadBezierPoint(776, stageCenterY - 114, 825, stageCenterY - 72, 782, stageCenterY - 38, beadT2);
                    const glowAmp = isBranchGlowMotion(motionStyle) ? 1 : 0.72;
                    return (
                    <>
                      <g opacity={branchP}>
                        <path
                          d={`M 304 ${stageCenterY - 114} Q 255 ${stageCenterY - 72} 298 ${stageCenterY - 38}`}
                          fill="none"
                          stroke={palette.ink}
                          strokeWidth={5.5}
                          strokeLinecap="round"
                        />
                        <polygon
                          points={`298,${stageCenterY - 34} 282,${stageCenterY - 48} 298,${stageCenterY - 54}`}
                          fill={palette.ink}
                        />
                        <circle cx={l1.x} cy={l1.y} r={6.5 * glowAmp} fill={palette.secondaryAccent} opacity={0.9 * branchP} />
                        <circle cx={l2.x} cy={l2.y} r={4.5 * glowAmp} fill={palette.ink} opacity={0.55 * branchP} />
                      </g>
                      <g opacity={branchP}>
                        <path
                          d={`M 776 ${stageCenterY - 114} Q 825 ${stageCenterY - 72} 782 ${stageCenterY - 38}`}
                          fill="none"
                          stroke={palette.accent}
                          strokeWidth={5.5}
                          strokeLinecap="round"
                        />
                        <polygon
                          points={`782,${stageCenterY - 34} 782,${stageCenterY - 54} 798,${stageCenterY - 48}`}
                          fill={palette.accent}
                        />
                        <circle cx={r1.x} cy={r1.y} r={7 * glowAmp} fill={palette.accent} opacity={0.95 * branchP} />
                        <circle cx={r2.x} cy={r2.y} r={4.5 * glowAmp} fill={palette.secondaryAccent} opacity={0.65 * branchP} />
                      </g>
                    </>
                    );
                  })()}
                </svg>

                {/* Two Root / Breakdown Cards */}
                <div
                  style={{
                    position: "absolute",
                    left: "96px",
                    top: `${stageCenterY - 32}px`,
                    width: "418px",
                    height: "198px",
                    borderRadius: "28px",
                    backgroundColor: palette.cardBg,
                    border: `3px solid ${palette.ink}`,
                    boxShadow: "0 12px 26px rgba(15, 23, 42, 0.08)",
                    opacity: branchP,
                    transform: `translateY(${(1 - branchP) * 20}px)`,
                  }}
                  className="flex flex-col items-center justify-center gap-2 px-4"
                >
                  <span
                    dir="rtl"
                    style={{
                      fontSize: "20px",
                      backgroundColor: palette.bgSecondary,
                      color: palette.ink,
                      fontFamily: "var(--font-sans)",
                    }}
                    className="px-3 py-0.5 rounded-full font-bold"
                  >
                    جذر الحد الأول
                  </span>
                  <KatexMath
                    expr={tb.leftRootLabel}
                    notationMode={notationMode}
                    accentColor={palette.ink}
                    fontSizePx={46}
                    maxWidthPx={368}
                    color={palette.ink}
                  />
                  {tb.leftSubNote && (
                    <span
                      dir="auto"
                      style={{ fontSize: "22px", color: palette.muted, fontFamily: "var(--font-sans)" }}
                      className="font-semibold text-center truncate max-w-full"
                    >
                      {localizeMathString(tb.leftSubNote, notationMode)}
                    </span>
                  )}
                </div>

                <div
                  style={{
                    position: "absolute",
                    right: "96px",
                    top: `${stageCenterY - 32}px`,
                    width: "418px",
                    height: "198px",
                    borderRadius: "28px",
                    backgroundColor: palette.cardBg,
                    border: `3px solid ${palette.accent}`,
                    boxShadow: "0 12px 26px rgba(198, 61, 39, 0.12)",
                    opacity: branchP,
                    transform: `translateY(${(1 - branchP) * 20}px)`,
                  }}
                  className="flex flex-col items-center justify-center gap-2 px-4"
                >
                  <span
                    dir="rtl"
                    style={{
                      fontSize: "20px",
                      backgroundColor: palette.accentSoft,
                      color: palette.accent,
                      fontFamily: "var(--font-sans)",
                    }}
                    className="px-3 py-0.5 rounded-full font-bold"
                  >
                    جذر الحد الثاني
                  </span>
                  <KatexMath
                    expr={tb.rightRootLabel}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                    fontSizePx={46}
                    maxWidthPx={368}
                    color={palette.accent}
                  />
                  {tb.rightSubNote && (
                    <span
                      dir="auto"
                      style={{ fontSize: "22px", color: palette.muted, fontFamily: "var(--font-sans)" }}
                      className="font-semibold text-center truncate max-w-full"
                    >
                      {localizeMathString(tb.rightSubNote, notationMode)}
                    </span>
                  )}
                </div>

                {/* Factored Expression Card */}
                {tb.factoredExpr && (
                  <div
                    style={{
                      position: "absolute",
                      left: "92px",
                      top: `${stageCenterY + 198}px`,
                      width: "896px",
                      height: "162px",
                      borderRadius: "30px",
                      backgroundColor: palette.accentSoft,
                      border: `3.5px solid ${palette.accent}`,
                      opacity: factorP,
                      transform: `scale(${0.9 + 0.1 * factorP})`,
                      overflow: "hidden",
                    }}
                    className="flex items-center justify-center px-6"
                  >
                    <div
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        height: "8px",
                        backgroundColor: palette.accent,
                      }}
                    />
                    <KatexMath
                      expr={tb.factoredExpr}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      accentColor={palette.accent}
                      fontSizePx={60}
                      maxWidthPx={820}
                      color={palette.ink}
                    />
                  </div>
                )}

                {/* Final Value Pill or Mnemonic Footer */}
                {(tb.finalValue?.trim() || tb.mnemonicNote?.trim()) && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 392}px`,
                      opacity: finalP,
                      transform: `scale(${0.92 + 0.08 * finalP})`,
                    }}
                    className="flex justify-center"
                  >
                    {tb.finalValue?.trim() ? (
                      <StagePill
                        text={tb.finalValue}
                        bgColor={palette.accent}
                        textColor="#FFFFFF"
                        fontSize={36}
                        notationMode={notationMode}
                        accentColor="#FFFFFF"
                      />
                    ) : (
                      <StagePill
                        text={tb.mnemonicNote || ""}
                        bgColor={palette.cardBg}
                        textColor={palette.ink}
                        borderColor={palette.cardBorder}
                        fontSize={28}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                      />
                    )}
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "quadratic_cross" && (() => {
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

            return (
              <>
                {/* Stacked Tilted Backing Papers */}
                <div
                  style={{
                    position: "absolute",
                    left: "88px",
                    top: `${stageCenterY - 355}px`,
                    width: "904px",
                    height: "735px",
                    borderRadius: "34px",
                    backgroundColor: slide.theme === "paper" ? "#E2DAC4" : palette.bgSecondary,
                    border: `2px solid ${palette.cardBorder}`,
                    transform: "rotate(-1.6deg)",
                    opacity: sheetPop * 0.85,
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: "88px",
                    top: `${stageCenterY - 355}px`,
                    width: "904px",
                    height: "735px",
                    borderRadius: "34px",
                    backgroundColor: slide.theme === "paper" ? "#EDE6D4" : palette.bgSecondary,
                    border: `2px solid ${palette.cardBorder}`,
                    transform: "rotate(1.0deg)",
                    opacity: sheetPop * 0.92,
                  }}
                />

                {/* Main Editorial Sheet */}
                <div
                  style={{
                    position: "absolute",
                    left: "88px",
                    top: `${stageCenterY - 355}px`,
                    width: "904px",
                    height: "735px",
                    borderRadius: "34px",
                    backgroundColor: palette.cardBg,
                    border: `2.5px solid ${palette.cardBorder}`,
                    boxShadow: "0 18px 44px rgba(15, 23, 42, 0.14)",
                    transform: `scale(${0.94 + 0.06 * sheetPop})`,
                    opacity: sheetPop,
                    overflow: "hidden",
                  }}
                >
                  {/* Top Header Strip inside Sheet */}
                  <div
                    dir="rtl"
                    style={{
                      height: "52px",
                      borderBottom: `1.5px solid ${palette.cardBorder}`,
                      backgroundColor: palette.bgSecondary,
                      padding: "0 28px",
                    }}
                    className="flex items-center justify-between"
                  >
                    <span
                      style={{ fontSize: "20px", color: palette.muted, fontFamily: "var(--font-sans)" }}
                      className="font-bold"
                    >
                      {qMode === "slide_divide" ? "تحليل العبارة التربيعية · بدون مقص" : "تحليل العبارة التربيعية · طريقة المقص"}
                    </span>
                    <span
                      style={{
                        fontSize: "19px",
                        backgroundColor: palette.accent,
                        color: "#FFFFFF",
                        fontFamily: "var(--font-sans)",
                      }}
                      className="px-3 py-0.5 rounded-full font-extrabold"
                    >
                      {qMode === "slide_divide" ? "الطريقة الذكية" : "ضرب تبادلي ×"}
                    </span>
                  </div>

                  {/* Top Quadratic Expression Box */}
                  <div
                    style={{
                      margin: "20px 36px 0",
                      height: "112px",
                      borderRadius: "22px",
                      backgroundColor: slide.theme === "paper" ? "#1E1C1A" : palette.bgSecondary,
                      border: `2px solid ${palette.cardBorder}`,
                    }}
                    className="flex items-center justify-center px-6"
                  >
                    <KatexMath
                      expr={qc.expression}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      accentColor={slide.theme === "paper" ? "#F59E0B" : palette.accent}
                      fontSizePx={60}
                      maxWidthPx={780}
                      color={slide.theme === "paper" ? "#FFFFFF" : palette.ink}
                    />
                  </div>

                  {/* Inner Diagram Box */}
                  {qMode === "scissors" ? (
                    <div className="relative mx-[36px] mt-[18px] h-[340px] rounded-[24px] border-2 border-dashed" style={{ borderColor: palette.cardBorder }}>
                      {/* Column Labels */}
                      <span
                        dir="rtl"
                        style={{ position: "absolute", left: "92px", top: "14px", width: "170px", textAlign: "center", fontSize: "20px", color: palette.muted, fontFamily: "var(--font-sans)" }}
                        className="font-bold"
                      >
                        عوامل الحد الأول
                      </span>
                      <span
                        dir="rtl"
                        style={{ position: "absolute", right: "92px", top: "14px", width: "170px", textAlign: "center", fontSize: "20px", color: palette.muted, fontFamily: "var(--font-sans)" }}
                        className="font-bold"
                      >
                        عوامل الحد الثابت
                      </span>

                      {/* Diagonal X Lines SVG */}
                      <svg width="828" height="340" viewBox="0 0 828 340" className="absolute inset-0">
                        {step2P > 0.04 && (
                          <>
                            <line
                              x1={276}
                              y1={100}
                              x2={276 + 276 * step2P}
                              y2={100 + 132 * step2P}
                              stroke={palette.accent}
                              strokeWidth={6}
                              strokeLinecap="round"
                            />
                            <line
                              x1={276}
                              y1={232}
                              x2={276 + 276 * step2P}
                              y2={232 - 132 * step2P}
                              stroke={palette.secondaryAccent}
                              strokeWidth={6}
                              strokeLinecap="round"
                            />
                            <circle cx={414} cy={166} r={10 * step2P} fill={palette.ink} />
                          </>
                        )}
                      </svg>

                      {/* 4 Factor Tiles with Staggered 3D Flip */}
                      {[
                        { val: qc.topLeft, left: 82, top: 54, border: palette.ink, p: step1P },
                        { val: qc.bottomLeft, left: 82, top: 186, border: palette.ink, p: step1P },
                        { val: qc.topRight, left: 562, top: 54, border: palette.accent, p: step1P },
                        { val: qc.bottomRight, left: 562, top: 186, border: palette.secondaryAccent, p: step1P },
                      ].map((tile, tIdx) => {
                        const tileFlip = computeCardFlip3D(progress, 0.12 + tIdx * 0.06, 0.22);
                        return (
                          <div
                            key={tIdx}
                            style={{
                              position: "absolute",
                              left: `${tile.left}px`,
                              top: `${tile.top}px`,
                              width: "184px",
                              height: "92px",
                              borderRadius: "20px",
                              backgroundColor: palette.bgSecondary,
                              border: `3px solid ${tile.border}`,
                              opacity: tile.p,
                              transform: `perspective(700px) scaleX(${tileFlip.scaleX}) skewY(${tileFlip.skewYDeg}deg) scale(${0.86 + 0.14 * tile.p})`,
                            }}
                            className="flex items-center justify-center px-3"
                          >
                            <KatexMath
                              expr={tileFlip.showingBack ? tile.val : "?"}
                              notationMode={notationMode}
                              accentColor={palette.accent}
                              fontSizePx={42}
                              maxWidthPx={156}
                              color={tileFlip.showingBack ? palette.ink : palette.muted}
                            />
                          </div>
                        );
                      })}

                      {/* Middle Term Check Pill */}
                      {qc.middleCheck && (
                        <div
                          style={{
                            position: "absolute",
                            left: 0,
                            right: 0,
                            bottom: "10px",
                            opacity: checkP,
                            transform: `scale(${0.9 + 0.1 * checkP})`,
                          }}
                          className="flex justify-center"
                        >
                          <StagePill
                            text={qc.middleCheck}
                            bgColor={palette.accentSoft}
                            textColor={palette.accent}
                            borderColor={palette.accent}
                            fontSize={26}
                            notationMode={notationMode}
                            accentColor={palette.accent}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="relative mx-[36px] mt-[18px] h-[340px] flex flex-col justify-between">
                      {/* 4 Mnemonic Chips Row */}
                      <div dir="rtl" className="grid grid-cols-4 gap-2.5">
                        {mnemonics.map((word, mIdx) => {
                          const active = progress >= 0.14 + mIdx * 0.15;
                          return (
                            <div
                              key={mIdx}
                              style={{
                                height: "44px",
                                borderRadius: "14px",
                                backgroundColor: active ? palette.accent : palette.bgSecondary,
                                border: `2px solid ${active ? palette.accent : palette.cardBorder}`,
                                color: active ? "#FFFFFF" : palette.muted,
                                fontFamily: "var(--font-display)",
                                fontSize: "22px",
                              }}
                              className="flex items-center justify-center font-extrabold transition-colors"
                            >
                              {mIdx + 1}. {word}
                            </div>
                          );
                        })}
                      </div>

                      {/* 4 Progressive Slide-and-Divide Steps */}
                      <div className="flex flex-col gap-2">
                        {[qc.topLeft, qc.bottomLeft, qc.topRight, qc.bottomRight].map((rowExpr, rIdx) => {
                          const rowP = easeOutCubic(Math.max(0, Math.min(1, (progress - (0.14 + rIdx * 0.14)) / 0.18)));
                          const isCurrent = progress >= 0.14 + rIdx * 0.14 && progress < 0.14 + (rIdx + 1) * 0.14;
                          return (
                            <div
                              key={rIdx}
                              style={{
                                height: "62px",
                                borderRadius: "16px",
                                backgroundColor: isCurrent ? palette.accentSoft : palette.bgSecondary,
                                border: `2px solid ${isCurrent ? palette.accent : palette.cardBorder}`,
                                opacity: rowP,
                                transform: `translateY(${(1 - rowP) * 10}px)`,
                                padding: "0 20px",
                              }}
                              className="flex items-center justify-between"
                            >
                              <span
                                dir="rtl"
                                style={{ fontSize: "21px", color: palette.accent, fontFamily: "var(--font-sans)" }}
                                className="font-bold shrink-0"
                              >
                                {mnemonics[rIdx] || `خطوة ${rIdx + 1}`}
                              </span>
                              <KatexMath
                                expr={rowExpr}
                                notationMode={notationMode}
                                accentColor={palette.accent}
                                fontSizePx={36}
                                maxWidthPx={560}
                                color={palette.ink}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Bottom Factored Result Capsule */}
                  <div
                    style={{
                      margin: "18px 36px 0",
                      height: "132px",
                      borderRadius: "24px",
                      backgroundColor: palette.accentSoft,
                      border: `3.5px solid ${palette.accent}`,
                      opacity: resP,
                      transform: `scale(${0.92 + 0.08 * resP})`,
                    }}
                    className="flex items-center justify-center px-6"
                  >
                    <KatexMath
                      expr={qc.factoredExpr}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      accentColor={palette.accent}
                      fontSizePx={56}
                      maxWidthPx={780}
                      color={palette.ink}
                    />
                  </div>
                </div>
              </>
            );
          })()}

          {slide.layout === "visual_3d_solid" && (() => {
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
            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: `${board.x}px`,
                    top: `${board.y}px`,
                    width: `${board.w}px`,
                    height: `${board.h}px`,
                    backgroundColor: palette.cardBg,
                    border: `2.5px solid ${palette.cardBorder}`,
                    borderRadius: "30px",
                    boxShadow: "0 18px 46px rgba(15, 23, 42, 0.14)",
                  }}
                />
                <svg width="1080" height="1920" className="absolute inset-0">
                  {solidFrame.sphereOutline && (
                    <circle
                      cx={solidFrame.sphereOutline.cx}
                      cy={solidFrame.sphereOutline.cy}
                      r={solidFrame.sphereOutline.r}
                      fill={palette.accent}
                      fillOpacity={0.12}
                      stroke={palette.ink}
                      strokeWidth={4}
                    />
                  )}
                  {solidFrame.faces.map((f, fIdx) => (
                    <polygon
                      key={`f3d-${fIdx}`}
                      points={f.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
                      fill={resolveCol(f.color)}
                      fillOpacity={f.fillOpacity}
                      stroke={f.strokeOpacity > 0 ? palette.ink : "none"}
                      strokeOpacity={f.strokeOpacity}
                      strokeWidth={3.5}
                      strokeLinejoin="round"
                    />
                  ))}
                  {solidFrame.ellipses.map((el, eIdx) => {
                    const col = resolveCol(el.color);
                    return (
                      <g key={`e3d-${eIdx}`}>
                        <ellipse
                          cx={el.cx}
                          cy={el.cy}
                          rx={Math.max(1, el.rx)}
                          ry={Math.max(1, el.ry)}
                          fill={col}
                          fillOpacity={el.fillOpacity ?? 0.15}
                          stroke={col}
                          strokeWidth={3.5}
                          strokeDasharray={el.dashedBack ? "9 7" : undefined}
                        />
                      </g>
                    );
                  })}
                  {solidFrame.lines.map((ln, lIdx) => (
                    <line
                      key={`l3d-${lIdx}`}
                      x1={ln.x1}
                      y1={ln.y1}
                      x2={ln.x2}
                      y2={ln.y2}
                      stroke={resolveCol(ln.color)}
                      strokeWidth={ln.width || 4}
                      strokeLinecap="round"
                      strokeDasharray={ln.dashed ? "9 7" : undefined}
                    />
                  ))}
                  {solidFrame.labels.map((lb, bIdx) => (
                    <g key={`lb3d-${bIdx}`}>
                      <rect
                        x={lb.x - 42}
                        y={lb.y - 18}
                        width={84}
                        height={34}
                        rx={10}
                        fill={palette.cardBg}
                        fillOpacity={0.94}
                        stroke={resolveCol(lb.color)}
                        strokeWidth={2}
                      />
                      <text
                        x={lb.x}
                        y={lb.y + 6}
                        textAnchor="middle"
                        fill={resolveCol(lb.color)}
                        fontSize="21"
                        fontFamily="var(--font-mono)"
                        fontWeight="800"
                      >
                        {lb.text}
                      </text>
                    </g>
                  ))}
                </svg>

                {solidFrame.formulaTop && (
                  <div
                    style={{
                      position: "absolute",
                      left: "80px",
                      right: "80px",
                      top: `${stageCenterY + 205}px`,
                      height: "110px",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={solidFrame.formulaTop}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      accentColor={palette.accent}
                      fontSizePx={56}
                      maxWidthPx={860}
                      color={palette.ink}
                    />
                  </div>
                )}

                {(solidFrame.formulaBottom || solidFrame.note) && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 325}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={solidFrame.formulaBottom || solidFrame.note}
                      bgColor={palette.accentSoft}
                      textColor={palette.accent}
                      borderColor={palette.accent}
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "visual_proof" && (() => {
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
            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: `${board.x}px`,
                    top: `${board.y}px`,
                    width: `${board.w}px`,
                    height: `${board.h}px`,
                    backgroundColor: palette.cardBg,
                    border: `2.5px solid ${palette.cardBorder}`,
                    borderRadius: "30px",
                    boxShadow: "0 18px 46px rgba(15, 23, 42, 0.14)",
                  }}
                />
                <div
                  dir="rtl"
                  style={{
                    position: "absolute",
                    left: `${board.x + 24}px`,
                    top: `${board.y + 18}px`,
                    padding: "8px 22px",
                    borderRadius: "9999px",
                    backgroundColor: palette.accentSoft,
                    color: palette.accent,
                    fontFamily: "var(--font-sans)",
                    fontSize: "24px",
                  }}
                  className="font-bold"
                >
                  {proofFrame.stageLabel}
                </div>
                <svg width="1080" height="1920" className="absolute inset-0">
                  {proofFrame.blocks.map((blk, bIdx) => {
                    const col = resolveCol(blk.color);
                    const cxB = blk.x + blk.w / 2;
                    const cyB = blk.y + blk.h / 2;
                    return (
                      <g key={`vp-b-${bIdx}`} transform={blk.rotationDeg ? `rotate(${blk.rotationDeg} ${cxB} ${cyB})` : undefined}>
                        <rect
                          x={blk.x}
                          y={blk.y}
                          width={blk.w}
                          height={blk.h}
                          rx={10}
                          fill={col}
                          fillOpacity={blk.fillOpacity}
                          stroke={col}
                          strokeWidth={3.5}
                        />
                        {blk.label && (
                          <text
                            x={cxB}
                            y={cyB + 8}
                            textAnchor="middle"
                            fill={palette.ink}
                            fontSize="26"
                            fontFamily="var(--font-mono)"
                            fontWeight="800"
                          >
                            {blk.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  {proofFrame.wedges.map((wg, wIdx) => {
                    const col = resolveCol(wg.color);
                    const x1 = wg.cx + wg.r * Math.cos(wg.startAngleRad);
                    const y1 = wg.cy + wg.r * Math.sin(wg.startAngleRad);
                    const x2 = wg.cx + wg.r * Math.cos(wg.endAngleRad);
                    const y2 = wg.cy + wg.r * Math.sin(wg.endAngleRad);
                    const d = `M ${wg.cx.toFixed(1)} ${wg.cy.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${wg.r.toFixed(1)} ${wg.r.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
                    return (
                      <path
                        key={`vp-w-${wIdx}`}
                        d={d}
                        fill={col}
                        fillOpacity={wg.fillOpacity}
                        stroke={palette.ink}
                        strokeWidth={2.5}
                      />
                    );
                  })}
                  {proofFrame.trianglePoints && proofFrame.trianglePoints.length >= 3 && (
                    <polygon
                      points={proofFrame.trianglePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
                      fill={palette.accent}
                      fillOpacity={0.12}
                      stroke={palette.ink}
                      strokeWidth={4.5}
                      strokeLinejoin="round"
                    />
                  )}
                  {proofFrame.parallelLine && proofFrame.parallelLine.opacity > 0.02 && (
                    <g opacity={proofFrame.parallelLine.opacity}>
                      <line
                        x1={proofFrame.parallelLine.x1}
                        y1={proofFrame.parallelLine.y1}
                        x2={proofFrame.parallelLine.x2}
                        y2={proofFrame.parallelLine.y2}
                        stroke={palette.secondaryAccent}
                        strokeWidth={4}
                        strokeDasharray="12 8"
                      />
                    </g>
                  )}
                  {proofFrame.angleArcs &&
                    proofFrame.angleArcs.map((arc, aIdx) => {
                      const col = arc.customColor || resolveCol(arc.color);
                      const x1 = arc.cx + arc.r * Math.cos(arc.startAngleRad);
                      const y1 = arc.cy + arc.r * Math.sin(arc.startAngleRad);
                      const x2 = arc.cx + arc.r * Math.cos(arc.endAngleRad);
                      const y2 = arc.cy + arc.r * Math.sin(arc.endAngleRad);
                      const largeArc = Math.abs(arc.endAngleRad - arc.startAngleRad) > Math.PI ? 1 : 0;
                      const d = `M ${arc.cx.toFixed(1)} ${arc.cy.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${arc.r.toFixed(1)} ${arc.r.toFixed(1)} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
                      return (
                        <g key={`vp-arc-${aIdx}`}>
                          <path
                            d={d}
                            fill={col}
                            fillOpacity={arc.fillOpacity}
                            stroke={col}
                            strokeWidth={3.5}
                            strokeOpacity={arc.strokeOpacity ?? 1}
                          />
                          {arc.label && arc.labelX !== undefined && arc.labelY !== undefined && (
                            <text
                              x={arc.labelX}
                              y={arc.labelY + 9}
                              textAnchor="middle"
                              fill={col}
                              fillOpacity={arc.strokeOpacity ?? 1}
                              fontSize="28"
                              fontFamily="var(--font-sans)"
                              fontWeight="800"
                            >
                              {localizeMathString(arc.label, notationMode)}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  {proofFrame.semicircleHighlight && proofFrame.semicircleHighlight.opacity > 0.04 && (() => {
                    const sh = proofFrame.semicircleHighlight;
                    const sx = sh.cx + sh.r;
                    const ex = sh.cx - sh.r;
                    return (
                      <path
                        d={`M ${sx.toFixed(1)} ${sh.cy.toFixed(1)} A ${sh.r.toFixed(1)} ${sh.r.toFixed(1)} 0 0 1 ${ex.toFixed(1)} ${sh.cy.toFixed(1)}`}
                        fill="none"
                        stroke={palette.accent}
                        strokeWidth={5}
                        opacity={sh.opacity}
                      />
                    );
                  })()}
                  {proofFrame.vertexLabels &&
                    proofFrame.vertexLabels.map((vl, vIdx) => (
                      <text
                        key={`vp-vl-${vIdx}`}
                        x={vl.x}
                        y={vl.y + 8}
                        textAnchor="middle"
                        fill={palette.ink}
                        fontSize="24"
                        fontFamily="var(--font-mono)"
                        fontWeight="800"
                      >
                        {vl.text}
                      </text>
                    ))}
                </svg>
                {proofFrame.parallelLine && proofFrame.parallelLine.label && proofFrame.parallelLine.opacity > 0.6 && (
                  <div
                    style={{
                      position: "absolute",
                      left: `${proofFrame.parallelLine.x2 - 115}px`,
                      top: `${proofFrame.parallelLine.y1 - 30}px`,
                      transform: "translate(-50%, -50%)",
                      opacity: proofFrame.parallelLine.opacity,
                    }}
                  >
                    <StagePill
                      text={proofFrame.parallelLine.label}
                      bgColor={palette.cardBg}
                      textColor={palette.secondaryAccent}
                      borderColor={palette.secondaryAccent}
                      fontSize={20}
                      notationMode={notationMode}
                      accentColor={palette.secondaryAccent}
                    />
                  </div>
                )}
                {proofFrame.semicircleHighlight &&
                  proofFrame.semicircleHighlight.label &&
                  proofFrame.semicircleHighlight.opacity > 0.04 && (
                    <div
                      style={{
                        position: "absolute",
                        left: `${proofFrame.semicircleHighlight.cx}px`,
                        top: `${proofFrame.semicircleHighlight.cy - 68}px`,
                        transform: "translate(-50%, -50%)",
                        opacity: proofFrame.semicircleHighlight.opacity,
                      }}
                    >
                      <StagePill
                        text={proofFrame.semicircleHighlight.label}
                        bgColor={palette.accent}
                        textColor="#FFFFFF"
                        fontSize={24}
                        notationMode={notationMode}
                        accentColor="#FFFFFF"
                      />
                    </div>
                  )}

                {proofFrame.formulaMain && (
                  <div
                    style={{
                      position: "absolute",
                      left: "80px",
                      right: "80px",
                      top: `${stageCenterY + 205}px`,
                      height: "110px",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={proofFrame.formulaMain}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      accentColor={palette.accent}
                      fontSizePx={54}
                      maxWidthPx={860}
                      color={palette.ink}
                    />
                  </div>
                )}

                {proofFrame.note && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 325}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={proofFrame.note}
                      bgColor={palette.accentSoft}
                      textColor={palette.accent}
                      borderColor={palette.accent}
                      fontSize={32}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "stats_chart" && (() => {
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
            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: `${board.x}px`,
                    top: `${board.y}px`,
                    width: `${board.w}px`,
                    height: `${board.h}px`,
                    backgroundColor: palette.cardBg,
                    border: `2.5px solid ${palette.cardBorder}`,
                    borderRadius: "30px",
                    boxShadow: "0 18px 46px rgba(15, 23, 42, 0.14)",
                  }}
                />
                {chart.mode === "bar_chart" && (() => {
                  const items = (chart.items && chart.items.length > 0 ? chart.items : [{ label: "أ", value: 10 }, { label: "ب", value: 18 }]).slice(0, 6);
                  const maxVal = Math.max(1, ...items.map((it) => Number(it.value) || 0));
                  const meanVal = items.reduce((s, it) => s + (Number(it.value) || 0), 0) / items.length;
                  const baseY = board.y + board.h - 76;
                  const maxBarH = board.h - 165;
                  const slotW = (board.w - 110) / items.length;
                  const barW = Math.min(92, slotW * 0.58);
                  const meanY = baseY - (meanVal / maxVal) * maxBarH;
                  return (
                    <svg width="1080" height="1920" className="absolute inset-0">
                      <line x1={board.x + 55} y1={baseY} x2={board.x + board.w - 55} y2={baseY} stroke={palette.muted} strokeWidth={3} />
                      {items.map((it, idx) => {
                        const val = Number(it.value) || 0;
                        const h = (val / maxVal) * maxBarH * growP;
                        const bx = board.x + 55 + idx * slotW + (slotW - barW) / 2;
                        const by = baseY - h;
                        const col = resolveCol(it.colorRole || (idx % 2 === 0 ? "accent" : "secondary"));
                        return (
                          <g key={`bar-${idx}`}>
                            <rect x={bx} y={by} width={barW} height={Math.max(4, h)} rx={12} fill={col} fillOpacity={0.86} />
                            <text x={bx + barW / 2} y={by - 12} textAnchor="middle" fill={col} fontSize="24" fontFamily="var(--font-mono)" fontWeight="800">
                              {Math.round(val * growP * 10) / 10}
                            </text>
                            <text x={bx + barW / 2} y={baseY + 38} textAnchor="middle" fill={palette.ink} fontSize="24" fontFamily="var(--font-sans)" fontWeight="700">
                              {it.label}
                            </text>
                          </g>
                        );
                      })}
                      {chart.showMeanLine && progress > 0.4 && (
                        <g opacity={easeOutCubic((progress - 0.4) / 0.2)}>
                          <line x1={board.x + 55} y1={meanY} x2={board.x + board.w - 55} y2={meanY} stroke="#EF4444" strokeWidth={3} strokeDasharray="10 7" />
                          <rect x={board.x + board.w - 235} y={meanY - 34} width={175} height={30} rx={10} fill="#EF4444" />
                          <text x={board.x + board.w - 147} y={meanY - 13} textAnchor="middle" fill="#FFFFFF" fontSize="18" fontFamily="var(--font-sans)" fontWeight="800">
                            المتوسط: {meanVal.toFixed(1)}
                          </text>
                        </g>
                      )}
                    </svg>
                  );
                })()}

                {chart.mode === "pie_chart" && (() => {
                  const items = (chart.items && chart.items.length > 0 ? chart.items : [{ label: "أ", value: 50 }, { label: "ب", value: 50 }]).slice(0, 5);
                  const total = Math.max(1, items.reduce((s, it) => s + Math.max(0.1, Number(it.value) || 0), 0));
                  const cxP = board.x + board.w * 0.34;
                  const cyP = board.y + board.h * 0.5;
                  const r = 168;
                  const pieCols = [palette.accent, palette.secondaryAccent, palette.ink, "#10B981", "#F59E0B"];
                  let curA = -Math.PI / 2;
                  const sweepMax = Math.PI * 2 * growP;
                  return (
                    <>
                      <svg width="1080" height="1920" className="absolute inset-0">
                        {items.map((it, idx) => {
                          const frac = Math.max(0.01, Number(it.value) || 0) / total;
                          const span = frac * sweepMax;
                          const a1 = curA;
                          const a2 = curA + span;
                          curA = a2;
                          const x1 = cxP + r * Math.cos(a1);
                          const y1 = cyP + r * Math.sin(a1);
                          const x2 = cxP + r * Math.cos(a2);
                          const y2 = cyP + r * Math.sin(a2);
                          const largeArc = span > Math.PI ? 1 : 0;
                          const col = pieCols[idx % pieCols.length];
                          const d = `M ${cxP} ${cyP} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
                          return <path key={`pie-${idx}`} d={d} fill={col} stroke={palette.cardBg} strokeWidth={4} />;
                        })}
                        <circle cx={cxP} cy={cyP} r={72} fill={palette.cardBg} />
                      </svg>
                      <div
                        dir="rtl"
                        style={{
                          position: "absolute",
                          left: `${board.x + board.w * 0.62}px`,
                          top: `${board.y + 85}px`,
                          width: "280px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "16px",
                        }}
                      >
                        {items.map((it, idx) => {
                          const pct = Math.round(((Number(it.value) || 0) / total) * 100);
                          const col = pieCols[idx % pieCols.length];
                          return (
                            <div key={`leg-${idx}`} className="flex items-center justify-between px-4 py-3 rounded-2xl" style={{ backgroundColor: palette.bgSecondary, border: `1.5px solid ${palette.cardBorder}` }}>
                              <div className="flex items-center gap-3">
                                <span style={{ width: "16px", height: "16px", borderRadius: "9999px", backgroundColor: col, display: "inline-block" }} />
                                <span style={{ fontSize: "24px", color: palette.ink, fontFamily: "var(--font-sans)" }} className="font-bold">{it.label}</span>
                              </div>
                              <span style={{ fontSize: "24px", color: col, fontFamily: "var(--font-mono)" }} className="font-extrabold">{pct}%</span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}

                {chart.mode === "probability_tree" && (() => {
                  const branches = (chart.treeBranches || []).slice(0, 2);
                  const rootX = board.x + 120;
                  const rootY = board.y + board.h / 2;
                  const midX = board.x + 410;
                  const leafX = board.x + 715;
                  const midOffsets = [-115, 115];
                  const leafOffsets = [-55, 55];
                  return (
                    <svg width="1080" height="1920" className="absolute inset-0">
                      <circle cx={rootX} cy={rootY} r={38} fill={palette.accent} />
                      <text x={rootX} y={rootY + 8} textAnchor="middle" fill="#FFFFFF" fontSize="22" fontFamily="var(--font-sans)" fontWeight="800">
                        {chart.treeRootLabel || "البداية"}
                      </text>
                      {branches.map((br, bIdx) => {
                        const my = rootY + (midOffsets[bIdx] ?? 0);
                        const brCol = bIdx === 0 ? palette.accent : palette.secondaryAccent;
                        const p1 = easeOutCubic(Math.min(1, progress / 0.35));
                        const mxCur = rootX + (midX - rootX) * p1;
                        const myCur = rootY + (my - rootY) * p1;
                        return (
                          <g key={`tr-${bIdx}`}>
                            <line x1={rootX + 38} y1={rootY} x2={mxCur} y2={myCur} stroke={brCol} strokeWidth={5} strokeLinecap="round" />
                            <rect x={(rootX + midX) / 2 - 36} y={(rootY + my) / 2 - 18} width={72} height={32} rx={10} fill={palette.cardBg} stroke={brCol} strokeWidth={2} />
                            <text x={(rootX + midX) / 2} y={(rootY + my) / 2 + 5} textAnchor="middle" fill={brCol} fontSize="20" fontFamily="var(--font-mono)" fontWeight="800">
                              {br.prob}
                            </text>
                            {p1 > 0.65 && (
                              <>
                                <rect x={midX - 58} y={my - 26} width={116} height={52} rx={16} fill={palette.bgSecondary} stroke={brCol} strokeWidth={2.5} />
                                <text x={midX} y={my + 8} textAnchor="middle" fill={palette.ink} fontSize="22" fontFamily="var(--font-sans)" fontWeight="800">
                                  {br.label}
                                </text>
                              </>
                            )}
                            {(br.children || []).slice(0, 2).map((ch, cIdx) => {
                              const ly = my + (leafOffsets[cIdx] ?? 0);
                              const p2 = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.35) / 0.4)));
                              if (p2 <= 0.05) return null;
                              const lxCur = midX + 58 + (leafX - (midX + 58)) * p2;
                              const lyCur = my + (ly - my) * p2;
                              return (
                                <g key={`chl-${cIdx}`} opacity={p2}>
                                  <line x1={midX + 58} y1={my} x2={lxCur} y2={lyCur} stroke={palette.muted} strokeWidth={3.5} strokeLinecap="round" />
                                  <text x={(midX + 58 + leafX) / 2} y={(my + ly) / 2 - 8} textAnchor="middle" fill={palette.muted} fontSize="19" fontFamily="var(--font-mono)" fontWeight="700">
                                    {ch.prob}
                                  </text>
                                  {p2 > 0.7 && (
                                    <>
                                      <rect x={leafX - 58} y={ly - 22} width={128} height={44} rx={14} fill={palette.accentSoft} stroke={brCol} strokeWidth={2} />
                                      <text x={leafX + 6} y={ly + 7} textAnchor="middle" fill={palette.ink} fontSize="20" fontFamily="var(--font-mono)" fontWeight="800">
                                        {ch.outcome || ch.label}
                                      </text>
                                    </>
                                  )}
                                </g>
                              );
                            })}
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}

                {chart.mode === "matrix_ops" && (() => {
                  const m = chart.matrixA || [["3", "2"], ["1", "4"]];
                  const diag1P = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.18) / 0.28)));
                  const diag2P = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.42) / 0.28)));
                  const cxM = board.x + board.w / 2;
                  const cyM = board.y + board.h * 0.44;
                  return (
                    <>
                      <svg width="1080" height="1920" className="absolute inset-0">
                        {/* Matrix Brackets */}
                        <path d={`M ${cxM - 155} ${cyM - 135} L ${cxM - 185} ${cyM - 135} L ${cxM - 185} ${cyM + 135} L ${cxM - 155} ${cyM + 135}`} fill="none" stroke={palette.ink} strokeWidth={7} strokeLinecap="round" />
                        <path d={`M ${cxM + 155} ${cyM - 135} L ${cxM + 185} ${cyM - 135} L ${cxM + 185} ${cyM + 135} L ${cxM + 155} ${cyM + 135}`} fill="none" stroke={palette.ink} strokeWidth={7} strokeLinecap="round" />
                        {/* Cross Diagonal Highlights */}
                        {diag1P > 0.05 && (
                          <line x1={cxM - 90} y1={cyM - 65} x2={cxM + 90} y2={cyM + 65} stroke={palette.accent} strokeWidth={24} strokeOpacity={0.28 * diag1P} strokeLinecap="round" />
                        )}
                        {diag2P > 0.05 && (
                          <line x1={cxM + 90} y1={cyM - 65} x2={cxM - 90} y2={cyM + 65} stroke={palette.secondaryAccent} strokeWidth={24} strokeOpacity={0.28 * diag2P} strokeLinecap="round" />
                        )}
                        {[0, 1].map((r) =>
                          [0, 1].map((c) => (
                            <text
                              key={`m-${r}-${c}`}
                              x={cxM + (c === 0 ? -90 : 90)}
                              y={cyM + (r === 0 ? -52 : 76)}
                              textAnchor="middle"
                              fill={r === c ? palette.accent : palette.secondaryAccent}
                              fontSize="68"
                              fontFamily="var(--font-mono)"
                              fontWeight="800"
                            >
                              {m[r]?.[c] ?? "0"}
                            </text>
                          ))
                        )}
                      </svg>
                      <div
                        style={{
                          position: "absolute",
                          left: `${board.x + 60}px`,
                          right: `${1080 - (board.x + board.w) + 60}px`,
                          top: `${board.y + board.h - 110}px`,
                        }}
                        className="flex items-center justify-center gap-6"
                      >
                        {chart.matrixOpLabel && (
                          <StagePill text={chart.matrixOpLabel} bgColor={palette.bgSecondary} textColor={palette.ink} borderColor={palette.cardBorder} fontSize={30} notationMode={notationMode} accentColor={palette.accent} />
                        )}
                        {chart.matrixResult && progress > 0.65 && (
                          <StagePill text={`= ${chart.matrixResult}`} bgColor={palette.accent} textColor="#FFFFFF" fontSize={34} notationMode={notationMode} accentColor="#FFFFFF" />
                        )}
                      </div>
                    </>
                  );
                })()}

                {slide.mainExpression && (
                  <div
                    style={{
                      position: "absolute",
                      left: "80px",
                      right: "80px",
                      top: `${stageCenterY + 205}px`,
                      height: "105px",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath expr={slide.mainExpression} notationMode={notationMode} accentColor={palette.accent} fontSizePx={52} maxWidthPx={860} color={palette.ink} />
                  </div>
                )}

                {chart.note && (
                  <div style={{ position: "absolute", left: 0, right: 0, top: `${stageCenterY + 325}px` }} className="flex justify-center">
                    <StagePill text={chart.note} bgColor={palette.accentSoft} textColor={palette.accent} borderColor={palette.accent} fontSize={32} notationMode={notationMode} accentColor={palette.accent} />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "viral_puzzle" && (() => {
            const vp = resolveViralPuzzleData(slide);
            const revealAns = progress >= 0.72;
            const revealPop = easeOutBack(Math.max(0, Math.min(1, (progress - 0.72) / 0.2)));
            return (
              <div
                style={{
                  position: "absolute",
                  left: "96px",
                  right: "96px",
                  top: `${stageCenterY - 360}px`,
                }}
                className="flex flex-col items-center gap-6"
              >
                {vp.mode === "pemdas_trap" ? (
                  <>
                    <div
                      dir="ltr"
                      style={{
                        width: "100%",
                        padding: "44px 32px",
                        borderRadius: "34px",
                        backgroundColor: palette.cardBg,
                        border: `3px solid ${palette.accent}`,
                        boxShadow: "0 20px 50px rgba(15, 23, 42, 0.16)",
                      }}
                      className="flex items-center justify-center"
                    >
                      <KatexMath
                        expr={vp.rows?.[0]?.expr || slide.mainExpression || "6 \\div 2(1+2)"}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                        fontSizePx={76}
                        maxWidthPx={780}
                        color={palette.ink}
                      />
                    </div>
                    <div dir="rtl" className="grid grid-cols-2 gap-6 w-full">
                      <div
                        style={{
                          padding: "30px 24px",
                          borderRadius: "28px",
                          backgroundColor: "#FEF2F2",
                          border: "3px solid #EF4444",
                          opacity: easeOutCubic(Math.min(1, (progress - 0.25) / 0.22)),
                        }}
                        className="flex flex-col items-center gap-3 text-center"
                      >
                        <span style={{ fontSize: "28px", color: "#DC2626", fontFamily: "var(--font-sans)" }} className="font-extrabold">الفخ الشائع ❌</span>
                        <span style={{ fontSize: "64px", color: "#991B1B", fontFamily: "var(--font-mono)" }} className="font-extrabold">{vp.trapAnswer || "1"}</span>
                      </div>
                      <div
                        style={{
                          padding: "30px 24px",
                          borderRadius: "28px",
                          backgroundColor: revealAns ? "#ECFDF5" : palette.cardBg,
                          border: `3px solid ${revealAns ? "#10B981" : palette.cardBorder}`,
                          opacity: revealAns ? 1 : 0.45,
                          transform: revealAns ? `scale(${0.92 + 0.08 * revealPop})` : undefined,
                        }}
                        className="flex flex-col items-center gap-3 text-center"
                      >
                        <span style={{ fontSize: "28px", color: revealAns ? "#059669" : palette.muted, fontFamily: "var(--font-sans)" }} className="font-extrabold">الحل الصحيح ✅</span>
                        <span style={{ fontSize: "64px", color: revealAns ? "#065F46" : palette.muted, fontFamily: "var(--font-mono)" }} className="font-extrabold">{revealAns ? vp.correctAnswer : "?"}</span>
                      </div>
                    </div>
                  </>
                ) : vp.mode === "matchstick_riddle" ? (
                  <div
                    style={{
                      width: "100%",
                      padding: "40px 36px",
                      borderRadius: "34px",
                      backgroundColor: palette.cardBg,
                      border: `2.5px solid ${palette.cardBorder}`,
                      boxShadow: "0 20px 50px rgba(15, 23, 42, 0.16)",
                    }}
                    className="flex flex-col items-center gap-8"
                  >
                    <div dir="ltr" className="flex flex-col items-center gap-3">
                      <span style={{ fontSize: "26px", color: palette.muted, fontFamily: "var(--font-sans)" }} className="font-bold">قبل التحريك</span>
                      <div style={{ fontSize: "86px", color: "#F59E0B", fontFamily: "var(--font-mono)", letterSpacing: "8px", textShadow: "0 0 18px rgba(245,158,11,0.35)" }} className="font-extrabold">
                        {vp.matchBefore || "6 + 4 = 4"}
                      </div>
                    </div>
                    {vp.matchMoveNote && (
                      <StagePill text={vp.matchMoveNote} bgColor={palette.accentSoft} textColor={palette.accent} borderColor={palette.accent} fontSize={28} notationMode={notationMode} accentColor={palette.accent} />
                    )}
                    <div
                      dir="ltr"
                      style={{
                        opacity: revealAns ? 1 : 0.25,
                        transform: revealAns ? `scale(${0.92 + 0.08 * revealPop})` : undefined,
                      }}
                      className="flex flex-col items-center gap-2"
                    >
                      <span style={{ fontSize: "26px", color: "#10B981", fontFamily: "var(--font-sans)" }} className="font-bold">الحل ✅</span>
                      <div style={{ fontSize: "84px", color: "#10B981", fontFamily: "var(--font-mono)", letterSpacing: "8px" }} className="font-extrabold">
                        {revealAns ? (vp.matchAfter || vp.correctAnswer) : "? ? ?"}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4 w-full">
                    {(vp.rows || []).slice(0, 4).map((row, rIdx) => {
                      const rowP = easeOutCubic(Math.max(0, Math.min(1, (progress - rIdx * 0.14) / 0.22)));
                      const showRes = row.isQuestion && revealAns ? vp.correctAnswer : row.result;
                      return (
                        <div
                          key={`vp-r-${rIdx}`}
                          dir="ltr"
                          style={{
                            padding: "24px 36px",
                            borderRadius: "26px",
                            backgroundColor: row.isQuestion ? palette.accentSoft : palette.cardBg,
                            border: `3px solid ${row.isQuestion ? palette.accent : palette.cardBorder}`,
                            opacity: rowP,
                            transform: `translateY(${(1 - rowP) * 16}px)`,
                          }}
                          className="flex items-center justify-between"
                        >
                          <span style={{ fontSize: "52px", fontFamily: "var(--font-mono)", color: palette.ink }} className="font-extrabold">
                            {row.expr}
                          </span>
                          <span style={{ fontSize: "52px", fontFamily: "var(--font-mono)", color: palette.accent }} className="font-extrabold">
                            = {showRes}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {vp.debateHint && (
                  <StagePill
                    text={vp.debateHint}
                    bgColor={palette.cardBg}
                    textColor={palette.ink}
                    borderColor={palette.cardBorder}
                    fontSize={30}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                  />
                )}
              </div>
            );
          })()}

          {slide.layout === "pause_challenge" && (() => {
            const pc = resolvePauseChallengeData(slide);
            const ph = computePauseChallengePhase(progress);
            const freezeScale = 1 + 0.045 * ph.freezePulse;
            const revealPop = easeOutBack(ph.revealAlpha);
            return (
              <div
                style={{
                  position: "absolute",
                  left: "96px",
                  right: "96px",
                  top: `${stageCenterY - 355}px`,
                }}
                className="flex flex-col items-center gap-7"
              >
                {/* Freeze Banner */}
                <div
                  dir="rtl"
                  style={{
                    padding: "16px 38px",
                    borderRadius: "9999px",
                    backgroundColor: ph.phase === "pause_freeze" ? "#EF4444" : ph.phase === "reveal" ? "#10B981" : palette.accent,
                    color: "#FFFFFF",
                    fontSize: "34px",
                    fontFamily: "var(--font-display)",
                    transform: ph.phase === "pause_freeze" ? `scale(${freezeScale})` : undefined,
                    boxShadow: ph.phase === "pause_freeze" ? "0 0 36px rgba(239,68,68,0.45)" : undefined,
                  }}
                  className="font-extrabold text-center"
                >
                  {ph.phase === "reveal" ? "✅ الإجابة الصحيحة" : `⏸️ ${pc.pausePrompt || "أوقف الفيديو الآن واحسبها!"}`}
                </div>

                {/* Question Card */}
                <div
                  style={{
                    width: "100%",
                    padding: "46px 36px",
                    borderRadius: "34px",
                    backgroundColor: palette.cardBg,
                    border: `3px solid ${ph.phase === "pause_freeze" ? "#EF4444" : palette.cardBorder}`,
                    boxShadow: "0 20px 52px rgba(15, 23, 42, 0.16)",
                  }}
                  className="flex flex-col items-center justify-center gap-5"
                >
                  <KatexMath
                    expr={pc.questionExpr}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={82}
                    maxWidthPx={780}
                    color={palette.ink}
                  />
                  {ph.phase === "pause_freeze" && (
                    <div
                      style={{
                        width: "110px",
                        height: "110px",
                        borderRadius: "9999px",
                        border: "6px solid #EF4444",
                        backgroundColor: "rgba(239,68,68,0.12)",
                        color: "#EF4444",
                        fontSize: "56px",
                        fontFamily: "var(--font-mono)",
                      }}
                      className="flex items-center justify-center font-extrabold"
                    >
                      {ph.countdownDigit}
                    </div>
                  )}
                </div>

                {/* Revealed Answer & Trick Rule */}
                {ph.phase === "reveal" && (
                  <div
                    style={{
                      width: "100%",
                      padding: "28px 34px",
                      borderRadius: "28px",
                      backgroundColor: "#ECFDF5",
                      border: "3px solid #10B981",
                      opacity: ph.revealAlpha,
                      transform: `scale(${0.9 + 0.1 * revealPop})`,
                    }}
                    className="flex flex-col items-center gap-3 text-center"
                  >
                    <KatexMath expr={pc.revealAnswer} notationMode={notationMode} accentColor="#059669" fontSizePx={64} maxWidthPx={760} color="#065F46" />
                    {pc.revealRule && (
                      <div dir="rtl" style={{ fontSize: "28px", color: "#047857", fontFamily: "var(--font-sans)" }} className="font-bold">
                        {pc.revealRule}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {slide.layout === "geometry_construction" && slide.visualData?.geometryConstruction && (
            <>
              <GeometryStageCanvas
                board={{ x: 64, y: stageCenterY - 385, w: 952, h: 660 }}
                data={slide.visualData.geometryConstruction}
                progress={progress}
                elapsedSec={slideElapsedSec}
                palette={palette}
                visualStyle={visualStyle}
                lang={visualStyle?.studioLanguage || "ar"}
                fontSans={fontPair.canvasSans}
                interactive={!drawMode?.enabled && Boolean(onMoveGeometryVertex)}
                onMoveVertex={onMoveGeometryVertex}
              />
              {slide.mainExpression && (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${stageCenterY + 292}px`,
                    opacity: enter,
                  }}
                  className="flex justify-center pointer-events-none"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                    fontSizePx={50}
                    maxWidthPx={880}
                    color={palette.ink}
                  />
                </div>
              )}
              {slide.badgeText && (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${stageCenterY + 378}px`,
                    opacity: enter,
                  }}
                  className="flex justify-center pointer-events-none"
                >
                  <StagePill
                    text={slide.badgeText}
                    bgColor={palette.accentSoft}
                    textColor={palette.accent}
                    borderColor={palette.accent}
                    fontSize={32}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                  />
                </div>
              )}
            </>
          )}
        </div>
        </div>

        {/* Transition Effects: Iris Wipe Ring, Whip Pan Speed Streaks & Match-Cut Carry Bridge */}
        {transFx.irisRingAlpha > 0.02 && transFx.irisRadiusPct !== null && (
          <svg
            width={spec.width}
            height={spec.height}
            viewBox={`0 0 ${spec.width} ${spec.height}`}
            style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 28 }}
          >
            <circle
              cx={spec.width * 0.5}
              cy={spec.height * 0.48}
              r={Math.max(12, (transFx.irisRadiusPct / 100) * Math.hypot(spec.width * 0.5, spec.height * 0.52))}
              fill="none"
              stroke={palette.accent}
              strokeWidth={10}
              opacity={transFx.irisRingAlpha}
            />
          </svg>
        )}

        {transFx.whipStreakAlpha > 0.02 && (
          <svg
            width={spec.width}
            height={spec.height}
            viewBox={`0 0 ${spec.width} ${spec.height}`}
            style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 28 }}
          >
            {[0.18, 0.31, 0.46, 0.62, 0.77].map((yFrac, sIdx) => (
              <line
                key={sIdx}
                x1={spec.width * (0.08 + sIdx * 0.06)}
                y1={spec.height * yFrac}
                x2={spec.width * (0.76 + (sIdx % 2) * 0.16)}
                y2={spec.height * yFrac}
                stroke={sIdx % 2 === 0 ? palette.accent : palette.secondaryAccent}
                strokeWidth={5 + (sIdx % 3) * 2}
                strokeLinecap="round"
                opacity={transFx.whipStreakAlpha * (0.5 + 0.1 * sIdx)}
              />
            ))}
          </svg>
        )}

        {transFx.matchCutCarryAlpha > 0.02 && prevSlide?.mainExpression && (
          <div
            style={{
              position: "absolute",
              left: "120px",
              right: "120px",
              top: `${spec.height * 0.44 - transFx.matchCutCarryProgress * 54}px`,
              height: "140px",
              opacity: transFx.matchCutCarryAlpha,
              transform: `scale(${1.04 - 0.18 * transFx.matchCutCarryProgress})`,
              zIndex: 26,
              pointerEvents: "none",
            }}
            className="flex items-center justify-center"
          >
            <KatexMath
              expr={prevSlide.mainExpression}
              notationMode={notationMode}
              accentColor={palette.accent}
              fontSizePx={spec.id === "9:16" ? 76 : 56}
              maxWidthPx={spec.width - 240}
              color={palette.accent}
            />
          </div>
        )}

        {/* Impact Reveal Micro-Flash Overlay */}
        {impactShake.flashAlpha > 0.01 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: isDarkStage ? "#FFFFFF" : palette.accent,
              opacity: impactShake.flashAlpha,
              pointerEvents: "none",
              zIndex: 27,
            }}
          />
        )}

        {/* Audio-Reactive 16-Bar Studio Equalizer */}
        {showAudioBars && spectrumBars.length > 0 && (
          <div
            dir="ltr"
            style={{
              position: "absolute",
              left: "50%",
              top: `${spec.id === "9:16" ? 1692 : 988}px`,
              width: `${spec.id === "9:16" ? 390 : 320}px`,
              height: `${spec.id === "9:16" ? 54 : 28}px`,
              transform: "translateX(-50%)",
              zIndex: 21,
              pointerEvents: "none",
            }}
            className="flex items-center justify-between px-2"
          >
            {spectrumBars.map((val, bIdx) => {
              const maxBarH = spec.id === "9:16" ? 50 : 24;
              const barH = Math.max(6, Math.round(val * maxBarH));
              const isMid = bIdx >= 5 && bIdx <= 10;
              return (
                <div
                  key={bIdx}
                  style={{
                    width: `${spec.id === "9:16" ? 12 : 9}px`,
                    height: `${barH}px`,
                    borderRadius: "9999px",
                    backgroundColor: isMid ? palette.accent : palette.secondaryAccent,
                    opacity: 0.45 + 0.55 * val,
                    boxShadow: val > 0.62 ? `0 0 10px ${isMid ? palette.accent : palette.secondaryAccent}` : undefined,
                  }}
                />
              );
            })}
          </div>
        )}

        {/* Floating Callout / Pointer Annotation */}
        {slide.callout?.enabled && (slide.callout.text.trim() || slide.callout.style === "ring") && (() => {
          const c = slide.callout;
          const cx = (Math.max(10, Math.min(90, c.xPct)) / 100) * spec.width;
          const cy = (Math.max(15, Math.min(85, c.yPct)) / 100) * spec.height;
          const callPop = easeOutBack(Math.min(1, Math.max(0, slideElapsedSec - 0.2) / 0.45));
          const bob = Math.sin(slideElapsedSec * 3.5) * 6;
          return (
            <div
              dir="rtl"
              style={{
                position: "absolute",
                left: `${cx}px`,
                top: `${cy + bob}px`,
                transform: `translate(-50%, -50%) scale(${0.65 + 0.35 * callPop})`,
                opacity: Math.min(1, callPop),
                zIndex: 22,
              }}
              className="pointer-events-none flex flex-col items-center gap-2"
            >
              {c.style === "arrow_up" && (
                <svg width="36" height="30" viewBox="0 0 36 30" className="shrink-0">
                  <path
                    d="M18 3 L31 18 L23 18 L23 28 L13 28 L13 18 L5 18 Z"
                    fill={palette.accent}
                  />
                </svg>
              )}

              {c.style === "ring" && (
                <div
                  style={{
                    width: "120px",
                    height: "120px",
                    borderRadius: "9999px",
                    border: `5px dashed ${palette.accent}`,
                    backgroundColor: palette.accentSoft,
                  }}
                />
              )}

              {c.text.trim() && (
                <div
                  style={{
                    backgroundColor: palette.accent,
                    color: palette.badgeText,
                    fontFamily: "var(--font-display)",
                    fontSize: "28px",
                    padding: "10px 26px",
                    borderRadius: "9999px",
                    boxShadow: "0 10px 26px rgba(0,0,0,0.22)",
                    whiteSpace: "nowrap",
                  }}
                  className="font-extrabold"
                >
                  {c.text}
                </div>
              )}

              {c.style === "arrow_down" && (
                <svg width="36" height="30" viewBox="0 0 36 30" className="shrink-0">
                  <path
                    d="M18 27 L31 12 L23 12 L23 2 L13 2 L13 12 L5 12 Z"
                    fill={palette.accent}
                  />
                </svg>
              )}
            </div>
          );
        })()}

        {/* Synchronized Word-by-Word Arabic Captions (Optional & Customizable) */}
        {overlay.showCaptions && !slide.hideCaption && visibleWords.length > 0 && (() => {
          const capPos = overlay.captionPosition || "bottom";
          const capScale = Math.max(0.75, Math.min(1.35, overlay.captionScale ?? 1));
          const highlightStyle = overlay.captionHighlightStyle || "pill";
          const topPx =
            capPos === "top"
              ? spec.id === "9:16"
                ? 365
                : Math.round(spec.height * 0.21)
              : capPos === "middle"
                ? spec.id === "9:16"
                  ? 1245
                  : Math.round(spec.height * 0.67)
                : spec.captionTopPx;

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
            return (
              <div
                dir="rtl"
                style={{
                  position: "absolute",
                  left: `${spec.captionMarginX}px`,
                  right: `${spec.captionMarginX}px`,
                  top: `${topPx - 18}px`,
                  minHeight: "110px",
                  fontSize: `${Math.round(spec.captionFontSize * capScale * 1.24)}px`,
                  fontFamily: "var(--font-display)",
                  lineHeight: 1.32,
                }}
                className="flex items-center justify-center"
              >
                <div
                  style={{
                    backgroundColor: "rgba(15, 23, 42, 0.88)",
                    border: "3px solid rgba(250, 204, 21, 0.55)",
                    borderRadius: "24px",
                    padding: "12px 30px",
                    boxShadow: "0 14px 36px rgba(0, 0, 0, 0.36)",
                  }}
                  className="inline-flex flex-wrap items-center justify-center gap-x-[18px] font-black text-center"
                >
                  {popWords.map((w, i) => {
                    const isCur = i === popLocalActive;
                    return (
                      <span
                        key={`${popStart}-${i}`}
                        style={{
                          color: isCur ? "#FACC15" : "#FFFFFF",
                          transform: isCur ? "scale(1.12)" : "scale(0.96)",
                          textShadow: isCur ? "0 3px 16px rgba(250,204,21,0.55)" : "0 2px 6px rgba(0,0,0,0.6)",
                          display: "inline-block",
                        }}
                      >
                        {w}
                      </span>
                    );
                  })}
                  <span style={{ fontSize: `${Math.round(spec.captionFontSize * capScale * 1.15)}px` }}>
                    {smartEmoji}
                  </span>
                </div>
              </div>
            );
          }

          return (
            <div
              dir="rtl"
              style={{
                position: "absolute",
                left: `${spec.captionMarginX}px`,
                right: `${spec.captionMarginX}px`,
                top: `${topPx - 12}px`,
                minHeight: "100px",
                fontSize: `${Math.round(spec.captionFontSize * capScale)}px`,
                fontFamily: "var(--font-sans)",
                lineHeight: 1.45,
              }}
              className="flex items-center justify-center"
            >
              <div
                style={{
                  backgroundColor:
                    slide.theme === "paper" && !brand.customTheme?.enabled
                      ? "#1E1C1A"
                      : palette.cardBg,
                  border: `2px solid ${
                    slide.theme === "paper" && !brand.customTheme?.enabled
                      ? "rgba(255,255,255,0.18)"
                      : palette.cardBorder
                  }`,
                  borderRadius: "26px",
                  padding: "12px 26px",
                  boxShadow: "0 10px 26px rgba(15, 23, 42, 0.18)",
                }}
                className="inline-flex flex-wrap items-center justify-center gap-x-[18px] gap-y-[8px] font-bold text-center opacity-95"
              >
                {visibleWords.map((w, i) => {
                  const isCurrent = i === localActive;
                  const isPast = i < localActive;
                  const usePill = highlightStyle === "pill";
                  const useUnderline = highlightStyle === "underline";
                  const useGlow = highlightStyle === "glow";
                  const isPaperDarkCapsule = slide.theme === "paper" && !brand.customTheme?.enabled;
                  const activeTextColor = usePill
                    ? "#FFFFFF"
                    : isPaperDarkCapsule
                      ? "#F59E0B"
                      : palette.accent;
                  return (
                    <span
                      key={`${windowStart}-${i}`}
                      style={{
                        color: isCurrent
                          ? activeTextColor
                          : isPast
                            ? isPaperDarkCapsule
                              ? "#FFFFFF"
                              : palette.ink
                            : isPaperDarkCapsule
                              ? "#CFC9BE"
                              : palette.muted,
                        backgroundColor: isCurrent && usePill ? palette.accent : "transparent",
                        padding: isCurrent && usePill ? "4px 18px" : "4px 2px",
                        borderRadius: "14px",
                        borderBottom:
                          isCurrent && useUnderline
                            ? `4px solid ${isPaperDarkCapsule ? "#F59E0B" : palette.accent}`
                            : undefined,
                        opacity: isCurrent ? 1 : isPast ? 0.92 : 0.68,
                        transform: isCurrent ? "scale(1.06)" : "scale(1)",
                        textShadow:
                          isCurrent && useGlow
                            ? `0 0 18px ${isPaperDarkCapsule ? "#F59E0B" : palette.accent}`
                            : isCurrent && !usePill
                              ? "0 2px 10px rgba(0,0,0,0.16)"
                              : undefined,
                        transition: "transform 120ms ease-out",
                      }}
                    >
                      {w}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Overall Progress Bar: Continuous Bottom, Segmented Top Story Bars, or Top Thin Line + Chapter Ticks */}
        {overlay.showProgressBar && (() => {
          const showChapterTicks = visualStyle?.showChapterBumpers !== false && totalSlides > 2;
          const chapterTickPositions: number[] = [];
          if (showChapterTicks) {
            const durs = (allSlides || []).map((s) =>
              Math.max(0.5, getEffectiveSlideDuration(s, brand.audioSettings))
            );
            const totalD = durs.reduce((a, b) => a + b, 0) || totalSlides;
            let acc = 0;
            for (let i = 0; i < totalSlides - 1; i++) {
              acc += durs[i] ?? 1;
              chapterTickPositions.push(allSlides?.length ? acc / totalD : (i + 1) / totalSlides);
            }
          }

          if (overlay.progressBarStyle === "segments") {
            return (
              <div
                dir="ltr"
                style={{
                  position: "absolute",
                  left: `${spec.progressMarginX}px`,
                  right: `${spec.progressMarginX}px`,
                  top: `${spec.id === "9:16" ? 34 : 18}px`,
                  height: "8px",
                  gap: `${totalSlides > 14 ? 5 : 9}px`,
                  zIndex: 24,
                }}
                className="flex items-center"
              >
                {Array.from({ length: Math.max(1, totalSlides) }).map((_, segIdx) => {
                  const fillPct =
                    segIdx < slideIndex
                      ? 100
                      : segIdx === slideIndex
                        ? Math.round(progress * 100)
                        : 0;
                  return (
                    <div
                      key={segIdx}
                      style={{
                        flex: 1,
                        height: "100%",
                        borderRadius: "9999px",
                        backgroundColor: palette.cardBorder,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${fillPct}%`,
                          height: "100%",
                          backgroundColor: palette.accent,
                          borderRadius: "9999px",
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            );
          }

          if (overlay.progressBarStyle === "top_line") {
            return (
              <div
                dir="ltr"
                style={{
                  position: "absolute",
                  left: `${spec.progressMarginX}px`,
                  right: `${spec.progressMarginX}px`,
                  top: `${spec.id === "9:16" ? 34 : 18}px`,
                  height: "7px",
                  borderRadius: "9999px",
                  backgroundColor: palette.cardBorder,
                  overflow: "visible",
                  zIndex: 24,
                }}
              >
                <div
                  style={{
                    width: `${overallProgress * 100}%`,
                    height: "100%",
                    borderRadius: "9999px",
                    backgroundColor: palette.accent,
                  }}
                />
                {chapterTickPositions.map((frac, tIdx) => (
                  <div
                    key={tIdx}
                    style={{
                      position: "absolute",
                      left: `${(frac * 100).toFixed(2)}%`,
                      top: "-2px",
                      width: "4px",
                      height: "11px",
                      transform: "translateX(-2px)",
                      backgroundColor: palette.bg,
                    }}
                  />
                ))}
              </div>
            );
          }

          return (
            <div
              dir="ltr"
              style={{
                position: "absolute",
                left: `${spec.progressMarginX}px`,
                right: `${spec.progressMarginX}px`,
                top: `${spec.progressY}px`,
                height: "6px",
                backgroundColor: palette.cardBorder,
              }}
            >
              <div
                style={{
                  width: `${overallProgress * 100}%`,
                  height: "100%",
                  backgroundColor: palette.accent,
                }}
              />
              {chapterTickPositions.map((frac, tIdx) => (
                <div
                  key={tIdx}
                  style={{
                    position: "absolute",
                    left: `${(frac * 100).toFixed(2)}%`,
                    top: "-2px",
                    width: "4px",
                    height: "10px",
                    transform: "translateX(-2px)",
                    backgroundColor: palette.bg,
                  }}
                />
              ))}
            </div>
          );
        })()}

        {/* Chapter Bumper Pill on New Section Entry */}
        {visualStyle?.showChapterBumpers !== false && totalSlides >= 3 && (() => {
          const prevKicker = slideIndex > 0 ? (allSlides?.[slideIndex - 1]?.kicker || "").trim() : "";
          const curKicker = (slide.kicker || slide.title || "").trim();
          const isBoundary =
            slideIndex === 0 ||
            (curKicker && curKicker !== prevKicker) ||
            slide.layout === "pause_challenge" ||
            slide.layout === "find_mistake" ||
            slide.layout === "challenge_outro";
          if (!isBoundary || slideElapsedSec > 1.25 || !curKicker) return null;
          const bumpIn = easeOutCubic(Math.min(1, slideElapsedSec / 0.28));
          const bumpOut = slideElapsedSec > 0.92 ? 1 - easeOutCubic((slideElapsedSec - 0.92) / 0.33) : 1;
          const bumpAlpha = Math.max(0, Math.min(1, bumpIn * bumpOut));
          if (bumpAlpha <= 0.02) return null;
          const bumpY = (spec.id === "9:16" ? 76 : 46) - (1 - bumpIn) * 18;
          return (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: `${bumpY}px`,
                transform: "translateY(-50%)",
                opacity: bumpAlpha * 0.95,
                zIndex: 27,
                pointerEvents: "none",
              }}
              className="flex justify-center"
            >
              <StagePill
                text={`الفصل ${String(slideIndex + 1).padStart(2, "0")} • ${curKicker}`}
                bgColor={palette.cardBg}
                textColor={palette.accent}
                borderColor={palette.accent}
                fontSize={spec.id === "16:9" ? 20 : 22}
                notationMode={notationMode}
                accentColor={palette.accent}
              />
            </div>
          );
        })()}

        {/* Pinned Core Rule / Reference Formula Badge */}
        {visualStyle?.showPinnedFormula &&
          allSlides &&
          slideIndex >= 1 &&
          slide.layout !== "hero_hook" &&
          slide.layout !== "challenge_outro" &&
          slide.layout !== "pause_challenge" && (() => {
            const refSlide =
              allSlides
                .slice(0, Math.min(2, slideIndex))
                .find((s) => (s.mainExpression || "").trim().length > 0) || null;
            const pinnedExpr = (refSlide?.mainExpression || "").trim();
            if (!pinnedExpr || pinnedExpr === (slide.mainExpression || "").trim()) return null;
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
            return (
              <div
                style={{
                  position: "absolute",
                  left: `${pinX}px`,
                  top: `${pinY}px`,
                  width: `${badgeW}px`,
                  height: `${badgeH}px`,
                  backgroundColor: palette.cardBg,
                  border: `2px solid ${palette.accent}`,
                  borderRadius: "20px",
                  opacity: 0.92 * enter,
                  zIndex: 23,
                  pointerEvents: "none",
                }}
                className="flex flex-col items-center justify-between px-4 py-2 overflow-hidden"
              >
                <div
                  dir="rtl"
                  style={{
                    fontSize: "17px",
                    color: palette.accent,
                    fontFamily: "var(--font-sans)",
                  }}
                  className="w-full text-right font-bold leading-none truncate"
                >
                  📌 القاعدة المرجعية
                </div>
                <div className="flex-1 flex items-center justify-center w-full">
                  <KatexMath
                    expr={pinnedExpr}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                    fontSizePx={28}
                    maxWidthPx={badgeW - 32}
                    maxHeightPx={46}
                    color={palette.ink}
                    displayMode={false}
                  />
                </div>
              </div>
            );
          })()}

        {/* Customizable Animated & Draggable Brand Logo Overlay */}
        {showAnyLogo && (
          <div
            onPointerDown={handleLogoPointerDown}
            onPointerMove={handleLogoPointerMove}
            onPointerUp={handleLogoPointerUp}
            onPointerCancel={handleLogoPointerUp}
            title={onDragLogo ? "اسحب لتحريك الشعار في أي مكان على الفيديو" : undefined}
            style={{
              position: "absolute",
              left: `${logoPlacement.anchorX}px`,
              top: `${logoPlacement.anchorY}px`,
              transform: `translate(${logoTranslateX}, -50%) scale(${logoPlacement.scale}) rotate(${logoPlacement.rotationRad}rad)`,
              transformOrigin:
                logoPlacement.align === "left"
                  ? "left center"
                  : logoPlacement.align === "right"
                    ? "right center"
                    : "center center",
              opacity: logoPlacement.opacity,
              zIndex: 25,
              cursor: onDragLogo ? "grab" : "default",
              touchAction: onDragLogo ? "none" : "auto",
              ...backdropStyle,
            }}
            className={`flex items-center ${
              isVerticalLogo
                ? `${swapLogoOrder ? "flex-col-reverse" : "flex-col"} gap-[10px] text-center`
                : `${swapLogoOrder ? "flex-row-reverse" : "flex-row"} gap-[16px]`
            }`}
          >
            {logoCfg.showImage && (
              <div
                style={{
                  width: logoCfg.shape === "free" && brand.avatarDataUrl ? "auto" : "64px",
                  height: "64px",
                  maxWidth: "150px",
                  backgroundColor:
                    logoCfg.shape === "free" && brand.avatarDataUrl ? "transparent" : logoBadgeColor,
                  borderRadius: logoBorderRadius,
                }}
                className="overflow-hidden flex items-center justify-center shrink-0"
              >
                {brand.avatarDataUrl ? (
                  <img
                    src={brand.avatarDataUrl}
                    alt={brand.channelName}
                    draggable={false}
                    className={
                      logoCfg.shape === "free"
                        ? "h-full w-auto max-w-[150px] object-contain"
                        : "w-full h-full object-cover"
                    }
                  />
                ) : (
                  <span
                    style={{ fontSize: "24px", fontFamily: "var(--font-mono)" }}
                    className="font-bold text-white px-2"
                  >
                    {(brand.avatarText || "AT").slice(0, 3).toUpperCase()}
                  </span>
                )}
              </div>
            )}

            {logoCfg.showName && (brand.channelName || logoCfg.subtitle) && (
              <div
                dir="auto"
                className={`flex flex-col ${
                  isVerticalLogo
                    ? "items-center text-center"
                    : swapLogoOrder
                      ? "items-end text-right"
                      : "items-start text-left"
                } leading-tight`}
              >
                {brand.channelName && (
                  <span
                    style={{
                      fontSize: "32px",
                      color: logoTextColor,
                      fontFamily: "var(--font-display)",
                    }}
                    className="font-bold tracking-tight whitespace-nowrap"
                  >
                    {brand.channelName}
                  </span>
                )}
                {logoCfg.subtitle && (
                  <span
                    style={{
                      fontSize: "20px",
                      color: logoSubColor,
                      fontFamily: "var(--font-sans)",
                    }}
                    className="font-semibold whitespace-nowrap"
                  >
                    {logoCfg.subtitle}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Teacher Freehand Pen / Laser Annotations Overlay */}
        {((slide.freehandStrokes && slide.freehandStrokes.length > 0) || draftPoints.length > 1 || drawMode?.enabled) && (
          <svg
            width={spec.width}
            height={spec.height}
            viewBox={`0 0 ${spec.width} ${spec.height}`}
            onPointerDown={(e) => {
              if (!drawMode?.enabled || !containerRef.current) return;
              e.stopPropagation();
              const rect = containerRef.current.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) return;
              drawingActiveRef.current = true;
              const pt = {
                xPct: Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10)),
                yPct: Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10)),
              };
              draftPtsRef.current = [pt];
              setDraftPoints([pt]);
              (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!drawingActiveRef.current || !drawMode?.enabled || !containerRef.current) return;
              const rect = containerRef.current.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) return;
              const pt = {
                xPct: Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10)),
                yPct: Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10)),
              };
              const next = [...draftPtsRef.current, pt];
              draftPtsRef.current = next;
              setDraftPoints(next);
            }}
            onPointerUp={(e) => {
              if (!drawingActiveRef.current) return;
              drawingActiveRef.current = false;
              try {
                (e.currentTarget as SVGSVGElement).releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              const pts = draftPtsRef.current;
              draftPtsRef.current = [];
              setDraftPoints([]);
              if (pts.length >= 2 && drawMode && onAddFreehandStroke) {
                onAddFreehandStroke({
                  id: `fh-${Date.now().toString(36)}`,
                  points: pts,
                  color: drawMode.color || palette.accent,
                  width: drawMode.width || 8,
                  isLaser: Boolean(drawMode.isLaser),
                });
              }
            }}
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 29,
              pointerEvents: drawMode?.enabled ? "auto" : "none",
              cursor: drawMode?.enabled ? "crosshair" : "default",
              touchAction: drawMode?.enabled ? "none" : "auto",
            }}
          >
            {(slide.freehandStrokes || []).map((st) => {
              if (!st.points || st.points.length < 2) return null;
              const d = st.points
                .map(
                  (p, idx) =>
                    `${idx === 0 ? "M" : "L"} ${((p.xPct / 100) * spec.width).toFixed(1)} ${((p.yPct / 100) * spec.height).toFixed(1)}`
                )
                .join(" ");
              return (
                <g key={st.id}>
                  {st.isLaser && (
                    <path d={d} fill="none" stroke={st.color} strokeWidth={(st.width || 8) + 12} strokeLinecap="round" strokeLinejoin="round" opacity={0.32} />
                  )}
                  <path d={d} fill="none" stroke={st.color} strokeWidth={st.width || 8} strokeLinecap="round" strokeLinejoin="round" />
                </g>
              );
            })}
            {draftPoints.length > 1 && (
              <path
                d={draftPoints
                  .map(
                    (p, idx) =>
                      `${idx === 0 ? "M" : "L"} ${((p.xPct / 100) * spec.width).toFixed(1)} ${((p.yPct / 100) * spec.height).toFixed(1)}`
                  )
                  .join(" ")}
                fill="none"
                stroke={drawMode?.color || palette.accent}
                strokeWidth={drawMode?.width || 8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </svg>
        )}

        {/* Teacher PiP Corner Bubble Overlay */}
        {brand.visualStyle?.pipOverlay?.enabled && brand.visualStyle.pipOverlay.mediaDataUrl && (() => {
          const pip = brand.visualStyle.pipOverlay;
          const sizePx = Math.round(spec.width * (Math.max(14, Math.min(34, pip.sizePct || 22)) / 100));
          const pad = 44;
          const posStyle =
            pip.position === "top_left"
              ? { left: `${pad}px`, top: `${pad + 70}px` }
              : pip.position === "top_right"
                ? { right: `${pad}px`, top: `${pad + 70}px` }
                : pip.position === "bottom_left"
                  ? { left: `${pad}px`, bottom: `${pad + 120}px` }
                  : { right: `${pad}px`, bottom: `${pad + 120}px` };
          return (
            <div
              style={{
                position: "absolute",
                ...posStyle,
                width: `${sizePx}px`,
                height: `${sizePx}px`,
                borderRadius: pip.shape === "rounded" ? "28px" : "9999px",
                border: `4px solid ${palette.accent}`,
                boxShadow:
                  pip.borderGlow === false
                    ? "0 10px 24px rgba(15, 23, 42, 0.25)"
                    : `0 14px 36px rgba(15, 23, 42, 0.35), 0 0 22px ${palette.accent}55`,
                overflow: "hidden",
                zIndex: 28,
                pointerEvents: "none",
                backgroundColor: palette.cardBg,
              }}
            >
              {pip.mediaType === "video" ? (
                <video
                  src={pip.mediaDataUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={pip.mediaDataUrl}
                  alt="Teacher"
                  draggable={false}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          );
        })()}

        {/* Seamless Loop Subtle End-of-Last-Slide Bridge */}
        {brand.visualStyle?.seamlessLoop && slideIndex === totalSlides - 1 && progress > 0.85 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              zIndex: 30,
              background: `radial-gradient(circle at center, transparent 40%, ${palette.bg} 100%)`,
              opacity: ((progress - 0.85) / 0.15) * 0.45,
            }}
          />
        )}
      </div>
    </div>
    </SemanticMathContext.Provider>
  );
}
