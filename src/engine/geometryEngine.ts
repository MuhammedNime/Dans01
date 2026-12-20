import type { GeoNode, GeometryConstructionData } from "../types";

export interface Point2D {
  x: number;
  y: number;
}

export interface Line2D {
  // Normalized form: a*x + b*y + c = 0 where sqrt(a^2+b^2) = 1
  a: number;
  b: number;
  c: number;
  p1: Point2D;
  p2: Point2D;
  isSegment?: boolean;
  isRay?: boolean;
  isVector?: boolean;
}

export interface Circle2D {
  center: Point2D;
  radius: number;
}

export interface ResolvedAngle {
  vertex: Point2D;
  pA: Point2D;
  pB: Point2D;
  angleDeg: number;
  angleRad: number;
  startAngleRad: number;
  sweepRad: number;
  isRight: boolean;
}

export interface ResolvedGeoEntity {
  id: string;
  node: GeoNode;
  kind: GeoNode["kind"];
  valid: boolean;
  error?: string;
  point?: Point2D;
  line?: Line2D;
  circle?: Circle2D;
  polygon?: Point2D[];
  angle?: ResolvedAngle;
  arc?: { center: Point2D; radius: number; startAngleRad: number; endAngleRad: number; ccw: boolean };
  measuredValue?: number;
  formattedValue?: string;
}

export interface TriangleClassification {
  kind: "acute" | "right" | "obtuse" | "degenerate";
  labelAr: string;
  labelEn: string;
  anglesDeg: [number, number, number];
  sideLengths: [number, number, number];
  area: number;
  perimeter: number;
  circumcenterPositionAr: string;
  circumcenterPositionEn: string;
}

export interface CircumcenterVerification {
  valid: boolean;
  circumcenter: Point2D | null;
  radiusA: number;
  radiusB: number;
  radiusC: number;
  maxRadiusError: number;
  midpointABError: number;
  midpointBCError: number;
  dotPerpAB: number;
  dotPerpBC: number;
  triangle: TriangleClassification | null;
  errors: string[];
}

export interface GeometrySolution {
  entities: Map<string, ResolvedGeoEntity>;
  order: string[];
  errors: string[];
  circumcenterCheck?: CircumcenterVerification;
}

export const GEO_EPS = 1e-5;

// ============================================================
// Exact Analytical Primitives
// ============================================================

export function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function midpoint(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function vec(a: Point2D, b: Point2D): Point2D {
  return { x: b.x - a.x, y: b.y - a.y };
}

export function dot(u: Point2D, v: Point2D): number {
  return u.x * v.x + u.y * v.y;
}

export function cross(u: Point2D, v: Point2D): number {
  return u.x * v.y - u.y * v.x;
}

export function normalizeVec(v: Point2D): Point2D | null {
  const len = Math.hypot(v.x, v.y);
  if (len < 1e-12) return null;
  return { x: v.x / len, y: v.y / len };
}

export function makeLineFromPoints(
  p1: Point2D,
  p2: Point2D,
  opts?: { isSegment?: boolean; isRay?: boolean; isVector?: boolean }
): Line2D | null {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return null;
  const a = -dy / len;
  const b = dx / len;
  const c = -(a * p1.x + b * p1.y);
  return { a, b, c, p1, p2, ...opts };
}

export function makeLineFromPointAndDir(p: Point2D, dir: Point2D, span = 12): Line2D | null {
  const u = normalizeVec(dir);
  if (!u) return null;
  const p1 = { x: p.x - u.x * span, y: p.y - u.y * span };
  const p2 = { x: p.x + u.x * span, y: p.y + u.y * span };
  return makeLineFromPoints(p1, p2);
}

export function perpendicularBisector(a: Point2D, b: Point2D, span = 12): Line2D | null {
  const m = midpoint(a, b);
  const d = vec(a, b);
  if (Math.hypot(d.x, d.y) < 1e-9) return null;
  // Normal direction to AB
  return makeLineFromPointAndDir(m, { x: -d.y, y: d.x }, span);
}

export function intersectLines(l1: Line2D, l2: Line2D): Point2D | null {
  const det = l1.a * l2.b - l2.a * l1.b;
  if (Math.abs(det) < 1e-10) return null;
  const x = (l1.b * l2.c - l2.b * l1.c) / det;
  const y = (l2.a * l1.c - l1.a * l2.c) / det;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

export function projectPointOntoLine(p: Point2D, l: Line2D): Point2D {
  const d = l.a * p.x + l.b * p.y + l.c;
  return { x: p.x - l.a * d, y: p.y - l.b * d };
}

export function computeCircumcenter(a: Point2D, b: Point2D, c: Point2D): { center: Point2D; radius: number } | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-9) return null; // Collinear
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const ux = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const uy = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  const center = { x: ux, y: uy };
  const radius = dist(center, a);
  return { center, radius };
}

