import type { AnimationEasing, GeoCameraKeyframe } from "../types";

export function clamp01(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(1, t));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function evaluateEasing(tRaw: number, easing: AnimationEasing = "easeInOutCubic"): number {
  const t = clamp01(tRaw);
  switch (easing) {
    case "linear":
      return t;
    case "easeInQuad":
      return t * t;
    case "easeOutQuad":
      return 1 - (1 - t) * (1 - t);
    case "easeInOutQuad":
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case "easeInCubic":
      return t * t * t;
    case "easeOutCubic":
      return 1 - Math.pow(1 - t, 3);
    case "easeInOutCubic":
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case "easeInOutSine":
      return -(Math.cos(Math.PI * t) - 1) / 2;
    case "easeOutBack": {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }
    case "spring": {
      if (t === 0 || t === 1) return t;
      const c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -9 * t) * Math.sin((t * 8 - 0.75) * c4) + 1;
    }
    default:
      return t;
  }
}

/**
 * Computes normalized eased progress [0..1] for an element inside a slide.
 * Deterministic and strictly tied to frame time `globalProgress` (0..1),
 * never using wall-clock or random timers.
 */
export function segmentProgress(
  globalProgress: number,
  start = 0,
  end = 1,
  easing: AnimationEasing = "easeInOutCubic"
): number {
  if (globalProgress <= start) return 0;
  if (globalProgress >= end) return 1;
  const span = Math.max(0.0001, end - start);
  return evaluateEasing((globalProgress - start) / span, easing);
}

/**
 * Computes current visibility multiplier considering optional hideAt fade-out.
 */
export function visibilityWithHide(
  globalProgress: number,
  start = 0,
  end = 0.2,
  hideAt?: number,
  easing: AnimationEasing = "easeOutCubic"
): number {
  const enter = segmentProgress(globalProgress, start, end, easing);
  if (hideAt === undefined || hideAt >= 1) return enter;
  if (globalProgress <= hideAt) return enter;
  const fadeOut = segmentProgress(globalProgress, hideAt, Math.min(1, hideAt + 0.06), "easeOutQuad");
  return enter * (1 - fadeOut);
}

export interface CameraState {
  centerX: number;
  centerY: number;
  zoom: number;
}

export function evaluateCamera(
  keyframes: GeoCameraKeyframe[] | undefined,
  globalProgress: number,
  fallback: CameraState
): CameraState {
  if (!keyframes || keyframes.length === 0) return fallback;
  const sorted = [...keyframes].sort((a, b) => a.at - b.at);
  if (globalProgress <= sorted[0].at) {
    return { centerX: sorted[0].centerX, centerY: sorted[0].centerY, zoom: sorted[0].zoom };
  }
  const last = sorted[sorted.length - 1];
  if (globalProgress >= last.at) {
    return { centerX: last.centerX, centerY: last.centerY, zoom: last.zoom };
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (globalProgress >= a.at && globalProgress <= b.at) {
      const p = segmentProgress(globalProgress, a.at, b.at, b.easing || "easeInOutCubic");
      return {
        centerX: lerp(a.centerX, b.centerX, p),
        centerY: lerp(a.centerY, b.centerY, p),
        zoom: Math.max(0.4, Math.min(3.5, lerp(a.zoom, b.zoom, p))),
      };
    }
  }
  return fallback;
}

export function lerpPoint(
  a: { x: number; y: number },
  b: { x: number; y: number },
  t: number
): { x: number; y: number } {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

/**
 * Progressive polyline clipping: returns sub-polyline up to normalized progress `t` in [0..1].
 */
export function clipPolyline(
  pts: { x: number; y: number }[],
  t: number
): { x: number; y: number }[] {
  const p = clamp01(t);
  if (pts.length < 2 || p <= 0) return [];
  if (p >= 1) return pts;

  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segLengths.push(len);
    total += len;
  }
  if (total < 1e-9) return [pts[0]];

  const target = total * p;
  let accum = 0;
  const out: { x: number; y: number }[] = [pts[0]];
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (accum + len >= target) {
      const localT = len > 1e-9 ? (target - accum) / len : 0;
      out.push(lerpPoint(pts[i], pts[i + 1], localT));
      break;
    }
    out.push(pts[i + 1]);
    accum += len;
  }
  return out;
}

export function pulseEmphasis(globalProgress: number, peakAt: number, width = 0.08): number {
  const d = Math.abs(globalProgress - peakAt);
  if (d >= width) return 0;
  return 0.5 * (1 + Math.cos((d / width) * Math.PI));
}

export function typewriterText(text: string, t: number): string {
  const p = clamp01(t);
  if (p <= 0) return "";
  if (p >= 1) return text;
  const count = Math.max(1, Math.round(text.length * p));
  return text.slice(0, count);
}
