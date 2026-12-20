import type {
  BrandVisualStyle,
  GeoColorRole,
  GeometryConstructionData,
  StudioLanguage,
} from "../types";
import {
  clamp01,
  evaluateCamera,
  segmentProgress,
  visibilityWithHide,
} from "./animationEngine";
import {
  clipLineToBounds,
  createIsotropicTransform,
  polygonArea,
  solveGeometryConstruction,
  type Point2D,
  type WorldToScreenTransform,
} from "./geometryEngine";
import {
  drawTeacherCharacter,
  renderActiveInstruments,
} from "./instrumentsRenderer";
import { resolveLabelPlacements, type LabelCandidate, type RectBox } from "./layoutEngine";
import type { ThemePalette } from "./themePalette";

export interface GeoRenderOptions {
  board: { x: number; y: number; w: number; h: number };
  data: GeometryConstructionData;
  progress: number; // 0..1 normalized slide time
  elapsedSec: number;
  palette: ThemePalette;
  visualStyle?: BrandVisualStyle;
  lang?: StudioLanguage;
  highlightNodeId?: string | null;
  fontSans?: string;
}

export interface GeoRenderResult {
  transform: WorldToScreenTransform;
  collisionCount: number;
  errors: string[];
}

function resolveColor(role: GeoColorRole | undefined, palette: ThemePalette): string {
  switch (role) {
    case "accent":
      return palette.accent;
    case "secondary":
      return palette.secondaryAccent;
    case "primary":
      return "#0284C7";
    case "success":
      return "#10B981";
    case "warning":
      return "#F59E0B";
    case "muted":
      return palette.muted;
    case "ink":
    default:
      return palette.ink;
  }
}

