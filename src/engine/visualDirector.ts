import type {
  BackgroundPattern,
  BrandVisualStyle,
  CaptionHighlightStyle,
  CardStylePreset,
  ChannelBrand,
  CustomThemePalette,
  FontStylePreset,
  OverlaySettings,
  ProgressBarStyle,
  SlideTheme,
  SlideTransitionType,
} from "../types";
import { CUSTOM_THEME_PRESETS, generateRandomHarmonyPalette } from "./themePalette";

export const BACKGROUND_PATTERN_OPTIONS: {
  id: BackgroundPattern;
  label: string;
  desc: string;
}[] = [
  { id: "auto", label: "تلقائي ذكي", desc: "يتكيّف حسب نوع الثيم" },
  { id: "grid", label: "شبكة هندسية", desc: "مربعات دقيقة للشرح" },
  { id: "dots", label: "نقاط شبكية", desc: "أسلوب الريلز الحديث" },
  { id: "notebook", label: "دفتر مسطّر", desc: "أسطر دراسة + هامش" },
  { id: "isometric", label: "مثلثات أيزومتري", desc: "طابع هندسي معماري" },
  { id: "math_watermark", label: "رموز رياضية خافتة", desc: "π ∑ √ ∞ ∫ خلفية" },
  { id: "concentric", label: "حلقات مركزية", desc: "دوائر تركيز بصرية" },
  { id: "diagonal", label: "خطوط مائلة", desc: "إيقاع حركي سريع" },
  { id: "aurora_mesh", label: "توهج ضوئي مزدوج", desc: "إضاءة سينمائية ناعمة" },
  { id: "clean", label: "سادة ناعم", desc: "تركيز 100% على المعادلة" },
];

export const FONT_PRESET_OPTIONS: {
  id: FontStylePreset;
  label: string;
  previewName: string;
  displayCss: string;
  sansCss: string;
  canvasDisplay: string;
  canvasSans: string;
}[] = [
  {
    id: "cairo",
    label: "Cairo — استوديو حاد",
    previewName: "القاهرة",
    displayCss: '"Cairo", "IBM Plex Sans Arabic", sans-serif',
    sansCss: '"IBM Plex Sans Arabic", "Cairo", sans-serif',
    canvasDisplay: '"Cairo", "IBM Plex Sans Arabic", sans-serif',
    canvasSans: '"IBM Plex Sans Arabic", "Cairo", sans-serif',
  },
  {
    id: "tajawal",
    label: "Tajawal — عصري ناعم",
    previewName: "تجول",
    displayCss: '"Tajawal", "Cairo", sans-serif',
    sansCss: '"Tajawal", "IBM Plex Sans Arabic", sans-serif',
    canvasDisplay: '"Tajawal", "Cairo", sans-serif',
    canvasSans: '"Tajawal", "IBM Plex Sans Arabic", sans-serif',
  },
  {
    id: "almarai",
    label: "Almarai — عريض وقوي",
    previewName: "المرعي",
    displayCss: '"Almarai", "Cairo", sans-serif',
    sansCss: '"Almarai", "IBM Plex Sans Arabic", sans-serif',
    canvasDisplay: '"Almarai", "Cairo", sans-serif',
    canvasSans: '"Almarai", "IBM Plex Sans Arabic", sans-serif',
  },
  {
    id: "changa",
    label: "Changa — شبابي جريء",
    previewName: "تشانجا",
    displayCss: '"Changa", "Cairo", sans-serif',
    sansCss: '"IBM Plex Sans Arabic", "Changa", sans-serif',
    canvasDisplay: '"Changa", "Cairo", sans-serif',
    canvasSans: '"IBM Plex Sans Arabic", "Changa", sans-serif',
  },
  {
    id: "readex",
    label: "Readex Pro — هندسي واضح",
    previewName: "ريدكس",
    displayCss: '"Readex Pro", "Cairo", sans-serif',
    sansCss: '"Readex Pro", "IBM Plex Sans Arabic", sans-serif',
    canvasDisplay: '"Readex Pro", "Cairo", sans-serif',
    canvasSans: '"Readex Pro", "IBM Plex Sans Arabic", sans-serif',
  },
  {
    id: "amiri",
    label: "Amiri — كلاسيكي رصين",
    previewName: "أميري",
    displayCss: '"Amiri", "Cairo", serif',
    sansCss: '"IBM Plex Sans Arabic", "Cairo", sans-serif',
    canvasDisplay: '"Amiri", "Cairo", serif',
    canvasSans: '"IBM Plex Sans Arabic", "Cairo", sans-serif',
  },
];

