import type { LongDivisionData, LongDivisionStep, MathSlide } from "../types";

const ARABIC_TO_LATIN_DIGITS: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
};

export function toCleanPositiveIntString(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const normalized = raw
    .replace(/[٠-٩]/g, (d) => ARABIC_TO_LATIN_DIGITS[d] ?? d)
    .replace(/[^0-9]/g, "")
    .replace(/^0+(?=\d)/, "");
  return normalized || fallback;
}

export interface ComputedLongDivisionCycle extends LongDivisionStep {
  index: number;
  startCol: number;
  endCol: number;
  partialVal: number;
  quotientVal: number;
  productVal: number;
  remainderVal: number;
  bringDownCol: number | null;
}

export interface ComputedLongDivisionResult {
  dividend: string;
  divisor: string;
  quotient: string;
  finalRemainder: string;
  cycles: ComputedLongDivisionCycle[];
}

export function computeExactLongDivision(
  dividendInput: string,
  divisorInput: string
): ComputedLongDivisionResult {
  const dividend = toCleanPositiveIntString(dividendInput, "852").slice(0, 5);
  let divisor = toCleanPositiveIntString(divisorInput, "4").slice(0, 3);
  if (Number(divisor) <= 0) divisor = "4";

  const divisorVal = Number(divisor);
  const digits = dividend.split("");
  const D = digits.length;

  // Find initial prefix >= divisorVal (or entire dividend if dividend < divisorVal)
  let endCol = 0;
  let partialStr = digits[0];
  while (endCol < D - 1 && Number(partialStr) < divisorVal) {
    endCol++;
    partialStr += digits[endCol];
  }

  const cycles: ComputedLongDivisionCycle[] = [];
  let startCol = 0;
  let quotientStr = "";
  let currentPartialStr = partialStr;

  while (endCol < D) {
    const partialVal = Number(currentPartialStr);
    const qDigit = Math.floor(partialVal / divisorVal);
    const prodVal = qDigit * divisorVal;
    const remVal = partialVal - prodVal;
    const hasNext = endCol + 1 < D;
    const bringDownDigit = hasNext ? digits[endCol + 1] : undefined;
    const bringDownCol = hasNext ? endCol + 1 : null;

    quotientStr += String(qDigit);

    const noteParts = [
      `${partialVal} ÷ ${divisorVal} = ${qDigit}`,
      `ثم ${qDigit} × ${divisorVal} = ${prodVal}`,
      `نطرح والباقي ${remVal}`,
    ];
    if (bringDownDigit !== undefined) {
      noteParts.push(`ننزل ${bringDownDigit}`);
    }

    cycles.push({
      index: cycles.length,
      startCol,
      endCol,
      partialDividend: currentPartialStr,
      quotientDigit: String(qDigit),
      product: String(prodVal),
      remainder: String(remVal),
      bringDownDigit,
      partialVal,
      quotientVal: qDigit,
      productVal: prodVal,
      remainderVal: remVal,
      bringDownCol,
      note: noteParts.join("، "),
    });

    if (!hasNext) {
      break;
    }

    endCol++;
    const remDigits = String(remVal);
    startCol = remVal === 0 ? endCol : Math.max(0, endCol - remDigits.length);
    currentPartialStr = remVal === 0 ? digits[endCol] : `${remVal}${digits[endCol]}`;
  }

  const finalRemainder =
    cycles.length > 0 ? cycles[cycles.length - 1].remainder : "0";

  return {
    dividend,
    divisor,
    quotient: quotientStr || "0",
    finalRemainder,
    cycles,
  };
}

export function extractDivisionOperandsFromExpr(expr?: string): {
  dividend: string;
  divisor: string;
} | null {
  if (!expr) return null;
  const normalized = expr.replace(/[٠-٩]/g, (d) => ARABIC_TO_LATIN_DIGITS[d] ?? d);
  const m = normalized.match(/(\d{2,5})\s*(?:÷|\/|\\div)\s*(\d{1,3})/);
  if (!m) return null;
  const dividend = m[1];
  const divisor = Number(m[2]) > 0 ? m[2] : "4";
  return { dividend, divisor };
}

