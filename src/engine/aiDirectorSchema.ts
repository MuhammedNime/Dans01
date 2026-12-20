import type {
  AnimationEasing,
  GeoCameraKeyframe,
  GeoCaseVariant,
  GeoColorRole,
  GeoInstrumentAction,
  GeoInstrumentKind,
  GeoNode,
  GeoNodeKind,
  GeometryConstructionData,
} from "../types";

export const ALLOWED_NODE_KINDS = new Set<GeoNodeKind>([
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

export const ALLOWED_INSTRUMENTS = new Set<GeoInstrumentKind>([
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

const ALLOWED_VERIFICATION_TARGETS = new Set<
  NonNullable<GeometryConstructionData["verificationTarget"]>
>(["circumcenter", "incenter", "centroid", "orthocenter", "pythagoras", "custom"]);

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

export interface GeometrySchemaValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  nodeOrder: string[];
}

/**
 * Validates duplicate IDs, missing refs, cyclic dependencies, and animation windows.
 */
export function validateGeometrySchemaIntegrity(
  data: GeometryConstructionData
): GeometrySchemaValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const nodeMap = new Map<string, GeoNode>();

  for (const n of data.nodes || []) {
    if (!n.id) {
      errors.push("تم العثور على عنصر هندسي بدون معرف id.");
      continue;
    }
    if (nodeMap.has(n.id)) {
      errors.push(`معرف مكرر في الإنشاء الهندسي: ${n.id}`);
      continue;
    }
    nodeMap.set(n.id, n);
  }

  // Missing refs check
  for (const n of nodeMap.values()) {
    for (const r of n.refs || []) {
      if (!nodeMap.has(r)) {
        errors.push(`مرجع مفقود "${r}" داخل العنصر "${n.id}" (${n.kind}).`);
      }
    }
    const aStart = n.animStart ?? 0;
    const aEnd = n.animEnd ?? 1;
    if (aEnd < aStart) {
      errors.push(`توقيت حركة غير صالح للعنصر "${n.id}": animEnd (${aEnd}) < animStart (${aStart}).`);
    }
    if (n.hideAt !== undefined && n.hideAt < aStart) {
      warnings.push(`العنصر "${n.id}" يُخفى قبل اكتمال ظهوره.`);
    }
  }

  // Cycle detection + topological order via DFS
  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  const nodeOrder: string[] = [];
  const visit = (id: string, stack: string[]) => {
    const st = state.get(id) ?? 0;
    if (st === 2) return;
    if (st === 1) {
      errors.push(`علاقة دائرية غير صالحة بين العناصر: ${[...stack, id].join(" -> ")}`);
      return;
    }
    state.set(id, 1);
    const node = nodeMap.get(id);
    for (const r of node?.refs || []) {
      if (nodeMap.has(r)) visit(r, [...stack, id]);
    }
    state.set(id, 2);
    nodeOrder.push(id);
  };
  for (const id of nodeMap.keys()) visit(id, []);

  // Instrument duplicate IDs & ref checks
  const instIds = new Set<string>();
  for (const inst of data.instruments || []) {
    if (instIds.has(inst.id)) {
      errors.push(`معرف أداة مكرر: ${inst.id}`);
    }
    instIds.add(inst.id);
    for (const ref of [inst.fromRef, inst.toRef, inst.centerRef, inst.radiusRef, inst.vertexRef, inst.rayARef, inst.rayBRef]) {
      if (ref && !nodeMap.has(ref)) {
        warnings.push(`الأداة "${inst.id}" تشير إلى نقطة غير موجودة "${ref}".`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    nodeOrder,
  };
}

/**
 * Strictly sanitizes AI-generated geometry JSON into allow-listed declarative nodes,
 * preserving valid scene metadata (stepCues, cameraKeyframes, cases, activeCaseId,
 * unitLabel, showVerificationHud, verificationTarget) and removing duplicate IDs,
 * missing refs, and cyclic dependencies.
 */
export function sanitizeGeometryConstructionFromAI(raw: unknown): GeometryConstructionData | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  if (rawNodes.length === 0) return null;

  const seenNodeIds = new Set<string>();
  const rawSanitizedNodes: GeoNode[] = [];

  rawNodes.slice(0, 96).forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const rec = item as Record<string, unknown>;
    const kind = String(rec.kind || "") as GeoNodeKind;
    if (!ALLOWED_NODE_KINDS.has(kind)) return;

    const id = safeId(rec.id, `n_${idx}`);
    if (seenNodeIds.has(id)) return; // Prevent duplicate IDs
    seenNodeIds.add(id);

    const animStart = clampNum(rec.animStart, 0, 0.96, 0);
    const animEnd = Math.max(
      animStart + 0.02,
      clampNum(rec.animEnd, 0.02, 1, Math.min(1, animStart + 0.16))
    );
    const hideAt =
      rec.hideAt !== undefined
        ? Math.max(animStart + 0.02, clampNum(rec.hideAt, 0.05, 1, 1))
        : undefined;
    const color = ALLOWED_COLORS.has(rec.color as GeoColorRole)
      ? (rec.color as GeoColorRole)
      : "ink";
    const easing = ALLOWED_EASINGS.has(rec.easing as AnimationEasing)
      ? (rec.easing as AnimationEasing)
      : "easeInOutCubic";

    const node: GeoNode = {
      id,
      kind,
      label: typeof rec.label === "string" ? rec.label.slice(0, 28) : undefined,
      x: rec.x !== undefined ? clampNum(rec.x, -100, 100, 0) : undefined,
      y: rec.y !== undefined ? clampNum(rec.y, -100, 100, 0) : undefined,
      refs: Array.isArray(rec.refs)
        ? rec.refs
            .filter((r): r is string => typeof r === "string")
            .map((r) => safeId(r, ""))
            .filter(Boolean)
            .slice(0, 10)
        : undefined,
      param: rec.param !== undefined ? clampNum(rec.param, -360, 360, 1) : undefined,
      param2: rec.param2 !== undefined ? clampNum(rec.param2, -360, 360, 0) : undefined,
      color,
      dashed: Boolean(rec.dashed),
      strokeWidth:
        rec.strokeWidth !== undefined ? clampNum(rec.strokeWidth, 1, 10, 3.5) : undefined,
      fillOpacity:
        rec.fillOpacity !== undefined ? clampNum(rec.fillOpacity, 0, 0.85, 0.12) : undefined,
      showLabel: rec.showLabel !== false,
      showValue: Boolean(rec.showValue),
      helper: Boolean(rec.helper),
      draggable: kind === "point" ? rec.draggable !== false : false,
      animStart,
      animEnd,
      easing,
      ...(hideAt !== undefined ? { hideAt } : {}),
      text: typeof rec.text === "string" ? rec.text.slice(0, 160) : undefined,
      unit: typeof rec.unit === "string" ? rec.unit.slice(0, 16) : undefined,
    };
    rawSanitizedNodes.push(node);
  });

  if (rawSanitizedNodes.length === 0) return null;

  // Strip refs pointing to non-existent nodes and drop nodes that become cyclic
  const validNodeSet = new Set(rawSanitizedNodes.map((n) => n.id));
  const cleanedRefsNodes = rawSanitizedNodes.map((n) =>
    n.refs ? { ...n, refs: n.refs.filter((r) => validNodeSet.has(r) && r !== n.id) } : n
  );

  // Break/drop any cyclic nodes safely
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const cyclicIds = new Set<string>();
  const nodeById = new Map(cleanedRefsNodes.map((n) => [n.id, n]));
  const dfs = (id: string) => {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      cyclicIds.add(id);
      return;
    }
    visiting.add(id);
    const node = nodeById.get(id);
    for (const r of node?.refs || []) dfs(r);
    visiting.delete(id);
    visited.add(id);
  };
  for (const n of cleanedRefsNodes) dfs(n.id);

  const nodes = cleanedRefsNodes.filter((n) => !cyclicIds.has(n.id));
  if (nodes.length === 0) return null;
  const finalNodeIds = new Set(nodes.map((n) => n.id));

  // Instruments (keep only valid refs, deduplicate IDs)
  const instruments: GeoInstrumentAction[] = [];
  const seenInstIds = new Set<string>();
  const rawInst = Array.isArray(obj.instruments) ? obj.instruments : [];
  rawInst.slice(0, 28).forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const rec = item as Record<string, unknown>;
    const instrument = String(rec.instrument || "") as GeoInstrumentKind;
    if (!ALLOWED_INSTRUMENTS.has(instrument)) return;
    const id = safeId(rec.id, `inst_${idx}`);
    if (seenInstIds.has(id)) return;
    seenInstIds.add(id);
    const animStart = clampNum(rec.animStart, 0, 0.96, 0);
    const animEnd = Math.max(
      animStart + 0.02,
      clampNum(rec.animEnd, 0.02, 1, Math.min(1, animStart + 0.2))
    );
    const pickRef = (v: unknown) => {
      if (typeof v !== "string") return undefined;
      const clean = safeId(v, "");
      return clean && finalNodeIds.has(clean) ? clean : undefined;
    };
    instruments.push({
      id,
      instrument,
      targetNodeId: pickRef(rec.targetNodeId),
      fromRef: pickRef(rec.fromRef),
      toRef: pickRef(rec.toRef),
      centerRef: pickRef(rec.centerRef),
      radiusRef: pickRef(rec.radiusRef),
      vertexRef: pickRef(rec.vertexRef),
      rayARef: pickRef(rec.rayARef),
      rayBRef: pickRef(rec.rayBRef),
      animStart,
      animEnd,
      easing: ALLOWED_EASINGS.has(rec.easing as AnimationEasing)
        ? (rec.easing as AnimationEasing)
        : "easeInOutCubic",
      label: typeof rec.label === "string" ? rec.label.slice(0, 24) : undefined,
      startAngleDeg:
        rec.startAngleDeg !== undefined ? clampNum(rec.startAngleDeg, -360, 360, 0) : undefined,
      endAngleDeg:
        rec.endAngleDeg !== undefined ? clampNum(rec.endAngleDeg, -360, 720, 360) : undefined,
    });
  });

  // Preserve stepCues sorted by time
  const stepCues = Array.isArray(obj.stepCues)
    ? obj.stepCues
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
        .slice(0, 16)
        .map((c) => ({
          at: clampNum(c.at, 0, 0.98, 0),
          textAr: String(c.textAr || c.text || "").trim().slice(0, 140),
          ...(typeof c.textEn === "string" && c.textEn.trim()
            ? { textEn: c.textEn.trim().slice(0, 140) }
            : {}),
          ...(typeof c.equation === "string" && c.equation.trim()
            ? { equation: c.equation.trim().slice(0, 80) }
            : {}),
        }))
        .filter((c) => c.textAr.length > 0)
        .sort((a, b) => a.at - b.at)
    : undefined;

  // Preserve cameraKeyframes sorted by time
  const cameraKeyframes: GeoCameraKeyframe[] | undefined = Array.isArray(obj.cameraKeyframes)
    ? obj.cameraKeyframes
        .filter((k): k is Record<string, unknown> => Boolean(k && typeof k === "object"))
        .slice(0, 12)
        .map((k) => ({
          at: clampNum(k.at, 0, 1, 0),
          centerX: clampNum(k.centerX, -100, 100, 0),
          centerY: clampNum(k.centerY, -100, 100, 0),
          zoom: clampNum(k.zoom, 0.6, 2.5, 1),
          easing: ALLOWED_EASINGS.has(k.easing as AnimationEasing)
            ? (k.easing as AnimationEasing)
            : "easeInOutCubic",
        }))
        .sort((a, b) => a.at - b.at)
    : undefined;

  // Preserve case variants
  const cases: GeoCaseVariant[] | undefined = Array.isArray(obj.cases)
    ? obj.cases
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
        .slice(0, 8)
        .map((c, cIdx) => {
          const verts: Record<string, { x: number; y: number }> = {};
          const rawVerts =
            c.vertices && typeof c.vertices === "object"
              ? (c.vertices as Record<string, unknown>)
              : {};
          for (const [k, v] of Object.entries(rawVerts)) {
            const safeKey = safeId(k, "");
            if (!safeKey || !v || typeof v !== "object") continue;
            const vr = v as Record<string, unknown>;
            verts[safeKey] = {
              x: clampNum(vr.x, -100, 100, 0),
              y: clampNum(vr.y, -100, 100, 0),
            };
          }
          return {
            id: safeId(c.id, `case_${cIdx}`),
            labelAr: String(c.labelAr || c.label || `حالة ${cIdx + 1}`).slice(0, 48),
            labelEn: String(c.labelEn || c.labelAr || `Case ${cIdx + 1}`).slice(0, 48),
            vertices: verts,
            ...(typeof c.noteAr === "string" ? { noteAr: c.noteAr.slice(0, 160) } : {}),
            ...(typeof c.noteEn === "string" ? { noteEn: c.noteEn.slice(0, 160) } : {}),
          };
        })
        .filter((c) => Object.keys(c.vertices).length > 0)
    : undefined;

  const activeCaseIdRaw = typeof obj.activeCaseId === "string" ? safeId(obj.activeCaseId, "") : "";
  const activeCaseId =
    cases && cases.some((c) => c.id === activeCaseIdRaw) ? activeCaseIdRaw : cases?.[0]?.id;

  // Auto-compute generous isotropic bounds from free points if omitted
  const ptXs = nodes.filter((n) => n.kind === "point" && typeof n.x === "number").map((n) => n.x as number);
  const ptYs = nodes.filter((n) => n.kind === "point" && typeof n.y === "number").map((n) => n.y as number);
  const minXAuto = ptXs.length ? Math.min(...ptXs) - 3 : -7.5;
  const maxXAuto = ptXs.length ? Math.max(...ptXs) + 3 : 7.5;
  const minYAuto = ptYs.length ? Math.min(...ptYs) - 3 : -6.5;
  const maxYAuto = ptYs.length ? Math.max(...ptYs) + 3 : 6.5;

  const xMin = clampNum(obj.xMin, -100, 99, minXAuto);
  const xMax = Math.max(xMin + 2, clampNum(obj.xMax, -99, 100, maxXAuto));
  const yMin = clampNum(obj.yMin, -100, 99, minYAuto);
  const yMax = Math.max(yMin + 2, clampNum(obj.yMax, -99, 100, maxYAuto));

  const vt = String(obj.verificationTarget || "") as NonNullable<
    GeometryConstructionData["verificationTarget"]
  >;

  return {
    xMin,
    xMax,
    yMin,
    yMax,
    showGrid: obj.showGrid !== false,
    showAxes: Boolean(obj.showAxes),
    ...(typeof obj.unitLabel === "string" && obj.unitLabel.trim()
      ? { unitLabel: obj.unitLabel.trim().slice(0, 12) }
      : {}),
    nodes,
    instruments,
    ...(stepCues && stepCues.length > 0 ? { stepCues } : {}),
    ...(cameraKeyframes && cameraKeyframes.length > 0 ? { cameraKeyframes } : {}),
    ...(cases && cases.length > 0 ? { cases, activeCaseId } : {}),
    showVerificationHud: Boolean(obj.showVerificationHud),
    ...(ALLOWED_VERIFICATION_TARGETS.has(vt) ? { verificationTarget: vt } : {}),
  };
}