export const CARD_STYLE_OPTIONS: {
  id: CardStylePreset;
  label: string;
}[] = [
  { id: "auto", label: "قياسي" },
  { id: "rounded", label: "بطاقات ناعمة" },
  { id: "sharp_editorial", label: "إطار صحفي حاد" },
  { id: "paper_stack", label: "دفتر ورقي" },
  { id: "neon_glow", label: "إطار نيون مضيء" },
  { id: "glass", label: "زجاجي شفاف" },
];

export const TRANSITION_OPTIONS: {
  id: SlideTransitionType;
  label: string;
}[] = [
  { id: "none", label: "بدون انتقال (قطع مباشر)" },
  { id: "fade", label: "تلاشي ناعم (Fade)" },
  { id: "slide_up", label: "انزلاق للأعلى (Slide Up)" },
  { id: "slide_right", label: "انزلاق جانبي (Slide Side)" },
  { id: "zoom", label: "تكبير سلس (Zoom)" },
  { id: "flip_pop", label: "قفزة ديناميكية (Pop)" },
];

export const CAPTION_STYLE_OPTIONS: {
  id: CaptionHighlightStyle;
  label: string;
}[] = [
  { id: "pill", label: "خلفية بارزة (Pill)" },
  { id: "text", label: "نص ملوّن فقط" },
  { id: "underline", label: "خط سفلي متوهّج" },
  { id: "glow", label: "توهّج ناطق مضيء" },
];

export const PROGRESS_STYLE_OPTIONS: {
  id: ProgressBarStyle;
  label: string;
}[] = [
  { id: "continuous", label: "سفلي متصل" },
  { id: "segments", label: "علوي متقطع (ستوري)" },
  { id: "top_line", label: "علوي رفيع متصل" },
];

export function resolveFontFamilies(fontPreset?: FontStylePreset) {
  return (
    FONT_PRESET_OPTIONS.find((f) => f.id === fontPreset) || FONT_PRESET_OPTIONS[0]
  );
}

export function resolveEffectiveBackgroundPattern(
  theme: SlideTheme,
  visualStyle?: BrandVisualStyle
): Exclude<BackgroundPattern, "auto"> {
  const chosen = visualStyle?.backgroundPattern;
  if (chosen && chosen !== "auto") return chosen;
  if (theme === "paper") return "dots";
  return "grid";
}

export interface VisualDirectionHint {
  paletteId?: string;
  backgroundPattern?: BackgroundPattern;
  fontPreset?: FontStylePreset;
  cardStyle?: CardStylePreset;
  progressBarStyle?: ProgressBarStyle;
  transition?: SlideTransitionType;
  captionHighlightStyle?: CaptionHighlightStyle;
}

export interface GeneratedVisualBundle {
  labelSummary: string;
  suggestedSlideTheme: SlideTheme;
  customTheme: CustomThemePalette;
  visualStyle: BrandVisualStyle;
  overlayPatch: Partial<OverlaySettings>;
  signature: string;
}

