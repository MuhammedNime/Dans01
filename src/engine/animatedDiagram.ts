import type {
  AnimatedDiagramData,
  AnimatedShapeElement,
  AnimatedShapeKind,
  DiagramColorRole,
} from "../types";

// ============================================================================
// Safe Mathematical Expression Evaluator (Recursive Descent — No eval)
// Supports: +, -, *, /, ^, (...), implicit multiplication (2x, 2(x+1), xsin(x)),
// constants (pi, e), functions (sin, cos, tan, abs, sqrt, ln, log, exp, floor, ceil)
// ============================================================================

type Token =
  | { type: "num"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" };

function normalizeDiagramMathInput(expr: string): string {
  let s = (expr || "")
    .replace(/×|\\times|\\cdot/g, "*")
    .replace(/÷|\\div/g, "/")
    .replace(/−/g, "-")
    .replace(/π|\\pi/g, "pi")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/\\left|\\right/g, "")
    .replace(/\\(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|abs|sqrt|ln|log|exp|floor|ceil)\b/g, "$1")
    .trim();

  for (let pass = 0; pass < 3; pass++) {
    const next = s.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "(($1)/($2))");
    if (next === s) break;
    s = next;
  }
  for (let pass = 0; pass < 3; pass++) {
    const next = s.replace(/\\sqrt(?:\[[^\]]*\])?\s*\{([^{}]+)\}/g, "sqrt($1)");
    if (next === s) break;
    s = next;
  }

  return s
    .replace(/\{/g, "(")
    .replace(/\}/g, ")")
    .replace(/√/g, "sqrt")
    .trim();
}

