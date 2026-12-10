import type { LiveSolveStep, MathSlide } from "../types";

export interface LiveSolveRowState {
  step: LiveSolveStep;
  index: number;
  topY: number;
  height: number;
  centerY: number;
  exprCenterY: number;
  propertyY: number;
  exprFontSize: number;
  started: boolean;
  isActive: boolean;
  isCompleted: boolean;
  isFinalAnswer: boolean;
  rowOpacity: number;
  writeP: number;
  penActive: boolean;
  penBobY: number;
  propertyP: number;
  crossP: number;
  finalBoxP: number;
}

export interface LiveSolveFrameState {
  question: string;
  questionTop: number;
  questionHeight: number;
  questionRevealP: number;
  questionUnderlineP: number;
  sheetTop: number;
  sheetHeight: number;
  sheetBottom: number;
  scrollOffsetY: number;
  rows: LiveSolveRowState[];
  activeStepIndex: number;
  activePropertyText: string;
  activeNoteText: string;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(x: number): number {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function resolveLiveSolveSteps(slide: MathSlide): LiveSolveStep[] {
  const raw = (slide.visualData?.liveSolveSteps || []).filter(
    (st) => st && typeof st.expr === "string" && st.expr.trim().length > 0
  );
  if (raw.length >= 2) return raw.slice(0, 7);

  // Fallback from morphStages if user converted from equation_morph
  const morphs = (slide.visualData?.morphStages || []).filter(
    (m) => m && typeof m.expr === "string" && m.expr.trim().length > 0
  );
  if (morphs.length >= 2) {
    return morphs.slice(0, 7).map((m, idx) => ({
      expr: m.expr,
      propertyLabel: m.note || "",
      note: m.note || "",
      spokenCue: m.spokenCue || "",
      accentPart: m.toToken || m.movingToken || "",
      crossOutPart: m.motionType === "cancel_merge" ? m.movingToken || "" : "",
      isFinalAnswer: idx === morphs.length - 1,
    }));
  }

  // Fallback from steps_list
  if (slide.steps && slide.steps.length >= 2) {
    return slide.steps.slice(0, 7).map((st, idx) => ({
      expr: st.expr,
      propertyLabel: st.note,
      note: st.note,
      spokenCue: st.spokenCue || "",
      isFinalAnswer: idx === slide.steps!.length - 1,
    }));
  }

  const firstExpr = (slide.mainExpression || "2x + 4 = 14").trim();
  const secondExpr = (slide.secondaryExpression || "x = 5").trim();
  return [
    {
      expr: firstExpr,
      propertyLabel: "كتابة المعطى وتحديد المطلوب",
      accentPart: slide.accentPart || "",
      crossOutPart: slide.crossOutPart || "",
    },
    {
      expr: secondExpr !== firstExpr ? secondExpr : "x = 5",
      propertyLabel: slide.badgeText || "التبسيط والوصول للحل",
      isFinalAnswer: true,
    },
  ];
}

export function computeLiveSolveFrame(
  slide: MathSlide,
  slideElapsedSec: number,
  duration: number
): LiveSolveFrameState {
  const steps = resolveLiveSolveSteps(slide);
  const N = steps.length;
  const safeDuration = Math.max(2.0, duration);

  const question =
    (slide.visualData?.liveSolveQuestion || slide.mainExpression || slide.title || "حل المسألة").trim();

  const questionTop = 344;
  const questionHeight = 148;
  const questionRevealP = easeOutCubic(slideElapsedSec / 0.3);
  const questionUnderlineP = easeOutCubic((slideElapsedSec - 0.1) / 0.36);

  const sheetTop = 510;
  const sheetHeight = 790;
  const sheetBottom = sheetTop + sheetHeight;

  const rowHeight = N <= 3 ? 196 : N === 4 ? 164 : 154;
  const rowGap = N <= 3 ? 34 : N === 4 ? 22 : 20;
  const exprFontSize = N <= 3 ? 52 : N === 4 ? 46 : 42;

  // Allocate writing timeline proportionally across [0.36s .. duration * 0.92]
  const timelineStart = Math.min(0.36, safeDuration * 0.08);
  const timelineEnd = Math.max(timelineStart + 1.0, safeDuration * 0.92);
  const timelineSpan = timelineEnd - timelineStart;

  const weights = steps.map((st) => {
    const hasProp = Boolean((st.propertyLabel || st.note || "").trim());
    const hasCross = Boolean((st.crossOutPart || "").trim());
    const cueWords = (st.spokenCue || "").trim().split(/\s+/).filter(Boolean).length;
    const cueWeight = cueWords > 0 ? cueWords * 4.5 : 0;
    return Math.max(
      12,
      st.expr.trim().length * 0.85 + (hasProp ? 10 : 0) + (hasCross ? 8 : 0) + cueWeight
    );
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  const windows: { start: number; end: number }[] = [];
  let tCursor = timelineStart;
  for (let i = 0; i < N; i++) {
    const span = (weights[i] / totalWeight) * timelineSpan;
    windows.push({ start: tCursor, end: tCursor + span });
    tCursor += span;
  }

  const hasExplicitFinal = steps.some((st) => Boolean(st.isFinalAnswer));

  let activeStepIndex = 0;
  const rows: LiveSolveRowState[] = [];
  let yCursor = sheetTop + 26;

  for (let i = 0; i < N; i++) {
    const step = steps[i];
    const win = windows[i];
    const span = Math.max(0.25, win.end - win.start);
    const started = slideElapsedSec >= win.start;
    const localP = clamp01((slideElapsedSec - win.start) / span);

    if (started) {
      activeStepIndex = i;
    }

    const rowOpacity = started ? easeOutCubic(localP / 0.14) : 0;
    const writeP = started ? easeInOutCubic(localP / 0.62) : 0;
    const penActive = started && writeP > 0.015 && writeP < 0.985;
    const penBobY = penActive ? Math.sin(writeP * Math.PI * 12) * 5.5 : 0;
    const propertyP = started ? easeOutCubic((localP - 0.36) / 0.32) : 0;
    const crossP =
      started && step.crossOutPart?.trim() ? easeOutCubic((localP - 0.62) / 0.24) : 0;

    const isFinalAnswer = hasExplicitFinal ? Boolean(step.isFinalAnswer) : i === N - 1;
    const finalBoxP = isFinalAnswer && started ? easeOutCubic((localP - 0.72) / 0.24) : 0;

    const topY = yCursor;
    const centerY = topY + rowHeight / 2;
    const hasProperty = Boolean((step.propertyLabel || step.note || "").trim());
    const exprCenterY = hasProperty ? topY + rowHeight * 0.42 : centerY;
    const propertyY = topY + rowHeight * 0.80;

    rows.push({
      step,
      index: i,
      topY,
      height: rowHeight,
      centerY,
      exprCenterY,
      propertyY,
      exprFontSize,
      started,
      isActive: started && (slideElapsedSec <= win.end || i === N - 1),
      isCompleted: slideElapsedSec >= win.end,
      isFinalAnswer,
      rowOpacity,
      writeP,
      penActive,
      penBobY,
      propertyP,
      crossP,
      finalBoxP,
    });

    yCursor += rowHeight + rowGap;
  }

  // Smooth auto-pan scroll so 5-7 step live derivations stay cleanly framed without clipping
  const activeRow = rows[activeStepIndex] || rows[0];
  let scrollOffsetY = 0;
  if (activeRow) {
    const activeBottom = activeRow.topY + activeRow.height + 24;
    const targetScroll = Math.max(0, activeBottom - sheetBottom);
    if (activeStepIndex > 0 && targetScroll > 0) {
      const prevRow = rows[activeStepIndex - 1];
      const prevBottom = prevRow.topY + prevRow.height + 24;
      const prevScroll = Math.max(0, prevBottom - sheetBottom);
      const win = windows[activeStepIndex];
      const enterPan = easeOutCubic(clamp01((slideElapsedSec - win.start) / 0.38));
      scrollOffsetY = prevScroll + (targetScroll - prevScroll) * enterPan;
    } else {
      scrollOffsetY = targetScroll;
    }
  }

  const activeStep = steps[activeStepIndex] || steps[0];
  const activePropertyText = (activeStep?.propertyLabel || "").trim();
  const activeNoteText = (activeStep?.note || activeStep?.propertyLabel || slide.badgeText || "").trim();

  return {
    question,
    questionTop,
    questionHeight,
    questionRevealP,
    questionUnderlineP,
    sheetTop,
    sheetHeight,
    sheetBottom,
    scrollOffsetY,
    rows,
    activeStepIndex,
    activePropertyText,
    activeNoteText,
  };
}
