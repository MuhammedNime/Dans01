import type { MathSlide, SticksMathData, SticksMathMode, VerticalArithmeticOp } from "../types";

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

function cleanInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const norm = raw
    .replace(/[٠-٩]/g, (d) => ARABIC_TO_LATIN_DIGITS[d] ?? d)
    .replace(/[^0-9]/g, "");
  const n = Number(norm);
  if (!Number.isFinite(n) || norm === "") return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function extractSticksOperandsFromExpr(expr?: string): {
  op: VerticalArithmeticOp;
  operandA: string;
  operandB: string;
} | null {
  if (!expr) return null;
  const norm = expr
    .replace(/[٠-٩]/g, (d) => ARABIC_TO_LATIN_DIGITS[d] ?? d)
    .replace(/−|–/g, "-");
  const mulMatch = norm.match(/(\d{1,2})\s*(?:×|\*|\\times|\\cdot)\s*(\d{1,2})/);
  if (mulMatch) return { op: "mul", operandA: mulMatch[1], operandB: mulMatch[2] };
  const addMatch = norm.match(/(\d{1,2})\s*\+\s*(\d{1,2})/);
  if (addMatch) return { op: "add", operandA: addMatch[1], operandB: addMatch[2] };
  const subMatch = norm.match(/(\d{1,2})\s*-\s*(\d{1,2})/);
  if (subMatch) {
    const a = Number(subMatch[1]);
    const b = Number(subMatch[2]);
    return {
      op: "sub",
      operandA: a >= b ? subMatch[1] : subMatch[2],
      operandB: a >= b ? subMatch[2] : subMatch[1],
    };
  }
  return null;
}

export function resolveSticksMathInput(slide: MathSlide): {
  mode: SticksMathMode;
  op: VerticalArithmeticOp;
  a: number;
  b: number;
  captionNote: string;
} {
  const sm = slide.visualData?.sticksMath;
  const fromExpr =
    extractSticksOperandsFromExpr(slide.mainExpression) ||
    extractSticksOperandsFromExpr(slide.secondaryExpression);

  const rawOp: VerticalArithmeticOp = sm?.op || fromExpr?.op || "mul";
  const inferredMode: SticksMathMode =
    sm?.mode === "counting_ops" || sm?.mode === "japanese_multiply"
      ? sm.mode
      : rawOp === "add" || rawOp === "sub"
        ? "counting_ops"
        : "japanese_multiply";

  if (inferredMode === "counting_ops") {
    let a = cleanInt(sm?.operandA || fromExpr?.operandA, rawOp === "sub" ? 8 : 5, 1, 14);
    let b = cleanInt(sm?.operandB || fromExpr?.operandB, rawOp === "sub" ? 3 : 4, 1, rawOp === "mul" ? 6 : 14);
    if (rawOp === "sub" && a < b) {
      const tmp = a;
      a = b;
      b = tmp;
    }
    if (rawOp === "mul") {
      a = Math.min(a, 5);
      b = Math.min(b, 6);
    }
    return {
      mode: "counting_ops",
      op: rawOp,
      a,
      b,
      captionNote: sm?.captionNote?.trim() || "",
    };
  }

  // Japanese stick multiplication (1..99 x 1..99, ideally 2-digit x 2-digit)
  const a = cleanInt(sm?.operandA || fromExpr?.operandA, 21, 1, 99);
  const b = cleanInt(sm?.operandB || fromExpr?.operandB, 13, 1, 99);
  return {
    mode: "japanese_multiply",
    op: "mul",
    a,
    b,
    captionNote: sm?.captionNote?.trim() || "",
  };
}

export function buildSticksMathDataObject(
  mode: SticksMathMode,
  operandA: string,
  operandB: string,
  op: VerticalArithmeticOp = "mul"
): SticksMathData {
  const cleanA = String(cleanInt(operandA, mode === "counting_ops" ? 6 : 21, 1, mode === "counting_ops" ? 14 : 99));
  let cleanB = String(cleanInt(operandB, mode === "counting_ops" ? 3 : 13, 1, mode === "counting_ops" ? 14 : 99));
  if (mode === "counting_ops" && op === "sub" && Number(cleanB) > Number(cleanA)) {
    cleanB = cleanA;
  }
  return {
    mode,
    op: mode === "japanese_multiply" ? "mul" : op,
    operandA: cleanA,
    operandB: cleanB,
  };
}