function tokenizeMathExpr(input: string): Token[] {
  const s = normalizeDiagramMathInput(input);

  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < s.length && /[0-9.]/.test(s[i])) {
        numStr += s[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return [];
      tokens.push({ type: "num", value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let ident = "";
      while (i < s.length && /[a-zA-Z]/.test(s[i])) {
        ident += s[i++];
      }
      tokens.push({ type: "ident", value: ident.toLowerCase() });
      continue;
    }
    if ("+-*/^".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    // Unknown char
    i++;
  }

  // Insert implicit multiplication tokens where appropriate:
  // e.g. 2 x -> 2 * x, 2 ( -> 2 * (, ) x -> ) * x, ) ( -> ) * (, x ( -> only if x is not a function
  const FN_NAMES = new Set([
    "sin",
    "cos",
    "tan",
    "sec",
    "csc",
    "cot",
    "arcsin",
    "arccos",
    "arctan",
    "asin",
    "acos",
    "atan",
    "sinh",
    "cosh",
    "tanh",
    "abs",
    "sqrt",
    "ln",
    "log",
    "exp",
    "floor",
    "ceil",
  ]);
  const out: Token[] = [];
  for (let k = 0; k < tokens.length; k++) {
    const cur = tokens[k];
    const prev = out[out.length - 1];
    if (prev) {
      const prevIsVal =
        prev.type === "num" ||
        prev.type === "rparen" ||
        (prev.type === "ident" && !FN_NAMES.has(prev.value));
      const curStartsVal =
        cur.type === "num" || cur.type === "ident" || cur.type === "lparen";
      if (prevIsVal && curStartsVal) {
        out.push({ type: "op", value: "*" });
      }
    }
    out.push(cur);
  }
  return out;
}

export function evaluateMathExpr(
  expr: string,
  xVal: number,
  params?: Record<string, number>
): number | null {
  const cleaned = (expr || "")
    .replace(
      /^(?:dy\s*\/\s*dx|d\s*\/\s*dx\s*\([^)]*\)|[fghyFGH]'*\s*(?:\(\s*[xt]\s*\))?|[a-zA-Z]'+\s*\(\s*[xt]\s*\))\s*=\s*/i,
      ""
    )
    .trim();
  if (!cleaned) return null;
  const tokens = tokenizeMathExpr(cleaned);
  if (tokens.length === 0) return null;

  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token | undefined => tokens[pos++];

  const peekOp = (ops: string): string | null => {
    const t = peek();
    return t && t.type === "op" && ops.includes(t.value) ? t.value : null;
  };

  const parseExpr = (): number => {
    let left = parseTerm();
    let op: string | null;
    while ((op = peekOp("+-")) !== null) {
      consume();
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    let op: string | null;
    while ((op = peekOp("*/")) !== null) {
      consume();
      const right = parsePower();
      left = op === "*" ? left * right : right === 0 ? NaN : left / right;
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peekOp("^") !== null) {
      consume();
      const exp = parsePower(); // right-associative
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    const op = peekOp("+-");
    if (op !== null) {
      consume();
      const v = parseUnary();
      return op === "-" ? -v : v;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) return NaN;
    if (tok.type === "num") {
      consume();
      return tok.value;
    }
    if (tok.type === "lparen") {
      consume();
      const val = parseExpr();
      if (peek()?.type === "rparen") consume();
      return val;
    }
    if (tok.type === "ident") {
      consume();
      if (tok.value === "x" || tok.value === "t") return xVal;
      if (params && tok.value in params) return params[tok.value];
      if (tok.value === "pi") return Math.PI;
      if (tok.value === "e") return Math.E;

      // Optional exponent directly on function name (e.g. sec^2(x), sin^2(x))
      let fnExp: number | null = null;
      if (peekOp("^") !== null) {
        consume();
        fnExp = parseUnary();
        if (peekOp("*") !== null) {
          consume();
        }
      }

      // Function call
      let arg = NaN;
      if (peek()?.type === "lparen") {
        consume();
        arg = parseExpr();
        if (peek()?.type === "rparen") consume();
      } else {
        arg = parseUnary();
      }
      const applyFn = (): number => {
        switch (tok.value) {
          case "sin":
            return Math.sin(arg);
          case "cos":
            return Math.cos(arg);
          case "tan":
            return Math.tan(arg);
          case "sec": {
            const c = Math.cos(arg);
            return Math.abs(c) < 1e-6 ? NaN : 1 / c;
          }
          case "csc": {
            const si = Math.sin(arg);
            return Math.abs(si) < 1e-6 ? NaN : 1 / si;
          }
          case "cot": {
            const t = Math.tan(arg);
            return Math.abs(t) < 1e-6 ? NaN : 1 / t;
          }
          case "arcsin":
          case "asin":
            return Math.abs(arg) > 1 ? NaN : Math.asin(arg);
          case "arccos":
          case "acos":
            return Math.abs(arg) > 1 ? NaN : Math.acos(arg);
          case "arctan":
          case "atan":
            return Math.atan(arg);
          case "sinh":
            return Math.sinh(arg);
          case "cosh":
            return Math.cosh(arg);
          case "tanh":
            return Math.tanh(arg);
          case "abs":
            return Math.abs(arg);
          case "sqrt":
            return arg < 0 ? NaN : Math.sqrt(arg);
          case "ln":
            return arg <= 0 ? NaN : Math.log(arg);
          case "log":
            return arg <= 0 ? NaN : Math.log10(arg);
          case "exp":
            return Math.exp(arg);
          case "floor":
            return Math.floor(arg);
          case "ceil":
            return Math.ceil(arg);
          default:
            return NaN;
        }
      };
      const fnVal = applyFn();
      return fnExp !== null ? Math.pow(fnVal, fnExp) : fnVal;
    }
    return NaN;
  };

  try {
    const result = parseExpr();
    return Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

// ============================================================================
// Diagram Geometry & Animation Frame Computation (Shared by SVG & Canvas2D)
// ============================================================================

export interface DiagramBoardBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RiemannBarFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
}

export interface ComputedCurveFrame {
  segments: { x: number; y: number }[][];
  areaPolygon?: { x: number; y: number }[];
  riemannBars?: RiemannBarFrame[];
  riemannCount?: number;
  color: DiagramColorRole;
  label?: string;
  labelPos?: { x: number; y: number };
  dot?: {
    x: number;
    y: number;
    axisX: number;
    axisY: number;
    mathX: number;
    mathY: number;
  };
  tangent?: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    slope: number;
  };
}

export interface ComputedShapeFrame {
  kind: AnimatedShapeKind;
  color: DiagramColorRole;
  dashed: boolean;
  fill: boolean;
  fillOpacity: number;
  openDot?: boolean;
  alpha: number;
  drawFraction: number;
  label?: string;
  // Coordinates in board pixel space:
  px: number;
  py: number;
  px2: number;
  py2: number;
  rx: number;
  ry: number;
  startAngleRad: number;
  endAngleRad: number;
  widthPx: number;
  heightPx: number;
  pointsPx: { x: number; y: number }[];
  rotationRad: number;
  scale: number;
}

export interface ComputedParameterFrame {
  name: string;
  label: string;
  value: number;
  from: number;
  to: number;
  progress: number;
  unit: string;
}

export interface ComputedDiagramFrame {
  board: DiagramBoardBox;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  showGrid: boolean;
  showAxes: boolean;
  originPx: { x: number; y: number };
  xTicks: { px: number; label: string }[];
  yTicks: { py: number; label: string }[];
  gridX: number[];
  gridY: number[];
  parameters: ComputedParameterFrame[];
  curves: ComputedCurveFrame[];
  shapes: ComputedShapeFrame[];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function pickTickStep(span: number): number {
  if (!Number.isFinite(span) || span <= 0) return 1;
  if (span <= 4) return 0.5;
  if (span <= 14) return 1;
  if (span <= 30) return 2;
  if (span <= 80) return 5;
  return Math.max(10, Math.ceil(span / 12));
}

function sanitizeBound(raw: unknown, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) > 1000) return fallback;
  return n;
}

export function computeAnimatedDiagramFrame(
  rawData: AnimatedDiagramData | undefined,
  progress: number,
  board: DiagramBoardBox,
  options?: { riemannEnabled?: boolean }
): ComputedDiagramFrame {
  const data = rawData || ANIMATED_DIAGRAM_PRESETS[0].data;
  const xMin = sanitizeBound(data.xMin, -5);
  let xMax = sanitizeBound(data.xMax, xMin + 10);
  if (xMax - xMin < 0.2 || xMax - xMin > 1000) {
    xMax = xMin + 10;
  }

  const yMin = sanitizeBound(data.yMin, -4);
  let yMax = sanitizeBound(data.yMax, yMin + 8);
  if (yMax - yMin < 0.2 || yMax - yMin > 1000) {
    yMax = yMin + 8;
  }

  const spanX = xMax - xMin;
  const spanY = yMax - yMin;

  const toPx = (mx: number) => board.x + ((mx - xMin) / spanX) * board.w;
  const toPy = (my: number) => board.y + ((yMax - my) / spanY) * board.h;
  const scaleX = board.w / spanX;
  const scaleY = board.h / spanY;

  const stepX = pickTickStep(spanX);
  const stepY = pickTickStep(spanY);
  const gridX: number[] = [];
  const xTicks: { px: number; label: string }[] = [];
  for (
    let gx = Math.ceil(xMin / stepX) * stepX, guard = 0;
    gx <= xMax + 1e-6 && guard < 120;
    gx += stepX, guard++
  ) {
    const val = Math.round(gx * 100) / 100;
    const px = toPx(val);
    gridX.push(px);
    if (Math.abs(val) > 1e-4) {
      xTicks.push({ px, label: String(val) });
    }
  }

  const gridY: number[] = [];
  const yTicks: { py: number; label: string }[] = [];
  for (
    let gy = Math.ceil(yMin / stepY) * stepY, guard = 0;
    gy <= yMax + 1e-6 && guard < 120;
    gy += stepY, guard++
  ) {
    const val = Math.round(gy * 100) / 100;
    const py = toPy(val);
    gridY.push(py);
    if (Math.abs(val) > 1e-4) {
      yTicks.push({ py, label: String(val) });
    }
  }

  const originPx = {
    x: Math.max(board.x, Math.min(board.x + board.w, toPx(0))),
    y: Math.max(board.y, Math.min(board.y + board.h, toPy(0))),
  };

  // Compute animated parameter sliders (Desmos/GeoGebra style live parameter morphing)
  const paramMap: Record<string, number> = {};
  const resolvedParameters: ComputedParameterFrame[] = (data.parameters || [])
    .filter((p) => p && typeof p.name === "string" && p.name.trim())
    .map((p) => {
      const name = p.name.trim().toLowerCase();
      const sAt = clamp01(p.startAt ?? 0.14);
      const eAt = Math.max(sAt + 0.08, clamp01(p.endAt ?? 0.9));
      const tp = easeInOutCubic((progress - sAt) / (eAt - sAt));
      const fromV = Number.isFinite(Number(p.from)) ? Number(p.from) : 1;
      const toV = Number.isFinite(Number(p.to)) ? Number(p.to) : 2;
      const value = Math.round(lerp(fromV, toV, tp) * 100) / 100;
      paramMap[name] = value;
      return {
        name: p.name.trim(),
        label: p.label?.trim() || p.name.trim(),
        value,
        from: fromV,
        to: toV,
        progress: tp,
        unit: p.unit?.trim() || "",
      };
    });

  // Compute function curves
  const curves: ComputedCurveFrame[] = (data.functions || []).map((fn) => {
    const dStart = clamp01(fn.drawStart ?? 0.04);
    const dEnd = Math.max(dStart + 0.05, clamp01(fn.drawEnd ?? 0.55));
    const drawP = easeInOutCubic((progress - dStart) / (dEnd - dStart));

    const maxDrawX = lerp(xMin, xMax, drawP);
    const sampleCount = 120;
    const segments: { x: number; y: number }[][] = [];
    let currentSeg: { x: number; y: number }[] = [];
    let prevMy: number | null = null;

    for (let i = 0; i <= sampleCount; i++) {
      const mx = lerp(xMin, maxDrawX, i / sampleCount);
      if (drawP <= 0.005) break;
      const my = evaluateMathExpr(fn.expr, mx, paramMap);
      if (my === null || my < yMin - spanY * 0.6 || my > yMax + spanY * 0.6) {
        if (currentSeg.length >= 2) segments.push(currentSeg);
        currentSeg = [];
        prevMy = null;
        continue;
      }
      const px = toPx(mx);
      const py = toPy(my);
      if (currentSeg.length > 0) {
        const prev = currentSeg[currentSeg.length - 1];
        const asymJump =
          Math.abs(py - prev.y) > board.h * 0.55 ||
          (prevMy !== null && prevMy * my < 0 && Math.abs(my - prevMy) > spanY * 1.15);
        if (asymJump) {
          if (currentSeg.length >= 2) segments.push(currentSeg);
          currentSeg = [];
        }
      }
      currentSeg.push({ x: px, y: py });
      prevMy = my;
    }
    if (currentSeg.length >= 2) segments.push(currentSeg);

    // Optional shaded area under curve (or between two curves via areaToExpr) + progressive Riemann rectangles
    let areaPolygon: { x: number; y: number }[] | undefined;
    let riemannBars: RiemannBarFrame[] | undefined;
    let riemannCount: number | undefined;
    if (fn.fillUnderCurve && drawP > 0.04) {
      const aFromRaw = sanitizeBound(fn.areaFromX, xMin + spanX * 0.25);
      const aToRaw = sanitizeBound(fn.areaToX, xMax - spanX * 0.25);
      const aLeft = Math.max(xMin, Math.min(aFromRaw, aToRaw));
      const aRight = Math.min(xMax, Math.max(aFromRaw, aToRaw));
      const areaP = easeInOutCubic((progress - (dStart + 0.12)) / 0.5);
      const curRight = lerp(aLeft, aRight, areaP);
      if (curRight - aLeft > 0.05) {
        const areaSamples = 48;
        const lowerExpr = fn.areaToExpr?.trim();
        if (lowerExpr) {
          const topPts: { x: number; y: number }[] = [];
          const botPts: { x: number; y: number }[] = [];
          for (let i = 0; i <= areaSamples; i++) {
            const mx = lerp(aLeft, curRight, i / areaSamples);
            const myTop = evaluateMathExpr(fn.expr, mx, paramMap);
            const myBot = evaluateMathExpr(lowerExpr, mx, paramMap);
            if (myTop !== null && myBot !== null) {
              topPts.push({
                x: toPx(mx),
                y: Math.max(board.y, Math.min(board.y + board.h, toPy(myTop))),
              });
              botPts.push({
                x: toPx(mx),
                y: Math.max(board.y, Math.min(board.y + board.h, toPy(myBot))),
              });
            }
          }
          const combined = [...topPts, ...botPts.reverse()];
          if (combined.length >= 6) {
            areaPolygon = combined;
          }
        } else {
          const baselineY = Math.max(board.y, Math.min(board.y + board.h, toPy(0)));
          const pts: { x: number; y: number }[] = [{ x: toPx(aLeft), y: baselineY }];
          for (let i = 0; i <= areaSamples; i++) {
            const mx = lerp(aLeft, curRight, i / areaSamples);
            const my = evaluateMathExpr(fn.expr, mx, paramMap);
            if (my !== null) {
              const clampedPy = Math.max(board.y, Math.min(board.y + board.h, toPy(my)));
              pts.push({ x: toPx(mx), y: clampedPy });
            }
          }
          pts.push({ x: toPx(curRight), y: baselineY });
          if (pts.length >= 4) {
            areaPolygon = pts;
          }
        }

        // Progressive Riemann approximation bars (subdividing 5 -> 9 -> 16 -> 24 as area grows)
        const showRiemann =
          fn.riemannMode !== "off" &&
          (fn.riemannMode === "steps" || options?.riemannEnabled !== false);
        if (showRiemann) {
          const totalSpan = Math.max(0.05, aRight - aLeft);
          const nCount =
            fn.riemannMode === "steps"
              ? areaP < 0.35
                ? 5
                : areaP < 0.65
                  ? 10
                  : 18
              : areaP < 0.38
                ? 5
                : areaP < 0.72
                  ? 10
                  : 16;
          riemannCount = nCount;
          const dx = totalSpan / nCount;
          const baseZeroY = Math.max(board.y, Math.min(board.y + board.h, toPy(0)));
          const bars: RiemannBarFrame[] = [];
          for (let k = 0; k < nCount; k++) {
            const barStartFrac = k / nCount;
            const barGrow = clamp01((areaP - barStartFrac * 0.75) / 0.25);
            if (barGrow <= 0.02) continue;
            const x0 = aLeft + k * dx;
            const xMid = x0 + dx * 0.5;
            const yTopVal = evaluateMathExpr(fn.expr, xMid, paramMap);
            if (yTopVal === null) continue;
            const pyTop = Math.max(board.y, Math.min(board.y + board.h, toPy(yTopVal)));
            let pyBot = baseZeroY;
            if (lowerExpr) {
              const yBotVal = evaluateMathExpr(lowerExpr, xMid, paramMap);
              if (yBotVal !== null) {
                pyBot = Math.max(board.y, Math.min(board.y + board.h, toPy(yBotVal)));
              }
            }
            const px0 = toPx(x0);
            const px1 = toPx(x0 + dx);
            const rawY = Math.min(pyTop, pyBot);
            const rawH = Math.abs(pyBot - pyTop) * barGrow;
            const animY = pyTop < pyBot ? pyBot - rawH : pyBot;
            bars.push({
              x: px0 + 1,
              y: animY,
              w: Math.max(3, px1 - px0 - 2),
              h: Math.max(1, rawH),
              alpha: fn.riemannMode === "steps" ? 0.52 : areaP > 0.85 ? (1 - (areaP - 0.85) / 0.15) * 0.42 + 0.16 : 0.44,
            });
            void rawY;
          }
          if (bars.length > 0) riemannBars = bars;
        }
      }
    }

    let labelPos: { x: number; y: number } | undefined;
    if (fn.label && segments.length > 0) {
      const lastSeg = segments[segments.length - 1];
      const pt = lastSeg[Math.max(0, lastSeg.length - 4)];
      if (pt) {
        labelPos = {
          x: Math.max(board.x + 84, Math.min(board.x + board.w - 84, pt.x - 16)),
          y: Math.max(board.y + 42, Math.min(board.y + board.h - 32, pt.y - 26)),
        };
      }
    }

    let dot: ComputedCurveFrame["dot"];
    let tangent: ComputedCurveFrame["tangent"];
    if ((fn.trackDot || fn.tangentDot) && progress >= (fn.trackStart ?? 0.35)) {
      const tStart = clamp01(fn.trackStart ?? 0.35);
      const tEnd = Math.max(tStart + 0.05, clamp01(fn.trackEnd ?? 0.92));
      const tp = easeInOutCubic((progress - tStart) / (tEnd - tStart));
      const fromX = sanitizeBound(fn.trackFromX, xMin + spanX * 0.18);
      const toX = sanitizeBound(fn.trackToX, xMax - spanX * 0.18);
      const mathX = lerp(fromX, toX, tp);
      const mathY = evaluateMathExpr(fn.expr, mathX, paramMap);
      if (mathY !== null) {
        dot = {
          x: toPx(mathX),
          y: toPy(mathY),
          axisX: originPx.x,
          axisY: originPx.y,
          mathX: Math.round(mathX * 100) / 100,
          mathY: Math.round(mathY * 100) / 100,
        };
        if (fn.tangentDot) {
          const h = 0.002;
          const yPlus = evaluateMathExpr(fn.expr, mathX + h, paramMap);
          const yMinus = evaluateMathExpr(fn.expr, mathX - h, paramMap);
          if (yPlus !== null && yMinus !== null) {
            const slope = (yPlus - yMinus) / (2 * h);
            if (Number.isFinite(slope) && Math.abs(slope) <= 1000) {
              const dx = Math.min(
                spanX * 0.24,
                Math.max(spanX * 0.06, (spanY * 0.35) / Math.max(0.25, Math.abs(slope)))
              );
              const x1 = mathX - dx;
              const y1 = mathY - slope * dx;
              const x2 = mathX + dx;
              const y2 = mathY + slope * dx;
              tangent = {
                x1: toPx(x1),
                y1: toPy(y1),
                x2: toPx(x2),
                y2: toPy(y2),
                slope: Math.round(slope * 100) / 100,
              };
            }
          }
        }
      }
    }

    return {
      segments,
      areaPolygon,
      riemannBars,
      riemannCount,
      color: fn.color || "accent",
      label: fn.label,
      labelPos,
      dot,
      tangent,
    };
  });

  // Compute animated geometric shapes
  const shapes: ComputedShapeFrame[] = (data.elements || []).map((el) => {
    const appearAt = clamp01(el.appearAt ?? 0);
    const alpha = clamp01((progress - appearAt) / 0.08);

    const aStart = clamp01(el.animStart ?? 0.12);
    const aEnd = Math.max(aStart + 0.05, clamp01(el.animEnd ?? 0.86));
    const rawT = clamp01((progress - aStart) / (aEnd - aStart));
    const animT = el.loopOscillate
      ? easeInOutCubic(rawT <= 0.5 ? rawT * 2 : (1 - rawT) * 2)
      : easeInOutCubic(rawT);

    const drawFraction = el.drawProgress
      ? easeInOutCubic((progress - appearAt) / Math.max(0.18, (aEnd - appearAt) * 0.65))
      : 1;

    const curX = el.toX !== undefined ? lerp(el.x, el.toX, animT) : el.x;
    const curY = el.toY !== undefined ? lerp(el.y, el.toY, animT) : el.y;
    const baseX2 = el.x2 ?? el.x;
    const baseY2 = el.y2 ?? el.y;
    const curX2 = el.toX2 !== undefined ? lerp(baseX2, el.toX2, animT) : baseX2;
    const curY2 = el.toY2 !== undefined ? lerp(baseY2, el.toY2, animT) : baseY2;

    const r = el.radius ?? 1.5;
    const curR = el.toRadius !== undefined ? lerp(r, el.toRadius, animT) : r;

    const startDeg = el.startAngleDeg ?? 0;
    const endDeg = el.endAngleDeg ?? 90;
    const curEndDeg = el.toEndAngleDeg !== undefined ? lerp(endDeg, el.toEndAngleDeg, animT) : endDeg;

    const rotDeg = el.rotationDeg ?? 0;
    const curRotDeg = el.toRotationDeg !== undefined ? lerp(rotDeg, el.toRotationDeg, animT) : rotDeg;

    const sc = el.scale ?? 1;
    const curScale = el.toScale !== undefined ? lerp(sc, el.toScale, animT) : sc;

    // Convert polygon points relative to (curX, curY) with rotation & scale
    const rad = (curRotDeg * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const pointsPx = (el.points || []).map((pt) => {
      const sx = pt.x * curScale;
      const sy = pt.y * curScale;
      const rxPt = sx * cosR - sy * sinR;
      const ryPt = sx * sinR + sy * cosR;
      return {
        x: toPx(curX + rxPt),
        y: toPy(curY + ryPt),
      };
    });

    return {
      kind: el.kind,
      color: el.color || "accent",
      dashed: Boolean(el.dashed),
      fill: Boolean(el.fill),
      fillOpacity: el.fillOpacity ?? 0.22,
      openDot: Boolean(el.openDot),
      alpha,
      drawFraction,
      label: el.label,
      px: toPx(curX),
      py: toPy(curY),
      px2: toPx(curX2),
      py2: toPy(curY2),
      rx: Math.abs(curR * scaleX),
      ry: Math.abs(curR * scaleY),
      startAngleRad: (-startDeg * Math.PI) / 180,
      endAngleRad: (-curEndDeg * Math.PI) / 180,
      widthPx: (el.width ?? 2) * curScale * scaleX,
      heightPx: (el.height ?? 1.5) * curScale * scaleY,
      pointsPx,
      rotationRad: -rad,
      scale: curScale,
    };
  });

  return {
    board,
    xMin,
    xMax,
    yMin,
    yMax,
    showGrid: data.showGrid !== false,
    showAxes: data.showAxes !== false,
    originPx,
    xTicks,
    yTicks,
    gridX,
    gridY,
    parameters: resolvedParameters,
    curves,
    shapes,
  };
}

export function createDefaultAnimatedElement(kind: AnimatedShapeKind): AnimatedShapeElement {
  switch (kind) {
    case "arrow":
      return { kind: "arrow", x: 0, y: 0, x2: 3, y2: 2, toX2: 3, toY2: 2, drawProgress: true, color: "accent" };
    case "line":
      return { kind: "line", x: -3, y: 0, x2: 3, y2: 3, drawProgress: true, color: "ink" };
    case "circle":
      return { kind: "circle", x: 0, y: 0, radius: 2, toRadius: 2.5, color: "secondary", fill: true };
    case "arc":
      return {
        kind: "arc",
        x: 0,
        y: 0,
        radius: 1.8,
        startAngleDeg: 0,
        endAngleDeg: 15,
        toEndAngleDeg: 120,
        color: "accent",
        fill: true,
      };
    case "rect":
      return {
        kind: "rect",
        x: -1,
        y: 0,
        width: 2.5,
        height: 1.8,
        toX: 1,
        toY: 0,
        toRotationDeg: 45,
        color: "secondary",
        fill: true,
      };
    case "polygon":
      return {
        kind: "polygon",
        x: 0,
        y: 0,
        points: [
          { x: -1.5, y: -1 },
          { x: 1.5, y: -1 },
          { x: 0, y: 1.5 },
        ],
        toX: 1.5,
        toRotationDeg: 180,
        color: "accent",
        fill: true,
      };
    case "right_angle":
      return { kind: "right_angle", x: 0, y: 0, width: 0.55, rotationDeg: 0, color: "accent", fill: true };
    case "point":
    default:
      return { kind: "point", x: -2, y: 1, toX: 2, toY: 2, label: "P", color: "accent" };
  }
}

export const ANIMATED_DIAGRAM_PRESETS: {
  id: string;
  label: string;
  data: AnimatedDiagramData;
}[] = [
  {
    id: "parabola",
    label: "منحنى y = x² + نقطة متحركة",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -4,
      xMax: 4,
      yMin: -1,
      yMax: 9,
      functions: [
        {
          expr: "x^2",
          label: "y = x²",
          color: "accent",
          drawStart: 0.04,
          drawEnd: 0.45,
          trackDot: true,
          trackFromX: -2.6,
          trackToX: 2.6,
          trackStart: 0.4,
          trackEnd: 0.94,
        },
      ],
      elements: [],
    },
  },
  {
    id: "unit_circle",
    label: "دائرة وزاوية دوّارة (sin/cos)",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -2.2,
      xMax: 2.2,
      yMin: -1.8,
      yMax: 1.8,
      functions: [],
      elements: [
        {
          kind: "circle",
          x: 0,
          y: 0,
          radius: 1.3,
          color: "ink",
          drawProgress: true,
          appearAt: 0,
          animEnd: 0.25,
        },
        {
          kind: "arc",
          x: 0,
          y: 0,
          radius: 0.55,
          startAngleDeg: 0,
          endAngleDeg: 10,
          toEndAngleDeg: 135,
          color: "accent",
          fill: true,
          fillOpacity: 0.28,
          animStart: 0.2,
          animEnd: 0.88,
          label: "θ",
        },
        {
          kind: "arrow",
          x: 0,
          y: 0,
          x2: 1.3,
          y2: 0,
          toX2: -0.92,
          toY2: 0.92,
          color: "accent",
          animStart: 0.2,
          animEnd: 0.88,
          label: "r",
        },
      ],
    },
  },
  {
    id: "triangle_to_rect",
    label: "تدوير مثلث ليُكمل مستطيلاً",
    data: {
      showGrid: true,
      showAxes: false,
      xMin: -4,
      xMax: 4,
      yMin: -3,
      yMax: 3,
      functions: [],
      elements: [
        {
          kind: "polygon",
          x: 0,
          y: 0,
          points: [
            { x: -2, y: -1.2 },
            { x: 2, y: -1.2 },
            { x: -2, y: 1.4 },
          ],
          color: "secondary",
          fill: true,
          fillOpacity: 0.28,
          appearAt: 0,
        },
        {
          kind: "polygon",
          x: -2,
          y: -0.5,
          points: [
            { x: -2, y: -1.2 },
            { x: 2, y: -1.2 },
            { x: -2, y: 1.4 },
          ],
          toX: 0,
          toY: 0.2,
          rotationDeg: 0,
          toRotationDeg: 180,
          color: "accent",
          fill: true,
          fillOpacity: 0.32,
          animStart: 0.22,
          animEnd: 0.85,
        },
      ],
    },
  },
  {
    id: "vectors",
    label: "جمع المتجهات بالانزلاق",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -1,
      xMax: 7,
      yMin: -1,
      yMax: 6,
      functions: [],
      elements: [
        {
          kind: "arrow",
          x: 0,
          y: 0,
          x2: 3,
          y2: 1,
          color: "ink",
          drawProgress: true,
          appearAt: 0.04,
          animEnd: 0.3,
          label: "A",
        },
        {
          kind: "arrow",
          x: 0,
          y: 0,
          x2: 2,
          y2: 3,
          toX: 3,
          toY: 1,
          toX2: 5,
          toY2: 4,
          color: "secondary",
          animStart: 0.3,
          animEnd: 0.65,
          label: "B",
        },
        {
          kind: "arrow",
          x: 0,
          y: 0,
          x2: 5,
          y2: 4,
          color: "accent",
          drawProgress: true,
          appearAt: 0.65,
          animStart: 0.65,
          animEnd: 0.92,
          label: "A+B",
        },
      ],
    },
  },
  {
    id: "linear_slope",
    label: "خط مستقيم y = 0.5x + 1 + نقطة تتحرك",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -4,
      xMax: 6,
      yMin: -2,
      yMax: 5,
      functions: [
        {
          expr: "0.5*x + 1",
          label: "y = 0.5x + 1",
          color: "secondary",
          drawStart: 0.05,
          drawEnd: 0.45,
          trackDot: true,
          trackFromX: -2,
          trackToX: 4,
          trackStart: 0.42,
          trackEnd: 0.92,
        },
      ],
      elements: [],
    },
  },
  {
    id: "integral_area",
    label: "المساحة تحت المنحنى (تكامل ∫x²dx)",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -1,
      xMax: 4,
      yMin: -1,
      yMax: 9,
      functions: [
        {
          expr: "x^2",
          label: "y = x²",
          color: "accent",
          drawStart: 0.04,
          drawEnd: 0.4,
          fillUnderCurve: true,
          areaFromX: 0,
          areaToX: 2.6,
        },
      ],
      elements: [],
    },
  },
  {
    id: "tangent_derivative",
    label: "المماس والمشتقة على y = x²",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -3.5,
      xMax: 3.5,
      yMin: -1,
      yMax: 8,
      functions: [
        {
          expr: "x^2",
          label: "y = x²",
          color: "secondary",
          drawStart: 0.04,
          drawEnd: 0.36,
          trackDot: true,
          tangentDot: true,
          trackFromX: -2.2,
          trackToX: 2.2,
          trackStart: 0.35,
          trackEnd: 0.95,
        },
      ],
      elements: [],
    },
  },
  {
    id: "area_between_curves",
    label: "المساحة بين منحنيين y = x و y = x²",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -0.5,
      xMax: 1.8,
      yMin: -0.3,
      yMax: 1.8,
      functions: [
        {
          expr: "x",
          label: "y = x",
          color: "accent",
          drawStart: 0.04,
          drawEnd: 0.35,
          fillUnderCurve: true,
          areaFromX: 0,
          areaToX: 1,
          areaToExpr: "x^2",
        },
        {
          expr: "x^2",
          label: "y = x²",
          color: "secondary",
          drawStart: 0.12,
          drawEnd: 0.45,
        },
      ],
      elements: [
        {
          kind: "point",
          x: 1,
          y: 1,
          label: "(1, 1)",
          color: "ink",
          appearAt: 0.48,
        },
      ],
    },
  },
  {
    id: "asymptote_hyperbola",
    label: "الدالة الكسرية y = 1/x + خط تقارب",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -4,
      xMax: 4,
      yMin: -5,
      yMax: 5,
      functions: [
        {
          expr: "1/x",
          label: "y = 1/x",
          color: "accent",
          drawStart: 0.05,
          drawEnd: 0.55,
        },
      ],
      elements: [
        {
          kind: "line",
          x: 0,
          y: -5,
          x2: 0,
          y2: 5,
          dashed: true,
          color: "secondary",
          label: "x = 0",
          appearAt: 0.25,
        },
        {
          kind: "point",
          x: 0,
          y: 0,
          openDot: true,
          color: "accent",
          label: "غير معرف",
          appearAt: 0.4,
        },
      ],
    },
  },
  {
    id: "sine_cosine_waves",
    label: "موجتا sin(x) و cos(x) متحركتان",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -3.5,
      xMax: 6.5,
      yMin: -1.6,
      yMax: 1.6,
      functions: [
        {
          expr: "sin(x)",
          label: "y = sin(x)",
          color: "accent",
          drawStart: 0.04,
          drawEnd: 0.55,
          trackDot: true,
          trackFromX: 0,
          trackToX: 6.28,
          trackStart: 0.45,
          trackEnd: 0.94,
        },
        {
          expr: "cos(x)",
          label: "y = cos(x)",
          color: "secondary",
          drawStart: 0.14,
          drawEnd: 0.65,
        },
      ],
      elements: [],
    },
  },
  {
    id: "quadratic_roots",
    label: "جذور الدالة التربيعية y = x² - 4",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -4,
      xMax: 4,
      yMin: -5,
      yMax: 6,
      functions: [
        {
          expr: "x^2 - 4",
          label: "y = x² - 4",
          color: "accent",
          drawStart: 0.05,
          drawEnd: 0.48,
          trackDot: true,
          trackFromX: -2,
          trackToX: 2,
          trackStart: 0.5,
          trackEnd: 0.92,
        },
      ],
      elements: [
        {
          kind: "point",
          x: -2,
          y: 0,
          label: "(-2, 0)",
          color: "secondary",
          appearAt: 0.45,
        },
        {
          kind: "point",
          x: 2,
          y: 0,
          label: "(2, 0)",
          color: "secondary",
          appearAt: 0.58,
        },
        {
          kind: "point",
          x: 0,
          y: -4,
          label: "(0, -4)",
          color: "ink",
          appearAt: 0.35,
        },
      ],
    },
  },
  {
    id: "derivative_cubic",
    label: "المشتقة والمماس على y = x³ - 3x",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -2.6,
      xMax: 2.6,
      yMin: -3.5,
      yMax: 3.5,
      functions: [
        {
          expr: "x^3 - 3*x",
          label: "y = x³ - 3x",
          color: "secondary",
          drawStart: 0.04,
          drawEnd: 0.38,
          trackDot: true,
          tangentDot: true,
          trackFromX: -1.8,
          trackToX: 1.8,
          trackStart: 0.36,
          trackEnd: 0.95,
        },
      ],
      elements: [
        {
          kind: "point",
          x: -1,
          y: 2,
          label: "عظمى (-1, 2)",
          color: "accent",
          appearAt: 0.48,
        },
        {
          kind: "point",
          x: 1,
          y: -2,
          label: "صغرى (1, -2)",
          color: "accent",
          appearAt: 0.72,
        },
      ],
    },
  },
  {
    id: "pythagoras_motion",
    label: "مثلث فيثاغورس القائم 3-4-5 المتحرك",
    data: {
      showGrid: true,
      showAxes: false,
      xMin: -0.8,
      xMax: 5.5,
      yMin: -0.8,
      yMax: 4.2,
      functions: [],
      elements: [
        {
          kind: "line",
          x: 0.5,
          y: 0.5,
          x2: 4.5,
          y2: 0.5,
          color: "ink",
          drawProgress: true,
          appearAt: 0.05,
          animEnd: 0.3,
          label: "4",
        },
        {
          kind: "line",
          x: 4.5,
          y: 0.5,
          x2: 4.5,
          y2: 3.5,
          color: "secondary",
          drawProgress: true,
          appearAt: 0.25,
          animEnd: 0.5,
          label: "3",
        },
        {
          kind: "line",
          x: 0.5,
          y: 0.5,
          x2: 4.5,
          y2: 3.5,
          color: "accent",
          drawProgress: true,
          appearAt: 0.45,
          animEnd: 0.78,
          label: "5",
        },
        {
          kind: "right_angle",
          x: 4.5,
          y: 0.5,
          width: 0.45,
          rotationDeg: 90,
          color: "accent",
          fill: true,
          appearAt: 0.3,
        },
      ],
    },
  },
  {
    id: "exp_log_mirror",
    label: "تماثل الدالة الأسية eˣ واللوغاريتمية ln(x)",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -2.2,
      xMax: 4.5,
      yMin: -2.2,
      yMax: 4.5,
      functions: [
        {
          expr: "exp(x)",
          label: "y = eˣ",
          color: "accent",
          drawStart: 0.04,
          drawEnd: 0.48,
          trackDot: true,
          trackFromX: -1.5,
          trackToX: 1.4,
          trackStart: 0.45,
          trackEnd: 0.92,
        },
        {
          expr: "ln(x)",
          label: "y = ln(x)",
          color: "secondary",
          drawStart: 0.22,
          drawEnd: 0.72,
        },
        {
          expr: "x",
          label: "y = x",
          color: "muted",
          drawStart: 0.1,
          drawEnd: 0.35,
        },
      ],
      elements: [
        {
          kind: "point",
          x: 0,
          y: 1,
          label: "(0, 1)",
          color: "accent",
          appearAt: 0.32,
        },
        {
          kind: "point",
          x: 1,
          y: 0,
          label: "(1, 0)",
          color: "secondary",
          appearAt: 0.52,
        },
      ],
    },
  },
  {
    id: "circle_inscribed_central",
    label: "الزاوية المركزية (120°) والمحيطية (60°)",
    data: {
      showGrid: false,
      showAxes: false,
      xMin: -2.4,
      xMax: 2.4,
      yMin: -2.1,
      yMax: 2.2,
      functions: [],
      elements: [
        {
          kind: "circle",
          x: 0,
          y: 0,
          radius: 1.65,
          color: "ink",
          drawProgress: true,
          appearAt: 0,
          animEnd: 0.26,
        },
        {
          kind: "arc",
          x: 0,
          y: 0,
          radius: 0.48,
          startAngleDeg: 210,
          endAngleDeg: 330,
          color: "accent",
          fill: true,
          fillOpacity: 0.26,
          appearAt: 0.28,
          label: "120°",
        },
        {
          kind: "line",
          x: 0,
          y: 0,
          x2: -1.43,
          y2: -0.82,
          color: "accent",
          drawProgress: true,
          appearAt: 0.2,
          animEnd: 0.44,
        },
        {
          kind: "line",
          x: 0,
          y: 0,
          x2: 1.43,
          y2: -0.82,
          color: "accent",
          drawProgress: true,
          appearAt: 0.2,
          animEnd: 0.44,
        },
        {
          kind: "line",
          x: 0,
          y: 1.65,
          x2: -1.43,
          y2: -0.82,
          color: "secondary",
          drawProgress: true,
          appearAt: 0.46,
          animEnd: 0.72,
        },
        {
          kind: "line",
          x: 0,
          y: 1.65,
          x2: 1.43,
          y2: -0.82,
          color: "secondary",
          drawProgress: true,
          appearAt: 0.46,
          animEnd: 0.72,
        },
        {
          kind: "point",
          x: 0,
          y: 1.65,
          label: "60°",
          color: "secondary",
          appearAt: 0.7,
        },
        {
          kind: "point",
          x: 0,
          y: 0,
          label: "O",
          color: "accent",
          appearAt: 0.12,
        },
      ],
    },
  },
  {
    id: "absolute_value_vertex",
    label: "القيمة المطلقة y = |x - 1| - 2",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -3,
      xMax: 5,
      yMin: -3,
      yMax: 4,
      functions: [
        {
          expr: "abs(x - 1) - 2",
          label: "y = |x - 1| - 2",
          color: "accent",
          drawStart: 0.05,
          drawEnd: 0.5,
          trackDot: true,
          trackFromX: -2,
          trackToX: 4,
          trackStart: 0.48,
          trackEnd: 0.94,
        },
      ],
      elements: [
        {
          kind: "point",
          x: 1,
          y: -2,
          label: "الرأس (1, -2)",
          color: "secondary",
          appearAt: 0.35,
        },
        {
          kind: "point",
          x: -1,
          y: 0,
          label: "(-1, 0)",
          color: "ink",
          appearAt: 0.56,
        },
        {
          kind: "point",
          x: 3,
          y: 0,
          label: "(3, 0)",
          color: "ink",
          appearAt: 0.72,
        },
      ],
    },
  },
  {
    id: "parallelogram_shear",
    label: "إثبات مساحة متوازي الأضلاع b × h",
    data: {
      showGrid: true,
      showAxes: false,
      xMin: -0.8,
      xMax: 6.2,
      yMin: -0.6,
      yMax: 3.8,
      functions: [],
      elements: [
        {
          kind: "polygon",
          x: 0,
          y: 0,
          points: [
            { x: 1.2, y: 0.4 },
            { x: 4.2, y: 0.4 },
            { x: 5.2, y: 2.8 },
            { x: 1.2, y: 2.8 },
          ],
          color: "secondary",
          fill: true,
          fillOpacity: 0.22,
          appearAt: 0,
        },
        {
          kind: "polygon",
          x: 0,
          y: 0,
          toX: 4.0,
          toY: 0,
          points: [
            { x: 0.2, y: 0.4 },
            { x: 1.2, y: 0.4 },
            { x: 1.2, y: 2.8 },
          ],
          color: "accent",
          fill: true,
          fillOpacity: 0.35,
          animStart: 0.24,
          animEnd: 0.82,
        },
        {
          kind: "line",
          x: 1.2,
          y: 0.4,
          x2: 1.2,
          y2: 2.8,
          dashed: true,
          color: "ink",
          label: "h",
          appearAt: 0.1,
        },
      ],
    },
  },
  {
    id: "normal_bell_curve",
    label: "منحنى التوزيع الطبيعي والمساحة",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -3.2,
      xMax: 3.2,
      yMin: -0.2,
      yMax: 1.35,
      functions: [
        {
          expr: "exp(-(x^2))",
          label: "y = e⁻ˣ²",
          color: "accent",
          drawStart: 0.04,
          drawEnd: 0.46,
          fillUnderCurve: true,
          areaFromX: -1,
          areaToX: 1,
        },
      ],
      elements: [
        {
          kind: "line",
          x: 0,
          y: 0,
          x2: 0,
          y2: 1,
          dashed: true,
          color: "secondary",
          label: "μ = 0",
          appearAt: 0.35,
        },
      ],
    },
  },
  {
    id: "parabola_slider",
    label: "متغير حي: تأثير المعامل a على القطع المكافئ",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -4,
      xMax: 4,
      yMin: -5,
      yMax: 5,
      parameters: [
        { name: "a", label: "المعامل a", from: -2.2, to: 2.2, startAt: 0.14, endAt: 0.92 },
      ],
      functions: [
        {
          expr: "a * (x^2)",
          label: "y = a·x²",
          color: "accent",
          drawStart: 0.02,
          drawEnd: 0.22,
        },
      ],
      elements: [],
    },
  },
  {
    id: "sine_wave_slider",
    label: "متغير حي: السعة (a) والتردد (b) للموجة الجيبية",
    data: {
      showGrid: true,
      showAxes: true,
      xMin: -4,
      xMax: 4,
      yMin: -3.2,
      yMax: 3.2,
      parameters: [
        { name: "a", label: "السعة a", from: 0.6, to: 2.4, startAt: 0.12, endAt: 0.72 },
        { name: "b", label: "التردد b", from: 1.0, to: 2.6, startAt: 0.28, endAt: 0.94 },
      ],
      functions: [
        {
          expr: "a * sin(b * x)",
          label: "y = a·sin(b·x)",
          color: "accent",
          drawStart: 0.02,
          drawEnd: 0.22,
        },
      ],
      elements: [],
    },
  },
];