export function drawGeometryConstructionBoard(
  ctx: CanvasRenderingContext2D,
  opts: GeoRenderOptions
): GeoRenderResult {
  const { board, data, progress, elapsedSec, palette, visualStyle, lang = "ar", fontSans } = opts;
  const p = clamp01(progress);

  const solution = solveGeometryConstruction(data);
  const cam = evaluateCamera(data.cameraKeyframes, p, {
    centerX: (data.xMin + data.xMax) / 2,
    centerY: (data.yMin + data.yMax) / 2,
    zoom: 1,
  });

  const tr = createIsotropicTransform(board, data, cam);
  const isNotebook = visualStyle?.motionTemplate === "engineering_notebook";
  const sans = fontSans || "Cairo, 'Noto Sans Arabic', sans-serif";

  ctx.save();

  // Board container background + rounded clip
  ctx.beginPath();
  ctx.roundRect(board.x, board.y, board.w, board.h, 24);
  ctx.fillStyle = isNotebook ? "#FFFDF7" : palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = isNotebook ? "rgba(2, 132, 199, 0.35)" : palette.cardBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.clip();

  // Optional Engineering / Graph Paper Grid
  if (data.showGrid !== false) {
    const gridColor = isNotebook ? "rgba(14, 165, 233, 0.16)" : palette.gridLine;
    const majorColor = isNotebook ? "rgba(14, 165, 233, 0.30)" : palette.cardBorder;
    const xStart = Math.floor(data.xMin - 2);
    const xEnd = Math.ceil(data.xMax + 2);
    const yStart = Math.floor(data.yMin - 2);
    const yEnd = Math.ceil(data.yMax + 2);

    for (let x = xStart; x <= xEnd; x++) {
      const sx = tr.toScreen({ x, y: 0 }).x;
      if (sx < board.x || sx > board.x + board.w) continue;
      ctx.strokeStyle = x % 5 === 0 ? majorColor : gridColor;
      ctx.lineWidth = x % 5 === 0 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(sx, board.y);
      ctx.lineTo(sx, board.y + board.h);
      ctx.stroke();
    }
    for (let y = yStart; y <= yEnd; y++) {
      const sy = tr.toScreen({ x: 0, y }).y;
      if (sy < board.y || sy > board.y + board.h) continue;
      ctx.strokeStyle = y % 5 === 0 ? majorColor : gridColor;
      ctx.lineWidth = y % 5 === 0 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(board.x, sy);
      ctx.lineTo(board.x + board.w, sy);
      ctx.stroke();
    }
  }

  // Optional Cartesian Axes
  if (data.showAxes) {
    const ox = tr.toScreen({ x: 0, y: 0 }).x;
    const oy = tr.toScreen({ x: 0, y: 0 }).y;
    ctx.strokeStyle = palette.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(board.x, oy);
    ctx.lineTo(board.x + board.w, oy);
    ctx.moveTo(ox, board.y);
    ctx.lineTo(ox, board.y + board.h);
    ctx.stroke();
  }

  const labelCandidates: LabelCandidate[] = [];
  const labelObstacles: RectBox[] = [];

  // Compute centroid of triangle vertices (if A, B, C exist) for outward vertex label placement
  const pA = solution.entities.get("A")?.point;
  const pB = solution.entities.get("B")?.point;
  const pC = solution.entities.get("C")?.point;
  const triCentroid: Point2D | null =
    pA && pB && pC
      ? tr.toScreen({ x: (pA.x + pB.x + pC.x) / 3, y: (pA.y + pB.y + pC.y) / 3 })
      : null;

  // Render Pass 1: Regions & Fills
  for (const id of solution.order) {
    const ent = solution.entities.get(id);
    if (!ent || !ent.valid) continue;
    const { node } = ent;
    if (node.kind !== "region_fill" && node.kind !== "polygon") continue;
    if (!ent.polygon || ent.polygon.length < 3) continue;
    const vis = visibilityWithHide(p, node.animStart ?? 0, node.animEnd ?? 0.25, node.hideAt, node.easing);
    if (vis <= 0.01) continue;

    const col = resolveColor(node.color, palette);
    ctx.save();
    ctx.globalAlpha = vis;
    ctx.beginPath();
    const s0 = tr.toScreen(ent.polygon[0]);
    ctx.moveTo(s0.x, s0.y);
    for (let i = 1; i < ent.polygon.length; i++) {
      const si = tr.toScreen(ent.polygon[i]);
      ctx.lineTo(si.x, si.y);
    }
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.globalAlpha = vis * (node.fillOpacity ?? 0.12);
    ctx.fill();
    if (node.kind === "polygon") {
      ctx.globalAlpha = vis;
      ctx.strokeStyle = col;
      ctx.lineWidth = node.strokeWidth ?? 3.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Render Pass 2: Lines, Segments, Perpendicular Bisectors, Circles, Arcs, Tangents
  const boundsPad = {
    xMin: data.xMin - 2,
    xMax: data.xMax + 2,
    yMin: data.yMin - 2,
    yMax: data.yMax + 2,
  };

  for (const id of solution.order) {
    const ent = solution.entities.get(id);
    if (!ent || !ent.valid) continue;
    const { node } = ent;
    const vis = visibilityWithHide(p, node.animStart ?? 0, node.animEnd ?? 0.3, node.hideAt, node.easing);
    if (vis <= 0.01) continue;

    const col = resolveColor(node.color, palette);
    const drawT = segmentProgress(p, node.animStart ?? 0, node.animEnd ?? 0.3, node.easing);

    if (
      ent.line &&
      (node.kind === "segment" ||
        node.kind === "line" ||
        node.kind === "ray" ||
        node.kind === "vector" ||
        node.kind === "perp_bisector" ||
        node.kind === "angle_bisector" ||
        node.kind === "altitude" ||
        node.kind === "median" ||
        node.kind === "perpendicular_line" ||
        node.kind === "parallel_line" ||
        node.kind === "tangent")
    ) {
      const clipped = ent.line.isSegment
        ? ([ent.line.p1, ent.line.p2] as [Point2D, Point2D])
        : clipLineToBounds(ent.line, boundsPad);
      if (!clipped) continue;
      const s1 = tr.toScreen(clipped[0]);
      const s2 = tr.toScreen(clipped[1]);
      const curEnd = {
        x: s1.x + (s2.x - s1.x) * drawT,
        y: s1.y + (s2.y - s1.y) * drawT,
      };

      ctx.save();
      ctx.globalAlpha = vis < 1 && node.hideAt ? vis : 1;
      ctx.strokeStyle = col;
      ctx.lineWidth = node.strokeWidth ?? 3.5;
      ctx.lineCap = "round";
      if (node.dashed) ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(curEnd.x, curEnd.y);
      ctx.stroke();

      // Vector arrowhead
      if (node.kind === "vector" && drawT > 0.25) {
        const ang = Math.atan2(s2.y - s1.y, s2.x - s1.x);
        const head = 16;
        ctx.setLineDash([]);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(curEnd.x, curEnd.y);
        ctx.lineTo(curEnd.x - head * Math.cos(ang - 0.42), curEnd.y - head * Math.sin(ang - 0.42));
        ctx.lineTo(curEnd.x - head * Math.cos(ang + 0.42), curEnd.y - head * Math.sin(ang + 0.42));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      if (drawT > 0.65 && (node.showValue || node.label)) {
        const mx = (s1.x + s2.x) / 2;
        const my = (s1.y + s2.y) / 2;
        const nx = -(s2.y - s1.y);
        const ny = s2.x - s1.x;
        const nl = Math.hypot(nx, ny) || 1;
        const text =
          node.showValue && ent.formattedValue
            ? node.label
              ? `${node.label}=${ent.formattedValue}`
              : ent.formattedValue
            : node.label || "";
        if (text) {
          labelCandidates.push({
            id: `lbl_${id}`,
            text,
            anchorX: mx,
            anchorY: my,
            w: Math.max(46, text.length * 11 + 16),
            h: 28,
            preferredOffsetX: (nx / nl) * 24,
            preferredOffsetY: (ny / nl) * 24,
            priority: 1,
          });
        }
      }
    }

    // Circles (circumcircle, incircle, circle_center_point)
    if (ent.circle && (node.kind === "circumcircle" || node.kind === "incircle" || node.kind === "circle_center_point")) {
      const sc = tr.toScreen(ent.circle.center);
      const rPx = ent.circle.radius * tr.scale;
      // Lock start angle directly to referenced vertex (e.g., A for circumcircle)
      // so the compass pencil nib and drawn arc leading tip stay 100% locked every frame!
      const refStartId =
        node.kind === "circumcircle"
          ? node.refs?.[0]
          : node.kind === "circle_center_point"
            ? node.refs?.[1]
            : undefined;
      const refStartPt = refStartId ? solution.entities.get(refStartId)?.point : undefined;
      const linkedCompass = data.instruments?.find(
        (inst) => inst.instrument === "compass" && (inst.centerRef === "O" || inst.radiusRef === refStartId)
      );
      const effectiveT =
        linkedCompass && node.kind === "circumcircle"
          ? segmentProgress(p, linkedCompass.animStart, linkedCompass.animEnd, linkedCompass.easing || node.easing)
          : drawT;
      const startAng = refStartPt
        ? Math.atan2(tr.toScreen(refStartPt).y - sc.y, tr.toScreen(refStartPt).x - sc.x)
        : 0;
      const sweep = Math.PI * 2 * effectiveT;

      ctx.save();
      ctx.globalAlpha = vis < 1 && node.hideAt ? vis : 1;
      ctx.strokeStyle = col;
      ctx.lineWidth = node.strokeWidth ?? 4;
      if (node.dashed) ctx.setLineDash([12, 8]);
      if (effectiveT > 0.005) {
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, Math.max(2, rPx), startAng, startAng + sweep, false);
        ctx.stroke();
      }

      // Subtle glowing halo on completion
      if (effectiveT > 0.96) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.16;
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, Math.max(2, rPx), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Arcs
    if (ent.arc && node.kind === "arc") {
      const sc = tr.toScreen(ent.arc.center);
      const rPx = ent.arc.radius * tr.scale;
      const endAng = ent.arc.startAngleRad + (ent.arc.endAngleRad - ent.arc.startAngleRad) * drawT;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = node.strokeWidth ?? 3.5;
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, Math.max(2, rPx), -ent.arc.startAngleRad, -endAng, true);
      ctx.stroke();
      ctx.restore();
    }

    // Equality Tick Marks (e.g. AM = MB)
    if (node.kind === "tick_mark" && ent.line && ent.point) {
      const sp = tr.toScreen(ent.point);
      const s1 = tr.toScreen(ent.line.p1);
      const s2 = tr.toScreen(ent.line.p2);
      const ang = Math.atan2(s2.y - s1.y, s2.x - s1.x);
      const count = Math.max(1, Math.min(3, Math.round(node.param ?? 1)));
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const tx = Math.cos(ang);
      const ty = Math.sin(ang);
      ctx.save();
      ctx.globalAlpha = drawT;
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      for (let k = 0; k < count; k++) {
        const shift = (k - (count - 1) / 2) * 8;
        const cx = sp.x + tx * shift;
        const cy = sp.y + ty * shift;
        ctx.beginPath();
        ctx.moveTo(cx - nx * 11, cy - ny * 11);
        ctx.lineTo(cx + nx * 11, cy + ny * 11);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Exact 90° Right-Angle Mark (verified geometrically!)
    if (node.kind === "right_angle_mark" && ent.angle) {
      const sv = tr.toScreen(ent.angle.vertex);
      const sa = tr.toScreen(ent.angle.pA);
      const sb = tr.toScreen(ent.angle.pB);
      const u = unit2D(sv, sa);
      const v = unit2D(sv, sb);
      const sq = 20 * drawT;
      if (u && v && sq > 2) {
        const p1 = { x: sv.x + u.x * sq, y: sv.y + u.y * sq };
        const p2 = { x: p1.x + v.x * sq, y: p1.y + v.y * sq };
        const p3 = { x: sv.x + v.x * sq, y: sv.y + v.y * sq };
        ctx.save();
        ctx.fillStyle = `${col}28`;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(sv.x, sv.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Angle measurement arc
    if (node.kind === "angle_mark" && ent.angle) {
      const sv = tr.toScreen(ent.angle.vertex);
      const sa = tr.toScreen(ent.angle.pA);
      const sb = tr.toScreen(ent.angle.pB);
      const a1 = Math.atan2(sa.y - sv.y, sa.x - sv.x);
      const a2 = Math.atan2(sb.y - sv.y, sb.x - sv.x);
      let diff = a2 - a1;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      const r = 34;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.fillStyle = `${col}22`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sv.x, sv.y);
      ctx.arc(sv.x, sv.y, r, a1, a1 + diff * drawT, diff < 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (drawT > 0.7 && ent.formattedValue) {
        const midAng = a1 + diff / 2;
        labelCandidates.push({
          id: `ang_${id}`,
          text: ent.formattedValue,
          anchorX: sv.x + Math.cos(midAng) * (r + 22),
          anchorY: sv.y + Math.sin(midAng) * (r + 22),
          w: 56,
          h: 24,
          preferredOffsetX: 0,
          preferredOffsetY: 0,
          priority: 2,
        });
      }
    }
  }

  // Render Pass 3: Points & Vertices
  for (const id of solution.order) {
    const ent = solution.entities.get(id);
    if (!ent || !ent.valid || !ent.point) continue;
    const { node } = ent;
    if (
      node.kind !== "point" &&
      node.kind !== "midpoint" &&
      node.kind !== "line_intersection" &&
      node.kind !== "circumcenter" &&
      node.kind !== "incenter" &&
      node.kind !== "centroid" &&
      node.kind !== "orthocenter"
    ) {
      continue;
    }

    const drawT = segmentProgress(p, node.animStart ?? 0, node.animEnd ?? 0.15, node.easing || "easeOutBack");
    if (drawT <= 0.01) continue;
    const sp = tr.toScreen(ent.point);
    const col = resolveColor(node.color, palette);
    const isSelected = opts.highlightNodeId === id;
    const isSpecial =
      node.kind === "circumcenter" ||
      node.kind === "line_intersection" ||
      node.kind === "incenter" ||
      node.kind === "centroid" ||
      node.kind === "orthocenter";
    const r = (isSpecial ? 10.5 : node.kind === "midpoint" ? 8 : 9) * Math.max(0.2, drawT);

    // Outer highlight ring for draggable/selected/special center
    if (isSelected || isSpecial) {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = isSelected ? 0.65 : 0.35;
      ctx.lineWidth = isSelected ? 4 : 3;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = col;
    ctx.strokeStyle = isNotebook ? "#FFFFFF" : palette.cardBg;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    labelObstacles.push({
      id: `pt_${id}`,
      label: id,
      x: sp.x - r - 4,
      y: sp.y - r - 4,
      w: (r + 4) * 2,
      h: (r + 4) * 2,
      priority: 10,
    });

    if (node.showLabel !== false && node.label && drawT > 0.4) {
      let dx = 0;
      let dy = -28;
      if (triCentroid && (id === "A" || id === "B" || id === "C")) {
        const vx = sp.x - triCentroid.x;
        const vy = sp.y - triCentroid.y;
        const vl = Math.hypot(vx, vy) || 1;
        dx = (vx / vl) * 32;
        dy = (vy / vl) * 32;
      }
      labelCandidates.push({
        id: `ptlbl_${id}`,
        text: node.label,
        anchorX: sp.x,
        anchorY: sp.y,
        w: Math.max(30, node.label.length * 14 + 14),
        h: 30,
        preferredOffsetX: dx,
        preferredOffsetY: dy,
        priority: isSpecial ? 5 : 4,
      });
    }
  }

  // Reserve HUD zones so labels never collide with Verification HUD or Step Cue
  if (data.showVerificationHud && solution.circumcenterCheck?.triangle && p >= 0.68) {
    labelObstacles.push({
      id: "hud_top",
      label: "Verification",
      x: board.x + 16,
      y: board.y + 14,
      w: Math.min(340, board.w - 32),
      h: 72,
      priority: 100,
    });
  }
  if (data.stepCues && data.stepCues.length > 0) {
    labelObstacles.push({
      id: "cue_bottom",
      label: "Step Cue",
      x: board.x + 16,
      y: board.y + board.h - 76,
      w: board.w - 32,
      h: 62,
      priority: 100,
    });
  }

  // Smart Bounding-Box Collision-Free Label Placement!
  const { placed, collisions } = resolveLabelPlacements(labelCandidates, labelObstacles, board, 14);
  for (const lbl of placed) {
    const isPointLbl = lbl.id.startsWith("ptlbl_");
    ctx.save();
    if (!isPointLbl) {
      ctx.fillStyle = isNotebook ? "rgba(255,253,247,0.92)" : palette.cardBg;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.roundRect(lbl.x, lbl.y, lbl.w, lbl.h, 8);
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.ink;
    ctx.font = isPointLbl
      ? `800 22px 'JetBrains Mono', ${sans}`
      : `700 15px 'JetBrains Mono', ${sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(lbl.label, lbl.centerX, lbl.centerY + 1);
    ctx.restore();
  }

  // Render Pass 4: Synchronized Virtual Mathematical Instruments (Ruler, Compass, Set Square, Protractor, Pen, Pointer)
  renderActiveInstruments(ctx, data.instruments, solution, tr, p, {
    accent: palette.accent,
    secondaryAccent: palette.secondaryAccent,
    ink: palette.ink,
  });

  // Optional Verification HUD badge (live computed OA = OB = OC + triangle classification)
  if (data.showVerificationHud && solution.circumcenterCheck?.triangle && p >= 0.68) {
    const chk = solution.circumcenterCheck;
    const tri = chk.triangle;
    const hudAlpha = clamp01((p - 0.68) / 0.08);
    ctx.save();
    ctx.globalAlpha = hudAlpha;
    const hw = Math.min(370, board.w - 32);
    const hx = board.x + 16;
    const hy = board.y + 14;
    ctx.fillStyle = chk.valid ? "rgba(16, 185, 129, 0.14)" : "rgba(239, 68, 68, 0.16)";
    ctx.strokeStyle = chk.valid ? "#10B981" : "#EF4444";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(hx, hy, hw, 68, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = chk.valid ? (isNotebook ? "#065F46" : palette.ink) : "#EF4444";
    ctx.font = `800 16px 'JetBrains Mono', ${sans}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(
      `OA = ${chk.radiusA.toFixed(2)}  OB = ${chk.radiusB.toFixed(2)}  OC = ${chk.radiusC.toFixed(2)}`,
      hx + 14,
      hy + 12
    );
    if (tri) {
      ctx.font = `700 14px ${sans}`;
      ctx.fillStyle = palette.muted;
      ctx.fillText(
        lang === "en"
          ? `${tri.labelEn} • ${tri.circumcenterPositionEn}`
          : `${tri.labelAr} • ${tri.circumcenterPositionAr}`,
        hx + 14,
        hy + 38
      );
    }
    ctx.restore();
  }

  // Optional active step cue caption inside board bottom
  if (data.stepCues && data.stepCues.length > 0) {
    let activeCue = data.stepCues[0];
    for (const c of data.stepCues) {
      if (p >= c.at) activeCue = c;
    }
    const cueText = lang === "en" ? activeCue.textEn || activeCue.textAr : activeCue.textAr;
    ctx.save();
    const cw = board.w - 32;
    const cx = board.x + 16;
    const cy = board.y + board.h - 68;
    ctx.fillStyle = isNotebook ? "rgba(15, 23, 42, 0.88)" : "rgba(15, 23, 42, 0.82)";
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, 54, 14);
    ctx.fill();
    ctx.fillStyle = "#F8FAFC";
    ctx.font = `700 19px ${sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = lang === "en" ? "ltr" : "rtl";
    ctx.fillText(cueText, cx + cw / 2, cy + 28, cw - 24);
    ctx.restore();
  }

  // Optional Animated Cartoon Teacher Character (never covers main center geometry)
  if (visualStyle?.teacherCharacter?.enabled) {
    drawTeacherCharacter(ctx, visualStyle.teacherCharacter, board, elapsedSec, {
      accent: palette.accent,
      secondaryAccent: palette.secondaryAccent,
      ink: palette.ink,
    });
  }

  ctx.restore();

  // Compute area sanity (unused import guard)
  void polygonArea;

  return {
    transform: tr,
    collisionCount: collisions.length,
    errors: solution.errors,
  };
}

function unit2D(from: Point2D, to: Point2D): Point2D | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  return { x: dx / len, y: dy / len };
}