export function computeIncenter(a: Point2D, b: Point2D, c: Point2D): { center: Point2D; radius: number } | null {
  const sideA = dist(b, c);
  const sideB = dist(a, c);
  const sideC = dist(a, b);
  const perim = sideA + sideB + sideC;
  if (perim < 1e-9) return null;
  const area2 = Math.abs(cross(vec(a, b), vec(a, c)));
  if (area2 < 1e-9) return null;
  const center = {
    x: (sideA * a.x + sideB * b.x + sideC * c.x) / perim,
    y: (sideA * a.y + sideB * b.y + sideC * c.y) / perim,
  };
  const radius = area2 / perim;
  return { center, radius };
}

export function computeCentroid(a: Point2D, b: Point2D, c: Point2D): Point2D {
  return { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
}

export function computeOrthocenter(a: Point2D, b: Point2D, c: Point2D): Point2D | null {
  const bc = makeLineFromPoints(b, c);
  const ca = makeLineFromPoints(c, a);
  if (!bc || !ca) return null;
  const altA = makeLineFromPointAndDir(a, { x: bc.a, y: bc.b });
  const altB = makeLineFromPointAndDir(b, { x: ca.a, y: ca.b });
  if (!altA || !altB) return null;
  return intersectLines(altA, altB);
}

export function angleBetweenRays(vertex: Point2D, pA: Point2D, pB: Point2D): ResolvedAngle | null {
  const u = vec(vertex, pA);
  const v = vec(vertex, pB);
  const lu = Math.hypot(u.x, u.y);
  const lv = Math.hypot(v.x, v.y);
  if (lu < 1e-9 || lv < 1e-9) return null;

  const cosVal = Math.max(-1, Math.min(1, dot(u, v) / (lu * lv)));
  const angleRad = Math.acos(cosVal);
  const angleDeg = (angleRad * 180) / Math.PI;
  const a1 = Math.atan2(u.y, u.x);
  const a2 = Math.atan2(v.y, v.x);
  let diff = a2 - a1;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;

  return {
    vertex,
    pA,
    pB,
    angleDeg,
    angleRad,
    startAngleRad: a1,
    sweepRad: diff,
    isRight: Math.abs(angleDeg - 90) < 0.25,
  };
}

export function polygonArea(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(sum) / 2;
}

export function classifyTriangle(a: Point2D, b: Point2D, c: Point2D): TriangleClassification {
  const sideA = dist(b, c);
  const sideB = dist(a, c);
  const sideC = dist(a, b);
  const area = polygonArea([a, b, c]);
  const perimeter = sideA + sideB + sideC;
  const angA = angleBetweenRays(a, b, c)?.angleDeg ?? 0;
  const angB = angleBetweenRays(b, a, c)?.angleDeg ?? 0;
  const angC = angleBetweenRays(c, a, b)?.angleDeg ?? 0;

  if (area < 1e-4) {
    return {
      kind: "degenerate",
      labelAr: "نقاط على استقامة واحدة",
      labelEn: "Collinear points",
      anglesDeg: [angA, angB, angC],
      sideLengths: [sideA, sideB, sideC],
      area,
      perimeter,
      circumcenterPositionAr: "لا يوجد مركز محيط (النقاط على استقامة واحدة)",
      circumcenterPositionEn: "No circumcenter (collinear)",
    };
  }

  const maxAng = Math.max(angA, angB, angC);
  if (Math.abs(maxAng - 90) < 0.35) {
    return {
      kind: "right",
      labelAr: "مثلث قائم الزاوية",
      labelEn: "Right Triangle",
      anglesDeg: [angA, angB, angC],
      sideLengths: [sideA, sideB, sideC],
      area,
      perimeter,
      circumcenterPositionAr: "على منتصف الوتر تماماً",
      circumcenterPositionEn: "Exactly at the midpoint of the hypotenuse",
    };
  }
  if (maxAng > 90) {
    return {
      kind: "obtuse",
      labelAr: "مثلث منفرج الزاوية",
      labelEn: "Obtuse Triangle",
      anglesDeg: [angA, angB, angC],
      sideLengths: [sideA, sideB, sideC],
      area,
      perimeter,
      circumcenterPositionAr: "خارج المثلث",
      circumcenterPositionEn: "Outside the triangle",
    };
  }
  return {
    kind: "acute",
    labelAr: "مثلث حاد الزوايا",
    labelEn: "Acute Triangle",
    anglesDeg: [angA, angB, angC],
    sideLengths: [sideA, sideB, sideC],
    area,
    perimeter,
    circumcenterPositionAr: "داخل المثلث",
    circumcenterPositionEn: "Inside the triangle",
  };
}

export function rotatePoint(p: Point2D, center: Point2D, deg: number): Point2D {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  return { x: center.x + dx * c - dy * s, y: center.y + dx * s + dy * c };
}

export function reflectPointAcrossLine(p: Point2D, line: Line2D): Point2D {
  const foot = projectPointOntoLine(p, line);
  return { x: 2 * foot.x - p.x, y: 2 * foot.y - p.y };
}

export function dilatePoint(p: Point2D, center: Point2D, factor: number): Point2D {
  return {
    x: center.x + (p.x - center.x) * factor,
    y: center.y + (p.y - center.y) * factor,
  };
}

export function computeTangentPoints(external: Point2D, circle: Circle2D): [Point2D, Point2D] | null {
  const d = dist(external, circle.center);
  if (d <= circle.radius + 1e-6) return null;
  const baseAngle = Math.atan2(external.y - circle.center.y, external.x - circle.center.x);
  const theta = Math.acos(circle.radius / d);
  return [
    {
      x: circle.center.x + circle.radius * Math.cos(baseAngle + theta),
      y: circle.center.y + circle.radius * Math.sin(baseAngle + theta),
    },
    {
      x: circle.center.x + circle.radius * Math.cos(baseAngle - theta),
      y: circle.center.y + circle.radius * Math.sin(baseAngle - theta),
    },
  ];
}

// Clip an infinite line to the world bounding box for clean crisp rendering
export function clipLineToBounds(
  line: Line2D,
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number }
): [Point2D, Point2D] | null {
  if (line.isSegment) return [line.p1, line.p2];
  const { xMin, xMax, yMin, yMax } = bounds;
  const candidates: Point2D[] = [];
  if (Math.abs(line.b) > 1e-9) {
    const yL = -(line.a * xMin + line.c) / line.b;
    if (yL >= yMin - 1e-5 && yL <= yMax + 1e-5) candidates.push({ x: xMin, y: yL });
    const yR = -(line.a * xMax + line.c) / line.b;
    if (yR >= yMin - 1e-5 && yR <= yMax + 1e-5) candidates.push({ x: xMax, y: yR });
  }
  if (Math.abs(line.a) > 1e-9) {
    const xB = -(line.b * yMin + line.c) / line.a;
    if (xB >= xMin - 1e-5 && xB <= xMax + 1e-5) candidates.push({ x: xB, y: yMin });
    const xT = -(line.b * yMax + line.c) / line.a;
    if (xT >= xMin - 1e-5 && xT <= xMax + 1e-5) candidates.push({ x: xT, y: yMax });
  }
  if (candidates.length < 2) return null;
  // Deduplicate close points
  const unique: Point2D[] = [];
  for (const pt of candidates) {
    if (!unique.some((u) => dist(u, pt) < 1e-4)) unique.push(pt);
  }
  if (unique.length < 2) return null;
  return [unique[0], unique[1]];
}