export type MismatchedDiagramRecovery =
  | "division_four_steps"
  | "long_division"
  | "vertical_arithmetic"
  | "steps_list"
  | "step_equation";

export interface AnimatedDiagramMismatchResult {
  mismatch: boolean;
  reason?: string;
  recovery: MismatchedDiagramRecovery;
}

export function detectAnimatedDiagramContextMismatch(input: {
  title?: string;
  kicker?: string;
  mainExpression?: string;
  secondaryExpression?: string;
  narration?: string;
  steps?: { expr: string; note: string }[];
  animatedDiagram?: AnimatedDiagramData;
}): AnimatedDiagramMismatchResult {
  const ctx = `${input.title || ""} ${input.kicker || ""} ${input.mainExpression || ""} ${input.secondaryExpression || ""} ${input.narration || ""}`;
  const mainExpr = (input.mainExpression || "").trim();
  const secExpr = (input.secondaryExpression || "").trim();
  const exprCombined = `${mainExpr} ${secExpr}`;

  const rawFns = Array.isArray(input.animatedDiagram?.functions)
    ? input.animatedDiagram!.functions!.filter((f) => Boolean(f && f.expr && f.expr.trim()))
    : [];
  const rawEls = Array.isArray(input.animatedDiagram?.elements)
    ? input.animatedDiagram!.elements!.filter((el) => Boolean(el && el.kind))
    : [];

  const hasContent = rawFns.length > 0 || rawEls.length > 0;

  const hasGraphingIntent =
    /y\s*=|y'|f'?\s*\(\s*x\s*\)|g'?\s*\(\s*x\s*\)|d\s*\/\s*dx|dy\s*\/\s*dx|\b(?:sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|exp|lim)\b|∫|\\int|\\lim|منحن[ىي]|تمثيل\s*بيان|رسم\s*بيان|دال[هة]|مستو[ىي]\s*إحداث|إحداثي|ميل\s*(?:ال)?مستقيم|تقاطع\s*مع\s*المحور|مساح[هة]\s*تحت|نهاي[هة]|تفاضل|اشتقاق|قواعد\s*الاشتقاق|تقارب|مماس|مشتق|تكامل|متجه|دوران|انعكاس|انتقال|مثلث|دائر[هة]|زاوي[هة]|وتر|مقابل|مجاور|فيثاغورس|θ/i.test(
      ctx
    ) ||
    /(?:x\^2|x²|x\^3|x³|1\/x|e\^x)/.test(exprCombined);

  const isDivisionSlide =
    /[÷]|\\div|قسم[هة]|المقسوم|القاسم|الباقي|الكرسي|اقسم|اضرب|اطرح|أنزل\s*(?:ال)?رقم/i.test(ctx);

  const isFourMagicSteps =
    (/(÷|اقسم)/.test(ctx) && /(×|اضرب)/.test(ctx) && /(-|−|اطرح)/.test(ctx)) ||
    ((mainExpr.includes("->") || mainExpr.includes("→")) && /[÷×−\-↓]/.test(mainExpr));

  const isArithmeticOnly =
    !/y\s*=|f\s*\(\s*x\s*\)/i.test(ctx) &&
    /جمع|طرح|ضرب|حمل|استلاف|إعاد[هة]\s*التجميع|عصي|كسر|بسط|مقام|نسب[هة]\s*مئوي[هة]/i.test(ctx);

  const isGenericCurveOnly =
    rawEls.length === 0 &&
    rawFns.length > 0 &&
    rawFns.every((fn) => {
      const norm = fn.expr.replace(/\s+/g, "").replace(/^y=/i, "").toLowerCase();
      if (norm === "x+1" || norm === "0.5*x+1" || norm === "x" || norm === "x^2") {
        // Check if this expression is actually present in the slide math/narration
        const exprClean = exprCombined.replace(/\s+/g, "").toLowerCase();
        return !exprClean.includes(norm) && !(norm === "x^2" && exprClean.includes("x²"));
      }
      return false;
    });

  const decideRecovery = (): MismatchedDiagramRecovery => {
    if (isFourMagicSteps) return "division_four_steps";
    if (isDivisionSlide && /(\d{2,5})\s*(?:÷|\/|\\div)\s*(\d{1,3})/.test(exprCombined)) {
      return "long_division";
    }
    if (
      isArithmeticOnly &&
      /\b\d+\s*[+\-−×*]\s*\d+\b/.test(exprCombined)
    ) {
      return "vertical_arithmetic";
    }
    if (Array.isArray(input.steps) && input.steps.length >= 2) {
      return "steps_list";
    }
    return isDivisionSlide ? "division_four_steps" : "step_equation";
  };

  if (!hasContent && !hasGraphingIntent) {
    return {
      mismatch: true,
      reason: "لا يحتوي هذا المشهد على رسم بياني أو دالة مرتبطة بمحتوى الدرس.",
      recovery: decideRecovery(),
    };
  }

  if ((isDivisionSlide || isArithmeticOnly) && !hasGraphingIntent && (rawEls.length === 0 || isGenericCurveOnly)) {
    return {
      mismatch: true,
      reason: "يظهر رسم بياني (محاور ديكارتية) لا يطابق موضوع القسمة أو الحساب في هذا المشهد.",
      recovery: decideRecovery(),
    };
  }

  if (!hasGraphingIntent && isGenericCurveOnly) {
    return {
      mismatch: true,
      reason: "المنحنى الافتراضي المرسوم لا يطابق المعادلة أو الشرح في هذا المشهد.",
      recovery: decideRecovery(),
    };
  }

  return { mismatch: false, recovery: "step_equation" };
}

