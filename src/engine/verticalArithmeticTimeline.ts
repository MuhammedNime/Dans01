import type { MathSlide, VerticalArithmeticData, VerticalArithmeticOp } from "../types";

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

function cleanPositiveInt(raw: string | undefined, fallback: string, maxLen = 5): string {
  if (!raw) return fallback;
  const normalized = raw
    .replace(/[٠-٩]/g, (d) => ARABIC_TO_LATIN_DIGITS[d] ?? d)
    .replace(/[^0-9]/g, "")
    .replace(/^0+(?=\d)/, "");
  return (normalized || fallback).slice(0, maxLen);
}

export function extractVerticalOperands(expr?: string): {
  op: VerticalArithmeticOp;
  operandA: string;
  operandB: string;
} | null {
  if (!expr) return null;
  const norm = expr
    .replace(/[٠-٩]/g, (d) => ARABIC_TO_LATIN_DIGITS[d] ?? d)
    .replace(/−|–/g, "-");
  const addMatch = norm.match(/(\d{1,5})\s*\+\s*(\d{1,5})/);
  if (addMatch) {
    return { op: "add", operandA: addMatch[1], operandB: addMatch[2] };
  }
  const subMatch = norm.match(/(\d{1,5})\s*-\s*(\d{1,5})/);
  if (subMatch) {
    const a = Number(subMatch[1]);
    const b = Number(subMatch[2]);
    return {
      op: "sub",
      operandA: a >= b ? subMatch[1] : subMatch[2],
      operandB: a >= b ? subMatch[2] : subMatch[1],
    };
  }
  const mulMatch = norm.match(/(\d{1,4})\s*(?:×|\*|\\times|\\cdot)\s*(\d{1,3})/);
  if (mulMatch) {
    return { op: "mul", operandA: mulMatch[1], operandB: mulMatch[2] };
  }
  return null;
}

export interface VerticalBorrowMutation {
  col: number;
  oldDigit: string;
  newDisplay: string;
}

export interface VerticalAddSubColumnStep {
  index: number;
  col: number; // 0 = leftmost, totalCols - 1 = ones column
  colNameAr: string;
  digitA: number;
  digitB: number;
  carryIn: number;
  carryOut: number;
  effectiveTop: string;
  resultDigit: string;
  borrowMutations: VerticalBorrowMutation[];
  note: string;
}

export interface VerticalMulPartialRow {
  bDigitIdx: number; // 0 = ones of B, 1 = tens of B...
  bDigit: number;
  shiftedResult: string; // e.g. "204" or "680"
  colsRightAligned: string[]; // padded length totalCols
  note: string;
}

export interface ComputedVerticalArithmetic {
  op: VerticalArithmeticOp;
  opSymbol: "+" | "−" | "×";
  operandA: string;
  operandB: string;
  result: string;
  totalCols: number;
  paddedA: string[];
  paddedB: string[];
  addSubSteps: VerticalAddSubColumnStep[];
  mulPartialRows: VerticalMulPartialRow[];
  finalSumCols: string[];
  extraCarryCol0?: string;
}

const PLACE_NAMES_AR = ["الآحاد", "العشرات", "المئات", "الآلاف", "عشرات الآلاف", "مئات الآلاف"];