// ============================================================
// Reactive Dependency Graph Solver
// ============================================================

export function solveGeometryConstruction(data: GeometryConstructionData): GeometrySolution {
  const entities = new Map<string, ResolvedGeoEntity>();
  const order: string[] = [];
  const errors: string[] = [];

  const activeCase = data.cases?.find((c) => c.id === data.activeCaseId);
  const overrideVerts = activeCase?.vertices || {};

  const getPt = (id?: string): Point2D | null => {
    if (!id) return null;
    return entities.get(id)?.point ?? null;
  };
  const getLine = (id?: string): Line2D | null => {
    if (!id) return null;
    return entities.get(id)?.line ?? null;
  };
  const getCircle = (id?: string): Circle2D | null => {
    if (!id) return null;
    return entities.get(id)?.circle ?? null;
  };

  const span = Math.max(
    Math.abs(data.xMax - data.xMin),
    Math.abs(data.yMax - data.yMin),
    10
  ) * 1.5;

  const fmt = (n: number, d = 2) => {
    const r = Math.abs(n) < 1e-9 ? 0 : n;
    return Number(r.toFixed(d)).toString();
  };

  // Multi-pass resolution (supports out-of-order refs cleanly without infinite loops)
  const remaining = new Map<string, GeoNode>();
  for (const n of data.nodes || []) {
    if (!n || !n.id) continue;
    remaining.set(n.id, n);
  }

  const maxPasses = Math.max(1, remaining.size + 2);
  for (let pass = 0; pass < maxPasses && remaining.size > 0; pass++) {
    let progressed = 0;
    for (const [id, node] of Array.from(remaining.entries())) {
      const refs = node.refs || [];
      // Wait for dependencies if they exist in remaining
      if (refs.some((r) => remaining.has(r))) continue;

      let entity: ResolvedGeoEntity = {
        id,
        node,
        kind: node.kind,
        valid: false,
      };

      switch (node.kind) {
        case "point": {
          const ov = overrideVerts[id];
          const x = ov ? ov.x : node.x ?? 0;
          const y = ov ? ov.y : node.y ?? 0;
          if (Number.isFinite(x) && Number.isFinite(y)) {
            entity = { id, node, kind: node.kind, valid: true, point: { x, y } };
          } else {
            entity.error = `إحداثيات غير صالحة للنقطة ${node.label || id}`;
          }
          break;
        }
        case "midpoint": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          if (a && b) {
            entity = { id, node, kind: node.kind, valid: true, point: midpoint(a, b) };
          } else {
            entity.error = `تعذّر حساب منتصف القطعة (${node.id})`;
          }
          break;
        }
        case "segment":
        case "line":
        case "ray":
        case "vector": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          if (a && b) {
            const line = makeLineFromPoints(a, b, {
              isSegment: node.kind === "segment" || node.kind === "vector",
              isRay: node.kind === "ray",
              isVector: node.kind === "vector",
            });
            if (line) {
              const len = dist(a, b);
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                line,
                measuredValue: len,
                formattedValue: `${fmt(len)}${node.unit ? ` ${node.unit}` : ""}`,
              };
            }
          }
          break;
        }
        case "polygon":
        case "region_fill": {
          const pts = refs.map((r) => getPt(r)).filter((p): p is Point2D => p !== null);
          if (pts.length >= 3) {
            const area = polygonArea(pts);
            entity = {
              id,
              node,
              kind: node.kind,
              valid: true,
              polygon: pts,
              measuredValue: area,
              formattedValue: `${fmt(area)}${node.unit ? ` ${node.unit}` : ""}`,
            };
          }
          break;
        }
        case "perp_bisector": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          if (a && b) {
            const l = perpendicularBisector(a, b, span);
            if (l) {
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                line: l,
                point: midpoint(a, b),
              };
            } else {
              entity.error = `النقطتان متطابقتان في العمود المنصف (${node.id})`;
            }
          }
          break;
        }
        case "perpendicular_line": {
          const p = getPt(refs[0]);
          const base = getLine(refs[1]);
          if (p && base) {
            const l = makeLineFromPointAndDir(p, { x: base.a, y: base.b }, span);
            if (l) entity = { id, node, kind: node.kind, valid: true, line: l };
          }
          break;
        }
        case "parallel_line": {
          const p = getPt(refs[0]);
          const base = getLine(refs[1]);
          if (p && base) {
            const l = makeLineFromPointAndDir(p, { x: -base.b, y: base.a }, span);
            if (l) entity = { id, node, kind: node.kind, valid: true, line: l };
          }
          break;
        }
        case "angle_bisector": {
          const a = getPt(refs[0]);
          const v = getPt(refs[1]);
          const b = getPt(refs[2]);
          if (a && v && b) {
            const u1 = normalizeVec(vec(v, a));
            const u2 = normalizeVec(vec(v, b));
            if (u1 && u2) {
              const dir = { x: u1.x + u2.x, y: u1.y + u2.y };
              const l = makeLineFromPointAndDir(v, Math.hypot(dir.x, dir.y) > 1e-6 ? dir : { x: -u1.y, y: u1.x }, span);
              if (l) entity = { id, node, kind: node.kind, valid: true, line: l };
            }
          }
          break;
        }
        case "altitude": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          const c = getPt(refs[2]);
          if (a && b && c) {
            const base = makeLineFromPoints(b, c);
            if (base) {
              const foot = projectPointOntoLine(a, base);
              const l = makeLineFromPoints(a, foot, { isSegment: true });
              if (l) entity = { id, node, kind: node.kind, valid: true, line: l, point: foot };
            }
          }
          break;
        }
        case "median": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          const c = getPt(refs[2]);
          if (a && b && c) {
            const m = midpoint(b, c);
            const l = makeLineFromPoints(a, m, { isSegment: true });
            if (l) entity = { id, node, kind: node.kind, valid: true, line: l, point: m };
          }
          break;
        }
        case "line_intersection": {
          const l1 = getLine(refs[0]);
          const l2 = getLine(refs[1]);
          if (l1 && l2) {
            const pt = intersectLines(l1, l2);
            if (pt) {
              entity = { id, node, kind: node.kind, valid: true, point: pt };
            } else {
              entity.error = `المستقيمان متوازيان ولا يتقاطعان (${node.id})`;
            }
          }
          break;
        }
        case "circumcenter": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          const c = getPt(refs[2]);
          if (a && b && c) {
            const res = computeCircumcenter(a, b, c);
            if (res) {
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                point: res.center,
                measuredValue: res.radius,
                formattedValue: `R = ${fmt(res.radius)}`,
              };
            } else {
              entity.error = "النقاط الثلاث على استقامة واحدة — لا يوجد مركز للدائرة المحيطة.";
            }
          }
          break;
        }
        case "incenter": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          const c = getPt(refs[2]);
          if (a && b && c) {
            const res = computeIncenter(a, b, c);
            if (res) {
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                point: res.center,
                measuredValue: res.radius,
                formattedValue: `r = ${fmt(res.radius)}`,
              };
            } else {
              entity.error = "تعذّر حساب مركز الدائرة الداخلة.";
            }
          }
          break;
        }
        case "centroid": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          const c = getPt(refs[2]);
          if (a && b && c) {
            entity = { id, node, kind: node.kind, valid: true, point: computeCentroid(a, b, c) };
          }
          break;
        }
        case "orthocenter": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          const c = getPt(refs[2]);
          if (a && b && c) {
            const pt = computeOrthocenter(a, b, c);
            if (pt) entity = { id, node, kind: node.kind, valid: true, point: pt };
          }
          break;
        }
        case "circle_center_point": {
          const o = getPt(refs[0]);
          const p = getPt(refs[1]);
          if (o && p) {
            const r = dist(o, p);
            if (r > 1e-6) {
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                circle: { center: o, radius: r },
                measuredValue: r,
                formattedValue: `R = ${fmt(r)}`,
              };
            }
          } else if (o && typeof node.param === "number" && node.param > 0) {
            entity = {
              id,
              node,
              kind: node.kind,
              valid: true,
              circle: { center: o, radius: node.param },
              measuredValue: node.param,
              formattedValue: `R = ${fmt(node.param)}`,
            };
          }
          break;
        }
        case "circumcircle": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          const c = getPt(refs[2]);
          if (a && b && c) {
            const res = computeCircumcenter(a, b, c);
            if (res) {
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                circle: { center: res.center, radius: res.radius },
                point: res.center,
                measuredValue: res.radius,
                formattedValue: `R = ${fmt(res.radius)}`,
              };
            } else {
              entity.error = "لا يمكن رسم دائرة محيطة لنقاط على استقامة واحدة.";
            }
          }
          break;
        }
        case "incircle": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          const c = getPt(refs[2]);
          if (a && b && c) {
            const res = computeIncenter(a, b, c);
            if (res) {
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                circle: { center: res.center, radius: res.radius },
                point: res.center,
                measuredValue: res.radius,
                formattedValue: `r = ${fmt(res.radius)}`,
              };
            }
          }
          break;
        }
        case "arc": {
          const o = getPt(refs[0]);
          const p = getPt(refs[1]);
          if (o && p) {
            const r = dist(o, p);
            const startRad = node.param !== undefined ? (node.param * Math.PI) / 180 : Math.atan2(p.y - o.y, p.x - o.x);
            const endRad = node.param2 !== undefined ? (node.param2 * Math.PI) / 180 : startRad + Math.PI / 2;
            entity = {
              id,
              node,
              kind: node.kind,
              valid: true,
              arc: { center: o, radius: r, startAngleRad: startRad, endAngleRad: endRad, ccw: false },
            };
          }
          break;
        }
        case "tangent": {
          const ext = getPt(refs[0]);
          const circ = getCircle(refs[1]);
          if (ext && circ) {
            const tangs = computeTangentPoints(ext, circ);
            if (tangs) {
              const pick = node.param === 2 ? tangs[1] : tangs[0];
              const line = makeLineFromPoints(ext, pick, { isSegment: true });
              if (line) entity = { id, node, kind: node.kind, valid: true, point: pick, line };
            }
          }
          break;
        }
        case "tick_mark":
        case "parallel_mark": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          if (a && b) {
            const line = makeLineFromPoints(a, b, { isSegment: true });
            if (line) {
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                line,
                point: midpoint(a, b),
                measuredValue: dist(a, b),
              };
            }
          }
          break;
        }
        case "right_angle_mark": {
          // Strict geometric verification! NEVER draw a fake 90° angle!
          const pA = getPt(refs[0]);
          const vertex = getPt(refs[1]);
          const pB = getPt(refs[2]);
          if (pA && vertex && pB) {
            const ang = angleBetweenRays(vertex, pA, pB);
            if (ang && ang.isRight) {
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                angle: ang,
                measuredValue: ang.angleDeg,
                formattedValue: "90°",
              };
            } else if (ang) {
              entity.error = `الزاوية عند (${node.id}) قياسها ${ang.angleDeg.toFixed(1)}° وليست قائمة (90°)!`;
            }
          } else if (refs.length === 2) {
            // Two lines (e.g., segment AB and perpBisector)
            const l1 = getLine(refs[0]);
            const l2 = getLine(refs[1]);
            if (l1 && l2) {
              const inter = intersectLines(l1, l2);
              if (inter) {
                const dProd = Math.abs(l1.a * l2.a + l1.b * l2.b);
                if (dProd < 0.01) {
                  const ptA = { x: inter.x - l1.b, y: inter.y + l1.a };
                  const ptB = { x: inter.x - l2.b, y: inter.y + l2.a };
                  const ang = angleBetweenRays(inter, ptA, ptB);
                  if (ang) {
                    entity = {
                      id,
                      node,
                      kind: node.kind,
                      valid: true,
                      angle: { ...ang, isRight: true },
                      measuredValue: 90,
                      formattedValue: "90°",
                    };
                  }
                } else {
                  entity.error = `المستقيمان في (${node.id}) ليسا متعامدين.`;
                }
              }
            }
          }
          break;
        }
        case "angle_mark": {
          const pA = getPt(refs[0]);
          const vertex = getPt(refs[1]);
          const pB = getPt(refs[2]);
          if (pA && vertex && pB) {
            const ang = angleBetweenRays(vertex, pA, pB);
            if (ang) {
              entity = {
                id,
                node,
                kind: node.kind,
                valid: true,
                angle: ang,
                measuredValue: ang.angleDeg,
                formattedValue: `${fmt(ang.angleDeg, 1)}°`,
              };
            }
          }
          break;
        }
        case "measure_length": {
          const a = getPt(refs[0]);
          const b = getPt(refs[1]);
          if (a && b) {
            const len = dist(a, b);
            entity = {
              id,
              node,
              kind: node.kind,
              valid: true,
              point: midpoint(a, b),
              line: makeLineFromPoints(a, b, { isSegment: true }) || undefined,
              measuredValue: len,
              formattedValue: `${fmt(len)}${node.unit ? ` ${node.unit}` : ""}`,
            };
          }
          break;
        }
        case "measure_area": {
          const pts = refs.map((r) => getPt(r)).filter((p): p is Point2D => p !== null);
          if (pts.length >= 3) {
            const area = polygonArea(pts);
            const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
            const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
            entity = {
              id,
              node,
              kind: node.kind,
              valid: true,
              point: { x: cx, y: cy },
              polygon: pts,
              measuredValue: area,
              formattedValue: `S = ${fmt(area)}`,
            };
          }
          break;
        }
        case "transform_translate": {
          const p = getPt(refs[0]);
          if (p) {
            const dx = node.param ?? 0;
            const dy = node.param2 ?? 0;
            entity = { id, node, kind: node.kind, valid: true, point: { x: p.x + dx, y: p.y + dy } };
          }
          break;
        }
        case "transform_rotate": {
          const p = getPt(refs[0]);
          const center = getPt(refs[1]) || { x: 0, y: 0 };
          if (p) {
            entity = {
              id,
              node,
              kind: node.kind,
              valid: true,
              point: rotatePoint(p, center, node.param ?? 90),
            };
          }
          break;
        }
        case "transform_reflect": {
          const p = getPt(refs[0]);
          const axis = getLine(refs[1]);
          if (p && axis) {
            entity = {
              id,
              node,
              kind: node.kind,
              valid: true,
              point: reflectPointAcrossLine(p, axis),
            };
          }
          break;
        }
        case "transform_dilate": {
          const p = getPt(refs[0]);
          const center = getPt(refs[1]) || { x: 0, y: 0 };
          if (p) {
            entity = {
              id,
              node,
              kind: node.kind,
              valid: true,
              point: dilatePoint(p, center, node.param ?? 1.5),
            };
          }
          break;
        }
        case "formula_callout": {
          entity = {
            id,
            node,
            kind: node.kind,
            valid: true,
            point: { x: node.x ?? 0, y: node.y ?? 0 },
          };
          break;
        }
      }

      if (entity.error) errors.push(entity.error);
      entities.set(id, entity);
      order.push(id);
      remaining.delete(id);
      progressed++;
    }
    if (progressed === 0) break;
  }

  // Flag any unresolved circular/missing dependencies
  for (const [id, node] of remaining.entries()) {
    const msg = `تعذّر حل الاعتماديات للعنصر (${node.label || id})`;
    errors.push(msg);
    entities.set(id, { id, node, kind: node.kind, valid: false, error: msg });
    order.push(id);
  }

  // Automatic circumcenter verification when applicable
  let circumcenterCheck: CircumcenterVerification | undefined;
  if (data.verificationTarget === "circumcenter") {
    circumcenterCheck = verifyCircumcenterInSolution(entities);
    for (const e of circumcenterCheck.errors) {
      if (!errors.includes(e)) errors.push(e);
    }
  }

  return { entities, order, errors, circumcenterCheck };
}

