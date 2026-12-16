import type { ChannelBrand, LogoSettings } from "../types";

export const STAGE_W = 1080;
export const STAGE_H = 1920;

export const FALLBACK_LOGO_SETTINGS: LogoSettings = {
  showImage: true,
  showName: true,
  subtitle: "",
  position: "top_left",
  customX: 18,
  customY: 9,
  scale: 1,
  opacity: 1,
  shape: "circle",
  layoutDirection: "horizontal",
  swapOrder: false,
  textColorMode: "auto",
  backdrop: "none",
  badgeColor: "",
  motion: "static",
  motionSpeed: 1,
};

export function resolveLogoSettings(brand: ChannelBrand): LogoSettings {
  return {
    ...FALLBACK_LOGO_SETTINGS,
    ...(brand.logoSettings || {}),
  };
}

export interface ComputedLogoPlacement {
  anchorX: number;
  anchorY: number;
  scale: number;
  opacity: number;
  rotationRad: number;
  align: "left" | "center" | "right";
  settings: LogoSettings;
}

/**
 * Computes exact center/anchor coordinates and animation transforms for the brand logo
 * in 1080x1920 stage coordinates, shared identically by DOM preview and Canvas export.
 */
export function computeLogoPlacement(
  brand: ChannelBrand,
  elapsedSec: number,
  stageW = STAGE_W,
  stageH = STAGE_H
): ComputedLogoPlacement {
  const s = resolveLogoSettings(brand);
  const speed = Math.max(0.4, Math.min(2.2, s.motionSpeed || 1));
  const t = Math.max(0, elapsedSec) * speed;

  const isShort = stageH <= 1200;
  const isFeed45 = stageH > 1200 && stageH <= 1500;
  const sideMargin = stageW >= 1600 ? 96 : 82;
  const topY = isShort ? 88 : isFeed45 ? 112 : 175;
  const bottomY = isShort ? stageH - 110 : isFeed45 ? stageH - 135 : 1690;

  // Base anchor by preset or custom percentage
  let anchorX = sideMargin;
  let anchorY = topY;
  let align: "left" | "center" | "right" = "left";

  switch (s.position) {
    case "top_left":
      anchorX = sideMargin;
      anchorY = topY;
      align = "left";
      break;
    case "top_center":
      anchorX = stageW / 2;
      anchorY = topY;
      align = "center";
      break;
    case "top_right":
      anchorX = stageW - sideMargin;
      anchorY = topY;
      align = "right";
      break;
    case "center_watermark":
      anchorX = stageW / 2;
      anchorY = stageH * 0.48;
      align = "center";
      break;
    case "bottom_left":
      anchorX = sideMargin;
      anchorY = bottomY;
      align = "left";
      break;
    case "bottom_center":
      anchorX = stageW / 2;
      anchorY = bottomY;
      align = "center";
      break;
    case "bottom_right":
      anchorX = stageW - sideMargin;
      anchorY = bottomY;
      align = "right";
      break;
    case "custom":
      anchorX = (Math.max(4, Math.min(96, s.customX)) / 100) * stageW;
      anchorY = (Math.max(4, Math.min(96, s.customY)) / 100) * stageH;
      align = "center";
      break;
  }

  let dx = 0;
  let dy = 0;
  let scaleMul = 1;
  let rotationRad = 0;

  switch (s.motion) {
    case "float": {
      dy = Math.sin(t * 2.1) * 14;
      dx = Math.cos(t * 1.1) * 6;
      break;
    }
    case "pulse": {
      scaleMul = 1 + Math.sin(t * 3.0) * 0.065;
      break;
    }
    case "orbit_drift": {
      dx = Math.sin(t * 0.85) * 110;
      dy = Math.sin(t * 1.7) * 58;
      rotationRad = Math.sin(t * 0.85) * 0.03;
      break;
    }
    case "bounce_corner": {
      // Smooth triangle wave inside safe inner box so logo glides around the video
      const minX = 210;
      const maxX = Math.max(minX + 100, stageW - 210);
      const minY = isShort ? 120 : 230;
      const maxY = isShort ? stageH - 120 : 1640;
      const px = (t * 0.14 + 0.15) % 2;
      const py = (t * 0.09 + 0.25) % 2;
      const fx = px <= 1 ? px : 2 - px;
      const fy = py <= 1 ? py : 2 - py;
      anchorX = minX + fx * (maxX - minX);
      anchorY = minY + fy * (maxY - minY);
      align = "center";
      break;
    }
    case "marquee_slide": {
      const span = stageW + 260;
      const cycle = (t * 135) % span;
      anchorX = -130 + cycle;
      align = "center";
      break;
    }
    case "static":
    default:
      break;
  }

  return {
    anchorX: anchorX + dx,
    anchorY: anchorY + dy,
    scale: Math.max(0.45, Math.min(2.4, (s.scale || 1) * scaleMul)),
    opacity: Math.max(0.08, Math.min(1, s.opacity ?? 1)),
    rotationRad,
    align,
    settings: s,
  };
}
