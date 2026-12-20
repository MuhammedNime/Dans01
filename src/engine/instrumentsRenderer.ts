import type {
  GeoInstrumentAction,
  TeacherCharacterSettings,
} from "../types";
import { clamp01, evaluateEasing, lerp } from "./animationEngine";
import type { Point2D, WorldToScreenTransform, GeometrySolution } from "./geometryEngine";

/**
 * Draw realistic graduated ruler aligned exactly to segment p1 -> p2.
 */
export function drawVirtualRuler(
  ctx: CanvasRenderingContext2D,
  p1: Point2D,
  p2: Point2D,
  unitPx: number,
  alpha: number,
  opts?: { label?: string; accent?: string; ink?: string }
): void {
  if (alpha <= 0.01) return;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 12) return;

  const angle = Math.atan2(dy, dx);
  const rulerLen = len + 68;
  const rulerH = 54;
  const padLeft = 34;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p1.x, p1.y);
  ctx.rotate(angle);

  // Subtle drop shadow
  ctx.shadowColor = "rgba(15, 23, 42, 0.25)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;

  // Translucent acrylic body positioned just below segment edge
  const bodyGrad = ctx.createLinearGradient(0, 2, 0, rulerH + 2);
  bodyGrad.addColorStop(0, "rgba(255, 251, 235, 0.92)");
  bodyGrad.addColorStop(1, "rgba(253, 230, 138, 0.78)");
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = "rgba(180, 83, 9, 0.72)";
  ctx.lineWidth = 2;

  roundRectPath(ctx, -padLeft, 3, rulerLen, rulerH, 7);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.stroke();

  // Graduated tick marks aligned directly to world units (cm)
  const cmStep = Math.max(20, unitPx);
  const maxUnits = Math.floor((len + 24) / cmStep);
  ctx.strokeStyle = "#451A03";
  ctx.fillStyle = "#451A03";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = "700 13px 'JetBrains Mono', ui-monospace, monospace";

  for (let u = 0; u <= maxUnits; u++) {
    const x = u * cmStep;
    if (x > rulerLen - padLeft - 8) break;
    // Major tick
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x, 3);
    ctx.lineTo(x, 22);
    ctx.stroke();
    ctx.fillText(String(u), x, 25);

    // Half tick
    const halfX = x + cmStep * 0.5;
    if (halfX < rulerLen - padLeft - 8) {
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(halfX, 3);
      ctx.lineTo(halfX, 15);
      ctx.stroke();
    }
    // Minor ticks (mm-like)
    for (let m = 1; m <= 4; m++) {
      if (m === 2.5) continue;
      const mx = x + (cmStep * m) / 5;
      if (mx >= rulerLen - padLeft - 8) break;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(mx, 3);
      ctx.lineTo(mx, 10);
      ctx.stroke();
    }
  }

  // Highlight active edge & midpoint indicator line
  ctx.strokeStyle = opts?.accent || "#E63928";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 3);
  ctx.lineTo(len, 3);
  ctx.stroke();

  if (opts?.label) {
    ctx.font = "700 13px Cairo, sans-serif";
    ctx.fillStyle = "#78350F";
    ctx.textAlign = "right";
    ctx.fillText(opts.label, rulerLen - padLeft - 10, rulerH - 17);
  }

  ctx.restore();
}

/**
 * Draw realistic mathematical compass with needle pinned at `center` and
 * pencil arm opened to exact pixel `radius`, rotated to `angleRad`.
 */