export function verifyCircumcenterInSolution(
  entities: Map<string, ResolvedGeoEntity>
): CircumcenterVerification {
  const errList: string[] = [];
  const pA = entities.get("A")?.point;
  const pB = entities.get("B")?.point;
  const pC = entities.get("C")?.point;
  const oEnt = entities.get("O");
  const pO = oEnt?.point ?? null;

  if (!pA || !pB || !pC) {
    return {
      valid: false,
      circumcenter: null,
      radiusA: 0,
      radiusB: 0,
      radiusC: 0,
      maxRadiusError: Infinity,
      midpointABError: Infinity,
      midpointBCError: Infinity,
      dotPerpAB: Infinity,
      dotPerpBC: Infinity,
      triangle: null,
      errors: ["النقاط A أو B أو C مفقودة."],
    };
  }

  const tri = classifyTriangle(pA, pB, pC);
  if (tri.kind === "degenerate") {
    return {
      valid: false,
      circumcenter: null,
      radiusA: 0,
      radiusB: 0,
      radiusC: 0,
      maxRadiusError: Infinity,
      midpointABError: Infinity,
      midpointBCError: Infinity,
      dotPerpAB: Infinity,
      dotPerpBC: Infinity,
      triangle: tri,
      errors: ["المثلث متحلل: النقاط A, B, C تقع على استقامة واحدة."],
    };
  }

  if (!pO) {
    errList.push("لم يتم حساب مركز الدائرة المحيطة O.");
    return {
      valid: false,
      circumcenter: null,
      radiusA: 0,
      radiusB: 0,
      radiusC: 0,
      maxRadiusError: Infinity,
      midpointABError: Infinity,
      midpointBCError: Infinity,
      dotPerpAB: Infinity,
      dotPerpBC: Infinity,
      triangle: tri,
      errors: errList,
    };
  }

  const rA = dist(pO, pA);
  const rB = dist(pO, pB);
  const rC = dist(pO, pC);
  const maxRadiusError = Math.max(Math.abs(rA - rB), Math.abs(rB - rC), Math.abs(rA - rC));
  if (maxRadiusError > 1e-4) {
    errList.push(`تباين في أنصاف الأقطار: |OA - OB| أو |OB - OC| = ${maxRadiusError.toFixed(5)}`);
  }

  const mAB = entities.get("M")?.point;
  const trueMAB = midpoint(pA, pB);
  const midABErr = mAB ? dist(mAB, trueMAB) : 0;
  if (mAB && midABErr > 1e-4) {
    errList.push(`نقطة المنتصف M ليست دقيقة (الخطأ ${midABErr.toFixed(5)}).`);
  }

  const mBC = entities.get("N")?.point;
  const trueMBC = midpoint(pB, pC);
  const midBCErr = mBC ? dist(mBC, trueMBC) : 0;
  if (mBC && midBCErr > 1e-4) {
    errList.push(`نقطة المنتصف N ليست دقيقة (الخطأ ${midBCErr.toFixed(5)}).`);
  }

  const abUnit = normalizeVec(vec(pA, pB));
  const perpAB = entities.get("perpAB")?.line;
  const perpABDir = perpAB ? normalizeVec({ x: -perpAB.b, y: perpAB.a }) : null;
  const dotPerpAB = abUnit && perpABDir ? Math.abs(dot(abUnit, perpABDir)) : 0;
  if (perpAB && dotPerpAB > 1e-4) {
    errList.push(`العمود المنصف لـ AB ليس متعامداً تماماً (dot = ${dotPerpAB.toFixed(5)}).`);
  }

  const bcUnit = normalizeVec(vec(pB, pC));
  const perpBC = entities.get("perpBC")?.line;
  const perpBCDir = perpBC ? normalizeVec({ x: -perpBC.b, y: perpBC.a }) : null;
  const dotPerpBC = bcUnit && perpBCDir ? Math.abs(dot(bcUnit, perpBCDir)) : 0;
  if (perpBC && dotPerpBC > 1e-4) {
    errList.push(`العمود المنصف لـ BC ليس متعامداً تماماً (dot = ${dotPerpBC.toFixed(5)}).`);
  }

  const circ = entities.get("circumcircle")?.circle;
  if (circ) {
    const passErr = Math.max(
      Math.abs(dist(circ.center, pA) - circ.radius),
      Math.abs(dist(circ.center, pB) - circ.radius),
      Math.abs(dist(circ.center, pC) - circ.radius)
    );
    if (passErr > 1e-4) {
      errList.push(`الدائرة المحيطة لا تمر بدقة بكل الرؤوس (الخطأ ${passErr.toFixed(5)}).`);
    }
  }

  return {
    valid: errList.length === 0,
    circumcenter: pO,
    radiusA: rA,
    radiusB: rB,
    radiusC: rC,
    maxRadiusError,
    midpointABError: midABErr,
    midpointBCError: midBCErr,
    dotPerpAB,
    dotPerpBC,
    triangle: tri,
    errors: errList,
  };
}

