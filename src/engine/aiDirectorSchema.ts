import type {
  AnimationEasing,
  GeoColorRole,
  GeoInstrumentAction,
  GeoInstrumentKind,
  GeoNode,
  GeoNodeKind,
  GeometryConstructionData,
} from "../types";

const ALLOWED_NODE_KINDS = new Set<GeoNodeKind>([
  "point",
  "midpoint",
  "segment",
  "line",
  "ray",
  "vector",
  "polygon",
  "perp_bisector",
  "angle_bisector",
  "altitude",
  "median",
  "perpendicular_line",
  "parallel_line",
  "line_intersection",
  "circumcenter",
  "incenter",
  "centroid",
  "orthocenter",
  "circle_center_point",
  "circumcircle",
  "incircle",
  "arc",
  "tangent",
  "tick_mark",
  "parallel_mark",
  "right_angle_mark",
  "angle_mark",
  "measure_length",
  "measure_area",
  "transform_translate",
  "transform_rotate",
  "transform_reflect",
  "transform_dilate",
  "region_fill",
  "formula_callout",
]);

const ALLOWED_INSTRUMENTS = new Set<GeoInstrumentKind>([
  "ruler",
  "compass",
  "protractor",
  "set_square",
  "pen",
  "eraser",
  "pointer",
]);

const ALLOWED_COLORS = new Set<GeoColorRole>([
  "accent",
  "secondary",
  "primary",
  "ink",
  "muted",
  "success",
  "warning",
]);

const ALLOWED_EASINGS = new Set<AnimationEasing>([
  "linear",
  "easeInQuad",
  "easeOutQuad",
  "easeInOutQuad",
  "easeInCubic",
  "easeOutCubic",
  "easeInOutCubic",
  "easeOutBack",
  "easeInOutSine",
  "spring",
]);

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function safeId(v: unknown, fallback: string): string {
  if (typeof v !== "string") return fallback;
  const clean = v.replace(/[^\w-]/g, "").slice(0, 32);
  return clean || fallback;
}

/**
 * Strictly sanitizes AI-generated geometry JSON into allow-listed declarative nodes.
 * Guarantees zero arbitrary code execution and safe bounds/timings.
 */