export function computeExactVerticalArithmetic(
  opInput: VerticalArithmeticOp | undefined,
  aInput: string | undefined,
  bInput: string | undefined
): ComputedVerticalArithmetic {
  const op: VerticalArithmeticOp = opInput === "sub" || opInput === "mul" ? opInput : "add";
  let aStr = cleanPositiveInt(aInput, op === "sub" ? "502" : op === "mul" ? "34" : "487", op === "mul" ? 4 : 5);
  let bStr = cleanPositiveInt(bInput, op === "sub" ? "187" : op === "mul" ? "26" : "365", op === "mul" ? 3 : 5);

  let aNum = Number(aStr);
  let bNum = Number(bStr);

  if (op === "sub" && aNum < bNum) {
    const tmp = aStr;
    aStr = bStr;
    bStr = tmp;
    aNum = Number(aStr);
    bNum = Number(bStr);
  }

  const resultNum = op === "add" ? aNum + bNum : op === "sub" ? aNum - bNum : aNum * bNum;
  const result = String(resultNum);
  const opSymbol = op === "add" ? "+" : op === "sub" ? "−" : "×";

  const totalCols = Math.max(aStr.length, bStr.length, result.length);
  const padToCols = (s: string): string[] => {
    const pad = totalCols - s.length;
    return [...Array(Math.max(0, pad)).fill(""), ...s.split("")];
  };

  const paddedA = padToCols(aStr);
  const paddedB = padToCols(bStr);
  const finalSumCols = padToCols(result);

  if (op === "add") {
    const steps: VerticalAddSubColumnStep[] = [];
    let carry = 0;
    const minOperandCols = Math.max(aStr.length, bStr.length);
    for (let place = 0; place < minOperandCols; place++) {
      const col = totalCols - 1 - place;
      const dA = Number(paddedA[col] || "0");
      const dB = Number(paddedB[col] || "0");
      const sum = dA + dB + carry;
      const resDigit = sum % 10;
      const nextCarry = Math.floor(sum / 10);
      const placeName = PLACE_NAMES_AR[place] || `الخانة ${place + 1}`;
      const exprText = carry > 0 ? `${carry} + ${dA} + ${dB} = ${sum}` : `${dA} + ${dB} = ${sum}`;
      const note =
        nextCarry > 0
          ? `${placeName}: ${exprText} ← نكتب ${resDigit} ونحمل ${nextCarry}`
          : `${placeName}: ${exprText}`;

      steps.push({
        index: steps.length,
        col,
        colNameAr: placeName,
        digitA: dA,
        digitB: dB,
        carryIn: carry,
        carryOut: nextCarry,
        effectiveTop: String(dA),
        resultDigit: String(resDigit),
        borrowMutations: [],
        note,
      });
      carry = nextCarry;
    }

    let extraCarryCol0: string | undefined;
    if (carry > 0) {
      extraCarryCol0 = String(carry);
      steps.push({
        index: steps.length,
        col: 0,
        colNameAr: "الحمل الأخير",
        digitA: 0,
        digitB: 0,
        carryIn: carry,
        carryOut: 0,
        effectiveTop: String(carry),
        resultDigit: String(carry),
        borrowMutations: [],
        note: `نُنزل الحمل الأخير ${carry} في الناتج ليصبح ${result}`,
      });
    }

    return {
      op,
      opSymbol,
      operandA: aStr,
      operandB: bStr,
      result,
      totalCols,
      paddedA,
      paddedB,
      addSubSteps: steps,
      mulPartialRows: [],
      finalSumCols,
      extraCarryCol0,
    };
  }

  if (op === "sub") {
    const workingTop = paddedA.map((ch) => (ch === "" ? 0 : Number(ch)));
    const firstActiveCol = totalCols - aStr.length;
    const steps: VerticalAddSubColumnStep[] = [];

    for (let place = 0; place < aStr.length; place++) {
      const col = totalCols - 1 - place;
      const dB = Number(paddedB[col] || "0");
      const mutations: VerticalBorrowMutation[] = [];

      if (workingTop[col] < dB) {
        // Find nearest non-zero column to the left
        let donor = col - 1;
        while (donor >= firstActiveCol && workingTop[donor] === 0) {
          donor--;
        }
        if (donor >= firstActiveCol) {
          const oldDonor = workingTop[donor];
          workingTop[donor] = oldDonor - 1;
          mutations.push({
            col: donor,
            oldDigit: String(oldDonor),
            newDisplay: String(oldDonor - 1),
          });
          // Cascade intermediate zeros
          for (let mid = donor + 1; mid < col; mid++) {
            const oldMid = workingTop[mid]; // 0
            // becomes 10 then lends 1 -> 9
            workingTop[mid] = 9;
            mutations.push({
              col: mid,
              oldDigit: String(oldMid),
              newDisplay: "9",
            });
          }
          const oldCur = workingTop[col];
          workingTop[col] = oldCur + 10;
          mutations.push({
            col,
            oldDigit: String(oldCur),
            newDisplay: String(oldCur + 10),
          });
        }
      }

      const effTop = workingTop[col];
      const resDigit = effTop - dB;
      const placeName = PLACE_NAMES_AR[place] || `الخانة ${place + 1}`;
      const note =
        mutations.length > 0
          ? `${placeName}: نستلف فتصبح ${effTop}، ثم ${effTop} − ${dB} = ${resDigit}`
          : `${placeName}: ${effTop} − ${dB} = ${resDigit}`;

      steps.push({
        index: steps.length,
        col,
        colNameAr: placeName,
        digitA: Number(paddedA[col] || "0"),
        digitB: dB,
        carryIn: 0,
        carryOut: 0,
        effectiveTop: String(effTop),
        resultDigit: String(resDigit),
        borrowMutations: mutations,
        note,
      });
    }

    return {
      op,
      opSymbol,
      operandA: aStr,
      operandB: bStr,
      result,
      totalCols,
      paddedA,
      paddedB,
      addSubSteps: steps,
      mulPartialRows: [],
      finalSumCols,
    };
  }

  // Multiplication
  const bDigits = bStr.split("").reverse(); // ones first
  const mulPartialRows: VerticalMulPartialRow[] = bDigits.map((ch, idx) => {
    const bd = Number(ch);
    const val = aNum * bd * Math.pow(10, idx);
    const strVal = val === 0 ? "0".repeat(idx + 1) : String(val);
    const placeName = PLACE_NAMES_AR[idx] || `خانة ${idx + 1}`;
    const note =
      idx === 0
        ? `نضرب ${aNum} × ${bd} = ${aNum * bd}`
        : `نضع ${idx === 1 ? "صفراً" : `${idx} أصفار`} بالآحاد، ثم ${aNum} × ${bd} (${placeName}) = ${strVal}`;
    return {
      bDigitIdx: idx,
      bDigit: bd,
      shiftedResult: strVal,
      colsRightAligned: padToCols(strVal),
      note,
    };
  });

  return {
    op,
    opSymbol,
    operandA: aStr,
    operandB: bStr,
    result,
    totalCols,
    paddedA,
    paddedB,
    addSubSteps: [],
    mulPartialRows,
    finalSumCols,
  };
}

