export interface RectBox {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  priority: number; // higher = stays fixed
}

export interface LabelCandidate {
  id: string;
  text: string;
  anchorX: number;
  anchorY: number;
  w: number;
  h: number;
  preferredOffsetX?: number;
  preferredOffsetY?: number;
  priority?: number;
}

export interface PlacedLabel extends RectBox {
  anchorX: number;
  anchorY: number;
  centerX: number;
  centerY: number;
  shifted: boolean;
  clipped: boolean;
}

export interface CollisionPair {
  aId: string;
  bId: string;
  aLabel: string;
  bLabel: string;
  overlapArea: number;
}

export function rectsOverlap(a: RectBox, b: RectBox, pad = 4): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

export function overlapArea(a: RectBox, b: RectBox): number {
  const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ox * oy;
}

export function clampBoxToBounds(
  box: RectBox,
  bounds: { x: number; y: number; w: number; h: number },
  margin = 8
): { box: RectBox; clipped: boolean } {
  let x = box.x;
  let y = box.y;
  let clipped = false;
  if (x < bounds.x + margin) {
    x = bounds.x + margin;
    clipped = true;
  }
  if (y < bounds.y + margin) {
    y = bounds.y + margin;
    clipped = true;
  }
  if (x + box.w > bounds.x + bounds.w - margin) {
    x = bounds.x + bounds.w - margin - box.w;
    clipped = true;
  }
  if (y + box.h > bounds.y + bounds.h - margin) {
    y = bounds.y + bounds.h - margin - box.h;
    clipped = true;
  }
  return { box: { ...box, x, y }, clipped };
}

/**
 * Resolves overlapping labels inside safe board bounds by testing radial
 * offset positions away from obstacle boxes and polygon centroid.
 */
export function resolveLabelPlacements(
  candidates: LabelCandidate[],
  obstacles: RectBox[],
  bounds: { x: number; y: number; w: number; h: number },
  margin = 10
): { placed: PlacedLabel[]; collisions: CollisionPair[] } {
  const occupied: RectBox[] = [...obstacles];
  const placed: PlacedLabel[] = [];

  const sorted = [...candidates].sort((a, b) => (b.priority ?? 1) - (a.priority ?? 1));

  for (const c of sorted) {
    const baseDx = c.preferredOffsetX ?? 0;
    const baseDy = c.preferredOffsetY ?? -26;
    const baseAngle = Math.atan2(baseDy, baseDx);
    const baseDist = Math.max(22, Math.hypot(baseDx, baseDy));

    // Candidate rings: preferred offset first, then 12-direction search expanding outward
    const offsets: { dx: number; dy: number }[] = [{ dx: baseDx, dy: baseDy }];
    const radii = [baseDist, baseDist + 20, baseDist + 42, baseDist + 64];
    for (const r of radii) {
      for (let i = 0; i < 12; i++) {
        const ang = baseAngle + (i * Math.PI * 2) / 12;
        offsets.push({ dx: Math.cos(ang) * r, dy: Math.sin(ang) * r });
      }
    }

    let bestBox: RectBox | null = null;
    let bestScore = Infinity;
    let bestClipped = false;

    for (let i = 0; i < offsets.length; i++) {
      const off = offsets[i];
      const raw: RectBox = {
        id: c.id,
        label: c.text,
        x: c.anchorX + off.dx - c.w / 2,
        y: c.anchorY + off.dy - c.h / 2,
        w: c.w,
        h: c.h,
        priority: c.priority ?? 1,
      };
      const clamped = clampBoxToBounds(raw, bounds, margin);
      let penalty = i * 2 + (clamped.clipped ? 250 : 0);
      for (const ob of occupied) {
        if (rectsOverlap(clamped.box, ob, 5)) {
          penalty += 1000 + overlapArea(clamped.box, ob);
        }
      }
      if (penalty < bestScore) {
        bestScore = penalty;
        bestBox = clamped.box;
        bestClipped = clamped.clipped;
        if (penalty < 10) break; // clean slot found!
      }
    }

    const finalBox = bestBox || {
      id: c.id,
      label: c.text,
      x: c.anchorX - c.w / 2,
      y: c.anchorY - c.h / 2,
      w: c.w,
      h: c.h,
      priority: c.priority ?? 1,
    };

    occupied.push(finalBox);
    placed.push({
      ...finalBox,
      anchorX: c.anchorX,
      anchorY: c.anchorY,
      centerX: finalBox.x + finalBox.w / 2,
      centerY: finalBox.y + finalBox.h / 2,
      shifted:
        Math.hypot(
          finalBox.x + finalBox.w / 2 - (c.anchorX + baseDx),
          finalBox.y + finalBox.h / 2 - (c.anchorY + baseDy)
        ) > 6,
      clipped: bestClipped,
    });
  }

  const collisions: CollisionPair[] = [];
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const area = overlapArea(placed[i], placed[j]);
      if (area > 4) {
        collisions.push({
          aId: placed[i].id,
          bId: placed[j].id,
          aLabel: placed[i].label,
          bLabel: placed[j].label,
          overlapArea: area,
        });
      }
    }
  }

  return { placed, collisions };
}
