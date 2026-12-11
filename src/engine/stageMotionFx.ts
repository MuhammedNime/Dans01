import type { CameraMotionMode, MathSlide, SlideTransitionType, StageMotionPreset } from "../types";
import type { LiveSolveFrameState } from "./liveSolveTimeline";
import type { MorphFrameState } from "./morphTimeline";

export interface StageCameraFrame {
  zoom: number;
  focusX: number;
  focusY: number;
  translateX: number;
  translateY: number;
}

export interface BurstParticle {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  useSecondary: boolean;
}

export interface AnswerBurstFrame {
  active: boolean;
  progress: number;
  ring1Radius: number;
  ring1Alpha: number;
  ring2Radius: number;
  ring2Alpha: number;
  particles: BurstParticle[];
}

export interface StepWritingOverlayState {
  enabled: boolean;
  revealP: number;
  penActive: boolean;
  penBobY: number;
  penProgressRatio: number;
  slashP: number;
}

export interface TransitionFxFrame {
  opacity: number;
  translateX: number;
  translateY: number;
  scale: number;
  skewXDeg: number;
  irisRadiusPct: number | null; // 0..100 when iris_wipe active (< 100)
  irisRingAlpha: number;
  whipStreakAlpha: number;
  matchCutCarryProgress: number; // 0..1 (< 1 when carrying previous equation)
  matchCutCarryAlpha: number;
}

export interface ImpactShakeFrame {
  shakeX: number;
  shakeY: number;
  shakeRotDeg: number;
  flashAlpha: number;
}

export interface StampSlamFrame {
  scale: number;
  opacity: number;
  sheenPct: number; // -35..145
  sheenVisible: boolean;
}

export interface BalancePhysicsFrame {
  leftDropY: number;
  leftScaleY: number;
  rightDropY: number;
  rightScaleY: number;
  tiltRad: number;
  cancelLiftP: number;
  cancelFadeAlpha: number;
  cancelSlashP: number;
  settledGlowAlpha: number;
}

export interface CardFlip3DFrame {
  scaleX: number;
  skewYDeg: number;
  showingBack: boolean;
  highlightRim: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function easeOutCubic(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 3);
}

