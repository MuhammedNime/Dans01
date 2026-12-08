import type { CustomThemePalette, SlideTheme } from "../types";

export interface ThemePalette {
  bg: string;
  bgSecondary: string;
  ink: string;
  muted: string;
  subtle: string;
  accent: string;
  accentSoft: string;
  secondaryAccent: string;
  cardBg: string;
  cardBorder: string;
  badgeBg: string;
  badgeText: string;
  gridLine: string;
}

export const THEME_PALETTES: Record<SlideTheme, ThemePalette> = {
  light: {
    bg: "#F2F2F0",
    bgSecondary: "#E6E6E2",
    ink: "#111214",
    muted: "#64676E",
    subtle: "#9CA0A8",
    accent: "#E63928",
    accentSoft: "rgba(230, 57, 40, 0.12)",
    secondaryAccent: "#0284C7",
    cardBg: "#FFFFFF",
    cardBorder: "rgba(17, 18, 20, 0.12)",
    badgeBg: "#E63928",
    badgeText: "#FFFFFF",
    gridLine: "rgba(17, 18, 20, 0.045)",
  },
  dark: {
    bg: "#111214",
    bgSecondary: "#1A1C20",
    ink: "#F8FAFC",
    muted: "#94A3B8",
    subtle: "#475569",
    accent: "#FF453A",
    accentSoft: "rgba(255, 69, 58, 0.16)",
    secondaryAccent: "#38BDF8",
    cardBg: "#1C1E22",
    cardBorder: "rgba(255, 255, 255, 0.14)",
    badgeBg: "#FF453A",
    badgeText: "#FFFFFF",
    gridLine: "rgba(255, 255, 255, 0.04)",
  },
  navy: {
    bg: "#0B192C",
    bgSecondary: "#132944",
    ink: "#FFFFFF",
    muted: "#94B3D1",
    subtle: "#476A8F",
    accent: "#FF5A36",
    accentSoft: "rgba(255, 90, 54, 0.18)",
    secondaryAccent: "#10B981",
    cardBg: "rgba(255, 255, 255, 0.07)",
    cardBorder: "rgba(255, 255, 255, 0.18)",
    badgeBg: "#10B981",
    badgeText: "#052E16",
    gridLine: "rgba(255, 255, 255, 0.045)",
  },
  chalkboard: {
    bg: "#0F291E",
    bgSecondary: "#163829",
    ink: "#F8FAFC",
    muted: "#A7C4B5",
    subtle: "#55826D",
    accent: "#FACC15",
    accentSoft: "rgba(250, 204, 21, 0.16)",
    secondaryAccent: "#38BDF8",
    cardBg: "rgba(255, 255, 255, 0.06)",
    cardBorder: "rgba(248, 250, 252, 0.22)",
    badgeBg: "#FACC15",
    badgeText: "#0F291E",
    gridLine: "rgba(255, 255, 255, 0.04)",
  },
};

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = hex.trim().match(/^#?([0-9a-fA-F]{6})$/);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function luminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0.5;
  return (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
}

function hexWithAlpha(hex: string, alpha: number, fallback: string): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return fallback;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

export function resolveSlidePalette(
  theme: SlideTheme,
  customTheme?: CustomThemePalette
): ThemePalette {
  const base = THEME_PALETTES[theme] || THEME_PALETTES.light;
  if (!customTheme?.enabled) return base;

  const bg = parseHexRgb(customTheme.bg) ? customTheme.bg : base.bg;
  const ink = parseHexRgb(customTheme.ink) ? customTheme.ink : base.ink;
  const accent = parseHexRgb(customTheme.accent) ? customTheme.accent : base.accent;
  const secondaryAccent =
    customTheme.secondaryAccent && parseHexRgb(customTheme.secondaryAccent)
      ? customTheme.secondaryAccent
      : base.secondaryAccent;

  const isBgLight = luminance(bg) > 0.55;
  const isAccentLight = luminance(accent) > 0.62;

  return {
    bg,
    bgSecondary: isBgLight ? hexWithAlpha(ink, 0.06, "#E5E7EB") : hexWithAlpha("#FFFFFF", 0.06, "#1E293B"),
    ink,
    muted: hexWithAlpha(ink, 0.68, base.muted),
    subtle: hexWithAlpha(ink, 0.42, base.subtle),
    accent,
    accentSoft: hexWithAlpha(accent, 0.15, base.accentSoft),
    secondaryAccent,
    cardBg: isBgLight ? "rgba(255, 255, 255, 0.88)" : "rgba(255, 255, 255, 0.07)",
    cardBorder: hexWithAlpha(ink, 0.16, base.cardBorder),
    badgeBg: accent,
    badgeText: isAccentLight ? "#0F172A" : "#FFFFFF",
    gridLine: hexWithAlpha(ink, 0.045, base.gridLine),
  };
}

export const CUSTOM_THEME_PRESETS: {
  id: string;
  label: string;
  palette: CustomThemePalette;
}[] = [
  {
    id: "chalk_classic",
    label: "سبورة خضراء",
    palette: { enabled: true, bg: "#0F291E", ink: "#F8FAFC", accent: "#FACC15", secondaryAccent: "#38BDF8" },
  },
  {
    id: "royal_purple",
    label: "أرجواني عصري",
    palette: { enabled: true, bg: "#1E1033", ink: "#F8FAFC", accent: "#F472B6", secondaryAccent: "#38BDF8" },
  },
  {
    id: "warm_paper",
    label: "ورقي دافئ",
    palette: { enabled: true, bg: "#FAF3E0", ink: "#1F2937", accent: "#D97706", secondaryAccent: "#059669" },
  },
  {
    id: "midnight_teal",
    label: "تركواز ليلي",
    palette: { enabled: true, bg: "#071E26", ink: "#F0FDFA", accent: "#2DD4BF", secondaryAccent: "#FB923C" },
  },
];
