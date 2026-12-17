import type {
  DiagramColorRole,
  MathSlide,
  PauseChallengeData,
  StatsChartData,
  ViralPuzzleData,
  Visual3DSolidData,
  Visual3DSolidKind,
  VisualProofData,
  VisualProofMode,
} from "../types";

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ============================================================================
// 1. 3D Solids & Vectors Analytical Projection (Shared by SVG & Canvas2D)
// ============================================================================

export interface ProjectedLine3D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dashed?: boolean;
  color: DiagramColorRole;
  width?: number;
  label?: string;
}

export interface ProjectedFace3D {
  points: { x: number; y: number }[];
  depth: number;
  color: DiagramColorRole;
  fillOpacity: number;
  strokeOpacity: number;
}

export interface ProjectedEllipse3D {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  dashedBack?: boolean;
  color: DiagramColorRole;
  fillOpacity?: number;
}

export interface Computed3DSolidFrame {
  solid: Visual3DSolidKind;
  faces: ProjectedFace3D[];
  ellipses: ProjectedEllipse3D[];
  lines: ProjectedLine3D[];
  labels: { x: number; y: number; text: string; color: DiagramColorRole }[];
  formulaTop: string;
  formulaBottom: string;
  note: string;
  sphereOutline?: { cx: number; cy: number; r: number };
}

export function resolveVisual3DSolidData(slide: MathSlide): Visual3DSolidData {
  const d = slide.visualData?.visual3dSolid;
  if (d && d.solid) return d;
  const ctx = `${slide.title || ""} ${slide.mainExpression || ""} ${slide.narration || ""}`;
  let solid: Visual3DSolidKind = "cone";
  if (/أسطوان|اسطوان|cylinder/i.test(ctx)) solid = "cylinder";
  else if (/كرة|sphere|نصف\s*قطر\s*الكر/i.test(ctx)) solid = "sphere";
  else if (/مكعب|متوازي\s*مستطيل|cube|prism/i.test(ctx)) solid = "cube_prism";
  else if (/هرم|pyramid/i.test(ctx)) solid = "pyramid";
  else if (/متجه|فضاء|vectors?_?3d|3d/i.test(ctx)) solid = "vectors_3d";

  return {
    solid,
    radius: 3,
    height: 6,
    width: 4,
    showCrossSection: true,
    showDimensions: true,
    rotateSpeed: 1,
    formulaTop: slide.mainExpression || "V = \\frac{1}{3}\\pi r^2 h",
    formulaBottom: slide.secondaryExpression || "",
    note: slide.badgeText || "",
  };
}

function projectIso3D(
  x: number,
  y: number,
  z: number,
  rotY: number,
  tiltX: number,
  cx: number,
  cy: number,
  scale: number
): { sx: number; sy: number; depth: number } {
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const x1 = x * cosY - z * sinY;
  const z1 = x * sinY + z * cosY;

  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);
  const y2 = y * cosX - z1 * sinX;
  const z2 = y * sinX + z1 * cosX;

  const persp = 1 / (1 + z2 * 0.085);
  return {
    sx: cx + x1 * scale * persp,
    sy: cy - y2 * scale * persp,
    depth: z2,
  };
}