export function resolveLongDivisionData(slide: MathSlide): ComputedLongDivisionResult {
  const ld = slide.visualData?.longDivision;
  const fromExpr = extractDivisionOperandsFromExpr(slide.mainExpression);
  const rawDividend = ld?.dividend || fromExpr?.dividend || "852";
  const rawDivisor = ld?.divisor || fromExpr?.divisor || "4";

  const computed = computeExactLongDivision(rawDividend, rawDivisor);

  // Preserve custom AI/user Arabic notes when cycle count matches
  if (ld?.steps && ld.steps.length === computed.cycles.length) {
    computed.cycles.forEach((cyc, i) => {
      const customNote = ld.steps?.[i]?.note?.trim();
      if (customNote) {
        cyc.note = customNote;
      }
    });
  }

  return computed;
}

export function buildLongDivisionDataObject(dividendInput: string, divisorInput: string): LongDivisionData {
  const res = computeExactLongDivision(dividendInput, divisorInput);
  return {
    dividend: res.dividend,
    divisor: res.divisor,
    quotient: res.quotient,
    finalRemainder: res.finalRemainder,
    steps: res.cycles.map((c) => ({
      partialDividend: c.partialDividend,
      quotientDigit: c.quotientDigit,
      product: c.product,
      remainder: c.remainder,
      bringDownDigit: c.bringDownDigit,
      note: c.note,
    })),
  };
}

export type LongDivisionOpPhase = "divide" | "multiply" | "subtract" | "bring_down" | "done";

export interface LongDivisionCycleFrame {
  cycle: ComputedLongDivisionCycle;
  started: boolean;
  isActive: boolean;
  isCompleted: boolean;
  divideP: number;
  multiplyP: number;
  subtractP: number;
  bringDownP: number;
}

export interface LongDivisionFrameState {
  data: ComputedLongDivisionResult;
  boardLeft: number;
  boardTop: number;
  boardWidth: number;
  boardHeight: number;
  boardBottom: number;
  cellW: number;
  rowStepY: number;
  tableauStartX: number;
  tableauTopY: number;
  divisorAreaWidth: number;
  dividendStartX: number;
  quotientY: number;
  dividendY: number;
  bracketRevealP: number;
  activeCycleIndex: number;
  activeOpPhase: LongDivisionOpPhase;
  statusBannerText: string;
  finalSummaryText: string;
  finalAnswerP: number;
  scrollOffsetY: number;
  cycles: LongDivisionCycleFrame[];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 3);
}