export interface StickLineSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  group: "A" | "B";
  bundle: "tens" | "ones";
  dashedZero?: boolean;
  revealP: number;
}

export interface StickIntersectionDot {
  x: number;
  y: number;
  zone: "left" | "middle" | "right";
  revealP: number;
}

export interface JapaneseZoneSummary {
  zone: "left" | "middle" | "right";
  labelAr: string;
  rawCount: number;
  writtenDigit: string;
  carryOut: number;
  cx: number;
  countY: number;
  arcRevealP: number;
  countRevealP: number;
  isActive: boolean;
}

export interface CountingStickItem {
  x: number;
  y1: number;
  y2: number;
  group: "A" | "B" | "bundle";
  bundleIndex?: number;
  revealP: number;
  crossedP: number; // for subtraction
}

export interface SticksMathFrameState {
  mode: SticksMathMode;
  op: VerticalArithmeticOp;
  a: number;
  b: number;
  result: number;
  boardLeft: number;
  boardTop: number;
  boardWidth: number;
  boardHeight: number;
  boardBottom: number;
  equationHeader: string;
  statusBannerText: string;
  finalBoxP: number;
  // Japanese multiply data
  lines: StickLineSegment[];
  dots: StickIntersectionDot[];
  zones: JapaneseZoneSummary[];
  // Counting sticks data
  countingSticks: CountingStickItem[];
  countingGroupSummary: string;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 3);
}