export function compute3DSolidFrame(
  slide: MathSlide,
  elapsedSec: number,
  progress: number,
  box: { cx: number; cy: number; scale: number }
): Computed3DSolidFrame {
  const data = resolveVisual3DSolidData(slide);
  const solid = data.solid || "cone";
  const rVal = Math.max(1, Math.min(12, Number(data.radius) || 3));
  const hVal = Math.max(1, Math.min(14, Number(data.height) || 5));
  const wVal = Math.max(1, Math.min(12, Number(data.width) || 4));
  const speed = Math.max(0.2, Math.min(2.5, Number(data.rotateSpeed) || 1));
  const rotY = elapsedSec * 0.72 * speed + 0.45;
  const tiltX = 0.36;
  const enter = easeOutCubic(progress / 0.25);

  const faces: ProjectedFace3D[] = [];
  const ellipses: ProjectedEllipse3D[] = [];
  const lines: ProjectedLine3D[] = [];
  const labels: { x: number; y: number; text: string; color: DiagramColorRole }[] = [];

  const R = 1.65 * enter;
  const H = 2.45 * enter;
  let sphereOutline: { cx: number; cy: number; r: number } | undefined;

  if (solid === "cone") {
    const baseY = -H * 0.45;
    const apexY = H * 0.62;
    const baseCenter = projectIso3D(0, baseY, 0, rotY, tiltX, box.cx, box.cy, box.scale);
    const apex = projectIso3D(0, apexY, 0, rotY, tiltX, box.cx, box.cy, box.scale);
    const rx = R * box.scale;
    const ry = R * box.scale * Math.sin(tiltX) * 0.96;

    ellipses.push({
      cx: baseCenter.sx,
      cy: baseCenter.sy,
      rx,
      ry,
      dashedBack: true,
      color: "accent",
      fillOpacity: 0.16,
    });
    faces.push({
      points: [
        { x: baseCenter.sx - rx, y: baseCenter.sy },
        { x: apex.sx, y: apex.sy },
        { x: baseCenter.sx + rx, y: baseCenter.sy },
      ],
      depth: 0,
      color: "accent",
      fillOpacity: 0.14,
      strokeOpacity: 0,
    });
    lines.push(
      { x1: baseCenter.sx - rx, y1: baseCenter.sy, x2: apex.sx, y2: apex.sy, color: "ink", width: 4 },
      { x1: baseCenter.sx + rx, y1: baseCenter.sy, x2: apex.sx, y2: apex.sy, color: "ink", width: 4 }
    );
    if (data.showCrossSection !== false && progress > 0.22) {
      const cutFrac = 0.48 + 0.12 * Math.sin(elapsedSec * 1.4);
      const cutY = lerp(baseY, apexY, cutFrac);
      const cutR = R * (1 - cutFrac);
      const cutC = projectIso3D(0, cutY, 0, rotY, tiltX, box.cx, box.cy, box.scale);
      ellipses.push({
        cx: cutC.sx,
        cy: cutC.sy,
        rx: cutR * box.scale,
        ry: cutR * box.scale * Math.sin(tiltX) * 0.96,
        color: "secondary",
        fillOpacity: 0.24,
      });
    }
    if (data.showDimensions !== false) {
      lines.push(
        { x1: apex.sx, y1: apex.sy, x2: baseCenter.sx, y2: baseCenter.sy, dashed: true, color: "secondary", width: 3 },
        { x1: baseCenter.sx, y1: baseCenter.sy, x2: baseCenter.sx + rx, y2: baseCenter.sy, dashed: true, color: "accent", width: 3 }
      );
      labels.push(
        { x: baseCenter.sx - 28, y: (apex.sy + baseCenter.sy) * 0.5, text: `h=${hVal}`, color: "secondary" },
        { x: baseCenter.sx + rx * 0.5, y: baseCenter.sy + 26, text: `r=${rVal}`, color: "accent" }
      );
    }
  } else if (solid === "cylinder") {
    const botY = -H * 0.48;
    const topY = H * 0.48;
    const botC = projectIso3D(0, botY, 0, rotY, tiltX, box.cx, box.cy, box.scale);
    const topC = projectIso3D(0, topY, 0, rotY, tiltX, box.cx, box.cy, box.scale);
    const rx = R * box.scale;
    const ry = R * box.scale * Math.sin(tiltX) * 0.96;

    faces.push({
      points: [
        { x: topC.sx - rx, y: topC.sy },
        { x: topC.sx + rx, y: topC.sy },
        { x: botC.sx + rx, y: botC.sy },
        { x: botC.sx - rx, y: botC.sy },
      ],
      depth: 0,
      color: "accent",
      fillOpacity: 0.13,
      strokeOpacity: 0,
    });
    ellipses.push(
      { cx: botC.sx, cy: botC.sy, rx, ry, dashedBack: true, color: "accent", fillOpacity: 0.18 },
      { cx: topC.sx, cy: topC.sy, rx, ry, dashedBack: false, color: "accent", fillOpacity: 0.22 }
    );
    lines.push(
      { x1: topC.sx - rx, y1: topC.sy, x2: botC.sx - rx, y2: botC.sy, color: "ink", width: 4 },
      { x1: topC.sx + rx, y1: topC.sy, x2: botC.sx + rx, y2: botC.sy, color: "ink", width: 4 }
    );
    if (data.showCrossSection !== false && progress > 0.22) {
      const midY = lerp(botY, topY, 0.5 + 0.15 * Math.sin(elapsedSec * 1.5));
      const midC = projectIso3D(0, midY, 0, rotY, tiltX, box.cx, box.cy, box.scale);
      ellipses.push({ cx: midC.sx, cy: midC.sy, rx, ry, color: "secondary", fillOpacity: 0.25 });
    }
    if (data.showDimensions !== false) {
      lines.push(
        { x1: topC.sx, y1: topC.sy, x2: topC.sx + rx, y2: topC.sy, dashed: true, color: "accent", width: 3 },
        { x1: topC.sx + rx + 26, y1: topC.sy, x2: botC.sx + rx + 26, y2: botC.sy, dashed: true, color: "secondary", width: 3 }
      );
      labels.push(
        { x: topC.sx + rx * 0.52, y: topC.sy - 20, text: `r=${rVal}`, color: "accent" },
        { x: topC.sx + rx + 62, y: (topC.sy + botC.sy) * 0.5, text: `h=${hVal}`, color: "secondary" }
      );
    }
  } else if (solid === "sphere") {
    const radPx = R * 1.15 * box.scale;
    sphereOutline = { cx: box.cx, cy: box.cy, r: radPx };
    ellipses.push(
      { cx: box.cx, cy: box.cy, rx: radPx, ry: radPx * 0.34, dashedBack: true, color: "accent", fillOpacity: 0.16 },
      { cx: box.cx, cy: box.cy, rx: radPx * Math.max(0.18, Math.abs(Math.cos(rotY))), ry: radPx, dashedBack: false, color: "secondary", fillOpacity: 0.08 }
    );
    if (data.showDimensions !== false) {
      lines.push({ x1: box.cx, y1: box.cy, x2: box.cx + radPx, y2: box.cy, dashed: true, color: "accent", width: 3.5 });
      labels.push({ x: box.cx + radPx * 0.52, y: box.cy - 22, text: `r=${rVal}`, color: "accent" });
    }
  } else if (solid === "cube_prism") {
    const sx = 1.45 * enter;
    const sy = (solid === "cube_prism" ? 1.5 : 1.35) * enter;
    const sz = 1.45 * enter;
    const verts = [
      [-sx, -sy, -sz],
      [sx, -sy, -sz],
      [sx, sy, -sz],
      [-sx, sy, -sz],
      [-sx, -sy, sz],
      [sx, -sy, sz],
      [sx, sy, sz],
      [-sx, sy, sz],
    ].map(([vx, vy, vz]) => projectIso3D(vx, vy, vz, rotY, tiltX, box.cx, box.cy, box.scale));

    const faceDefs = [
      { idx: [0, 1, 2, 3], c: "accent" as DiagramColorRole },
      { idx: [4, 5, 6, 7], c: "accent" as DiagramColorRole },
      { idx: [0, 1, 5, 4], c: "secondary" as DiagramColorRole },
      { idx: [2, 3, 7, 6], c: "secondary" as DiagramColorRole },
      { idx: [1, 2, 6, 5], c: "accent" as DiagramColorRole },
      { idx: [0, 3, 7, 4], c: "accent" as DiagramColorRole },
    ];
    faceDefs
      .map((fd) => {
        const pts = fd.idx.map((k) => ({ x: verts[k].sx, y: verts[k].sy }));
        const avgDepth = fd.idx.reduce((s, k) => s + verts[k].depth, 0) / fd.idx.length;
        return { points: pts, depth: avgDepth, color: fd.c, fillOpacity: 0.14, strokeOpacity: 0.7 };
      })
      .sort((a, b) => b.depth - a.depth)
      .forEach((f) => faces.push(f));

    if (data.showCrossSection !== false && progress > 0.25) {
      lines.push({ x1: verts[0].sx, y1: verts[0].sy, x2: verts[6].sx, y2: verts[6].sy, dashed: true, color: "secondary", width: 3.5 });
    }
    if (data.showDimensions !== false) {
      labels.push({ x: box.cx, y: box.cy + sy * box.scale + 70, text: `a=${wVal}`, color: "ink" });
    }
  } else if (solid === "pyramid") {
    const s = 1.65 * enter;
    const baseY = -H * 0.45;
    const apexY = H * 0.65;
    const base = [
      [-s, baseY, -s],
      [s, baseY, -s],
      [s, baseY, s],
      [-s, baseY, s],
    ].map(([vx, vy, vz]) => projectIso3D(vx, vy, vz, rotY, tiltX, box.cx, box.cy, box.scale));
    const apex = projectIso3D(0, apexY, 0, rotY, tiltX, box.cx, box.cy, box.scale);
    const centerB = projectIso3D(0, baseY, 0, rotY, tiltX, box.cx, box.cy, box.scale);

    faces.push({
      points: base.map((p) => ({ x: p.sx, y: p.sy })),
      depth: base.reduce((acc, p) => acc + p.depth, 0) / 4,
      color: "secondary",
      fillOpacity: 0.2,
      strokeOpacity: 0.65,
    });
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      faces.push({
        points: [
          { x: base[i].sx, y: base[i].sy },
          { x: base[next].sx, y: base[next].sy },
          { x: apex.sx, y: apex.sy },
        ],
        depth: (base[i].depth + base[next].depth + apex.depth) / 3,
        color: "accent",
        fillOpacity: 0.14,
        strokeOpacity: 0.8,
      });
    }
    faces.sort((a, b) => b.depth - a.depth);
    if (data.showDimensions !== false) {
      lines.push({ x1: apex.sx, y1: apex.sy, x2: centerB.sx, y2: centerB.sy, dashed: true, color: "secondary", width: 3 });
      labels.push({ x: centerB.sx - 28, y: (apex.sy + centerB.sy) * 0.5, text: `h=${hVal}`, color: "secondary" });
    }
  } else {
    // vectors_3d
    const axLen = 2.2 * enter;
    const O = projectIso3D(0, 0, 0, rotY, tiltX, box.cx, box.cy, box.scale);
    const X = projectIso3D(axLen, 0, 0, rotY, tiltX, box.cx, box.cy, box.scale);
    const Y = projectIso3D(0, axLen, 0, rotY, tiltX, box.cx, box.cy, box.scale);
    const Z = projectIso3D(0, 0, axLen, rotY, tiltX, box.cx, box.cy, box.scale);

    lines.push(
      { x1: O.sx, y1: O.sy, x2: X.sx, y2: X.sy, dashed: true, color: "muted", width: 2.5 },
      { x1: O.sx, y1: O.sy, x2: Y.sx, y2: Y.sy, dashed: true, color: "muted", width: 2.5 },
      { x1: O.sx, y1: O.sy, x2: Z.sx, y2: Z.sy, dashed: true, color: "muted", width: 2.5 }
    );
    labels.push(
      { x: X.sx + 16, y: X.sy, text: "x", color: "muted" },
      { x: Y.sx, y: Y.sy - 18, text: "y", color: "muted" },
      { x: Z.sx - 16, y: Z.sy + 12, text: "z", color: "muted" }
    );

    const uP = easeOutCubic((progress - 0.15) / 0.35);
    const vP = easeOutCubic((progress - 0.35) / 0.35);
    const sumP = easeOutCubic((progress - 0.55) / 0.35);
    const U = projectIso3D(1.7 * uP, 0.9 * uP, 0.6 * uP, rotY, tiltX, box.cx, box.cy, box.scale);
    const V = projectIso3D(0.5 * vP, 1.4 * vP, -1.3 * vP, rotY, tiltX, box.cx, box.cy, box.scale);
    const S = projectIso3D(2.2 * sumP, 2.3 * sumP, -0.7 * sumP, rotY, tiltX, box.cx, box.cy, box.scale);

    if (uP > 0.05) {
      lines.push({ x1: O.sx, y1: O.sy, x2: U.sx, y2: U.sy, color: "accent", width: 5 });
      labels.push({ x: U.sx + 14, y: U.sy - 12, text: "u", color: "accent" });
    }
    if (vP > 0.05) {
      lines.push({ x1: O.sx, y1: O.sy, x2: V.sx, y2: V.sy, color: "secondary", width: 5 });
      labels.push({ x: V.sx - 18, y: V.sy - 12, text: "v", color: "secondary" });
    }
    if (sumP > 0.05) {
      lines.push(
        { x1: O.sx, y1: O.sy, x2: S.sx, y2: S.sy, color: "ink", width: 5 },
        { x1: U.sx, y1: U.sy, x2: S.sx, y2: S.sy, dashed: true, color: "muted", width: 2.5 },
        { x1: V.sx, y1: V.sy, x2: S.sx, y2: S.sy, dashed: true, color: "muted", width: 2.5 }
      );
      labels.push({ x: S.sx + 16, y: S.sy - 14, text: "u+v", color: "ink" });
    }
  }

  return {
    solid,
    faces,
    ellipses,
    lines,
    labels,
    formulaTop: data.formulaTop || slide.mainExpression || "",
    formulaBottom: data.formulaBottom || slide.secondaryExpression || "",
    note: data.note || slide.badgeText || "",
    sphereOutline,
  };
}