export function computeLongDivisionFrame(
  slide: MathSlide,
  slideElapsedSec: number,
  duration: number
): LongDivisionFrameState {
  const data = resolveLongDivisionData(slide);
  const safeDuration = Math.max(2.5, duration);
  const N = Math.max(1, data.cycles.length);

  const boardLeft = 72;
  const boardWidth = 936;
  const boardTop = 342;
  const boardHeight = 875;
  const boardBottom = boardTop + boardHeight;

  const D = data.dividend.length;
  const K = data.divisor.length;

  const cellW = D >= 5 ? 74 : D === 4 ? 82 : 90;
  const rowStepY = N >= 4 ? 66 : 74;
  const divisorAreaWidth = Math.max(92, K * cellW * 0.72 + 46);
  const totalTableauW = divisorAreaWidth + 32 + D * cellW;
  const tableauStartX = Math.round(540 - totalTableauW / 2);
  const dividendStartX = tableauStartX + divisorAreaWidth + 32;

  const tableauTopY = boardTop + 148;
  const quotientY = tableauTopY;
  const dividendY = tableauTopY + rowStepY;

  const bracketRevealP = easeOutCubic(slideElapsedSec / 0.42);

  const timelineStart = Math.min(0.42, safeDuration * 0.08);
  const timelineEnd = Math.max(timelineStart + 1.2, safeDuration * 0.90);
  const timelineSpan = timelineEnd - timelineStart;

  const weights = data.cycles.map((c) => (c.bringDownDigit !== undefined ? 1.15 : 0.92));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  const windows: { start: number; end: number }[] = [];
  let cursor = timelineStart;
  for (let i = 0; i < N; i++) {
    const span = (weights[i] / totalWeight) * timelineSpan;
    windows.push({ start: cursor, end: cursor + span });
    cursor += span;
  }

  let activeCycleIndex = 0;
  let activeOpPhase: LongDivisionOpPhase = "divide";

  const cycles: LongDivisionCycleFrame[] = [];
  for (let i = 0; i < data.cycles.length; i++) {
    const cycle = data.cycles[i];
    const win = windows[i];
    const span = Math.max(0.3, win.end - win.start);
    const started = slideElapsedSec >= win.start;
    const localP = clamp01((slideElapsedSec - win.start) / span);
    const isCompleted = slideElapsedSec >= win.end;
    const isActive = started && !isCompleted;

    if (started) {
      activeCycleIndex = i;
    }

    const divideP = started ? easeOutCubic(localP / 0.26) : 0;
    const multiplyP = started ? easeOutCubic((localP - 0.26) / 0.26) : 0;
    const subtractP = started ? easeOutCubic((localP - 0.52) / 0.26) : 0;
    const bringDownP =
      started && cycle.bringDownDigit !== undefined
        ? easeOutCubic((localP - 0.78) / 0.22)
        : 0;

    if (isActive) {
      if (localP < 0.28) activeOpPhase = "divide";
      else if (localP < 0.54) activeOpPhase = "multiply";
      else if (localP < 0.80 || cycle.bringDownDigit === undefined) activeOpPhase = "subtract";
      else activeOpPhase = "bring_down";
    }

    cycles.push({
      cycle,
      started,
      isActive,
      isCompleted,
      divideP,
      multiplyP,
      subtractP,
      bringDownP,
    });
  }

  const allDone = slideElapsedSec >= timelineEnd;
  if (allDone) {
    activeOpPhase = "done";
  }

  const finalAnswerP = allDone ? easeOutCubic((slideElapsedSec - timelineEnd) / Math.max(0.25, safeDuration * 0.08)) : 0;

  // Smooth pan if vertical cascade exceeds the visible board window
  // Each cycle takes 2 rows (product row + remainder row) below dividendY
  const activeEndRowY = dividendY + (activeCycleIndex + 1) * 2 * rowStepY + 56;
  const visibleBottomLimit = boardBottom - 26;
  let scrollOffsetY = 0;
  if (activeEndRowY > visibleBottomLimit) {
    const targetScroll = activeEndRowY - visibleBottomLimit;
    const prevEndRowY = dividendY + activeCycleIndex * 2 * rowStepY + 56;
    const prevScroll = Math.max(0, prevEndRowY - visibleBottomLimit);
    const win = windows[activeCycleIndex];
    const panP = activeCycleIndex > 0 ? easeOutCubic(clamp01((slideElapsedSec - win.start) / 0.35)) : 1;
    scrollOffsetY = prevScroll + (targetScroll - prevScroll) * panP;
  }

  const activeCycle = data.cycles[activeCycleIndex] || data.cycles[0];
  let statusBannerText = "";
  if (activeOpPhase === "divide") {
    statusBannerText = `1) اقسم: ${activeCycle.partialDividend} ÷ ${data.divisor} = ${activeCycle.quotientDigit}`;
  } else if (activeOpPhase === "multiply") {
    statusBannerText = `2) اضرب: ${activeCycle.quotientDigit} × ${data.divisor} = ${activeCycle.product}`;
  } else if (activeOpPhase === "subtract") {
    statusBannerText = `3) اطرح: ${activeCycle.partialVal} − ${activeCycle.productVal} = ${activeCycle.remainder}`;
  } else if (activeOpPhase === "bring_down" && activeCycle.bringDownDigit !== undefined) {
    statusBannerText = `4) أنزل الرقم ${activeCycle.bringDownDigit} لنُكمل القسمة`;
  } else {
    statusBannerText =
      Number(data.finalRemainder) > 0
        ? `الناتج = ${data.quotient}  (والباقي ${data.finalRemainder})`
        : `${data.dividend} ÷ ${data.divisor} = ${data.quotient} ✓`;
  }

  const finalSummaryText =
    Number(data.finalRemainder) > 0
      ? `${data.dividend} ÷ ${data.divisor} = ${data.quotient} (الباقي ${data.finalRemainder})`
      : `${data.dividend} ÷ ${data.divisor} = ${data.quotient}`;

  return {
    data,
    boardLeft,
    boardTop,
    boardWidth,
    boardHeight,
    boardBottom,
    cellW,
    rowStepY,
    tableauStartX,
    tableauTopY,
    divisorAreaWidth,
    dividendStartX,
    quotientY,
    dividendY,
    bracketRevealP,
    activeCycleIndex,
    activeOpPhase,
    statusBannerText,
    finalSummaryText,
    finalAnswerP,
    scrollOffsetY,
    cycles,
  };
}
