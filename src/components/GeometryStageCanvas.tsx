import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { drawGeometryConstructionBoard } from "../engine/geometryCanvasRenderer";
import type { WorldToScreenTransform } from "../engine/geometryEngine";
import type { ThemePalette } from "../engine/themePalette";
import type { BrandVisualStyle, GeometryConstructionData, StudioLanguage } from "../types";

interface GeometryStageCanvasProps {
  board: { x: number; y: number; w: number; h: number };
  data: GeometryConstructionData;
  progress: number;
  elapsedSec: number;
  palette: ThemePalette;
  visualStyle?: BrandVisualStyle;
  lang?: StudioLanguage;
  fontSans?: string;
  interactive?: boolean;
  onMoveVertex?: (nodeId: string, x: number, y: number) => void;
}

/**
 * Shared live preview canvas for `geometry_construction` slides.
 * Calls the exact same `drawGeometryConstructionBoard` used by MP4 video export
 * so Preview and Export match 100% pixel-for-pixel.
 * Also supports direct pointer/touch dragging of vertices (A, B, C, etc.).
 */
export function GeometryStageCanvas({
  board,
  data,
  progress,
  elapsedSec,
  palette,
  visualStyle,
  lang = "ar",
  fontSans,
  interactive = true,
  onMoveVertex,
}: GeometryStageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const transformRef = useRef<WorldToScreenTransform | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(board.w * dpr);
    const targetH = Math.round(board.h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, board.w, board.h);
    const localBoard = { x: 0, y: 0, w: board.w, h: board.h };
    const res = drawGeometryConstructionBoard(ctx, {
      board: localBoard,
      data,
      progress,
      elapsedSec,
      palette,
      visualStyle,
      lang,
      highlightNodeId: draggingIdRef.current || hoveredId,
      fontSans,
    });
    transformRef.current = res.transform;
    ctx.restore();
  }, [board.w, board.h, data, progress, elapsedSec, palette, visualStyle, lang, fontSans, hoveredId]);

  const toLocalPx = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = board.w / Math.max(1, rect.width);
    const scaleY = board.h / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const findHitVertex = (px: number, py: number): string | null => {
    const tr = transformRef.current;
    if (!tr) return null;
    let bestId: string | null = null;
    let bestDist = 36;
    const activeCase = data.cases?.find((c) => c.id === data.activeCaseId);
    for (const node of data.nodes) {
      if (node.kind !== "point" || !node.draggable) continue;
      const ov = activeCase?.vertices?.[node.id];
      const wx = ov ? ov.x : node.x ?? 0;
      const wy = ov ? ov.y : node.y ?? 0;
      const sp = tr.toScreen({ x: wx, y: wy });
      const d = Math.hypot(sp.x - px, sp.y - py);
      if (d < bestDist) {
        bestDist = d;
        bestId = node.id;
      }
    }
    return bestId;
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !onMoveVertex) return;
    const pt = toLocalPx(e);
    const hit = findHitVertex(pt.x, pt.y);
    if (!hit) return;
    e.stopPropagation();
    draggingIdRef.current = hit;
    setHoveredId(hit);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pt = toLocalPx(e);
    if (draggingIdRef.current && onMoveVertex && transformRef.current) {
      e.stopPropagation();
      const world = transformRef.current.toWorld(pt);
      const clampedX = Math.max(data.xMin + 0.4, Math.min(data.xMax - 0.4, world.x));
      const clampedY = Math.max(data.yMin + 0.4, Math.min(data.yMax - 0.4, world.y));
      onMoveVertex(
        draggingIdRef.current,
        Math.round(clampedX * 20) / 20,
        Math.round(clampedY * 20) / 20
      );
      return;
    }
    if (interactive && onMoveVertex) {
      setHoveredId(findHitVertex(pt.x, pt.y));
    }
  };

  const handlePointerUp = () => {
    draggingIdRef.current = null;
  };

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "absolute",
        left: `${board.x}px`,
        top: `${board.y}px`,
        width: `${board.w}px`,
        height: `${board.h}px`,
        touchAction: onMoveVertex ? "none" : "auto",
        cursor: hoveredId ? "grab" : "default",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    />
  );
}