export function drawVirtualCompass(
  ctx: CanvasRenderingContext2D,
  center: Point2D,
  radius: number,
  angleRad: number,
  alpha: number,
  opts?: { accent?: string }
): void {
  if (alpha <= 0.01 || radius < 12) return;
  const pencilTip: Point2D = {
    x: center.x + Math.cos(angleRad) * radius,
    y: center.y + Math.sin(angleRad) * radius,
  };
  const midX = (center.x + pencilTip.x) / 2;
  const midY = (center.y + pencilTip.y) / 2;
  const legHeight = Math.max(95, Math.min(220, radius * 1.15 + 48));
  // Hinge sits perpendicular-upward from midpoint of needle & pencil
  const nx = -Math.sin(angleRad);
  const ny = Math.cos(angleRad);
  // Keep hinge generally above the line for natural upright appearance
  const flip = ny > 0 ? -1 : 1;
  const hinge: Point2D = {
    x: midX + nx * legHeight * flip * 0.65,
    y: midY + ny * legHeight * flip * 0.65 - 52,
  };

  ctx.save();
  ctx.globalAlpha = alpha;

  // Center pin target ring
  ctx.strokeStyle = opts?.accent || "#E63928";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(center.x, center.y, 7, 0, Math.PI * 2);
  ctx.stroke();

  // Drop shadow for legs
  ctx.shadowColor = "rgba(15, 23, 42, 0.28)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;

  // Leg 1: Steel Needle leg (hinge -> center)
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(hinge.x, hinge.y);
  ctx.lineTo(lerp(hinge.x, center.x, 0.86), lerp(hinge.y, center.y, 0.86));
  ctx.stroke();

  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hinge.x, hinge.y);
  ctx.lineTo(center.x, center.y);
  ctx.stroke();

  // Needle sharp tip
  ctx.fillStyle = "#1E293B";
  ctx.beginPath();
  ctx.arc(center.x, center.y, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Leg 2: Pencil leg (hinge -> pencilTip)
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(hinge.x, hinge.y);
  ctx.lineTo(lerp(hinge.x, pencilTip.x, 0.72), lerp(hinge.y, pencilTip.y, 0.72));
  ctx.stroke();

  // Pencil shaft near tip
  ctx.strokeStyle = opts?.accent || "#E63928";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(lerp(hinge.x, pencilTip.x, 0.58), lerp(hinge.y, pencilTip.y, 0.58));
  ctx.lineTo(lerp(hinge.x, pencilTip.x, 0.92), lerp(hinge.y, pencilTip.y, 0.92));
  ctx.stroke();

  // Graphite nib at exact circle radius
  ctx.fillStyle = "#0F172A";
  ctx.beginPath();
  ctx.arc(pencilTip.x, pencilTip.y, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Adjustment crossbar (radius screw arc)
  const barA = { x: lerp(hinge.x, center.x, 0.48), y: lerp(hinge.y, center.y, 0.48) };
  const barB = { x: lerp(hinge.x, pencilTip.x, 0.48), y: lerp(hinge.y, pencilTip.y, 0.48) };
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(barA.x, barA.y);
  ctx.lineTo(barB.x, barB.y);
  ctx.stroke();

  // Center thumbwheel on crossbar
  ctx.fillStyle = "#E2E8F0";
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc((barA.x + barB.x) / 2, (barA.y + barB.y) / 2, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Top hinge handle knob
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#1E293B";
  ctx.beginPath();
  ctx.roundRect(hinge.x - 5, hinge.y - 26, 10, 22, 4);
  ctx.fill();

  ctx.fillStyle = "#0EA5E9";
  ctx.strokeStyle = "#0F172A";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(hinge.x, hinge.y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#E0F2FE";
  ctx.beginPath();
  ctx.arc(hinge.x - 3, hinge.y - 3, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw translucent set square (right-angle triangle ruler) aligned to segment base p1->p2
 * with its right-angle corner pinned at `corner` (e.g., midpoint M when drawing perp bisector!).
 */
export function drawVirtualSetSquare(
  ctx: CanvasRenderingContext2D,
  corner: Point2D,
  baseDirPt: Point2D,
  alpha: number,
  size = 138
): void {
  if (alpha <= 0.01) return;
  const angle = Math.atan2(baseDirPt.y - corner.y, baseDirPt.x - corner.x);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(corner.x, corner.y);
  ctx.rotate(angle);

  ctx.shadowColor = "rgba(15, 23, 42, 0.22)";
  ctx.shadowBlur = 12;

  // Outer right triangle
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size * 0.78, 0);
  ctx.lineTo(0, -size);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, 0, size * 0.78, -size);
  grad.addColorStop(0, "rgba(186, 230, 253, 0.80)");
  grad.addColorStop(1, "rgba(56, 189, 248, 0.45)");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(2, 132, 199, 0.88)";
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Inner cutout hole
  ctx.beginPath();
  ctx.moveTo(18, -18);
  ctx.lineTo(size * 0.78 - 38, -18);
  ctx.lineTo(18, -size + 42);
  ctx.closePath();
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  ctx.fill();
  ctx.strokeStyle = "rgba(2, 132, 199, 0.55)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Highlighted 90° right-angle notch
  ctx.strokeStyle = "#DC2626";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(18, -18);
  ctx.lineTo(0, -18);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draw translucent protractor centered at vertex aligned along rayA.
 */
export function drawVirtualProtractor(
  ctx: CanvasRenderingContext2D,
  vertex: Point2D,
  rayAPt: Point2D,
  measureDeg: number,
  alpha: number,
  radius = 96
): void {
  if (alpha <= 0.01) return;
  const baseAngle = Math.atan2(rayAPt.y - vertex.y, rayAPt.x - vertex.x);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(vertex.x, vertex.y);
  ctx.rotate(baseAngle);

  ctx.fillStyle = "rgba(240, 249, 255, 0.78)";
  ctx.strokeStyle = "rgba(14, 116, 144, 0.85)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius, Math.PI, 0, false);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Degree ticks every 10°
  ctx.strokeStyle = "#0C4A6E";
  ctx.fillStyle = "#0C4A6E";
  ctx.font = "600 10px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let d = 0; d <= 180; d += 10) {
    const r = (-d * Math.PI) / 180;
    const isMajor = d % 30 === 0;
    const r1 = radius - (isMajor ? 14 : 8);
    ctx.lineWidth = isMajor ? 1.5 : 0.9;
    ctx.beginPath();
    ctx.moveTo(Math.cos(r) * r1, Math.sin(r) * r1);
    ctx.lineTo(Math.cos(r) * radius, Math.sin(r) * radius);
    ctx.stroke();
    if (d % 30 === 0) {
      ctx.fillText(String(d), Math.cos(r) * (radius - 25), Math.sin(r) * (radius - 25));
    }
  }

  // Highlight measured ray
  const targetR = (-Math.max(0, Math.min(180, measureDeg)) * Math.PI) / 180;
  ctx.strokeStyle = "#DC2626";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(targetR) * radius, Math.sin(targetR) * radius);
  ctx.stroke();

  ctx.restore();
}

export function drawVirtualPen(
  ctx: CanvasRenderingContext2D,
  tip: Point2D,
  alpha: number,
  color = "#E63928"
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(tip.x, tip.y);
  ctx.rotate(-Math.PI / 4);

  // Tip cone
  ctx.fillStyle = "#FDE68A";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, -7);
  ctx.lineTo(14, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#0F172A";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(6, -3);
  ctx.lineTo(6, 3);
  ctx.closePath();
  ctx.fill();

  // Barrel
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(14, -7, 68, 14, 3);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Ferrule + eraser cap
  ctx.fillStyle = "#CBD5E1";
  ctx.fillRect(82, -7, 8, 14);
  ctx.fillStyle = "#FB7185";
  ctx.beginPath();
  ctx.roundRect(90, -7, 12, 14, 3);
  ctx.fill();

  ctx.restore();
}

export function drawVirtualEraser(
  ctx: CanvasRenderingContext2D,
  pos: Point2D,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(pos.x, pos.y);
  ctx.rotate(-0.35);
  ctx.fillStyle = "#F8FAFC";
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-24, -14, 48, 28, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#3B82F6";
  ctx.fillRect(4, -13, 19, 26);
  ctx.restore();
}

export function drawLaserPointer(
  ctx: CanvasRenderingContext2D,
  pos: Point2D,
  alpha: number,
  pulse = 0.5
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const r = 14 + pulse * 10;
  const grad = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, r);
  grad.addColorStop(0, "rgba(255, 59, 48, 0.98)");
  grad.addColorStop(0.4, "rgba(255, 59, 48, 0.42)");
  grad.addColorStop(1, "rgba(255, 59, 48, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws an original, charming stylized cartoon teacher mascot (vector Canvas2D)
 * with subtle breathing + gesture animation synced to slide time.
 */
export function drawTeacherCharacter(
  ctx: CanvasRenderingContext2D,
  settings: TeacherCharacterSettings,
  stageRect: { x: number; y: number; w: number; h: number },
  elapsedSec: number,
  palette: { accent: string; secondaryAccent: string; ink: string }
): void {
  if (!settings.enabled) return;
  const sc = Math.max(0.7, Math.min(1.3, settings.scale ?? 1));
  const isLeft = settings.position === "bottom_left";
  const baseX = isLeft ? stageRect.x + 86 * sc : stageRect.x + stageRect.w - 86 * sc;
  const baseY = stageRect.y + stageRect.h - 24;
  const bob = Math.sin(elapsedSec * 2.4) * 3.5;
  const wave = Math.sin(elapsedSec * 3.2) * 0.14;

  ctx.save();
  ctx.translate(baseX, baseY + bob);
  ctx.scale(isLeft ? sc : -sc, sc);

  // Coat / shirt torso
  const coatColor =
    settings.style === "engineer"
      ? "#0284C7"
      : settings.style === "friendly"
        ? "#10B981"
        : "#1E293B";
  ctx.fillStyle = coatColor;
  ctx.beginPath();
  ctx.roundRect(-34, -84, 68, 78, 22);
  ctx.fill();

  // Shirt tie / collar
  ctx.fillStyle = "#F8FAFC";
  ctx.beginPath();
  ctx.moveTo(-12, -84);
  ctx.lineTo(12, -84);
  ctx.lineTo(0, -56);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.lineTo(5, -62);
  ctx.lineTo(0, -54);
  ctx.lineTo(-5, -62);
  ctx.closePath();
  ctx.fill();

  // Raised pointing arm + pointer stick
  ctx.save();
  ctx.translate(26, -68);
  ctx.rotate(-0.65 + wave);
  ctx.fillStyle = coatColor;
  ctx.beginPath();
  ctx.roundRect(-8, -8, 42, 16, 8);
  ctx.fill();
  ctx.fillStyle = "#F5CBA7";
  ctx.beginPath();
  ctx.arc(34, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  // Pointer rod
  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(36, 0);
  ctx.lineTo(78, -22);
  ctx.stroke();
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(78, -22, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Head
  ctx.fillStyle = "#F5CBA7";
  ctx.beginPath();
  ctx.arc(0, -112, 30, 0, Math.PI * 2);
  ctx.fill();

  // Hair / glasses
  ctx.fillStyle = "#1E293B";
  ctx.beginPath();
  ctx.arc(0, -119, 30, Math.PI, Math.PI * 2, false);
  ctx.fill();

  if (settings.style === "scholar") {
    // Round glasses
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-10, -112, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(10, -112, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2.5, -112);
    ctx.lineTo(2.5, -112);
    ctx.stroke();
  }

  // Eyes
  ctx.fillStyle = "#0F172A";
  ctx.beginPath();
  ctx.arc(-10, -112, 2.6, 0, Math.PI * 2);
  ctx.arc(10, -112, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Friendly smile
  ctx.strokeStyle = "#7C2D12";
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, -104, 10, 0.2, Math.PI - 0.2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Orchestrates rendering any active virtual instrument actions synced strictly
 * to the computed geometry entities at frame progress `p` (0..1).
 */
export function renderActiveInstruments(
  ctx: CanvasRenderingContext2D,
  actions: GeoInstrumentAction[] | undefined,
  solution: GeometrySolution,
  tr: WorldToScreenTransform,
  globalProgress: number,
  palette: { accent: string; secondaryAccent: string; ink: string }
): void {
  if (!actions || actions.length === 0) return;

  for (const act of actions) {
    const pad = 0.04;
    if (globalProgress < act.animStart - pad || globalProgress > act.animEnd + pad) continue;
    const rawT = (globalProgress - act.animStart) / Math.max(0.0001, act.animEnd - act.animStart);
    const t = evaluateEasing(clamp01(rawT), act.easing || "easeInOutCubic");

    // 4-phase physical motion envelope: approach -> settle -> draw -> retreat
    const approach = clamp01((globalProgress - (act.animStart - pad)) / pad);
    const retreat = clamp01((act.animEnd + pad - globalProgress) / pad);
    const alpha = Math.min(approach, retreat);
    if (alpha <= 0.02) continue;
    const liftOffset = (1 - approach) * 18 + (1 - retreat) * -14;

    const getScreen = (id?: string): Point2D | null => {
      if (!id) return null;
      const pt = solution.entities.get(id)?.point;
      return pt ? tr.toScreen(pt) : null;
    };

    ctx.save();
    ctx.translate(0, liftOffset);

    if (act.instrument === "ruler") {
      const p1 = getScreen(act.fromRef);
      const p2 = getScreen(act.toRef);
      if (p1 && p2) {
        drawVirtualRuler(ctx, p1, p2, tr.scale, alpha, {
          label: act.label,
          accent: palette.accent,
          ink: palette.ink,
        });
      }
    } else if (act.instrument === "compass") {
      const center = getScreen(act.centerRef);
      const radPt = getScreen(act.radiusRef);
      if (center && radPt) {
        const radiusPx = Math.hypot(radPt.x - center.x, radPt.y - center.y);
        const startDeg = act.startAngleDeg ?? 0;
        const endDeg = act.endAngleDeg ?? 360;
        // Exact world-to-screen angle from center O to radius point A
        const baseRad = Math.atan2(radPt.y - center.y, radPt.x - center.x);
        const sweepRad = ((endDeg - startDeg) * Math.PI) / 180;
        const currentAngle = baseRad + sweepRad * t;
        drawVirtualCompass(ctx, center, radiusPx, currentAngle, alpha, { accent: palette.accent });
      }
    } else if (act.instrument === "set_square") {
      const corner = getScreen(act.centerRef || act.vertexRef);
      const basePt = getScreen(act.toRef || act.rayARef);
      if (corner && basePt) {
        drawVirtualSetSquare(ctx, corner, basePt, alpha);
      }
    } else if (act.instrument === "protractor") {
      const v = getScreen(act.vertexRef);
      const rA = getScreen(act.rayARef);
      const rB = getScreen(act.rayBRef);
      if (v && rA && rB) {
        const a1 = Math.atan2(rA.y - v.y, rA.x - v.x);
        const a2 = Math.atan2(rB.y - v.y, rB.x - v.x);
        let diff = Math.abs(((a2 - a1) * 180) / Math.PI);
        if (diff > 180) diff = 360 - diff;
        drawVirtualProtractor(ctx, v, rA, diff * t, alpha);
      }
    } else if (act.instrument === "pen") {
      const p1 = getScreen(act.fromRef);
      const p2 = getScreen(act.toRef);
      if (p1 && p2) {
        const tip = { x: lerp(p1.x, p2.x, t), y: lerp(p1.y, p2.y, t) };
        drawVirtualPen(ctx, tip, alpha, palette.accent);
      } else if (p1) {
        drawVirtualPen(ctx, p1, alpha, palette.accent);
      }
    } else if (act.instrument === "eraser") {
      const p1 = getScreen(act.fromRef);
      if (p1) {
        drawVirtualEraser(ctx, { x: p1.x + Math.sin(t * Math.PI * 4) * 14, y: p1.y }, alpha);
      }
    } else if (act.instrument === "pointer") {
      const p1 = getScreen(act.fromRef || act.centerRef);
      const p2 = getScreen(act.toRef);
      if (p1 && p2) {
        const pos = { x: lerp(p1.x, p2.x, t), y: lerp(p1.y, p2.y, t) };
        drawLaserPointer(ctx, pos, alpha, 0.5 + 0.5 * Math.sin(globalProgress * 28));
      } else if (p1) {
        drawLaserPointer(ctx, p1, alpha, 0.5 + 0.5 * Math.sin(globalProgress * 28));
      }
    }

    ctx.restore();
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
