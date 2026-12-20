import { safeEvaluateExpression, safeSymbolicDerivative } from "./algebraEngine";

export interface CurveSample {
  x: number;
  y: number;
}

export interface TangentInfo {
  x0: number;
  y0: number;
  slope: number;
  equationText: string;
}

export interface SignInterval {
  from: number;
  to: number;
  sign: "+" | "-" | "0";
}

export function sampleFunction(
  expr: string,
  xMin: number,
  xMax: number,
  steps = 200
): CurveSample[] {
  const pts: CurveSample[] = [];
  const dx = (xMax - xMin) / Math.max(2, steps);
  for (let i = 0; i <= steps; i++) {
    const x = xMin + i * dx;
    const y = safeEvaluateExpression(expr, { x });
    if (y !== null && Number.isFinite(y) && Math.abs(y) < 1e6) {
      pts.push({ x, y });
    }
  }
  return pts;
}

export function numericalDerivative(expr: string, x0: number, h = 1e-5): number | null {
  const f1 = safeEvaluateExpression(expr, { x: x0 + h });
  const f2 = safeEvaluateExpression(expr, { x: x0 - h });
  if (f1 === null || f2 === null) return null;
  return (f1 - f2) / (2 * h);
}

export function computeTangentAt(expr: string, x0: number): TangentInfo | null {
  const y0 = safeEvaluateExpression(expr, { x: x0 });
  const slope = numericalDerivative(expr, x0);
  if (y0 === null || slope === null) return null;
  const b = y0 - slope * x0;
  const sStr = Number(slope.toFixed(2)).toString();
  const bStr = Number(Math.abs(b).toFixed(2)).toString();
  const sign = b >= 0 ? "+" : "−";
  return {
    x0,
    y0,
    slope,
    equationText: Math.abs(b) < 1e-4 ? `y = ${sStr}x` : `y = ${sStr}x ${sign} ${bStr}`,
  };
}

export function computeDerivativeFormula(expr: string): string | null {
  return safeSymbolicDerivative(expr, "x");
}

/**
 * Numerical definite integral using composite Simpson's rule.
 */
export function definiteIntegralSimpson(
  expr: string,
  a: number,
  b: number,
  subdivisions = 120
): number | null {
  const n = subdivisions % 2 === 0 ? subdivisions : subdivisions + 1;
  const h = (b - a) / n;
  const fa = safeEvaluateExpression(expr, { x: a });
  const fb = safeEvaluateExpression(expr, { x: b });
  if (fa === null || fb === null) return null;
  let sum = fa + fb;
  for (let i = 1; i < n; i++) {
    const x = a + i * h;
    const fx = safeEvaluateExpression(expr, { x });
    if (fx === null) return null;
    sum += (i % 2 === 0 ? 2 : 4) * fx;
  }
  return (h / 3) * sum;
}

/**
 * Finds real roots of f(x) = 0 on [xMin, xMax] via sign-change scanning + bisection refinement.
 */
export function findFunctionRoots(
  expr: string,
  xMin: number,
  xMax: number,
  samples = 240
): number[] {
  const roots: number[] = [];
  const dx = (xMax - xMin) / samples;
  let prevX = xMin;
  let prevY = safeEvaluateExpression(expr, { x: prevX });

  for (let i = 1; i <= samples; i++) {
    const curX = xMin + i * dx;
    const curY = safeEvaluateExpression(expr, { x: curX });
    if (prevY !== null && curY !== null) {
      if (Math.abs(curY) < 1e-8) {
        if (!roots.some((r) => Math.abs(r - curX) < dx)) roots.push(Number(curX.toFixed(4)));
      } else if (prevY * curY < 0) {
        // Bisection refinement
        let lo = prevX;
        let hi = curX;
        let fLo = prevY;
        for (let k = 0; k < 28; k++) {
          const mid = (lo + hi) / 2;
          const fMid = safeEvaluateExpression(expr, { x: mid });
          if (fMid === null) break;
          if (Math.abs(fMid) < 1e-9) {
            lo = hi = mid;
            break;
          }
          if (fLo * fMid <= 0) {
            hi = mid;
          } else {
            lo = mid;
            fLo = fMid;
          }
        }
        const root = (lo + hi) / 2;
        if (!roots.some((r) => Math.abs(r - root) < 1e-3)) roots.push(Number(root.toFixed(4)));
      }
    }
    prevX = curX;
    prevY = curY;
  }
  return roots;
}

/**
 * Finds intersection points between two functions f(x) and g(x) on [xMin, xMax].
 */
export function findCurveIntersections(
  exprF: string,
  exprG: string,
  xMin: number,
  xMax: number
): CurveSample[] {
  const roots = findFunctionRoots(`(${exprF}) - (${exprG})`, xMin, xMax);
  const out: CurveSample[] = [];
  for (const x of roots) {
    const y = safeEvaluateExpression(exprF, { x });
    if (y !== null && Number.isFinite(y)) {
      out.push({ x, y: Number(y.toFixed(4)) });
    }
  }
  return out;
}

export function analyzeFunctionSign(
  expr: string,
  xMin: number,
  xMax: number
): SignInterval[] {
  const roots = findFunctionRoots(expr, xMin, xMax).sort((a, b) => a - b);
  const bounds = [xMin, ...roots, xMax];
  const intervals: SignInterval[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i];
    const b = bounds[i + 1];
    if (b - a < 1e-5) continue;
    const mid = (a + b) / 2;
    const val = safeEvaluateExpression(expr, { x: mid });
    if (val === null) continue;
    intervals.push({
      from: Number(a.toFixed(2)),
      to: Number(b.toFixed(2)),
      sign: Math.abs(val) < 1e-6 ? "0" : val > 0 ? "+" : "-",
    });
  }
  return intervals;
}