export function buildVerticalArithmeticDataObject(
  op: VerticalArithmeticOp,
  operandA: string,
  operandB: string
): VerticalArithmeticData {
  const c = computeExactVerticalArithmetic(op, operandA, operandB);
  return {
    op: c.op,
    operandA: c.operandA,
    operandB: c.operandB,
    result: c.result,
  };
}

export function resolveVerticalArithmeticData(slide: MathSlide): ComputedVerticalArithmetic {
  const va = slide.visualData?.verticalArithmetic;
  const fromExpr = extractVerticalOperands(slide.mainExpression) || extractVerticalOperands(slide.secondaryExpression);
  const op = va?.op || fromExpr?.op || "add";
  const a = va?.operandA || fromExpr?.operandA || (op === "sub" ? "502" : op === "mul" ? "34" : "487");
  const b = va?.operandB || fromExpr?.operandB || (op === "sub" ? "187" : op === "mul" ? "26" : "365");
  return computeExactVerticalArithmetic(op, a, b);
}

export interface VerticalArithmeticFrameState {
  data: ComputedVerticalArithmetic;
  boardLeft: number;
  boardTop: number;
  boardWidth: number;
  boardHeight: number;
  boardBottom: number;
  cellW: number;
  rowStepY: number;
  gridStartX: number;
  opColX: number;
  topCarryY: number;
  rowAY: number;
  rowBY: number;
  rule1Y: number;
  firstResultY: number;
  rule2Y: number | null;
  finalSumY: number | null;
  lineRevealP: number;
  // Add/Sub progress
  activeAddSubCol: number | null;
  revealedResultCols: Set<number>;
  resultColAlphas: Map<number, number>;
  activeCarries: Map<number, { value: string; alpha: number }>;
  crossedTopCols: Set<number>;
  borrowedTopOverrides: Map<number, { value: string; alpha: number }>;
  // Mul progress
  partialRowProgress: number[]; // 0..1 per partial row
  finalSumRevealP: number;
  activePartialRowIdx: number | null;
  allDone: boolean;
  finalBoxP: number;
  statusBannerText: string;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 3);
}

