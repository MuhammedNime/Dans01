import type { MathSlide, MorphMotionType, MorphStage } from "../types";

export interface MorphRowState {
  stage: MorphStage;
  index: number;
  centerY: number;
  topY: number;
  height: number;
  fontSizePx: number;
  opacity: number;
  revealP: number;
  isSource: boolean;
  isActiveTarget: boolean;
  isCompleted: boolean;
  isFinalAnswer: boolean;
  highlightToken?: string;
  crossToken?: string;
  crossActive: boolean;
}

export interface MorphConnectorState {
  index: number;
  fromY: number;
  toY: number;
  midY: number;
  opacity: number;
  isActive: boolean;
  note: string;
}

export interface MorphFrameState {
  stages: MorphStage[];
  rows: MorphRowState[];
  connectors: MorphConnectorState[];
  rowFontSize: number;
  bottomNoteY: number;
  transIdx: number;
  localP: number;
  phase: "highlight" | "flight" | "settle";
  fromStage: MorphStage;
  toStage: MorphStage;
  activeNote: string;
  showFlight: boolean;
  flightT: number;
  arcDrawP: number;
  movingToken: string;
  toToken: string;
  displayFlyingToken: string;
  motionType: MorphMotionType;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  flyX: number;
  flyY: number;
  flyScale: number;
  flyOpacity: number;
  landRingP: number;
  relationSymbol: string;
  relationFlipped: boolean;
  midFlipStrength: number;
  trailPoints: { x: number; y: number; alpha: number; radius: number }[];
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

function easeOutBack(x: number): number {
  const c = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

export function resolveMorphStages(slide: MathSlide): MorphStage[] {
  const raw = (slide.visualData?.morphStages || []).filter((st) => st && st.expr.trim().length > 0);
  if (raw.length >= 2) return raw.slice(0, 5);
  if (raw.length === 1) {
    return [
      raw[0],
      {
        expr: slide.secondaryExpression && slide.secondaryExpression !== raw[0].expr
          ? slide.secondaryExpression
          : raw[0].expr,
        note: slide.badgeText || raw[0].note || "",
      },
    ];
  }

  const firstExpr = slide.mainExpression || "c^2 = 25";
  const secondExpr = slide.secondaryExpression || firstExpr;
  return [
    {
      expr: firstExpr,
      movingToken: slide.accentPart || slide.crossOutPart || undefined,
      toToken: slide.accentPart || undefined,
      motionType: slide.crossOutPart ? "cancel_merge" : "arc_up",
      note: slide.title || slide.kicker || "",
    },
    {
      expr: secondExpr,
      note: slide.badgeText || "",
    },
  ];
}

function normalizeForPositionEstimate(raw: string): string {
  return (raw || "")
    .replace(/\\left|\\right/g, "")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2")
    .replace(/\\sqrt(?:\[[^\]]*\])?\{([^{}]+)\}/g, "√($1)")
    .replace(/\\cdot/g, "·")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\pm/g, "±")
    .replace(/\\neq/g, "≠")
    .replace(/\\approx/g, "≈")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\pi/g, "π")
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function estimateTokenX(expr: string, token: string | undefined, centerX: number, maxWidth: number): number {
  if (!expr || !token) return centerX;
  const visExpr = normalizeForPositionEstimate(expr);
  const visTok = normalizeForPositionEstimate(token);
  const cleanExpr = visExpr.replace(/\s+/g, "");
  const cleanTok = visTok.replace(/\s+/g, "").replace(/^\^/, "");
  let idx = visExpr.indexOf(visTok);
  let tokLen = visTok.length;

  if (idx === -1 && cleanTok) {
    idx = cleanExpr.indexOf(cleanTok);
    tokLen = cleanTok.length;
    const ratio = (idx >= 0 ? idx + tokLen / 2 : cleanExpr.length * 0.35) / Math.max(1, cleanExpr.length);
    const estW = Math.min(maxWidth, Math.max(200, cleanExpr.length * 36));
    return centerX + (clamp01(ratio) - 0.5) * estW;
  }

  if (idx === -1) return centerX - 80;
  const ratio = (idx + tokLen / 2) / Math.max(1, visExpr.length);
  const estW = Math.min(maxWidth, Math.max(200, visExpr.length * 32));
  return centerX + (Math.max(0.12, Math.min(0.88, ratio)) - 0.5) * estW;
}