// ============================================================================
// 2. Visual Proofs Without Words (Pythagoras / Circle / Algebra / Triangle)
// ============================================================================

export interface ProofBlockFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  rotationDeg: number;
  color: DiagramColorRole;
  fillOpacity: number;
  label?: string;
}

export interface ProofWedgeFrame {
  cx: number;
  cy: number;
  r: number;
  startAngleRad: number;
  endAngleRad: number;
  color: DiagramColorRole;
  fillOpacity: number;
}

export interface ProofAngleArcFrame {
  cx: number;
  cy: number;
  r: number;
  startAngleRad: number;
  endAngleRad: number;
  color: DiagramColorRole;
  customColor?: string;
  fillOpacity: number;
  strokeOpacity?: number;
  label?: string;
  labelX?: number;
  labelY?: number;
}

export interface ComputedVisualProofFrame {
  mode: VisualProofMode;
  blocks: ProofBlockFrame[];
  wedges: ProofWedgeFrame[];
  trianglePoints?: { x: number; y: number }[];
  parallelLine?: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    label?: string;
    opacity: number;
  };
  angleArcs?: ProofAngleArcFrame[];
  vertexLabels?: { x: number; y: number; text: string }[];
  semicircleHighlight?: {
    cx: number;
    cy: number;
    r: number;
    opacity: number;
    label?: string;
  };
  formulaMain: string;
  note: string;
  stageLabel: string;
}