/**
 * Helper to convert between world math coordinates and board canvas pixels
 * using strict ISOTROPIC scaling (equal px per unit on X and Y so right angles
 * ALWAYS look 90° and circles ALWAYS stay perfectly round!).
 */
export interface WorldToScreenTransform {
  scale: number; // px per math unit (identical for X and Y!)
  originX: number; // screen px where x = 0
  originY: number; // screen px where y = 0
  board: { x: number; y: number; w: number; h: number };
  toScreen: (p: Point2D) => Point2D;
  toWorld: (p: Point2D) => Point2D;
}

/**
 * Verifies extra geometric relationships (parallelism, perpendicularity, incenter equidistance)
 * computed strictly from real coordinates — never trusts preset badges.
 */
export function verifyAdditionalGeometryRelationships(
  solution: GeometrySolution
): string[] {
  const issues: string[] = [];
  for (const ent of solution.entities.values()) {
    if (!ent.valid) continue;
    const { node } = ent;
    const refs = node.refs || [];
    if (node.kind === "parallel_line" && ent.line && refs[1]) {
      const base = solution.entities.get(refs[1])?.line;
      if (base) {
        const crossMag = Math.abs(ent.line.a * base.b - ent.line.b * base.a);
        if (crossMag > 1e-4) {
          issues.push(`المستقيم الموازي "${node.id}" ليس موازياً بدقة للمرجع "${refs[1]}".`);
        }
      }
    } else if (node.kind === "perpendicular_line" && ent.line && refs[1]) {
      const base = solution.entities.get(refs[1])?.line;
      if (base) {
        const dotMag = Math.abs(ent.line.a * base.a + ent.line.b * base.b);
        if (dotMag > 1e-4) {
          issues.push(`المستقيم العمودي "${node.id}" ليس متعامداً بدقة مع المرجع "${refs[1]}".`);
        }
      }
    } else if (node.kind === "incenter" && ent.point && refs.length >= 3) {
      const a = solution.entities.get(refs[0])?.point;
      const b = solution.entities.get(refs[1])?.point;
      const c = solution.entities.get(refs[2])?.point;
      if (a && b && c) {
        const la = makeLineFromPoints(b, c);
        const lb = makeLineFromPoints(c, a);
        const lc = makeLineFromPoints(a, b);
        if (la && lb && lc) {
          const da = Math.abs(la.a * ent.point.x + la.b * ent.point.y + la.c);
          const db = Math.abs(lb.a * ent.point.x + lb.b * ent.point.y + lb.c);
          const dc = Math.abs(lc.a * ent.point.x + lc.b * ent.point.y + lc.c);
          const diff = Math.max(Math.abs(da - db), Math.abs(db - dc), Math.abs(da - dc));
          if (diff > 1e-4) {
            issues.push(`مركز الدائرة الداخلة "${node.id}" غير متساوي البعد عن الأضلاع (diff=${diff.toFixed(5)}).`);
          }
        }
      }
    } else if (node.kind === "circumcircle" && ent.circle && refs.length >= 3) {
      const pts = refs.slice(0, 3).map((r) => solution.entities.get(r)?.point);
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        if (!pt) continue;
        const err = Math.abs(dist(ent.circle.center, pt) - ent.circle.radius);
        if (err > 1e-4) {
          issues.push(`الدائرة المحيطة "${node.id}" لا تمر بالرأس "${refs[i]}" (err=${err.toFixed(5)}).`);
        }
      }
    }
  }
  return issues;
}