function exprHasTallMath(expr: string): boolean {
  if (!expr) return false;
  if (/\\frac|\\sqrt|√/.test(expr)) return true;
  if (/\//.test(expr) && !/\d{2}\s\/\s\d{2}/.test(expr)) return true;
  return false;
}

export type MorphTokenMeasurer = (
  expr: string,
  token: string,
  fontSize: number,
  centerX: number,
  maxWidth: number
) => number | null;

export function autoDetectMorphDiff(
  fromExpr: string,
  toExpr: string
): { movingToken: string; toToken: string; motionType: MorphMotionType } {
  const fromClean = (fromExpr || "").trim();
  const toClean = (toExpr || "").trim();
  if (!fromClean || !toClean || fromClean === toClean) {
    return { movingToken: "", toToken: "", motionType: "arc_up" };
  }

  // Pattern 1: Exponent -> Square root (e.g. x^2 = 25 -> x = \sqrt{25})
  if (/\^2(?![\d])|\^\{2\}/.test(fromClean) && (/\\sqrt|√/.test(toClean))) {
    const expMatch = fromClean.match(/\^\{?2\}?/);
    const sqrtMatch = toClean.match(/\\sqrt(?:\[[^\]]*\])?\{[^{}]+\}|√\(?[^\s=]+/);
    return {
      movingToken: expMatch ? expMatch[0] : "^2",
      toToken: sqrtMatch ? sqrtMatch[0] : "√",
      motionType: "to_exponent",
    };
  }

  // Pattern 2: Term crossing "=", "<", ">", "≤", "≥" with opposite sign (+A <-> -A)
  const relSplitRe = /(?:<=|>=|\\le|\\ge|\\neq|[=<>≤≥≠])/;
  const fromParts = fromClean.split(relSplitRe);
  const toParts = toClean.split(relSplitRe);
  if (fromParts.length === 2 && toParts.length === 2) {
    const extractSignedTerms = (side: string) =>
      side.replace(/\s+/g, "").match(/[+-]?[^+-]+/g) || [];
    const fLeft = extractSignedTerms(fromParts[0]);
    const tRight = extractSignedTerms(toParts[1]);
    for (const term of fLeft) {
      if (/^[+-]/.test(term)) {
        const flipped = (term.startsWith("+") ? "-" : "+") + term.slice(1);
        const rawOpposite = term.startsWith("+") ? `-${term.slice(1)}` : term.slice(1);
        if (tRight.some((t) => t === flipped || t === rawOpposite)) {
          return {
            movingToken: term,
            toToken: flipped,
            motionType: "flip_sign",
          };
        }
      }
    }
    const fRight = extractSignedTerms(fromParts[1]);
    const tLeft = extractSignedTerms(toParts[0]);
    for (const term of fRight) {
      if (/^[+-]/.test(term)) {
        const flipped = (term.startsWith("+") ? "-" : "+") + term.slice(1);
        const rawOpposite = term.startsWith("+") ? `-${term.slice(1)}` : term.slice(1);
        if (tLeft.some((t) => t === flipped || t === rawOpposite)) {
          return {
            movingToken: term,
            toToken: flipped,
            motionType: "flip_sign",
          };
        }
      }
    }
  }

  // Pattern 3: Tokenize and find first differing segment
  const tokRe = /\\frac\{[^{}]+\}\{[^{}]+\}|\\sqrt\{[^{}]+\}|[+-]?[\da-zA-Z\u0621-\u064A.^]+/g;
  const fToks: string[] = fromClean.match(tokRe) || [];
  const tToks: string[] = toClean.match(tokRe) || [];
  const fOnly = fToks.find((t) => !tToks.includes(t) && t.length >= 1) || "";
  const tOnly = tToks.find((t) => !fToks.includes(t) && t.length >= 1) || "";
  if (fOnly || tOnly) {
    return {
      movingToken: fOnly || tOnly,
      toToken: tOnly || fOnly,
      motionType: "arc_up",
    };
  }

  return { movingToken: "", toToken: "", motionType: "arc_up" };
}

export function computeMorphFrame(
  slide: MathSlide,
  slideElapsedSec: number,
  duration: number,
  centerX = 540,
  _focalY = 850,
  measureTokenX?: MorphTokenMeasurer
): MorphFrameState {
  const stages = resolveMorphStages(slide);
  const N = stages.length;
  const M = Math.max(1, N - 1);
  const progress = Math.max(0, Math.min(0.9999, slideElapsedSec / Math.max(1.5, duration)));

  const hasAnyCue = stages.some((st) => Boolean(st.spokenCue && st.spokenCue.trim()));
  let transIdx = 0;
  let localP = 0;

  if (!hasAnyCue) {
    const span = 1 / M;
    transIdx = Math.min(M - 1, Math.floor(progress / span));
    localP = clamp01((progress - transIdx * span) / span);
  } else {
    const transWeights = Array.from({ length: M }, (_, idx) => {
      const aCue = (stages[idx]?.spokenCue || "").trim().split(/\s+/).filter(Boolean).length;
      const bCue = (stages[idx + 1]?.spokenCue || "").trim().split(/\s+/).filter(Boolean).length;
      const cueScore = aCue * 0.7 + bCue * 0.55;
      const noteScore = ((stages[idx]?.note || "").trim().length + (stages[idx + 1]?.expr || "").trim().length) * 0.15;
      return Math.max(4, cueScore * 2.2 + noteScore);
    });
    const totalW = transWeights.reduce((acc, w) => acc + w, 0) || 1;
    let accum = 0;
    for (let i = 0; i < M; i++) {
      const startFrac = accum / totalW;
      accum += transWeights[i];
      const endFrac = i === M - 1 ? 1 : accum / totalW;
      if (progress >= startFrac && (progress < endFrac || i === M - 1)) {
        transIdx = i;
        localP = clamp01((progress - startFrac) / Math.max(0.0001, endFrac - startFrac));
        break;
      }
    }
  }

  const fromStage = stages[transIdx];
  const toStage = stages[transIdx + 1] || stages[transIdx];

  let movingToken = (fromStage.movingToken || "").trim();
  let toToken = (fromStage.toToken || movingToken).trim();
  let motionType: MorphMotionType = fromStage.motionType || "arc_up";
  if (!movingToken && !toToken && transIdx < N - 1) {
    const autoDiff = autoDetectMorphDiff(fromStage.expr, toStage.expr);
    movingToken = autoDiff.movingToken;
    toToken = autoDiff.toToken;
    motionType = fromStage.motionType || autoDiff.motionType;
  }
  const hasFlightToken = movingToken.length > 0 || toToken.length > 0;

  let phase: "highlight" | "flight" | "settle" = "highlight";
  if (localP >= 0.62) phase = "settle";
  else if (localP >= 0.16) phase = "flight";

  const flightT = hasFlightToken ? easeInOutCubic((localP - 0.16) / 0.36) : 0;
  const arcDrawP = hasFlightToken ? easeOutCubic((localP - 0.12) / 0.28) : 0;

  // Dynamic per-row sizing so tall stacked fractions (\frac, A/B, \sqrt) never overflow boxes
  const baseFont =
    N <= 2 ? 68 : N === 3 ? 56 : N === 4 ? 48 : 42;
  const startTop = N <= 2 ? 595 : N === 3 ? 540 : 500;
  const rawGapY = N <= 3 ? 68 : N === 4 ? 58 : 48;

  const rawRowSpecs = stages.map((st) => {
    const isTall = exprHasTallMath(st.expr);
    const fontSize = isTall ? Math.round(baseFont * 0.84) : baseFont;
    const height = isTall ? Math.round(fontSize * 2.55) : Math.round(baseFont * 1.92);
    return { fontSize, height };
  });

  const rawTotalH =
    rawRowSpecs.reduce((acc, r) => acc + r.height, 0) + Math.max(0, N - 1) * rawGapY;
  const maxBudgetH = 1235 - startTop;
  const fitScale = rawTotalH > maxBudgetH ? Math.max(0.68, maxBudgetH / rawTotalH) : 1;

  const gapY = Math.round(rawGapY * fitScale);
  const rowSpecs = rawRowSpecs.map((r) => ({
    height: Math.round(r.height * fitScale),
    fontSize: Math.max(26, Math.round(r.fontSize * fitScale)),
  }));

  let cursorY = startTop;
  const rowTops: number[] = [];
  for (let i = 0; i < N; i++) {
    rowTops.push(cursorY);
    cursorY += rowSpecs[i].height + (i < N - 1 ? gapY : 0);
  }
  const bottomNoteY = Math.min(1300, cursorY + 34);

  const rows: MorphRowState[] = stages.map((stage, i) => {
    const topY = rowTops[i];
    const rowH = rowSpecs[i].height;
    const centerY = topY + rowH / 2;

    let opacity = 0;
    let revealP = 0;
    if (i === 0) {
      opacity = 1;
      revealP = 1;
    } else if (i <= transIdx) {
      opacity = 1;
      revealP = 1;
    } else if (i === transIdx + 1) {
      opacity = easeOutCubic((localP - 0.48) / 0.22);
      revealP = easeOutBack((localP - 0.48) / 0.28);
    }

    const isSource = i === transIdx;
    const isActiveTarget = i === transIdx + 1 && localP >= 0.48;
    const isCompleted = i < transIdx || (i === transIdx && localP >= 0.70);
    const isFinalAnswer = i === N - 1 && isActiveTarget && localP >= 0.68;

    let highlightToken: string | undefined;
    let crossToken: string | undefined;
    let crossActive = false;

    if (isSource) {
      highlightToken = movingToken || undefined;
      if (motionType === "cancel_merge" && localP >= 0.18 && movingToken) {
        crossToken = movingToken;
        crossActive = true;
      }
    } else if (isActiveTarget) {
      highlightToken = toToken || undefined;
    } else if (i < transIdx) {
      const stMotion = stage.motionType;
      if (stMotion === "cancel_merge" && stage.movingToken) {
        crossToken = stage.movingToken;
        crossActive = true;
      }
    }

    return {
      stage,
      index: i,
      centerY,
      topY,
      height: rowH,
      fontSizePx: rowSpecs[i].fontSize,
      opacity,
      revealP,
      isSource,
      isActiveTarget,
      isCompleted,
      isFinalAnswer,
      highlightToken,
      crossToken,
      crossActive,
    };
  });

  const connectors: MorphConnectorState[] = [];
  for (let i = 0; i < N - 1; i++) {
    const fromRow = rows[i];
    const toRow = rows[i + 1];
    const fromY = fromRow.topY + fromRow.height + 4;
    const toY = toRow.topY - 4;
    const midY = (fromY + toY) / 2;

    let opacity = 0;
    if (i < transIdx) {
      opacity = 0.78;
    } else if (i === transIdx) {
      opacity = easeOutCubic((localP - 0.12) / 0.22);
    }

    connectors.push({
      index: i,
      fromY,
      toY,
      midY,
      opacity,
      isActive: i === transIdx,
      note: stages[i].note || "",
    });
  }

  const startRow = rows[transIdx];
  const endRow = rows[Math.min(N - 1, transIdx + 1)];

  const measuredStartX = movingToken
    ? measureTokenX?.(fromStage.expr, movingToken, startRow.fontSizePx, centerX, 820)
    : null;
  const startX =
    typeof measuredStartX === "number"
      ? measuredStartX
      : estimateTokenX(fromStage.expr, movingToken, centerX, 660);

  const measuredEndX = toToken
    ? measureTokenX?.(toStage.expr, toToken, endRow.fontSizePx, centerX, 820)
    : null;
  const endX =
    typeof measuredEndX === "number"
      ? measuredEndX
      : estimateTokenX(toStage.expr, toToken, centerX, 660);
  const movingIsExponent = movingToken.startsWith("^");
  const targetIsExponent = motionType === "to_exponent" || toToken.startsWith("^");

  const startY = startRow.centerY + (movingIsExponent ? -16 : 0);
  const endY = endRow.centerY + (targetIsExponent ? -16 : 0);

  // Arc comfortably to the side so the flying token never obscures connector notes or target math
  const dx = endX - startX;
  const sideBow = Math.abs(dx) < 150 ? (startX >= centerX ? 175 : -175) : dx * 0.22;
  const ctrlX = Math.max(120, Math.min(960, (startX + endX) / 2 + sideBow));
  const ctrlY = (startY + endY) / 2 - 12;

  const inv = 1 - flightT;
  const flyX = inv * inv * startX + 2 * inv * flightT * ctrlX + flightT * flightT * endX;
  const flyY = inv * inv * startY + 2 * inv * flightT * ctrlY + flightT * flightT * endY;

  const startFlyScale = movingIsExponent ? 0.85 : 1.0;
  const endFlyScale = targetIsExponent ? 0.78 : 0.92;
  const midLiftBoost = Math.sin(flightT * Math.PI) * 0.12;
  const flyScale = startFlyScale + (endFlyScale - startFlyScale) * flightT + midLiftBoost;

  const rawShowToken = flightT < 0.5 ? movingToken || toToken : toToken || movingToken;
  const displayFlyingToken = rawShowToken.startsWith("^") ? rawShowToken.slice(1) : rawShowToken;

  const showFlight = hasFlightToken && localP >= 0.16 && localP <= 0.56;
  const flyOpacity = showFlight
    ? Math.min(clamp01((localP - 0.16) / 0.08), clamp01((0.56 - localP) / 0.10))
    : 0;
  const landRingP = localP >= 0.52 && localP <= 0.82 ? clamp01((localP - 0.52) / 0.30) : 0;

  const activeNote =
    localP < 0.62
      ? fromStage.note || toStage.note || slide.badgeText || ""
      : (transIdx === N - 2 ? toStage.note : fromStage.note) || toStage.note || slide.badgeText || "";

  const relMatchFrom = fromStage.expr.match(/(<=|>=|\\le|\\ge|\\neq|[=<>≤≥≠])/);
  const relMatchTo = toStage.expr.match(/(<=|>=|\\le|\\ge|\\neq|[=<>≤≥≠])/);
  const normRel = (r?: string) => {
    if (!r) return "=";
    if (r === "<=" || r === "\\le") return "≤";
    if (r === ">=" || r === "\\ge") return "≥";
    if (r === "\\neq") return "≠";
    return r;
  };
  const relA = normRel(relMatchFrom?.[1]);
  const relB = normRel(relMatchTo?.[1] || relMatchFrom?.[1]);
  const relationSymbol = relB;
  const relationFlipped =
    (relA === "<" && relB === ">") ||
    (relA === ">" && relB === "<") ||
    (relA === "≤" && relB === "≥") ||
    (relA === "≥" && relB === "≤");

  // Mid-air pulse/flip strength peaks sharply around flightT = 0.5 when term flips sign or operator
  const isFlipTransition =
    motionType === "flip_sign" || motionType === "cross_equals" || relationFlipped;
  const midFlipStrength =
    showFlight && isFlipTransition
      ? Math.exp(-Math.pow((flightT - 0.5) / 0.17, 2))
      : 0;

  // Glowing comet trail particles trailing behind the flying Bezier coordinate
  const trailPoints: { x: number; y: number; alpha: number; radius: number }[] = [];
  if (showFlight && flyOpacity > 0.05) {
    for (let k = 1; k <= 5; k++) {
      const tt = Math.max(0, flightT - k * 0.048);
      if (tt <= 0.01 && flightT < 0.06) continue;
      const tInv = 1 - tt;
      trailPoints.push({
        x: tInv * tInv * startX + 2 * tInv * tt * ctrlX + tt * tt * endX,
        y: tInv * tInv * startY + 2 * tInv * tt * ctrlY + tt * tt * endY,
        alpha: flyOpacity * (1 - k * 0.16) * 0.65,
        radius: Math.max(4, 13 - k * 1.8),
      });
    }
  }

  return {
    stages,
    rows,
    connectors,
    rowFontSize: Math.round(baseFont * fitScale),
    bottomNoteY,
    transIdx,
    localP,
    phase,
    fromStage,
    toStage,
    activeNote,
    showFlight,
    flightT,
    arcDrawP,
    movingToken,
    toToken,
    displayFlyingToken,
    motionType,
    startX,
    startY,
    ctrlX,
    ctrlY,
    endX,
    endY,
    flyX,
    flyY,
    flyScale,
    flyOpacity,
    landRingP,
    relationSymbol,
    relationFlipped,
    midFlipStrength,
    trailPoints,
  };
}