/**
 * Auto-calibrates xMin/xMax/yMin/yMax of an AnimatedDiagramData board so curves,
 * tangent tracks, shaded areas, and geometric elements remain nicely framed without clipping
 * or blowing up on asymptotic spikes (e.g. 1/x, tan(x)).
 */
export function calibrateAnimatedDiagramBounds(rawData: AnimatedDiagramData): AnimatedDiagramData {
  const xMinRaw = sanitizeBound(rawData.xMin, -5);
  let xMaxRaw = sanitizeBound(rawData.xMax, xMinRaw + 10);
  if (xMaxRaw - xMinRaw < 0.5 || xMaxRaw - xMinRaw > 200) {
    xMaxRaw = xMinRaw + 10;
  }
  const xMin = xMinRaw;
  const xMax = xMaxRaw;

  const functions = (rawData.functions || []).map((fn) => {
    const outFn = { ...fn };
    if (outFn.trackFromX !== undefined) {
      outFn.trackFromX = Math.max(xMin, Math.min(xMax, sanitizeBound(outFn.trackFromX, xMin + (xMax - xMin) * 0.18)));
    }
    if (outFn.trackToX !== undefined) {
      outFn.trackToX = Math.max(xMin, Math.min(xMax, sanitizeBound(outFn.trackToX, xMax - (xMax - xMin) * 0.18)));
    }
    if (outFn.areaFromX !== undefined) {
      outFn.areaFromX = Math.max(xMin, Math.min(xMax, sanitizeBound(outFn.areaFromX, xMin + (xMax - xMin) * 0.2)));
    }
    if (outFn.areaToX !== undefined) {
      outFn.areaToX = Math.max(xMin, Math.min(xMax, sanitizeBound(outFn.areaToX, xMax - (xMax - xMin) * 0.2)));
    }
    return outFn;
  });

  const elements = rawData.elements || [];

  const fnSamples: number[] = [];
  const stepCount = 44;
  for (const fn of functions) {
    for (let i = 0; i <= stepCount; i++) {
      const mx = xMin + ((xMax - xMin) * i) / stepCount;
      const val = evaluateMathExpr(fn.expr, mx);
      if (val !== null && Number.isFinite(val) && Math.abs(val) <= 200) {
        fnSamples.push(val);
      }
      if (fn.areaToExpr?.trim()) {
        const lowVal = evaluateMathExpr(fn.areaToExpr, mx);
        if (lowVal !== null && Number.isFinite(lowVal) && Math.abs(lowVal) <= 200) {
          fnSamples.push(lowVal);
        }
      }
    }
  }

  const elemYs: number[] = [];
  for (const el of elements) {
    const r = Number.isFinite(el.radius) ? Math.abs(Number(el.radius)) : 0;
    if (Number.isFinite(el.y)) {
      elemYs.push(el.y - r, el.y + r);
    }
    if (el.y2 !== undefined && Number.isFinite(el.y2)) elemYs.push(el.y2);
    if (el.toY !== undefined && Number.isFinite(el.toY)) elemYs.push(el.toY);
    if (el.toY2 !== undefined && Number.isFinite(el.toY2)) elemYs.push(el.toY2);
    if (Array.isArray(el.points)) {
      for (const p of el.points) {
        if (Number.isFinite(p?.y)) elemYs.push(p.y);
      }
    }
  }

  // Trim asymptotic outliers from function samples if needed
  let filteredFnYs = fnSamples;
  if (fnSamples.length >= 12) {
    const sorted = [...fnSamples].sort((a, b) => a - b);
    const fullMin = sorted[0];
    const fullMax = sorted[sorted.length - 1];
    const loIdx = Math.floor(sorted.length * 0.08);
    const hiIdx = Math.ceil(sorted.length * 0.92) - 1;
    const innerMin = sorted[loIdx];
    const innerMax = sorted[hiIdx];
    const fullSpan = fullMax - fullMin;
    const innerSpan = Math.max(1, innerMax - innerMin);
    if (fullSpan > 25 && fullSpan > innerSpan * 2.8) {
      filteredFnYs = sorted.slice(loIdx, hiIdx + 1);
    }
  }

  const allYs = [...filteredFnYs, ...elemYs].filter((v) => Number.isFinite(v) && Math.abs(v) <= 100);

  const curYMin = Number(rawData.yMin);
  const curYMax = Number(rawData.yMax);
  const hasValidY =
    Number.isFinite(curYMin) &&
    Number.isFinite(curYMax) &&
    Math.abs(curYMin) <= 100 &&
    Math.abs(curYMax) <= 100 &&
    curYMax - curYMin >= 0.5 &&
    curYMax - curYMin <= 200;

  let yMin = hasValidY ? curYMin : -4;
  let yMax = hasValidY ? curYMax : 4;

  if (allYs.length > 0) {
    let minSample = Math.min(...allYs);
    let maxSample = Math.max(...allYs);
    if (minSample > 0 && minSample <= 2) minSample = 0;
    if (maxSample < 0 && maxSample >= -2) maxSample = 0;
    const sampleSpan = Math.max(1.5, maxSample - minSample);

    if (!hasValidY) {
      const pad = Math.max(0.8, sampleSpan * 0.18);
      yMin = Math.max(-100, Math.floor((minSample - pad) * 2) / 2);
      yMax = Math.min(100, Math.ceil((maxSample + pad) * 2) / 2);
    } else {
      const visibleCount = allYs.filter((y) => y >= curYMin - 0.1 && y <= curYMax + 0.1).length;
      const clippedRatio = 1 - visibleCount / allYs.length;
      const curSpan = curYMax - curYMin;
      const occupiesRatio = sampleSpan / Math.max(0.5, curSpan);

      if (clippedRatio > 0.32 || occupiesRatio < 0.16) {
        const pad = Math.max(0.75, sampleSpan * 0.18);
        yMin = Math.max(-100, Math.floor((minSample - pad) * 2) / 2);
        yMax = Math.min(100, Math.ceil((maxSample + pad) * 2) / 2);
      }
    }
  }

  if (yMax - yMin < 1) {
    yMax = yMin + 4;
  }

  return {
    ...rawData,
    xMin,
    xMax,
    yMin,
    yMax,
    functions,
  };
}