function pickRandomExcluding<T>(items: T[], exclude?: T): T {
  const pool = exclude !== undefined && items.length > 1 ? items.filter((i) => i !== exclude) : items;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getVisualSignature(brand: ChannelBrand, slideTheme?: SlideTheme): string {
  const pId = brand.customTheme?.enabled
    ? brand.customTheme.paletteId || `${brand.customTheme.bg}-${brand.customTheme.accent}`
    : slideTheme || "default";
  const bg = brand.visualStyle?.backgroundPattern || "auto";
  const font = brand.visualStyle?.fontPreset || "cairo";
  const card = brand.visualStyle?.cardStyle || "auto";
  const tr = brand.overlaySettings?.transition || "none";
  return `${pId}|${bg}|${font}|${card}|${tr}`;
}

export function generateUniqueVisualLook(
  currentBrand?: ChannelBrand,
  aiHint?: VisualDirectionHint
): GeneratedVisualBundle {
  const prevPaletteId = currentBrand?.customTheme?.paletteId;
  const prevBg = currentBrand?.visualStyle?.backgroundPattern;
  const prevFont = currentBrand?.visualStyle?.fontPreset;
  const prevCard = currentBrand?.visualStyle?.cardStyle;
  const prevTrans = currentBrand?.overlaySettings?.transition;
  const prevProg = currentBrand?.overlaySettings?.progressBarStyle;
  const prevCap = currentBrand?.overlaySettings?.captionHighlightStyle;

  // Choose curated palette or generate fresh harmony 25% of the time (unless AI picked a valid preset)
  const aiPreset = aiHint?.paletteId
    ? CUSTOM_THEME_PRESETS.find((p) => p.id === aiHint.paletteId && p.id !== prevPaletteId)
    : undefined;

  let customTheme: CustomThemePalette;
  let suggestedSlideTheme: SlideTheme = "dark";
  let paletteLabel = "ألوان متناسقة";

  if (aiPreset) {
    customTheme = { ...aiPreset.palette, enabled: true };
    suggestedSlideTheme = aiPreset.suggestedTheme;
    paletteLabel = aiPreset.label;
  } else if (Math.random() < 0.25 && !aiHint?.paletteId) {
    customTheme = generateRandomHarmonyPalette();
    suggestedSlideTheme = Math.random() > 0.5 ? "dark" : "light";
    paletteLabel = "تركيبة لونية مبتكرة";
  } else {
    const picked = pickRandomExcluding(
      CUSTOM_THEME_PRESETS,
      CUSTOM_THEME_PRESETS.find((p) => p.id === prevPaletteId)
    );
    customTheme = { ...picked.palette, enabled: true };
    suggestedSlideTheme = picked.suggestedTheme;
    paletteLabel = picked.label;
  }

  const concreteBgs: Exclude<BackgroundPattern, "auto">[] = [
    "grid",
    "dots",
    "notebook",
    "isometric",
    "math_watermark",
    "concentric",
    "diagonal",
    "aurora_mesh",
  ];
  const validAiBg =
    aiHint?.backgroundPattern && concreteBgs.includes(aiHint.backgroundPattern as Exclude<BackgroundPattern, "auto">)
      ? (aiHint.backgroundPattern as Exclude<BackgroundPattern, "auto">)
      : undefined;
  const backgroundPattern =
    validAiBg && validAiBg !== prevBg
      ? validAiBg
      : pickRandomExcluding(concreteBgs, prevBg as Exclude<BackgroundPattern, "auto"> | undefined);

  const fontIds = FONT_PRESET_OPTIONS.map((f) => f.id);
  const validAiFont =
    aiHint?.fontPreset && fontIds.includes(aiHint.fontPreset) ? aiHint.fontPreset : undefined;
  const fontPreset =
    validAiFont && validAiFont !== prevFont ? validAiFont : pickRandomExcluding(fontIds, prevFont);

  const concreteCards: Exclude<CardStylePreset, "auto">[] = [
    "rounded",
    "sharp_editorial",
    "paper_stack",
    "neon_glow",
    "glass",
  ];
  const validAiCard =
    aiHint?.cardStyle && concreteCards.includes(aiHint.cardStyle as Exclude<CardStylePreset, "auto">)
      ? (aiHint.cardStyle as Exclude<CardStylePreset, "auto">)
      : undefined;
  const cardStyle =
    validAiCard && validAiCard !== prevCard
      ? validAiCard
      : pickRandomExcluding(concreteCards, prevCard as Exclude<CardStylePreset, "auto"> | undefined);

  const activeTransitions: SlideTransitionType[] = [
    "fade",
    "slide_up",
    "slide_right",
    "zoom",
    "flip_pop",
  ];
  const validAiTrans =
    aiHint?.transition && activeTransitions.includes(aiHint.transition) ? aiHint.transition : undefined;
  const transition =
    validAiTrans && validAiTrans !== prevTrans
      ? validAiTrans
      : pickRandomExcluding(activeTransitions, prevTrans);

  const progStyles: ProgressBarStyle[] = ["continuous", "segments", "top_line"];
  const validAiProg =
    aiHint?.progressBarStyle && progStyles.includes(aiHint.progressBarStyle)
      ? aiHint.progressBarStyle
      : undefined;
  const progressBarStyle =
    validAiProg && validAiProg !== prevProg ? validAiProg : pickRandomExcluding(progStyles, prevProg);

  const capStyles: CaptionHighlightStyle[] = ["pill", "text", "underline", "glow"];
  const validAiCap =
    aiHint?.captionHighlightStyle && capStyles.includes(aiHint.captionHighlightStyle)
      ? aiHint.captionHighlightStyle
      : undefined;
  const captionHighlightStyle =
    validAiCap && validAiCap !== prevCap ? validAiCap : pickRandomExcluding(capStyles, prevCap);

  const bgLabel = BACKGROUND_PATTERN_OPTIONS.find((b) => b.id === backgroundPattern)?.label || backgroundPattern;
  const fontLabel = FONT_PRESET_OPTIONS.find((f) => f.id === fontPreset)?.previewName || fontPreset;

  return {
    labelSummary: `${paletteLabel} · ${bgLabel} · خط ${fontLabel}`,
    suggestedSlideTheme,
    customTheme,
    visualStyle: {
      backgroundPattern,
      fontPreset,
      cardStyle,
      patternOpacity: 1,
    },
    overlayPatch: {
      transition,
      progressBarStyle,
      captionHighlightStyle,
    },
    signature: `${customTheme.paletteId}|${backgroundPattern}|${fontPreset}|${cardStyle}|${transition}`,
  };
}