export function computeSticksMathFrame(
  slide: MathSlide,
  slideElapsedSec: number,
  duration: number
): SticksMathFrameState {
  const input = resolveSticksMathInput(slide);
  const safeDuration = Math.max(2.5, duration);

  const boardLeft = 72;
  const boardWidth = 936;
  const boardTop = 342;
  const boardHeight = 865;
  const boardBottom = boardTop + boardHeight;

  const result =
    input.op === "add" ? input.a + input.b : input.op === "sub" ? input.a - input.b : input.a * input.b;
  const opSym = input.op === "add" ? "+" : input.op === "sub" ? "−" : "×";
  const equationHeader = `${input.a} ${opSym} ${input.b}`;

  if (input.mode === "counting_ops") {
    const tNorm = clamp01(slideElapsedSec / safeDuration);
    const sticks: CountingStickItem[] = [];
    let countingGroupSummary = "";
    let statusBannerText = "";

    const stickTop = boardTop + 260;
    const stickBot = boardTop + 610;

    if (input.op === "add") {
      const total = input.a + input.b;
      const maxW = 790;
      const gap = Math.min(38, maxW / Math.max(2, total + 1));
      const startX = 540 - ((total - 1) * gap + gap * 1.1) / 2;

      for (let i = 0; i < input.a; i++) {
        const p = easeOutCubic((tNorm - i * 0.025) / 0.14);
        sticks.push({
          x: startX + i * gap,
          y1: stickTop,
          y2: stickBot,
          group: "A",
          revealP: p,
          crossedP: 0,
        });
      }
      for (let j = 0; j < input.b; j++) {
        const p = easeOutCubic((tNorm - 0.34 - j * 0.03) / 0.14);
        sticks.push({
          x: startX + (input.a + j) * gap + gap * 1.1,
          y1: stickTop,
          y2: stickBot,
          group: "B",
          revealP: p,
          crossedP: 0,
        });
      }
      countingGroupSummary = `${input.a} عصي + ${input.b} عصي`;
      statusBannerText =
        tNorm < 0.34
          ? `نعدّ المجموعة الأولى: ${input.a} عصي`
          : tNorm < 0.78
            ? `نضيف المجموعة الثانية: + ${input.b} عصي`
            : `${input.a} + ${input.b} = ${result} عصا ✓`;
    } else if (input.op === "sub") {
      const total = input.a;
      const maxW = 790;
      const gap = Math.min(44, maxW / Math.max(2, total));
      const startX = 540 - ((total - 1) * gap) / 2;
      const crossStartIdx = total - input.b;

      for (let i = 0; i < total; i++) {
        const appearP = easeOutCubic((tNorm - i * 0.022) / 0.14);
        let crossedP = 0;
        if (i >= crossStartIdx) {
          const crossIdx = i - crossStartIdx;
          crossedP = easeOutCubic((tNorm - 0.42 - crossIdx * 0.055) / 0.16);
        }
        sticks.push({
          x: startX + i * gap,
          y1: stickTop,
          y2: stickBot,
          group: i >= crossStartIdx ? "B" : "A",
          revealP: appearP,
          crossedP,
        });
      }
      countingGroupSummary = `${input.a} عصي − شطب ${input.b}`;
      statusBannerText =
        tNorm < 0.40
          ? `نبدأ بعدّ ${input.a} عصي`
          : tNorm < 0.82
            ? `نشطب ${input.b} عصي من النهاية`
            : `الباقي ${result} عصي (${input.a} − ${input.b} = ${result}) ✓`;
    } else {
      // Multiplication bundles: input.a bundles of input.b sticks
      const bundles = input.a;
      const perBundle = input.b;
      const areaW = 810;
      const bundleW = areaW / Math.max(1, bundles);
      const startLeft = 540 - areaW / 2;

      for (let g = 0; g < bundles; g++) {
        const cx = startLeft + g * bundleW + bundleW / 2;
        const innerGap = Math.min(20, (bundleW - 36) / Math.max(1, perBundle));
        const bStartX = cx - ((perBundle - 1) * innerGap) / 2;
        const bundleDelay = 0.06 + g * (0.68 / Math.max(1, bundles));
        for (let k = 0; k < perBundle; k++) {
          const p = easeOutCubic((tNorm - bundleDelay - k * 0.015) / 0.12);
          sticks.push({
            x: bStartX + k * innerGap,
            y1: stickTop + 10,
            y2: stickBot - 10,
            group: "bundle",
            bundleIndex: g,
            revealP: p,
            crossedP: 0,
          });
        }
      }
      countingGroupSummary = `${bundles} مجموعات × ${perBundle} عصي`;
      const visibleBundles = Math.min(bundles, Math.max(1, Math.floor((tNorm / 0.78) * bundles) + 1));
      statusBannerText =
        tNorm < 0.80
          ? `المجموعة ${visibleBundles}: ${visibleBundles} × ${perBundle} = ${visibleBundles * perBundle}`
          : `${input.a} × ${input.b} = ${result} عصا ✓`;
    }

    const finalBoxP = tNorm >= 0.84 ? easeOutCubic((tNorm - 0.84) / 0.12) : 0;
    return {
      mode: "counting_ops",
      op: input.op,
      a: input.a,
      b: input.b,
      result,
      boardLeft,
      boardTop,
      boardWidth,
      boardHeight,
      boardBottom,
      equationHeader,
      statusBannerText,
      finalBoxP,
      lines: [],
      dots: [],
      zones: [],
      countingSticks: sticks,
      countingGroupSummary,
    };
  }

  // Japanese Stick Multiplication Mode
  const aTens = Math.floor(input.a / 10);
  const aOnes = input.a % 10;
  const bTens = Math.floor(input.b / 10);
  const bOnes = input.b % 10;
  const hasATens = input.a >= 10;
  const hasBTens = input.b >= 10;

  // Isometric basis so P(u, v) = center + u * e_u + v * e_v
  // e_u = (0.707, -0.707) [up-right]; e_v = (0.707, 0.707) [down-right]
  // Constant u -> A-lines (run along e_v: top-left to bottom-right)
  // Constant v -> B-lines (run along e_u: bottom-left to top-right)
  const cx = 540;
  const cy = boardTop + 432;
  const COS = 0.7071;
  const pt = (u: number, v: number) => ({
    x: cx + COS * (u + v),
    y: cy + COS * (v - u),
  });

  const makeCoords = (count: number, centerPos: number, isZero: boolean): { coords: number[]; dashedZero: boolean } => {
    if (isZero || count === 0) return { coords: [centerPos], dashedZero: true };
    const gap = count >= 7 ? 10 : count >= 5 ? 14 : 20;
    const start = centerPos - ((count - 1) * gap) / 2;
    return {
      coords: Array.from({ length: count }, (_, i) => start + i * gap),
      dashedZero: false,
    };
  };

  const aTensSpec = hasATens ? makeCoords(aTens, -155, aTens === 0) : null;
  const aOnesSpec = makeCoords(aOnes, hasATens ? 155 : 0, aOnes === 0);
  const bTensSpec = hasBTens ? makeCoords(bTens, -155, bTens === 0) : null;
  const bOnesSpec = makeCoords(bOnes, hasBTens ? 155 : 0, bOnes === 0);

  const extent = 315;
  const tNorm = clamp01(slideElapsedSec / safeDuration);

  const lines: StickLineSegment[] = [];
  const aUList: { u: number; bundle: "tens" | "ones"; zero: boolean }[] = [];
  if (aTensSpec) {
    aTensSpec.coords.forEach((u) => aUList.push({ u, bundle: "tens", zero: aTensSpec.dashedZero }));
  }
  aOnesSpec.coords.forEach((u) => aUList.push({ u, bundle: "ones", zero: aOnesSpec.dashedZero }));

  const bVList: { v: number; bundle: "tens" | "ones"; zero: boolean }[] = [];
  if (bTensSpec) {
    bTensSpec.coords.forEach((v) => bVList.push({ v, bundle: "tens", zero: bTensSpec.dashedZero }));
  }
  bOnesSpec.coords.forEach((v) => bVList.push({ v, bundle: "ones", zero: bOnesSpec.dashedZero }));

  aUList.forEach((item, idx) => {
    const p1 = pt(item.u, -extent);
    const p2 = pt(item.u, extent);
    const delay = 0.04 + idx * (0.18 / Math.max(1, aUList.length));
    lines.push({
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      group: "A",
      bundle: item.bundle,
      dashedZero: item.zero,
      revealP: easeOutCubic((tNorm - delay) / 0.14),
    });
  });

  bVList.forEach((item, idx) => {
    const p1 = pt(item.v === undefined ? 0 : -extent, item.v);
    const p2 = pt(extent, item.v);
    const delay = 0.24 + idx * (0.18 / Math.max(1, bVList.length));
    lines.push({
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      group: "B",
      bundle: item.bundle,
      dashedZero: item.zero,
      revealP: easeOutCubic((tNorm - delay) / 0.14),
    });
  });

  // Compute exact intersections sorted by zone (right -> middle -> left)
  const rawCountRight = aOnes * bOnes;
  const rawCountMid = (hasATens ? aTens * bOnes : 0) + (hasBTens ? aOnes * bTens : 0);
  const rawCountLeft = hasATens && hasBTens ? aTens * bTens : 0;

  const carryFromRight = Math.floor(rawCountRight / 10);
  const onesDigit = rawCountRight % 10;
  const midWithCarry = rawCountMid + carryFromRight;
  const carryFromMid = Math.floor(midWithCarry / 10);
  const tensDigit = midWithCarry % 10;
  const leftWithCarry = rawCountLeft + carryFromMid;

  const dots: StickIntersectionDot[] = [];
  let rightIdx = 0;
  let midIdx = 0;
  let leftIdx = 0;

  for (const aItem of aUList) {
    if (aItem.zero) continue;
    for (const bItem of bVList) {
      if (bItem.zero) continue;
      const p = pt(aItem.u, bItem.v);
      let zone: "left" | "middle" | "right" = "right";
      if (hasATens && hasBTens) {
        if (aItem.bundle === "tens" && bItem.bundle === "tens") zone = "left";
        else if (aItem.bundle === "ones" && bItem.bundle === "ones") zone = "right";
        else zone = "middle";
      } else if (hasATens && !hasBTens) {
        zone = aItem.bundle === "tens" ? "middle" : "right";
      } else if (!hasATens && hasBTens) {
        zone = bItem.bundle === "tens" ? "middle" : "right";
      } else {
        zone = "right";
      }

      let revealP = 0;
      if (zone === "right") {
        const d = 0.45 + rightIdx * (0.12 / Math.max(1, rawCountRight));
        revealP = easeOutCubic((tNorm - d) / 0.08);
        rightIdx++;
      } else if (zone === "middle") {
        const d = 0.59 + midIdx * (0.12 / Math.max(1, rawCountMid));
        revealP = easeOutCubic((tNorm - d) / 0.08);
        midIdx++;
      } else {
        const d = 0.73 + leftIdx * (0.10 / Math.max(1, rawCountLeft));
        revealP = easeOutCubic((tNorm - d) / 0.08);
        leftIdx++;
      }

      dots.push({ x: p.x, y: p.y, zone, revealP });
    }
  }

  const zones: JapaneseZoneSummary[] = [];
  if (hasATens && hasBTens) {
    zones.push({
      zone: "left",
      labelAr: "المئات",
      rawCount: rawCountLeft,
      writtenDigit: String(leftWithCarry),
      carryOut: 0,
      cx: cx - 220,
      countY: boardTop + 730,
      arcRevealP: easeOutCubic((tNorm - 0.72) / 0.1),
      countRevealP: easeOutCubic((tNorm - 0.78) / 0.1),
      isActive: tNorm >= 0.72 && tNorm < 0.88,
    });
  }
  if (hasATens || hasBTens) {
    zones.push({
      zone: "middle",
      labelAr: "العشرات",
      rawCount: rawCountMid,
      writtenDigit: hasATens && hasBTens ? String(tensDigit) : String(midWithCarry),
      carryOut: hasATens && hasBTens ? carryFromMid : 0,
      cx: hasATens && hasBTens ? cx : cx - 110,
      countY: boardTop + 730,
      arcRevealP: easeOutCubic((tNorm - 0.58) / 0.1),
      countRevealP: easeOutCubic((tNorm - 0.64) / 0.1),
      isActive: tNorm >= 0.58 && tNorm < 0.72,
    });
  }
  zones.push({
    zone: "right",
    labelAr: "الآحاد",
    rawCount: rawCountRight,
    writtenDigit: hasATens || hasBTens ? String(onesDigit) : String(rawCountRight),
    carryOut: hasATens || hasBTens ? carryFromRight : 0,
    cx: hasATens && hasBTens ? cx + 220 : hasATens || hasBTens ? cx + 110 : cx,
    countY: boardTop + 730,
    arcRevealP: easeOutCubic((tNorm - 0.44) / 0.1),
    countRevealP: easeOutCubic((tNorm - 0.50) / 0.1),
    isActive: tNorm >= 0.44 && tNorm < 0.58,
  });

  let statusBannerText = "";
  if (tNorm < 0.24) {
    statusBannerText = `1) نرسم خطوط العدد الأول (${input.a})`;
  } else if (tNorm < 0.44) {
    statusBannerText = `2) نرسم خطوط العدد الثاني (${input.b}) متقاطعة`;
  } else if (tNorm < 0.58) {
    statusBannerText = `3) نعدّ تقاطعات اليمين (الآحاد): ${rawCountRight}${carryFromRight > 0 && (hasATens || hasBTens) ? ` ← نكتب ${onesDigit} ونحمل ${carryFromRight}` : ""}`;
  } else if (tNorm < 0.72 && (hasATens || hasBTens)) {
    statusBannerText = `4) تقاطعات الوسط (العشرات): ${rawCountMid}${carryFromRight > 0 ? ` + ${carryFromRight} = ${midWithCarry}` : ""}`;
  } else if (tNorm < 0.86 && hasATens && hasBTens) {
    statusBannerText = `5) تقاطعات اليسار (المئات): ${rawCountLeft}${carryFromMid > 0 ? ` + ${carryFromMid} = ${leftWithCarry}` : ""}`;
  } else {
    statusBannerText = `${input.a} × ${input.b} = ${result} ✓`;
  }

  const finalBoxP = tNorm >= 0.85 ? easeOutCubic((tNorm - 0.85) / 0.12) : 0;

  return {
    mode: "japanese_multiply",
    op: "mul",
    a: input.a,
    b: input.b,
    result,
    boardLeft,
    boardTop,
    boardWidth,
    boardHeight,
    boardBottom,
    equationHeader,
    statusBannerText,
    finalBoxP,
    lines,
    dots,
    zones,
    countingSticks: [],
    countingGroupSummary: "",
  };
}