export function inferVisualProofModeFromContext(ctx: string): VisualProofMode | null {
  if (
    /مجموع\s*زوايا|180\s*(?:°|درج)|زوايا\s*(?:ال)?مثلث|تبادل\s*داخل|triangle.*(?:180|sum|angles?)|angles?\s*(?:of\s*)?a?\s*triangle/i.test(
      ctx
    )
  ) {
    return "triangle_angles_180";
  }
  if (/فيثاغورس|pythagor|وتر\s*المثلث\s*القائم|قائم\s*الزاوية.*(?:a\^?2|تربيع)/i.test(ctx)) {
    return "pythagoras_squares";
  }
  if (/مساح[هة]\s*(?:ال)?دائر|πr|محيط\s*الدائر|circle\s*area/i.test(ctx)) {
    return "circle_to_rect";
  }
  if (/\(a\s*\+\s*b\)\^?2|\(x\s*\+\s*\d+\)\^?2|مربع\s*مجموع|متطابق[هة]\s*تربيعي/i.test(ctx)) {
    return "algebra_square";
  }
  if (/مساح[هة]\s*(?:ال)?مثلث|triangle\s*area/i.test(ctx)) {
    return "triangle_area";
  }
  return null;
}

export function resolveVisualProofData(slide: MathSlide): VisualProofData {
  const ctx = `${slide.title || ""} ${slide.kicker || ""} ${slide.mainExpression || ""} ${slide.secondaryExpression || ""} ${slide.narration || ""}`;
  const inferred = inferVisualProofModeFromContext(ctx);
  const isTriangleAngles180Ctx = inferred === "triangle_angles_180";

  const d = slide.visualData?.visualProof;
  if (d && d.mode) {
    if (
      isTriangleAngles180Ctx &&
      (d.mode === "triangle_area" || d.mode === "pythagoras_squares")
    ) {
      return {
        ...d,
        mode: "triangle_angles_180",
        aVal: d.aVal && d.aVal !== "a" ? d.aVal : "α",
        bVal: d.bVal && d.bVal !== "b" ? d.bVal : "β",
        cVal: d.cVal && d.cVal !== "c" ? d.cVal : "γ",
        formulaMain: d.formulaMain || slide.mainExpression || "\\alpha + \\beta + \\gamma = 180^\\circ",
        note: d.note || "بالتبادل الداخلي مع المستقيم الموازي تتكوّن زاوية مستقيمة (180°)",
      };
    }
    return d;
  }

  const mode: VisualProofMode = inferred || "pythagoras_squares";

  return {
    mode,
    aVal: mode === "triangle_angles_180" ? "α" : "a",
    bVal: mode === "triangle_angles_180" ? "β" : "b",
    cVal: mode === "triangle_angles_180" ? "γ" : "c",
    formulaMain:
      slide.mainExpression ||
      (mode === "triangle_angles_180"
        ? "\\alpha + \\beta + \\gamma = 180^\\circ"
        : mode === "circle_to_rect"
          ? "A = \\pi r \\times r = \\pi r^2"
          : mode === "algebra_square"
            ? "(a+b)^2 = a^2 + 2ab + b^2"
            : mode === "triangle_area"
              ? "A = \\frac{1}{2} b \\cdot h"
              : "a^2 + b^2 = c^2"),
    note:
      slide.secondaryExpression ||
      slide.badgeText ||
      (mode === "triangle_angles_180"
        ? "بالتبادل الداخلي مع المستقيم الموازي تتكوّن زاوية مستقيمة (180°)"
        : ""),
  };
}