export function computeVerticalArithmeticFrame(
  slide: MathSlide,
  slideElapsedSec: number,
  duration: number
): VerticalArithmeticFrameState {
  const data = resolveVerticalArithmeticData(slide);
  const safeDuration = Math.max(2.5, duration);

  const boardLeft = 72;
  const boardWidth = 936;
  const boardTop = 342;
  const boardHeight = 865;
  const boardBottom = boardTop + boardHeight;

  const cols = data.totalCols;
  const cellW = cols >= 5 ? 92 : cols === 4 ? 106 : 120;
  const isMultiRowMul = data.op === "mul" && data.mulPartialRows.length > 1;
  const rowStepY = isMultiRowMul
    ? data.mulPartialRows.length >= 3
      ? 86
      : 100
    : 116;

  const gridTotalW = (cols + 1) * cellW; // +1 for operator column on the left
  const opColX = Math.round(540 - gridTotalW / 2);
  const gridStartX = opColX + cellW;

  const topCarryY = boardTop + (data.op === "sub" ? 168 : 158);
  const rowAY = topCarryY + (data.op === "sub" ? 114 : 98);
  const rowBY = rowAY + rowStepY;
  const rule1Y = rowBY + rowStepY * 0.52;
  const firstResultY = rowBY + rowStepY * 1.06;

  const rule2Y = isMultiRowMul
    ? firstResultY + (data.mulPartialRows.length - 0.5) * rowStepY
    : null;
  const finalSumY = isMultiRowMul && rule2Y !== null ? rule2Y + rowStepY * 0.56 : null;

  const lineRevealP = easeOutCubic(slideElapsedSec / 0.45);
  const timelineStart = Math.min(0.45, safeDuration * 0.08);
  const timelineEnd = Math.max(timelineStart + 1.2, safeDuration * 0.88);
  const span = timelineEnd - timelineStart;

  const activeCarries = new Map<number, { value: string; alpha: number }>();
  const crossedTopCols = new Set<number>();
  const borrowedTopOverrides = new Map<number, { value: string; alpha: number }>();
  const revealedResultCols = new Set<number>();
  const resultColAlphas = new Map<number, number>();
  let activeAddSubCol: number | null = null;
  let statusBannerText = "";

  const partialRowProgress: number[] = data.mulPartialRows.map(() => 0);
  let finalSumRevealP = 0;
  let activePartialRowIdx: number | null = null;

  if (data.op === "add" || data.op === "sub") {
    const N = Math.max(1, data.addSubSteps.length);
    const stepDur = span / N;

    for (let i = 0; i < data.addSubSteps.length; i++) {
      const st = data.addSubSteps[i];
      const stStart = timelineStart + i * stepDur;
      const stEnd = stStart + stepDur;
      if (slideElapsedSec < stStart) break;

      const localP = clamp01((slideElapsedSec - stStart) / Math.max(0.25, stepDur));
      const isActive = slideElapsedSec < stEnd;
      if (isActive) {
        activeAddSubCol = st.col;
        statusBannerText = st.note;
      }

      // Borrow mutations appear early in the step
      if (data.op === "sub" && st.borrowMutations.length > 0 && localP > 0.08) {
        const borrowAlpha = easeOutCubic((localP - 0.08) / 0.35);
        for (const mut of st.borrowMutations) {
          crossedTopCols.add(mut.col);
          borrowedTopOverrides.set(mut.col, {
            value: mut.newDisplay,
            alpha: borrowAlpha,
          });
        }
      }

      const writeStart = data.op === "sub" && st.borrowMutations.length > 0 ? 0.45 : 0.25;
      if (localP >= writeStart) {
        const writeP = easeOutCubic((localP - writeStart) / Math.max(0.2, 0.85 - writeStart));
        revealedResultCols.add(st.col);
        resultColAlphas.set(st.col, writeP);

        if (data.op === "add" && st.carryOut > 0 && st.col > 0) {
          activeCarries.set(st.col - 1, {
            value: String(st.carryOut),
            alpha: writeP,
          });
        }
      }
    }
  } else {
    // Multiplication timeline
    const M = Math.max(1, data.mulPartialRows.length);
    const totalStages = isMultiRowMul ? M + 1 : M;
    const stageDur = span / totalStages;

    for (let r = 0; r < M; r++) {
      const sStart = timelineStart + r * stageDur;
      const sEnd = sStart + stageDur;
      if (slideElapsedSec < sStart) break;
      const p = easeOutCubic((slideElapsedSec - sStart) / Math.max(0.3, stageDur * 0.78));
      partialRowProgress[r] = p;
      if (slideElapsedSec < sEnd) {
        activePartialRowIdx = r;
        statusBannerText = data.mulPartialRows[r].note;
      }
    }

    if (isMultiRowMul) {
      const sumStart = timelineStart + M * stageDur;
      if (slideElapsedSec >= sumStart) {
        finalSumRevealP = easeOutCubic((slideElapsedSec - sumStart) / Math.max(0.3, stageDur * 0.78));
        if (slideElapsedSec < timelineEnd) {
          statusBannerText = `نجمع السطرين: ${data.mulPartialRows.map((x) => x.shiftedResult).join(" + ")} = ${data.result}`;
        }
      }
    }
  }

  const allDone = slideElapsedSec >= timelineEnd;
  const finalBoxP = allDone
    ? easeOutCubic((slideElapsedSec - timelineEnd) / Math.max(0.25, safeDuration * 0.08))
    : 0;

  if (allDone || !statusBannerText) {
    statusBannerText = allDone
      ? `${data.operandA} ${data.opSymbol} ${data.operandB} = ${data.result} ✓`
      : `${data.operandA} ${data.opSymbol} ${data.operandB} = ؟`;
  }

  return {
    data,
    boardLeft,
    boardTop,
    boardWidth,
    boardHeight,
    boardBottom,
    cellW,
    rowStepY,
    gridStartX,
    opColX,
    topCarryY,
    rowAY,
    rowBY,
    rule1Y,
    firstResultY,
    rule2Y,
    finalSumY,
    lineRevealP,
    activeAddSubCol,
    revealedResultCols,
    resultColAlphas,
    activeCarries,
    crossedTopCols,
    borrowedTopOverrides,
    partialRowProgress,
    finalSumRevealP,
    activePartialRowIdx,
    allDone,
    finalBoxP,
    statusBannerText,
  };
}