export function sanitizeGeometryConstructionFromAI(raw: unknown): GeometryConstructionData | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  if (rawNodes.length === 0) return null;

  const nodes: GeoNode[] = [];
  rawNodes.slice(0, 80).forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const rec = item as Record<string, unknown>;
    const kind = String(rec.kind || "") as GeoNodeKind;
    if (!ALLOWED_NODE_KINDS.has(kind)) return;
    const animStart = clampNum(rec.animStart, 0, 0.95, 0);
    const animEnd = Math.max(animStart + 0.02, clampNum(rec.animEnd, 0.02, 1, Math.min(1, animStart + 0.15)));
    const color = ALLOWED_COLORS.has(rec.color as GeoColorRole) ? (rec.color as GeoColorRole) : "ink";
    const easing = ALLOWED_EASINGS.has(rec.easing as AnimationEasing) ? (rec.easing as AnimationEasing) : "easeInOutCubic";

    const node: GeoNode = {
      id: safeId(rec.id, `n_${idx}`),
      kind,
      label: typeof rec.label === "string" ? rec.label.slice(0, 24) : undefined,
      x: rec.x !== undefined ? clampNum(rec.x, -100, 100, 0) : undefined,
      y: rec.y !== undefined ? clampNum(rec.y, -100, 100, 0) : undefined,
      refs: Array.isArray(rec.refs)
        ? rec.refs.filter((r): r is string => typeof r === "string").map((r) => safeId(r, "")).filter(Boolean).slice(0, 8)
        : undefined,
      param: rec.param !== undefined ? clampNum(rec.param, -360, 360, 1) : undefined,
      param2: rec.param2 !== undefined ? clampNum(rec.param2, -360, 360, 0) : undefined,
      color,
      dashed: Boolean(rec.dashed),
      strokeWidth: rec.strokeWidth !== undefined ? clampNum(rec.strokeWidth, 1, 10, 3.5) : undefined,
      fillOpacity: rec.fillOpacity !== undefined ? clampNum(rec.fillOpacity, 0, 0.85, 0.12) : undefined,
      showLabel: rec.showLabel !== false,
      showValue: Boolean(rec.showValue),
      draggable: kind === "point" ? rec.draggable !== false : false,
      animStart,
      animEnd,
      easing,
      hideAt: rec.hideAt !== undefined ? clampNum(rec.hideAt, 0.05, 1, 1) : undefined,
      text: typeof rec.text === "string" ? rec.text.slice(0, 120) : undefined,
      unit: typeof rec.unit === "string" ? rec.unit.slice(0, 12) : undefined,
    };
    nodes.push(node);
  });

  if (nodes.length === 0) return null;

  const instruments: GeoInstrumentAction[] = [];
  const rawInst = Array.isArray(obj.instruments) ? obj.instruments : [];
  rawInst.slice(0, 24).forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const rec = item as Record<string, unknown>;
    const instrument = String(rec.instrument || "") as GeoInstrumentKind;
    if (!ALLOWED_INSTRUMENTS.has(instrument)) return;
    const animStart = clampNum(rec.animStart, 0, 0.95, 0);
    const animEnd = Math.max(animStart + 0.02, clampNum(rec.animEnd, 0.02, 1, Math.min(1, animStart + 0.2)));
    instruments.push({
      id: safeId(rec.id, `inst_${idx}`),
      instrument,
      fromRef: typeof rec.fromRef === "string" ? safeId(rec.fromRef, "") : undefined,
      toRef: typeof rec.toRef === "string" ? safeId(rec.toRef, "") : undefined,
      centerRef: typeof rec.centerRef === "string" ? safeId(rec.centerRef, "") : undefined,
      radiusRef: typeof rec.radiusRef === "string" ? safeId(rec.radiusRef, "") : undefined,
      vertexRef: typeof rec.vertexRef === "string" ? safeId(rec.vertexRef, "") : undefined,
      rayARef: typeof rec.rayARef === "string" ? safeId(rec.rayARef, "") : undefined,
      rayBRef: typeof rec.rayBRef === "string" ? safeId(rec.rayBRef, "") : undefined,
      animStart,
      animEnd,
      easing: ALLOWED_EASINGS.has(rec.easing as AnimationEasing) ? (rec.easing as AnimationEasing) : "easeInOutCubic",
      label: typeof rec.label === "string" ? rec.label.slice(0, 20) : undefined,
      startAngleDeg: rec.startAngleDeg !== undefined ? clampNum(rec.startAngleDeg, -360, 360, 0) : undefined,
      endAngleDeg: rec.endAngleDeg !== undefined ? clampNum(rec.endAngleDeg, -360, 720, 360) : undefined,
    });
  });

  const xMin = clampNum(obj.xMin, -100, 99, -7.5);
  const xMax = Math.max(xMin + 2, clampNum(obj.xMax, -99, 100, 7.5));
  const yMin = clampNum(obj.yMin, -100, 99, -6.5);
  const yMax = Math.max(yMin + 2, clampNum(obj.yMax, -99, 100, 6.5));

  return {
    xMin,
    xMax,
    yMin,
    yMax,
    showGrid: obj.showGrid !== false,
    showAxes: Boolean(obj.showAxes),
    nodes,
    instruments,
    showVerificationHud: Boolean(obj.showVerificationHud),
    verificationTarget:
      obj.verificationTarget === "circumcenter" ||
      obj.verificationTarget === "incenter" ||
      obj.verificationTarget === "centroid" ||
      obj.verificationTarget === "orthocenter"
        ? obj.verificationTarget
        : undefined,
  };
}