export function computeVisualProofFrame(
  slide: MathSlide,
  progress: number,
  box: { cx: number; cy: number; w: number; h: number }
): ComputedVisualProofFrame {
  const data = resolveVisualProofData(slide);
  const mode = data.mode || "pythagoras_squares";
  const morphP = easeInOutCubic((progress - 0.25) / 0.55);
  const blocks: ProofBlockFrame[] = [];
  const wedges: ProofWedgeFrame[] = [];
  let trianglePoints: { x: number; y: number }[] | undefined;
  let parallelLine: ComputedVisualProofFrame["parallelLine"];
  let angleArcs: ProofAngleArcFrame[] | undefined;
  let vertexLabels: { x: number; y: number; text: string }[] | undefined;
  let semicircleHighlight: ComputedVisualProofFrame["semicircleHighlight"];
  let stageLabel = "الملاحظة الأولية";

  if (mode === "triangle_angles_180") {
    const lineP = easeInOutCubic((progress - 0.16) / 0.24);
    const slideP = easeInOutCubic((progress - 0.42) / 0.36);
    const doneP = easeInOutCubic((progress - 0.78) / 0.16);

    stageLabel =
      progress < 0.2
        ? "1. مثلث زواياه الداخلية α و β و γ"
        : progress < 0.45
          ? "2. رسم مستقيم موازٍ للقاعدة يمر بالرأس C"
          : progress < 0.8
            ? "3. انتقال α و β بالتبادل الداخلي (حرف Z)"
            : "النتيجة: α + γ + β = زاوية مستقيمة (180°)";

    const A = { x: box.cx - 210, y: box.cy + 125 };
    const B = { x: box.cx + 220, y: box.cy + 125 };
    const C = { x: box.cx - 25, y: box.cy - 92 };
    trianglePoints = [A, B, C];

    const angAC = Math.atan2(C.y - A.y, C.x - A.x); // negative
    const alphaSpan = -angAC;
    const angBA = -Math.PI;
    const angBC = Math.atan2(C.y - B.y, C.x - B.x); // negative
    const betaSpan = angBC - angBA;
    const angCB = Math.atan2(B.y - C.y, B.x - C.x); // positive = betaSpan
    const angCA = Math.atan2(A.y - C.y, A.x - C.x); // positive = Math.PI - alphaSpan

    const lblA = data.aVal?.trim() && data.aVal !== "a" ? data.aVal.trim() : "α";
    const lblB = data.bVal?.trim() && data.bVal !== "b" ? data.bVal.trim() : "β";
    const lblC = data.cVal?.trim() && data.cVal !== "c" ? data.cVal.trim() : "γ";

    const rArc = 58;
    const rTop = 64;

    if (lineP > 0.02) {
      parallelLine = {
        x1: lerp(C.x, box.cx - 285, lineP),
        y1: C.y,
        x2: lerp(C.x, box.cx + 285, lineP),
        y2: C.y,
        label: lineP > 0.65 ? "مستقيم موازٍ للقاعدة ∥" : undefined,
        opacity: lineP,
      };
    }

    const midA0 = angAC * 0.5;
    const midB0 = (angBA + angBC) * 0.5;
    const midC = (angCB + angCA) * 0.5;

    const arcs: ProofAngleArcFrame[] = [
      {
        cx: A.x,
        cy: A.y,
        r: rArc,
        startAngleRad: angAC,
        endAngleRad: 0,
        color: "accent",
        fillOpacity: lerp(0.4, 0.16, slideP),
        strokeOpacity: lerp(1, 0.45, slideP),
        label: lblA,
        labelX: A.x + Math.cos(midA0) * (rArc + 24),
        labelY: A.y + Math.sin(midA0) * (rArc + 24),
      },
      {
        cx: B.x,
        cy: B.y,
        r: rArc,
        startAngleRad: angBA,
        endAngleRad: angBC,
        color: "secondary",
        fillOpacity: lerp(0.4, 0.16, slideP),
        strokeOpacity: lerp(1, 0.45, slideP),
        label: lblB,
        labelX: B.x + Math.cos(midB0) * (rArc + 24),
        labelY: B.y + Math.sin(midB0) * (rArc + 24),
      },
      {
        cx: C.x,
        cy: C.y,
        r: rTop,
        startAngleRad: angCB,
        endAngleRad: angCA,
        color: "ink",
        customColor: "#10B981",
        fillOpacity: 0.46,
        strokeOpacity: 1,
        label: lblC,
        labelX: C.x + Math.cos(midC) * (rTop + 26),
        labelY: C.y + Math.sin(midC) * (rTop + 26),
      },
    ];

    if (slideP > 0.02) {
      // Alternate interior angle alpha rotates by +180deg along AC to left pocket [angCA, Math.PI]
      const curMidA = lerp(midA0, midA0 + Math.PI, slideP);
      const curCxA = lerp(A.x, C.x, slideP);
      const curCyA = lerp(A.y, C.y, slideP);
      const curRA = lerp(rArc, rTop, slideP);
      arcs.push({
        cx: curCxA,
        cy: curCyA,
        r: curRA,
        startAngleRad: curMidA - alphaSpan * 0.5,
        endAngleRad: curMidA + alphaSpan * 0.5,
        color: "accent",
        fillOpacity: 0.56 * Math.min(1, slideP * 2.5),
        strokeOpacity: 1,
        label: slideP > 0.25 ? lblA : undefined,
        labelX: curCxA + Math.cos(curMidA) * (curRA + 26),
        labelY: curCyA + Math.sin(curMidA) * (curRA + 26),
      });

      // Alternate interior angle beta rotates by +180deg along BC to right pocket [0, angCB]
      const curMidB = lerp(midB0, midB0 + Math.PI, slideP);
      const curCxB = lerp(B.x, C.x, slideP);
      const curCyB = lerp(B.y, C.y, slideP);
      const curRB = lerp(rArc, rTop, slideP);
      arcs.push({
        cx: curCxB,
        cy: curCyB,
        r: curRB,
        startAngleRad: curMidB - betaSpan * 0.5,
        endAngleRad: curMidB + betaSpan * 0.5,
        color: "secondary",
        fillOpacity: 0.56 * Math.min(1, slideP * 2.5),
        strokeOpacity: 1,
        label: slideP > 0.25 ? lblB : undefined,
        labelX: curCxB + Math.cos(curMidB) * (curRB + 26),
        labelY: curCyB + Math.sin(curMidB) * (curRB + 26),
      });
    }

    angleArcs = arcs;
    vertexLabels = [
      { x: A.x - 24, y: A.y + 24, text: "A" },
      { x: B.x + 24, y: B.y + 24, text: "B" },
      { x: C.x, y: C.y - 28, text: "C" },
    ];
    if (doneP > 0.04) {
      semicircleHighlight = {
        cx: C.x,
        cy: C.y,
        r: rTop + 14,
        opacity: doneP,
        label: `${lblA} + ${lblC} + ${lblB} = 180°`,
      };
    }
  } else if (mode === "pythagoras_squares") {
    stageLabel = morphP < 0.25 ? "المربعات على الأضلاع" : morphP < 0.8 ? "انتقال المساحة..." : "a² + b² = c² بالتمام!";
    const a = 120;
    const b = 156;
    const c = Math.hypot(a, b);
    const triX = box.cx - 40;
    const triY = box.cy + 40;
    // Right triangle vertices: (triX, triY), (triX, triY - a), (triX + b, triY)
    trianglePoints = [
      { x: triX, y: triY },
      { x: triX, y: triY - a },
      { x: triX + b, y: triY },
    ];
    // Static outline blocks for a^2, b^2, c^2
    blocks.push(
      {
        x: triX - a,
        y: triY - a,
        w: a,
        h: a,
        rotationDeg: 0,
        color: "accent",
        fillOpacity: lerp(0.32, 0.08, morphP),
        label: `${data.aVal || "a"}²`,
      },
      {
        x: triX,
        y: triY,
        w: b,
        h: b,
        rotationDeg: 0,
        color: "secondary",
        fillOpacity: lerp(0.32, 0.08, morphP),
        label: `${data.bVal || "b"}²`,
      }
    );
    const hypAngle = (Math.atan2(a, b) * 180) / Math.PI;
    const cCenterX = (triX + triX + b) / 2 + a * 0.45;
    const cCenterY = (triY - a + triY) / 2 - b * 0.45;
    // Target hypotenuse square outline
    blocks.push({
      x: cCenterX - c / 2,
      y: cCenterY - c / 2,
      w: c,
      h: c,
      rotationDeg: hypAngle,
      color: "ink",
      fillOpacity: lerp(0.06, 0.14, morphP),
      label: `${data.cVal || "c"}²`,
    });
    // Animated flowing tiles from a^2 & b^2 into c^2
    const flowA = {
      x: lerp(triX - a, cCenterX - c * 0.46, morphP),
      y: lerp(triY - a, cCenterY - c * 0.46, morphP),
      w: a * 0.94,
      h: a * 0.94,
      rotationDeg: lerp(0, hypAngle, morphP),
      color: "accent" as DiagramColorRole,
      fillOpacity: 0.42,
    };
    const flowB = {
      x: lerp(triX, cCenterX - c * 0.22, morphP),
      y: lerp(triY, cCenterY - c * 0.22, morphP),
      w: b * 0.86,
      h: b * 0.86,
      rotationDeg: lerp(0, hypAngle, morphP),
      color: "secondary" as DiagramColorRole,
      fillOpacity: 0.42,
    };
    blocks.push(flowA, flowB);
  } else if (mode === "circle_to_rect") {
    stageLabel = morphP < 0.2 ? "تقسيم الدائرة إلى شرائح" : morphP < 0.8 ? "إعادة ترتيب الشرائح..." : "مستطيل πr × r";
    const N = 12;
    const r = Math.min(box.w, box.h) * 0.26;
    const stepAngle = (Math.PI * 2) / N;
    const targetSpan = Math.PI * r;
    const baseStartX = box.cx - targetSpan * 0.5;
    const wedgeW = targetSpan / (N / 2);

    for (let i = 0; i < N; i++) {
      const startA = i * stepAngle - Math.PI / 2;
      const endA = startA + stepAngle;
      const midA = (startA + endA) / 2;
      const startCx = box.cx - 120 * (1 - morphP) + Math.cos(midA) * 8 * morphP;
      const startCy = box.cy;
      const isEven = i % 2 === 0;
      const colIdx = Math.floor(i / 2);
      const targetX = baseStartX + colIdx * wedgeW + (isEven ? 0 : wedgeW * 0.5);
      const targetY = isEven ? box.cy + r * 0.48 : box.cy - r * 0.48;
      const targetMid = isEven ? -Math.PI / 2 : Math.PI / 2;

      const curCx = lerp(startCx, targetX, morphP);
      const curCy = lerp(startCy, targetY, morphP);
      const curMid = lerp(midA, targetMid, morphP);

      wedges.push({
        cx: curCx,
        cy: curCy,
        r,
        startAngleRad: curMid - stepAngle * 0.48,
        endAngleRad: curMid + stepAngle * 0.48,
        color: isEven ? "accent" : "secondary",
        fillOpacity: 0.58,
      });
    }
  } else if (mode === "algebra_square") {
    stageLabel = morphP < 0.2 ? "مربع طوله (a + b)" : morphP < 0.8 ? "تفكيك إلى 4 مساحات..." : "a² + 2ab + b²";
    const aSz = 164;
    const bSz = 96;
    const gap = lerp(2, 26, morphP);
    const totalW = aSz + bSz + gap;
    const x0 = box.cx - totalW / 2;
    const y0 = box.cy - totalW / 2;
    blocks.push(
      { x: x0, y: y0, w: aSz, h: aSz, rotationDeg: 0, color: "accent", fillOpacity: 0.36, label: `${data.aVal || "a"}²` },
      { x: x0 + aSz + gap, y: y0, w: bSz, h: aSz, rotationDeg: 0, color: "secondary", fillOpacity: 0.32, label: "ab" },
      { x: x0, y: y0 + aSz + gap, w: aSz, h: bSz, rotationDeg: 0, color: "secondary", fillOpacity: 0.32, label: "ab" },
      { x: x0 + aSz + gap, y: y0 + aSz + gap, w: bSz, h: bSz, rotationDeg: 0, color: "ink", fillOpacity: 0.24, label: `${data.bVal || "b"}²` }
    );
  } else {
    // triangle_area
    stageLabel = morphP < 0.2 ? "مثلث قاعدته b وارتفاعه h" : morphP < 0.8 ? "تدوير نسخة مطابقة 180°..." : "مستطيل (نصفه = ½ b·h)";
    const b = 260;
    const h = 180;
    const x0 = box.cx - b * 0.5;
    const y0 = box.cy + h * 0.5;
    trianglePoints = [
      { x: x0, y: y0 },
      { x: x0 + b, y: y0 },
      { x: x0, y: y0 - h },
    ];
    blocks.push({
      x: lerp(x0, x0, morphP),
      y: lerp(y0 - h, y0 - h, morphP),
      w: b,
      h: h,
      rotationDeg: 0,
      color: "secondary",
      fillOpacity: morphP * 0.16,
      label: morphP > 0.7 ? "b × h" : "",
    });
  }

  return {
    mode,
    blocks,
    wedges,
    trianglePoints,
    parallelLine,
    angleArcs,
    vertexLabels,
    semicircleHighlight,
    formulaMain: data.formulaMain || slide.mainExpression || "",
    note: data.note || slide.secondaryExpression || "",
    stageLabel,
  };
}

