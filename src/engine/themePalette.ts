import type { BrandVisualStyle, CustomThemePalette, SlideTheme } from "../types";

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
  paper: {
    bg: "#F3EFE4",
    bgSecondary: "#E9E3D3",
    ink: "#1E1C1A",
    muted: "#5E5951",
    subtle: "#9C9488",
    accent: "#C63D27",
    accentSoft: "rgba(198, 61, 39, 0.12)",
    secondaryAccent: "#D97706",
    cardBg: "#FCFBF7",
    cardBorder: "rgba(30, 28, 26, 0.16)",
    badgeBg: "#C63D27",
    badgeText: "#FFFFFF",
    gridLine: "rgba(30, 28, 26, 0.14)",
  },
};

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = hex.trim().match(/^#?([0-9a-fA-F]{6})$/);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function isHexLight(hex: string): boolean {
  return luminance(hex) > 0.55;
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

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = lNorm - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

export function generateRandomHarmonyPalette(preferDark?: boolean): CustomThemePalette {
  const darkMode = preferDark ?? Math.random() > 0.44;
  const baseHue = Math.floor(Math.random() * 360);
  const accentHue = (baseHue + 135 + Math.floor(Math.random() * 90)) % 360;
  const secHue = (accentHue + 70 + Math.floor(Math.random() * 110)) % 360;

  if (darkMode) {
    const bg = hslToHex(baseHue, 26 + Math.floor(Math.random() * 24), 8 + Math.floor(Math.random() * 7));
    const ink = "#F8FAFC";
    const accent = hslToHex(accentHue, 82 + Math.floor(Math.random() * 14), 56 + Math.floor(Math.random() * 10));
    const secondaryAccent = hslToHex(secHue, 78, 60);
    return {
      enabled: true,
      paletteId: `custom_${Date.now()}`,
      bg,
      ink,
      accent,
      secondaryAccent,
    };
  }

  const bg = hslToHex(baseHue, 24 + Math.floor(Math.random() * 26), 93 + Math.floor(Math.random() * 4));
  const ink = hslToHex(baseHue, 25, 11);
  const accent = hslToHex(accentHue, 80 + Math.floor(Math.random() * 14), 42 + Math.floor(Math.random() * 8));
  const secondaryAccent = hslToHex(secHue, 78, 38);
  return {
    enabled: true,
    paletteId: `custom_${Date.now()}`,
    bg,
    ink,
    accent,
    secondaryAccent,
  };
}

export function resolveSlidePalette(
  theme: SlideTheme,
  customTheme?: CustomThemePalette,
  visualStyle?: BrandVisualStyle
): ThemePalette {
  const base = THEME_PALETTES[theme] || THEME_PALETTES.light;
  let resolved: ThemePalette;

  if (!customTheme?.enabled) {
    resolved = base;
  } else {
    const bg = parseHexRgb(customTheme.bg) ? customTheme.bg : base.bg;
    const ink = parseHexRgb(customTheme.ink) ? customTheme.ink : base.ink;
    const accent = parseHexRgb(customTheme.accent) ? customTheme.accent : base.accent;
    const secondaryAccent =
      customTheme.secondaryAccent && parseHexRgb(customTheme.secondaryAccent)
        ? customTheme.secondaryAccent
        : base.secondaryAccent;

    const isBgLight = luminance(bg) > 0.55;
    const isAccentLight = luminance(accent) > 0.62;

    resolved = {
      bg,
      bgSecondary: isBgLight
        ? hexWithAlpha(ink, 0.06, "#E5E7EB")
        : hexWithAlpha("#FFFFFF", 0.06, "#1E293B"),
      ink,
      muted: hexWithAlpha(ink, 0.68, base.muted),
      subtle: hexWithAlpha(ink, 0.42, base.subtle),
      accent,
      accentSoft: hexWithAlpha(accent, 0.15, base.accentSoft),
      secondaryAccent,
      cardBg: isBgLight ? "rgba(255, 255, 255, 0.9)" : "rgba(255, 255, 255, 0.075)",
      cardBorder: hexWithAlpha(ink, 0.16, base.cardBorder),
      badgeBg: accent,
      badgeText: isAccentLight ? "#0F172A" : "#FFFFFF",
      gridLine: hexWithAlpha(ink, isBgLight ? 0.065 : 0.055, base.gridLine),
    };
  }

  const cardStyle = visualStyle?.cardStyle || "auto";
  const isBgLight = luminance(resolved.bg) > 0.55;
  const opacityMult = Math.max(0.4, Math.min(1.6, visualStyle?.patternOpacity ?? 1));

  if (cardStyle === "glass") {
    resolved = {
      ...resolved,
      cardBg: isBgLight ? "rgba(255, 255, 255, 0.68)" : "rgba(255, 255, 255, 0.095)",
      cardBorder: isBgLight ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.24)",
    };
  } else if (cardStyle === "neon_glow") {
    resolved = {
      ...resolved,
      cardBg: isBgLight ? "rgba(255, 255, 255, 0.92)" : "rgba(10, 14, 24, 0.78)",
      cardBorder: hexWithAlpha(resolved.accent, 0.52, resolved.cardBorder),
      accentSoft: hexWithAlpha(resolved.accent, 0.2, resolved.accentSoft),
    };
  } else if (cardStyle === "sharp_editorial") {
    resolved = {
      ...resolved,
      cardBorder: hexWithAlpha(resolved.ink, 0.3, resolved.cardBorder),
    };
  } else if (cardStyle === "paper_stack") {
    resolved = {
      ...resolved,
      cardBg: isBgLight ? "#FCFBF7" : "rgba(30, 34, 42, 0.92)",
      cardBorder: hexWithAlpha(resolved.ink, 0.22, resolved.cardBorder),
    };
  }

  if (opacityMult !== 1) {
    const baseGridAlpha = isBgLight ? 0.065 : 0.055;
    const tunedAlpha = Math.max(0.02, Math.min(0.24, baseGridAlpha * opacityMult));
    resolved = {
      ...resolved,
      gridLine: hexWithAlpha(resolved.ink, tunedAlpha, resolved.gridLine),
    };
  }

  return resolved;
}