function easeOutExpo(x: number): number {
  const c = clamp01(x);
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

function easeOutBack(x: number): number {
  const c = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function easeInOutSine(x: number): number {
  const c = clamp01(x);
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

export function shouldEnablePenWriting(motionStyle: StageMotionPreset): boolean {
  return (
    motionStyle === "pen_strike" ||
    motionStyle === "handwriting_flow" ||
    motionStyle === "chalk_sketch" ||
    motionStyle === "camera_focus"
  );
}

export function isBurstEnhancedMotion(motionStyle: StageMotionPreset): boolean {
  return (
    motionStyle === "cinematic_burst" ||
    motionStyle === "kinetic_pop" ||
    motionStyle === "kinetic_slam" ||
    motionStyle === "neon_pulse" ||
    motionStyle === "camera_focus" ||
    motionStyle === "audio_reactive"
  );
}

export function isBranchGlowMotion(motionStyle: StageMotionPreset): boolean {
  return (
    motionStyle === "branch_cascade" ||
    motionStyle === "manim_glow" ||
    motionStyle === "neon_pulse" ||
    motionStyle === "camera_focus" ||
    motionStyle === "calculus_riemann"
  );
}

export function isImpactShakeMotion(motionStyle: StageMotionPreset): boolean {
  return (
    motionStyle === "kinetic_slam" ||
    motionStyle === "kinetic_pop" ||
    motionStyle === "cinematic_burst" ||
    motionStyle === "audio_reactive"
  );
}

export function isCalculusRiemannMotion(motionStyle: StageMotionPreset): boolean {
  return (
    motionStyle === "calculus_riemann" ||
    motionStyle === "manim_glow" ||
    motionStyle === "camera_focus"
  );
}

export function shouldShowAudioSpectrum(
  motionStyle: StageMotionPreset,
  explicitToggle?: boolean
): boolean {
  if (typeof explicitToggle === "boolean") return explicitToggle;
  return (
    motionStyle === "audio_reactive" ||
    motionStyle === "neon_pulse" ||
    motionStyle === "cinematic_burst"
  );
}

export function computeQuadBezierPoint(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  t: number
): { x: number; y: number } {
  const ct = clamp01(t);
  const inv = 1 - ct;
  return {
    x: inv * inv * x0 + 2 * inv * ct * cx + ct * ct * x1,
    y: inv * inv * y0 + 2 * inv * ct * cy + ct * ct * y1,
  };
}

/**
 * Deterministic slide transition transform shared 1:1 between DOM preview and Canvas 2D export.
 */
export function computeTransitionFx(
  transType: SlideTransitionType,
  slideElapsedSec: number,
  hasPrevSlide: boolean
): TransitionFxFrame {
  if (transType === "none") {
    return {
      opacity: 1,
      translateX: 0,
      translateY: 0,
      scale: 1,
      skewXDeg: 0,
      irisRadiusPct: null,
      irisRingAlpha: 0,
      whipStreakAlpha: 0,
      matchCutCarryProgress: 1,
      matchCutCarryAlpha: 0,
    };
  }

  const p = clamp01(slideElapsedSec / 0.42);
  const transP = easeOutCubic(p);
  const expoP = easeOutExpo(p);
  const popP = easeOutBack(clamp01(slideElapsedSec / 0.46));

  if (transType === "iris_wipe") {
    const irisDurP = clamp01(slideElapsedSec / 0.52);
    const radiusPct = irisDurP >= 0.995 ? null : 6 + 115 * easeOutCubic(irisDurP);
    const irisRingAlpha = irisDurP < 0.96 ? (1 - irisDurP) * 0.85 : 0;
    return {
      opacity: clamp01(0.3 + 0.7 * transP),
      translateX: 0,
      translateY: 0,
      scale: 0.96 + 0.04 * transP,
      skewXDeg: 0,
      irisRadiusPct: radiusPct,
      irisRingAlpha,
      whipStreakAlpha: 0,
      matchCutCarryProgress: 1,
      matchCutCarryAlpha: 0,
    };
  }

  if (transType === "whip_pan") {
    const inv = 1 - expoP;
    const streakAlpha = p < 0.85 ? Math.sin(clamp01(p / 0.85) * Math.PI) * 0.62 : 0;
    return {
      opacity: clamp01(0.25 + 0.75 * transP),
      translateX: inv * 280,
      translateY: 0,
      scale: 1 - 0.04 * inv,
      skewXDeg: -10 * inv,
      irisRadiusPct: null,
      irisRingAlpha: 0,
      whipStreakAlpha: streakAlpha,
      matchCutCarryProgress: 1,
      matchCutCarryAlpha: 0,
    };
  }

  if (transType === "match_cut") {
    const carryP = easeOutCubic(clamp01(slideElapsedSec / 0.68));
    return {
      opacity: hasPrevSlide ? clamp01(0.35 + 0.65 * transP) : transP,
      translateX: 0,
      translateY: (1 - transP) * 28,
      scale: 0.94 + 0.06 * popP,
      skewXDeg: 0,
      irisRadiusPct: null,
      irisRingAlpha: 0,
      whipStreakAlpha: 0,
      matchCutCarryProgress: carryP,
      matchCutCarryAlpha: hasPrevSlide && carryP < 0.98 ? (1 - carryP) * 0.92 : 0,
    };
  }

  return {
    opacity: transP,
    translateX: transType === "slide_right" ? (1 - transP) * 90 : 0,
    translateY: transType === "slide_up" ? (1 - transP) * 70 : 0,
    scale:
      transType === "zoom"
        ? 0.92 + 0.08 * transP
        : transType === "flip_pop"
          ? 0.86 + 0.14 * popP
          : 1,
    skewXDeg: 0,
    irisRadiusPct: null,
    irisRingAlpha: 0,
    whipStreakAlpha: 0,
    matchCutCarryProgress: 1,
    matchCutCarryAlpha: 0,
  };
}

/**
 * Deterministic micro camera impact shake & flash triggered on key dramatic reveals.
 */
export function computeImpactShakeFrame(params: {
  slide: MathSlide;
  motionStyle: StageMotionPreset;
  slideElapsedSec: number;
  duration: number;
  cameraMode?: CameraMotionMode;
}): ImpactShakeFrame {
  const { slide, motionStyle, slideElapsedSec, duration, cameraMode = "auto" } = params;
  if (cameraMode === "off") {
    return { shakeX: 0, shakeY: 0, shakeRotDeg: 0, flashAlpha: 0 };
  }

  let triggerTime = -1;
  let power = 0;

  if (slide.layout === "find_mistake") {
    triggerTime = Math.min(duration * 0.52, 1.75);
    power = isImpactShakeMotion(motionStyle) ? 1.25 : 0.72;
  } else if (slide.layout === "challenge_outro" && slide.visualData?.challengeAnswer?.trim()) {
    triggerTime = 3.05;
    power = isImpactShakeMotion(motionStyle) ? 1.18 : 0.68;
  } else if (slide.layout === "radial_answer") {
    triggerTime = 0.22;
    power = isImpactShakeMotion(motionStyle) ? 1.05 : 0.45;
  } else if (
    slide.layout === "hero_hook" &&
    (motionStyle === "kinetic_slam" || motionStyle === "kinetic_pop" || motionStyle === "cinematic_burst")
  ) {
    triggerTime = 0.22;
    power = motionStyle === "kinetic_slam" ? 1.3 : 0.75;
  }

  if (triggerTime < 0) {
    return { shakeX: 0, shakeY: 0, shakeRotDeg: 0, flashAlpha: 0 };
  }

  const dt = slideElapsedSec - triggerTime;
  if (dt < 0 || dt > 0.48) {
    return { shakeX: 0, shakeY: 0, shakeRotDeg: 0, flashAlpha: 0 };
  }

  const decay = Math.exp(-dt * 11.5) * power;
  const shakeX = Math.sin(dt * 52) * 14 * decay;
  const shakeY = Math.cos(dt * 44) * 10 * decay;
  const shakeRotDeg = Math.sin(dt * 38) * 1.05 * decay;
  const flashAlpha = dt < 0.18 ? (1 - dt / 0.18) * 0.2 * Math.min(1.2, power) : 0;

  return { shakeX, shakeY, shakeRotDeg, flashAlpha };
}

/**
 * Stamp Slam kinetic entrance & moving spotlight sheen across Hero cards.
 */
export function computeStampSlamFrame(
  motionStyle: StageMotionPreset,
  slideElapsedSec: number
): StampSlamFrame {
  const isSlam = motionStyle === "kinetic_slam" || motionStyle === "kinetic_pop";
  const sheenPhase = clamp01((slideElapsedSec - 0.32) / 0.82);
  const sheenVisible = slideElapsedSec >= 0.32 && slideElapsedSec <= 1.2;

  if (!isSlam) {
    const pop = easeOutBack(clamp01(slideElapsedSec / 0.55));
    return {
      scale: 0.9 + 0.1 * pop,
      opacity: easeOutCubic(clamp01(slideElapsedSec / 0.42)),
      sheenPct: -35 + 180 * sheenPhase,
      sheenVisible,
    };
  }

  const slamT = clamp01(slideElapsedSec / 0.24);
  const settleT = clamp01((slideElapsedSec - 0.24) / 0.24);
  const scale =
    slideElapsedSec < 0.24
      ? 1.72 - 0.78 * easeOutExpo(slamT)
      : 0.94 + 0.06 * easeOutBack(settleT);
  return {
    scale,
    opacity: clamp01(slideElapsedSec / 0.12),
    sheenPct: -35 + 180 * sheenPhase,
    sheenVisible,
  };
}

/**
 * Real drop-and-bounce pan landing physics + dual-sided simultaneous term cancellation on Balance Scale.
 */
export function computeBalancePhysicsFrame(
  slideElapsedSec: number,
  duration: number,
  hasCancellation: boolean
): BalancePhysicsFrame {
  // Left pan drops at t=0.08..0.44, right pan drops at t=0.34..0.70
  const leftDropP = clamp01((slideElapsedSec - 0.08) / 0.36);
  const rightDropP = clamp01((slideElapsedSec - 0.34) / 0.36);

  const bounceOffset = (p: number) => {
    if (p >= 0.999) return 0;
    if (p < 0.65) {
      const f = p / 0.65;
      return -(1 - f * f) * 145;
    }
    const b = (p - 0.65) / 0.35;
    return -Math.sin(b * Math.PI) * 18;
  };

  const impactSquash = (p: number) => {
    if (p < 0.62 || p > 0.95) return 1;
    const s = (p - 0.62) / 0.33;
    return 1 - Math.sin(s * Math.PI) * 0.11;
  };

  const leftDropY = bounceOffset(leftDropP);
  const rightDropY = bounceOffset(rightDropP);
  const leftScaleY = impactSquash(leftDropP);
  const rightScaleY = impactSquash(rightDropP);

  // Two-phase physical beam response: dips left when left weight hits, rebounds right when right hits, then settles!
  let tiltRad = 0;
  if (slideElapsedSec >= 0.24 && slideElapsedSec < 0.6) {
    const t = slideElapsedSec - 0.24;
    tiltRad = -0.105 * Math.sin(Math.min(1, t / 0.36) * Math.PI);
  } else if (slideElapsedSec >= 0.52) {
    const t = slideElapsedSec - 0.52;
    tiltRad = Math.sin(t * 6.5) * 0.085 * Math.exp(-t * 2.4);
  }

  // Simultaneous symmetric term cancellation lift-off from both pans
  const cancelStart = Math.min(duration * 0.44, 1.35);
  const cancelT = hasCancellation ? clamp01((slideElapsedSec - cancelStart) / 0.95) : 0;
  const cancelSlashP = hasCancellation ? easeOutCubic(clamp01((slideElapsedSec - cancelStart) / 0.35)) : 0;
  const cancelLiftP = easeOutCubic(clamp01((cancelT - 0.22) / 0.78));
  const cancelFadeAlpha =
    hasCancellation && cancelT > 0.04 && cancelT < 0.98
      ? cancelT < 0.28
        ? easeOutCubic(cancelT / 0.28)
        : 1 - clamp01((cancelT - 0.52) / 0.46)
      : 0;

  const settledGlowAlpha =
    slideElapsedSec > 1.35 ? Math.min(0.85, (slideElapsedSec - 1.35) * 1.4) : 0;

  return {
    leftDropY,
    leftScaleY,
    rightDropY,
    rightScaleY,
    tiltRad,
    cancelLiftP,
    cancelFadeAlpha,
    cancelSlashP,
    settledGlowAlpha,
  };
}

/**
 * 3D Card Flip around Y-axis (mirrors seamlessly between CSS transform and Canvas 2D ctx.scale(scaleX, 1)).
 */
export function computeCardFlip3D(
  progress: number,
  startP = 0,
  durP = 0.25
): CardFlip3DFrame {
  const local = clamp01((progress - startP) / Math.max(0.05, durP));
  const ease = easeInOutSine(local);
  const angleRad = ease * Math.PI;
  const rawCos = Math.cos(angleRad);
  const showingBack = ease >= 0.5;
  const scaleX = Math.max(0.06, Math.abs(rawCos));
  const skewYDeg = (1 - scaleX) * (showingBack ? -6 : 6);
  const highlightRim = Math.sin(local * Math.PI);
  return { scaleX, skewYDeg, showingBack, highlightRim };
}

/**
 * Number Roll-up animation for pure numeric / simple variable=number final answers.
 * Returns a temporary animated string during roll-up, and null once finished so full KaTeX settles cleanly.
 */
export function computeRollupDisplayExpression(
  expr: string,
  elapsedSec: number,
  triggerSec = 0.08,
  rollDurationSec = 0.62
): string | null {
  const t = (elapsedSec - triggerSec) / Math.max(0.2, rollDurationSec);
  if (t <= 0 || t >= 0.98) return null;

  const trimmed = (expr || "").trim();
  const match = trimmed.match(/^(?:([a-zA-Z\u0621-\u064A])\s*=\s*)?(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;

  const prefix = match[1] ? `${match[1]} = ` : "";
  const rawNumStr = match[2];
  const target = Number(rawNumStr);
  if (!Number.isFinite(target) || Math.abs(target) < 4 || Math.abs(target) > 1_000_000) {
    return null;
  }

  const decimalMatch = rawNumStr.match(/\.(\d+)/);
  const decimals = decimalMatch ? decimalMatch[1].length : 0;
  const eased = easeOutExpo(t);
  const val = target * eased;
  const formatted = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
  return `${prefix}${formatted}`;
}

/**
 * Audio-reactive spectrum bars synced with voice pulse & time.
 */
export function computeAudioSpectrumBars(
  liveVoicePulse: number,
  elapsedSec: number,
  barCount = 16
): number[] {
  const baseAmp = clamp01(0.18 + liveVoicePulse * 0.92);
  const bars: number[] = [];
  const half = (barCount - 1) / 2;
  for (let i = 0; i < barCount; i++) {
    const centerFalloff = 1 - (Math.abs(i - half) / Math.max(1, half)) * 0.55;
    const wave =
      0.5 +
      0.32 * Math.sin(elapsedSec * 9.5 + i * 0.85) +
      0.18 * Math.cos(elapsedSec * 5.2 - i * 1.3);
    const val = clamp01(0.12 + baseAmp * centerFalloff * wave);
    bars.push(val);
  }
  return bars;
}

/**
 * Deterministic Smart Camera Pan & Zoom synchronized 1:1 between DOM preview and Canvas MP4 renderer.
 * Operates inside the central 1080x1920 virtual stage coordinate space around stageCenterY = 860.
 */
export function computeStageCameraFrame(params: {
  slide: MathSlide;
  motionStyle: StageMotionPreset;
  cameraMode?: CameraMotionMode;
  slideElapsedSec: number;
  duration: number;
  progress: number;
  stageCenterY?: number;
  morphFrame?: MorphFrameState;
  liveSolveFrame?: LiveSolveFrameState;
}): StageCameraFrame {
  const {
    slide,
    motionStyle,
    cameraMode = "auto",
    slideElapsedSec,
    duration,
    progress,
    stageCenterY = 860,
    morphFrame,
    liveSolveFrame,
  } = params;

  if (cameraMode === "off") {
    return { zoom: 1, focusX: 540, focusY: stageCenterY, translateX: 0, translateY: 0 };
  }

  const strongCamera =
    cameraMode === "on" ||
    motionStyle === "camera_focus" ||
    motionStyle === "cinematic_burst" ||
    motionStyle === "kinetic_slam";
  const subtleAutoCamera =
    motionStyle === "manim_glow" ||
    motionStyle === "pen_strike" ||
    motionStyle === "branch_cascade" ||
    motionStyle === "kinetic_pop" ||
    motionStyle === "calculus_riemann" ||
    motionStyle === "audio_reactive";

  // Keep smooth_glide calm unless cameraMode === "on"
  if (!strongCamera && !subtleAutoCamera && cameraMode !== "auto") {
    return { zoom: 1, focusX: 540, focusY: stageCenterY, translateX: 0, translateY: 0 };
  }

  const strength = strongCamera ? 1.0 : subtleAutoCamera ? 0.65 : 0.42;
  let targetZoom = 1;
  let focusX = 540;
  let focusY = stageCenterY;

  if (slide.layout === "equation_morph" && morphFrame) {
    const activeRow =
      morphFrame.rows[
        morphFrame.phase === "highlight"
          ? morphFrame.transIdx
          : Math.min(morphFrame.rows.length - 1, morphFrame.transIdx + 1)
      ];
    const isSettlingFinal =
      morphFrame.transIdx >= morphFrame.stages.length - 2 && morphFrame.localP >= 0.72;
    if (isSettlingFinal) {
      targetZoom = 1 + 0.025 * strength;
      focusX = 540;
      focusY = stageCenterY;
    } else if (morphFrame.showFlight && morphFrame.phase === "flight") {
      targetZoom = 1 + 0.095 * strength;
      focusX = 540 + (morphFrame.flyX - 540) * 0.24;
      focusY = morphFrame.flyY;
    } else if (activeRow) {
      targetZoom = 1 + 0.075 * strength;
      focusX = 540;
      focusY = activeRow.centerY;
    }
  } else if (slide.layout === "live_solve" && liveSolveFrame) {
    const activeRow = liveSolveFrame.rows[liveSolveFrame.activeStepIndex];
    const isFinalSettled = activeRow?.isFinalAnswer && activeRow.finalBoxP >= 0.75;
    if (isFinalSettled) {
      targetZoom = 1 + 0.02 * strength;
      focusX = 540;
      focusY = stageCenterY;
    } else if (activeRow) {
      targetZoom = 1 + 0.08 * strength;
      const penLead = activeRow.penActive ? (activeRow.writeP - 0.5) * 90 : 0;
      focusX = 540 + penLead;
      focusY = activeRow.exprCenterY - liveSolveFrame.scrollOffsetY;
    }
  } else if (slide.layout === "find_mistake") {
    const mistakeIdx = slide.visualData?.mistakeLineIndex ?? 1;
    const revealAt = Math.min(duration * 0.52, 1.75);
    const mistakeRy = stageCenterY - 125 + mistakeIdx * 160;
    if (slideElapsedSec >= revealAt) {
      const since = slideElapsedSec - revealAt;
      const focusWindow = since < 1.8 ? Math.sin(Math.min(1, since / 1.8) * Math.PI) : 0.25;
      targetZoom = 1 + 0.095 * strength * focusWindow;
      focusY = stageCenterY + (mistakeRy - stageCenterY) * 0.65 * focusWindow;
    } else {
      targetZoom = 1 + 0.03 * strength * easeInOutSine(slideElapsedSec / Math.max(0.5, revealAt));
    }
  } else if (slide.layout === "steps_list") {
    const stepCount = slide.steps?.length || 1;
    const rowGap = stepCount >= 6 ? 108 : stepCount >= 5 ? 118 : stepCount === 4 ? 130 : 158;
    const startY =
      stepCount >= 6 ? 482 : stepCount >= 5 ? 492 : stepCount === 4 ? 534 : stageCenterY - 220;
    const activeIdx = Math.min(stepCount - 1, Math.floor(slideElapsedSec / 0.65));
    const activeRy = startY + activeIdx * rowGap + 55;
    const settleFade = 1 - easeOutCubic((progress - 0.78) / 0.22);
    targetZoom = 1 + 0.065 * strength * settleFade;
    focusY = stageCenterY + (activeRy - stageCenterY) * 0.45 * settleFade;
  } else if (
    slide.layout === "right_triangle" ||
    slide.layout === "area_model" ||
    slide.layout === "geometry_angles" ||
    slide.layout === "fraction_circle" ||
    slide.layout === "animated_diagram" ||
    slide.layout === "term_breakdown" ||
    slide.layout === "quadratic_cross" ||
    slide.layout === "balance_scale"
  ) {
    const arch = Math.sin(clamp01(progress) * Math.PI);
    targetZoom = 1 + 0.085 * strength * arch;
    focusY = stageCenterY - 68 * arch;
    focusX = 540 + Math.sin(progress * Math.PI * 1.5) * 18 * strength;
  } else if (slide.layout === "radial_answer" || slide.layout === "challenge_outro") {
    const settleBeat = progress < 0.72 ? easeInOutSine(progress / 0.72) : 1 - (progress - 0.72) * 0.45;
    targetZoom = 1 + 0.075 * strength * settleBeat;
    focusY = stageCenterY - 35 * settleBeat;
  } else if (slide.layout === "split_compare") {
    const topPhase = slideElapsedSec < 0.85;
    const shift = topPhase ? -135 : 85;
    const wave = easeInOutSine(Math.min(1, slideElapsedSec / 1.2));
    targetZoom = 1 + 0.065 * strength * (1 - clamp01((progress - 0.78) / 0.22));
    focusY = stageCenterY + shift * 0.45 * wave;
  } else {
    // Gentle cinematic breath for hero_hook / step_equation / others
    const breathe = Math.sin(clamp01(progress) * Math.PI);
    targetZoom = 1 + 0.048 * strength * breathe;
  }

  // Smooth fade-in from 1.0 during first 0.28s so slide transitions don't snap
  const introBlend = easeOutCubic(slideElapsedSec / 0.28);
  const zoom = clamp(1 + (targetZoom - 1) * introBlend, 1, 1.12);
  const clampedFx = clamp(540 + (focusX - 540) * introBlend, 445, 635);
  const clampedFy = clamp(stageCenterY + (focusY - stageCenterY) * introBlend, 665, 1055);

  const translateX = (540 - clampedFx) * (zoom - 1) * 1.15;
  const translateY = (stageCenterY - clampedFy) * (zoom - 1) * 1.15;

  return {
    zoom,
    focusX: clampedFx,
    focusY: clampedFy,
    translateX: clamp(translateX, -58, 58),
    translateY: clamp(translateY, -82, 82),
  };
}

/**
 * Deterministic burst rings + radial spark particles for Hero Answer reveals.
 */
export function computeAnswerBurstFrame(
  cx: number,
  cy: number,
  triggerProgress: number,
  intensity = 1,
  seedOffset = 0
): AnswerBurstFrame {
  const p = clamp01(triggerProgress);
  if (p <= 0.01 || p >= 0.99 || intensity <= 0.05) {
    return {
      active: false,
      progress: p,
      ring1Radius: 0,
      ring1Alpha: 0,
      ring2Radius: 0,
      ring2Alpha: 0,
      particles: [],
    };
  }

  const ease = easeOutCubic(p);
  const fade = 1 - Math.pow(p, 1.35);
  const ring1Radius = (75 + 245 * ease) * Math.min(1.2, 0.85 + intensity * 0.25);
  const ring2Radius = (35 + 185 * easeOutCubic(Math.max(0, p - 0.1) / 0.9)) * Math.min(1.2, 0.85 + intensity * 0.25);

  const count = 16;
  const particles: BurstParticle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = ((i / count) * Math.PI * 2) + ((seedOffset % 7) * 0.14);
    const speedMult = i % 2 === 0 ? 1.0 : 0.72;
    const dist = (68 + 230 * ease * speedMult) * Math.min(1.25, 0.88 + intensity * 0.22);
    const radius = (i % 3 === 0 ? 10 : 7) * (1 - p * 0.65);
    particles.push({
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist,
      radius,
      alpha: fade * (i % 2 === 0 ? 0.92 : 0.68) * Math.min(1, intensity),
      useSecondary: i % 3 === 1,
    });
  }

  return {
    active: true,
    progress: p,
    ring1Radius,
    ring1Alpha: fade * 0.55 * Math.min(1, intensity),
    ring2Radius,
    ring2Alpha: Math.max(0, fade * 0.42 * (p > 0.1 ? 1 : 0)) * Math.min(1, intensity),
    particles,
  };
}

/**
 * Progressive pen writing + slanted cancellation slash timing for step cards & equations.
 */
export function computeStepWritingState(
  stepIdx: number,
  slideElapsedSec: number,
  motionStyle: StageMotionPreset,
  delaySec?: number,
  writeDurSec = 0.56
): StepWritingOverlayState {
  const enabled = shouldEnablePenWriting(motionStyle);
  const start = delaySec ?? stepIdx * 0.45;
  if (!enabled) {
    return {
      enabled: false,
      revealP: 1,
      penActive: false,
      penBobY: 0,
      penProgressRatio: 1,
      slashP: slideElapsedSec >= start + 0.35 ? easeOutCubic((slideElapsedSec - (start + 0.35)) / 0.34) : 0,
    };
  }
  const localT = clamp01((slideElapsedSec - start) / Math.max(0.25, writeDurSec));
  const revealP = easeOutCubic(localT);
  const penActive = localT > 0.04 && localT < 0.96;
  const penBobY = penActive ? Math.sin(localT * Math.PI * 6) * 4 : 0;
  const slashP = easeOutCubic((slideElapsedSec - (start + writeDurSec * 0.72)) / 0.34);

  return {
    enabled: true,
    revealP,
    penActive,
    penBobY,
    penProgressRatio: revealP,
    slashP,
  };
}