// ============================================================================
// 3. Stats, Probability Trees & Matrix Ops
// ============================================================================

export function resolveStatsChartData(slide: MathSlide): StatsChartData {
  const d = slide.visualData?.statsChart;
  if (d && d.mode) return d;
  const ctx = `${slide.title || ""} ${slide.mainExpression || ""} ${slide.narration || ""}`;
  if (/مصفوف|محدد|matrix|determinant/i.test(ctx)) {
    return {
      mode: "matrix_ops",
      matrixA: [
        ["3", "2"],
        ["1", "4"],
      ],
      matrixOpLabel: "det(A) = (3×4) - (2×1)",
      matrixResult: "10",
      note: slide.secondaryExpression || "حاصل ضرب القطر الرئيسي − القطر الثانوي",
    };
  }
  if (/احتمال|شجر|tree|probability/i.test(ctx)) {
    return {
      mode: "probability_tree",
      treeRootLabel: "البداية",
      treeBranches: [
        {
          label: "نجاح",
          prob: "0.6",
          children: [
            { label: "نجاح", prob: "0.6", outcome: "0.36" },
            { label: "فشل", prob: "0.4", outcome: "0.24" },
          ],
        },
        {
          label: "فشل",
          prob: "0.4",
          children: [
            { label: "نجاح", prob: "0.6", outcome: "0.24" },
            { label: "فشل", prob: "0.4", outcome: "0.16" },
          ],
        },
      ],
      note: slide.secondaryExpression || "اضرب احتمالات كل مسار",
    };
  }
  if (/دائر|قطاع|نسب|pie/i.test(ctx)) {
    return {
      mode: "pie_chart",
      items: [
        { label: "الجبر", value: 40, colorRole: "accent" },
        { label: "الهندسة", value: 35, colorRole: "secondary" },
        { label: "الإحصاء", value: 25, colorRole: "ink" },
      ],
      note: slide.secondaryExpression || "",
    };
  }
  return {
    mode: "bar_chart",
    items: [
      { label: "أ", value: 12, colorRole: "accent" },
      { label: "ب", value: 18, colorRole: "secondary" },
      { label: "ج", value: 9, colorRole: "accent" },
      { label: "د", value: 21, colorRole: "secondary" },
    ],
    showMeanLine: true,
    note: slide.secondaryExpression || "",
  };
}