/**
 * Returns the exact screen-space starting angle (radians) from center to targetRef
 * so circles/arcs and the virtual compass pencil tip stay 100% locked together!
 */
export function computeScreenStartAngleRad(
  centerScreen: Point2D,
  targetScreen: Point2D
): number {
  return Math.atan2(targetScreen.y - centerScreen.y, targetScreen.x - centerScreen.x);
}

export function createIsotropicTransform(
  board: { x: number; y: number; w: number; h: number },
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number },
  camera?: { centerX: number; centerY: number; zoom: number }
): WorldToScreenTransform {
  const worldW = Math.max(1e-3, bounds.xMax - bounds.xMin);
  const worldH = Math.max(1e-3, bounds.yMax - bounds.yMin);
  const pad = 0.9;
  const baseScale = Math.min((board.w * pad) / worldW, (board.h * pad) / worldH);
  const zoom = camera?.zoom ?? 1;
  const scale = baseScale * zoom;
  const cx = camera?.centerX ?? (bounds.xMin + bounds.xMax) / 2;
  const cy = camera?.centerY ?? (bounds.yMin + bounds.yMax) / 2;
  const originX = board.x + board.w / 2 - cx * scale;
  const originY = board.y + board.h / 2 + cy * scale;

  return {
    scale,
    originX,
    originY,
    board,
    toScreen: (p: Point2D) => ({
      x: originX + p.x * scale,
      y: originY - p.y * scale,
    }),
    toWorld: (p: Point2D) => ({
      x: (p.x - originX) / scale,
      y: (originY - p.y) / scale,
    }),
  };
}