export const CUSTOM_THEME_PRESETS: {
  id: string;
  label: string;
  palette: CustomThemePalette;
  suggestedTheme: SlideTheme;
}[] = [
  {
    id: "chalk_classic",
    label: "سبورة خضراء",
    suggestedTheme: "chalkboard",
    palette: { enabled: true, paletteId: "chalk_classic", bg: "#0F291E", ink: "#F8FAFC", accent: "#FACC15", secondaryAccent: "#38BDF8" },
  },
  {
    id: "royal_purple",
    label: "أرجواني عصري",
    suggestedTheme: "dark",
    palette: { enabled: true, paletteId: "royal_purple", bg: "#1E1033", ink: "#F8FAFC", accent: "#F472B6", secondaryAccent: "#38BDF8" },
  },
  {
    id: "warm_paper",
    label: "ورقي دافئ",
    suggestedTheme: "paper",
    palette: { enabled: true, paletteId: "warm_paper", bg: "#FAF3E0", ink: "#1F2937", accent: "#D97706", secondaryAccent: "#059669" },
  },
  {
    id: "midnight_teal",
    label: "تركواز ليلي",
    suggestedTheme: "navy",
    palette: { enabled: true, paletteId: "midnight_teal", bg: "#071E26", ink: "#F0FDFA", accent: "#2DD4BF", secondaryAccent: "#FB923C" },
  },
  {
    id: "crimson_editorial",
    label: "تحريري قرمزي",
    suggestedTheme: "light",
    palette: { enabled: true, paletteId: "crimson_editorial", bg: "#F6F5F1", ink: "#121316", accent: "#DC2626", secondaryAccent: "#2563EB" },
  },
  {
    id: "obsidian_gold",
    label: "أسود ملكي ذهبي",
    suggestedTheme: "dark",
    palette: { enabled: true, paletteId: "obsidian_gold", bg: "#0C0D10", ink: "#FAFAFA", accent: "#F59E0B", secondaryAccent: "#38BDF8" },
  },
  {
    id: "ocean_cyan",
    label: "أزرق محيطي",
    suggestedTheme: "navy",
    palette: { enabled: true, paletteId: "ocean_cyan", bg: "#081C34", ink: "#F0F9FF", accent: "#06B6D4", secondaryAccent: "#A855F7" },
  },
  {
    id: "graphite_lime",
    label: "جرافيت وليموني",
    suggestedTheme: "dark",
    palette: { enabled: true, paletteId: "graphite_lime", bg: "#14181D", ink: "#F8FAFC", accent: "#84CC16", secondaryAccent: "#22D3EE" },
  },
  {
    id: "desert_sand",
    label: "رملي صحراوي",
    suggestedTheme: "paper",
    palette: { enabled: true, paletteId: "desert_sand", bg: "#F4ECE1", ink: "#292018", accent: "#B45309", secondaryAccent: "#0F766E" },
  },
  {
    id: "nordic_ice",
    label: "جليدي سماوي",
    suggestedTheme: "light",
    palette: { enabled: true, paletteId: "nordic_ice", bg: "#EEF6FB", ink: "#0F172A", accent: "#0284C7", secondaryAccent: "#E11D48" },
  },
  {
    id: "cyber_violet",
    label: "نيون بنفسجي",
    suggestedTheme: "dark",
    palette: { enabled: true, paletteId: "cyber_violet", bg: "#120B29", ink: "#F5F3FF", accent: "#A78BFA", secondaryAccent: "#34D399" },
  },
  {
    id: "espresso_cream",
    label: "إسبريسو وكريمي",
    suggestedTheme: "dark",
    palette: { enabled: true, paletteId: "espresso_cream", bg: "#221814", ink: "#FAF5F0", accent: "#F59E0B", secondaryAccent: "#FB7185" },
  },
  {
    id: "forest_emerald",
    label: "زمردي عميق",
    suggestedTheme: "chalkboard",
    palette: { enabled: true, paletteId: "forest_emerald", bg: "#09221A", ink: "#ECFDF5", accent: "#10B981", secondaryAccent: "#FBBF24" },
  },
  {
    id: "cherry_slate",
    label: "وردي وأردوازي",
    suggestedTheme: "dark",
    palette: { enabled: true, paletteId: "cherry_slate", bg: "#171721", ink: "#F8FAFC", accent: "#FB7185", secondaryAccent: "#60A5FA" },
  },
  {
    id: "lavender_mist",
    label: "لافندر ناعم",
    suggestedTheme: "light",
    palette: { enabled: true, paletteId: "lavender_mist", bg: "#F3F0FA", ink: "#1E1B4B", accent: "#7C3AED", secondaryAccent: "#0D9488" },
  },
  {
    id: "blueprint_cobalt",
    label: "مخطط هندسي أزرق",
    suggestedTheme: "navy",
    palette: { enabled: true, paletteId: "blueprint_cobalt", bg: "#0D2B52", ink: "#FFFFFF", accent: "#FDE047", secondaryAccent: "#38BDF8" },
  },
];