// ============================================================================
// 4. Viral Social Puzzles & Pause Challenge
// ============================================================================

export function resolveViralPuzzleData(slide: MathSlide): ViralPuzzleData {
  const d = slide.visualData?.viralPuzzle;
  if (d && d.mode) return d;
  const ctx = `${slide.title || ""} ${slide.mainExpression || ""} ${slide.narration || ""}`;
  if (/عود|ثقاب|matchstick/i.test(ctx)) {
    return {
      mode: "matchstick_riddle",
      matchBefore: "6 + 4 = 4",
      matchAfter: "8 - 4 = 4",
      matchMoveNote: "حرّك عوداً واحداً من (+) أو الرقم!",
      correctAnswer: "8 - 4 = 4",
      debateHint: "90% يعجزون عن حلها في 5 ثوانٍ!",
    };
  }
  if (/🍎|🍌|🍒|🍇|لغز\s*الفواك|فواك/i.test(ctx)) {
    return {
      mode: "emoji_algebra",
      rows: [
        { expr: "🍎 + 🍎 + 🍎", result: "30" },
        { expr: "🍎 + 🍌 + 🍌", result: "18" },
        { expr: "🍌 - 🍒", result: "2" },
        { expr: "🍎 + 🍌 × 🍒", result: "?", isQuestion: true },
      ],
      trapAnswer: "28",
      correctAnswer: "18",
      debateHint: "انتبه لعدد الموز والكرز والضرب قبل الجمع!",
    };
  }
  return {
    mode: "pemdas_trap",
    rows: [
      { expr: slide.mainExpression || "6 ÷ 2(1 + 2)", result: "?", isQuestion: true },
    ],
    trapAnswer: "1",
    correctAnswer: "9",
    debateHint: "هل تبدأ بالقسمة أم الضرب؟ الترتيب من اليسار لليمين!",
  };
}

export function resolvePauseChallengeData(slide: MathSlide): PauseChallengeData {
  const d = slide.visualData?.pauseChallenge;
  if (d && d.questionExpr) return d;
  return {
    questionExpr: slide.mainExpression || "15 × 15 = ?",
    pausePrompt: "أوقف الفيديو الآن واحسبها في عقلك!",
    waitSeconds: 4,
    revealAnswer: slide.visualData?.challengeAnswer || slide.secondaryExpression || "225",
    revealRule: slide.badgeText || "اضرب العشرات في العدد التالي وضع 25!",
    options: slide.visualData?.challengeOptions,
  };
}

export function computePauseChallengePhase(progress: number): {
  phase: "question" | "pause_freeze" | "reveal";
  freezePulse: number;
  countdownDigit: number;
  revealAlpha: number;
} {
  if (progress < 0.28) {
    return { phase: "question", freezePulse: 0, countdownDigit: 3, revealAlpha: 0 };
  }
  if (progress < 0.72) {
    const p = (progress - 0.28) / 0.44;
    const countdownDigit = p < 0.34 ? 3 : p < 0.67 ? 2 : 1;
    const freezePulse = 0.5 + 0.5 * Math.sin(p * Math.PI * 6);
    return { phase: "pause_freeze", freezePulse, countdownDigit, revealAlpha: 0 };
  }
  const revealAlpha = easeOutCubic((progress - 0.72) / 0.16);
  return { phase: "reveal", freezePulse: 0, countdownDigit: 0, revealAlpha };
}
