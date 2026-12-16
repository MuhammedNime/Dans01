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
  StageMotionPreset,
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
  { id: "iris_wipe", label: "مسح دائري (Iris Reveal)" },
  { id: "whip_pan", label: "سحب سريع بتمويه (Whip Pan)" },
  { id: "match_cut", label: "ربط المعادلات (Match-Cut)" },
];

export const CAPTION_STYLE_OPTIONS: {
  id: CaptionHighlightStyle;
  label: string;
}[] = [
  { id: "pill", label: "خلفية بارزة (Pill)" },
  { id: "tiktok_pop", label: "كابتشن تيك توك/ريلز (Pop ديناميكي)" },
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

export const STAGE_MOTION_OPTIONS: {
  id: StageMotionPreset;
  label: string;
  desc: string;
}[] = [
  { id: "smooth_glide", label: "انسياب ناعم", desc: "دخول سلس ومتزن لكل العناصر" },
  { id: "kinetic_pop", label: "قفزة حركية (Reels)", desc: "إيقاع سريع ونبض مرن لشد الانتباه" },
  { id: "manim_glow", label: "مانيم الهندسي (3B1B)", desc: "توهّج هندسي ومسح ضوئي متقن" },
  { id: "neon_pulse", label: "نبض نيون ليلي", desc: "أطر مضيئة تنبض مع الصوت" },
  { id: "chalk_sketch", label: "رسم طباشيري", desc: "تسطير وتأشير سبوري حي" },
  { id: "handwriting_flow", label: "انسياب قلم ودفتر", desc: "تدرّج كتابة سلس على الورق" },
  { id: "pen_strike", label: "قلم حيّ وشطب تلقائي", desc: "قلم يكتب الخطوات مع شطب مائل متحرك" },
  { id: "camera_focus", label: "كاميرا تركيز ذكية", desc: "زوم وتتبع تلقائي للحدود والزوايا النشطة" },
  { id: "cinematic_burst", label: "انفجار الإجابة والمقارنة", desc: "شرارات احتفال وعداد VS وموجات كشف" },
  { id: "branch_cascade", label: "خرائط تفكيك متوهّجة", desc: "شرارات ضوئية تسري عبر فروع المعادلات" },
  { id: "kinetic_slam", label: "ختم وصدمة حركية", desc: "إسقاط درامي ببطاقة واهتزاز خفيف ولمعان كشف" },
  { id: "calculus_riemann", label: "تفاضل ومستطيلات ريمان", desc: "تقسيم تدريجي لمستطيلات المساحة تحت المنحنى" },
  { id: "audio_reactive", label: "نبض صوتي تفاعلي", desc: "مطياف صوتي متزامن مع الشرح ووهج حيوي" },
];

export type PresentationStyleCategory =
  | "all"
  | "kinetic"
  | "dark_neon"
  | "board_paper"
  | "editorial_glass";

export const PRESENTATION_STYLE_CATEGORY_TABS: {
  id: PresentationStyleCategory;
  label: string;
}[] = [
  { id: "all", label: "كل الأساليب (21)" },
  { id: "kinetic", label: "سريع وحماسي (Shorts)" },
  { id: "dark_neon", label: "مانيم ونيون ليلي" },
  { id: "board_paper", label: "سبورة ودفتر قلم" },
  { id: "editorial_glass", label: "زجاجي وتحريري" },
];

export interface PresentationStylePack {
  id: string;
  name: string;
  category: Exclude<PresentationStyleCategory, "all">;
  tagline: string;
  suggestedSlideTheme: SlideTheme;
  palette: CustomThemePalette;
  visualStyle: BrandVisualStyle;
  overlayPatch: Partial<OverlaySettings>;
}

function pickPaletteById(id: string): CustomThemePalette {
  const found = CUSTOM_THEME_PRESETS.find((p) => p.id === id);
  return found
    ? { ...found.palette, enabled: true }
    : { ...CUSTOM_THEME_PRESETS[0].palette, enabled: true };
}

export const PRESENTATION_STYLE_PACKS: PresentationStylePack[] = [
  {
    id: "ai_toolkit_shorts",
    name: "أسلوب ai.toolkit السريع",
    category: "kinetic",
    tagline: "تباين قرمزي حاد · نقاط شبكية · قفزة ريلز سريعة",
    suggestedSlideTheme: "light",
    palette: pickPaletteById("crimson_editorial"),
    visualStyle: {
      presentationPackId: "ai_toolkit_shorts",
      backgroundPattern: "dots",
      fontPreset: "cairo",
      cardStyle: "sharp_editorial",
      motionStyle: "kinetic_pop",
      patternOpacity: 1.05,
    },
    overlayPatch: {
      transition: "flip_pop",
      progressBarStyle: "segments",
      captionHighlightStyle: "pill",
    },
  },
  {
    id: "manim_3b1b",
    name: "مانيم الهندسي (3Blue1Brown)",
    category: "dark_neon",
    tagline: "مخطط أزرق عميق · توهّج هندسي · انتقال سينمائي",
    suggestedSlideTheme: "navy",
    palette: pickPaletteById("blueprint_cobalt"),
    visualStyle: {
      presentationPackId: "manim_3b1b",
      backgroundPattern: "grid",
      fontPreset: "readex",
      cardStyle: "glass",
      motionStyle: "manim_glow",
      patternOpacity: 1.1,
    },
    overlayPatch: {
      transition: "fade",
      progressBarStyle: "top_line",
      captionHighlightStyle: "glow",
    },
  },
  {
    id: "dark_neon_reels",
    name: "النيون السينمائي الداكن",
    category: "dark_neon",
    tagline: "إضاءة نيون متوهّجة · خلفية ضوئية مزدوجة · تكبير سلس",
    suggestedSlideTheme: "dark",
    palette: pickPaletteById("cyber_violet"),
    visualStyle: {
      presentationPackId: "dark_neon_reels",
      backgroundPattern: "aurora_mesh",
      fontPreset: "changa",
      cardStyle: "neon_glow",
      motionStyle: "neon_pulse",
      patternOpacity: 1.15,
    },
    overlayPatch: {
      transition: "zoom",
      progressBarStyle: "continuous",
      captionHighlightStyle: "glow",
    },
  },
  {
    id: "chalkboard_master",
    name: "السبورة التفاعلية (Chalkboard)",
    category: "board_paper",
    tagline: "سبورة خضراء · رموز رياضية عائمة · خط طباشيري حي",
    suggestedSlideTheme: "chalkboard",
    palette: pickPaletteById("chalk_classic"),
    visualStyle: {
      presentationPackId: "chalkboard_master",
      backgroundPattern: "math_watermark",
      fontPreset: "amiri",
      cardStyle: "paper_stack",
      motionStyle: "chalk_sketch",
      patternOpacity: 1.0,
    },
    overlayPatch: {
      transition: "slide_up",
      progressBarStyle: "continuous",
      captionHighlightStyle: "underline",
    },
  },
  {
    id: "notebook_handwrite",
    name: "الدفتر الورقي والقلم",
    category: "board_paper",
    tagline: "دفتر مسطّر بهامش · ورق دافئ · انسياب كتابة بالقلم",
    suggestedSlideTheme: "paper",
    palette: pickPaletteById("warm_paper"),
    visualStyle: {
      presentationPackId: "notebook_handwrite",
      backgroundPattern: "notebook",
      fontPreset: "tajawal",
      cardStyle: "paper_stack",
      motionStyle: "handwriting_flow",
      patternOpacity: 1.1,
    },
    overlayPatch: {
      transition: "slide_right",
      progressBarStyle: "top_line",
      captionHighlightStyle: "underline",
    },
  },
  {
    id: "isometric_3d_arch",
    name: "الهندسة الأيزومترية 3D",
    category: "dark_neon",
    tagline: "شبكة مثلثات معمارية · تركواز ليلي · توهّج ثلاثي الأبعاد",
    suggestedSlideTheme: "navy",
    palette: pickPaletteById("midnight_teal"),
    visualStyle: {
      presentationPackId: "isometric_3d_arch",
      backgroundPattern: "isometric",
      fontPreset: "readex",
      cardStyle: "sharp_editorial",
      motionStyle: "manim_glow",
      patternOpacity: 1.05,
    },
    overlayPatch: {
      transition: "zoom",
      progressBarStyle: "segments",
      captionHighlightStyle: "pill",
    },
  },
  {
    id: "obsidian_gold_quiz",
    name: "الملكي الذهبي (للتحديات)",
    category: "kinetic",
    tagline: "أسود ملكي · حلقات رادار متحركة · إطارات ذهبية متوهّجة",
    suggestedSlideTheme: "dark",
    palette: pickPaletteById("obsidian_gold"),
    visualStyle: {
      presentationPackId: "obsidian_gold_quiz",
      backgroundPattern: "concentric",
      fontPreset: "almarai",
      cardStyle: "neon_glow",
      motionStyle: "kinetic_pop",
      patternOpacity: 1.15,
    },
    overlayPatch: {
      transition: "flip_pop",
      progressBarStyle: "segments",
      captionHighlightStyle: "glow",
    },
  },
  {
    id: "nordic_frosted_glass",
    name: "الزجاج الجليدي (Apple Style)",
    category: "editorial_glass",
    tagline: "صفاء سماوي · بطاقات زجاجية شفافة · انسياب فائق النعومة",
    suggestedSlideTheme: "light",
    palette: pickPaletteById("nordic_ice"),
    visualStyle: {
      presentationPackId: "nordic_frosted_glass",
      backgroundPattern: "aurora_mesh",
      fontPreset: "tajawal",
      cardStyle: "glass",
      motionStyle: "smooth_glide",
      patternOpacity: 0.95,
    },
    overlayPatch: {
      transition: "fade",
      progressBarStyle: "top_line",
      captionHighlightStyle: "pill",
    },
  },
  {
    id: "graphite_lime_turbo",
    name: "الجرافيت والليموني السريع",
    category: "kinetic",
    tagline: "خطوط مائلة ديناميكية · تباين ليموني رياضي · قفزات حماسية",
    suggestedSlideTheme: "dark",
    palette: pickPaletteById("graphite_lime"),
    visualStyle: {
      presentationPackId: "graphite_lime_turbo",
      backgroundPattern: "diagonal",
      fontPreset: "changa",
      cardStyle: "sharp_editorial",
      motionStyle: "kinetic_pop",
      patternOpacity: 1.1,
    },
    overlayPatch: {
      transition: "flip_pop",
      progressBarStyle: "segments",
      captionHighlightStyle: "pill",
    },
  },
  {
    id: "ocean_calculus_deep",
    name: "المحيط العميق (تفاضل وبراهين)",
    category: "editorial_glass",
    tagline: "أزرق محيطي · حلقات تركيز · انسياب هادئ ومريح للعين",
    suggestedSlideTheme: "navy",
    palette: pickPaletteById("ocean_cyan"),
    visualStyle: {
      presentationPackId: "ocean_calculus_deep",
      backgroundPattern: "concentric",
      fontPreset: "cairo",
      cardStyle: "glass",
      motionStyle: "smooth_glide",
      patternOpacity: 1.0,
    },
    overlayPatch: {
      transition: "slide_up",
      progressBarStyle: "continuous",
      captionHighlightStyle: "glow",
    },
  },
  {
    id: "royal_social_pop",
    name: "الأرجواني الإبداعي (Social)",
    category: "kinetic",
    tagline: "أرجواني جريء · لمسات وردية وسماوية · حركة نشطة",
    suggestedSlideTheme: "dark",
    palette: pickPaletteById("royal_purple"),
    visualStyle: {
      presentationPackId: "royal_social_pop",
      backgroundPattern: "dots",
      fontPreset: "readex",
      cardStyle: "rounded",
      motionStyle: "kinetic_pop",
      patternOpacity: 1.1,
    },
    overlayPatch: {
      transition: "zoom",
      progressBarStyle: "segments",
      captionHighlightStyle: "pill",
    },
  },
  {
    id: "desert_olympiad_serif",
    name: "الرقعة الأكاديمية (أولمبياد)",
    category: "board_paper",
    tagline: "دفتر رملي دافئ · خط أميري رصين · انسياب كتابة هادئ",
    suggestedSlideTheme: "paper",
    palette: pickPaletteById("desert_sand"),
    visualStyle: {
      presentationPackId: "desert_olympiad_serif",
      backgroundPattern: "math_watermark",
      fontPreset: "amiri",
      cardStyle: "paper_stack",
      motionStyle: "handwriting_flow",
      patternOpacity: 1.0,
    },
    overlayPatch: {
      transition: "fade",
      progressBarStyle: "top_line",
      captionHighlightStyle: "underline",
    },
  },
  {
    id: "emerald_stem_matrix",
    name: "الزمرد الرقمي (STEM)",
    category: "dark_neon",
    tagline: "أخضر زمردي عميق · شبكة إحداثيات · نبض نيون دافئ",
    suggestedSlideTheme: "chalkboard",
    palette: pickPaletteById("forest_emerald"),
    visualStyle: {
      presentationPackId: "emerald_stem_matrix",
      backgroundPattern: "grid",
      fontPreset: "almarai",
      cardStyle: "neon_glow",
      motionStyle: "neon_pulse",
      patternOpacity: 1.15,
    },
    overlayPatch: {
      transition: "slide_right",
      progressBarStyle: "continuous",
      captionHighlightStyle: "glow",
    },
  },
  {
    id: "minimal_lavender_focus",
    name: "تركيز نقي بدون تشتيت",
    category: "editorial_glass",
    tagline: "خلفية صافية · لافندر هادئ · تركيز كامل على المعادلات",
    suggestedSlideTheme: "light",
    palette: pickPaletteById("lavender_mist"),
    visualStyle: {
      presentationPackId: "minimal_lavender_focus",
      backgroundPattern: "clean",
      fontPreset: "cairo",
      cardStyle: "rounded",
      motionStyle: "smooth_glide",
      patternOpacity: 0.85,
    },
    overlayPatch: {
      transition: "fade",
      progressBarStyle: "top_line",
      captionHighlightStyle: "text",
    },
  },
  {
    id: "smart_camera_focus",
    name: "كاميرا التركيز الذكية (Zoom)",
    category: "kinetic",
    tagline: "تتبّع سينمائي وزوم تلقائي على الحد المتحرك والإجابة",
    suggestedSlideTheme: "navy",
    palette: pickPaletteById("blueprint_cobalt"),
    visualStyle: {
      presentationPackId: "smart_camera_focus",
      backgroundPattern: "grid",
      fontPreset: "cairo",
      cardStyle: "sharp_editorial",
      motionStyle: "camera_focus",
      cameraMotion: "on",
      patternOpacity: 1.0,
    },
    overlayPatch: {
      transition: "zoom",
      progressBarStyle: "segments",
      captionHighlightStyle: "pill",
    },
  },
  {
    id: "live_pen_cancellation",
    name: "القلم الحي والشطب المائل",
    category: "board_paper",
    tagline: "كتابة متدرّجة بالقلم على الدفتر مع شطب تلقائي للحدود",
    suggestedSlideTheme: "paper",
    palette: pickPaletteById("warm_paper"),
    visualStyle: {
      presentationPackId: "live_pen_cancellation",
      backgroundPattern: "notebook",
      fontPreset: "tajawal",
      cardStyle: "paper_stack",
      motionStyle: "pen_strike",
      cameraMotion: "auto",
      patternOpacity: 1.05,
    },
    overlayPatch: {
      transition: "slide_up",
      progressBarStyle: "top_line",
      captionHighlightStyle: "underline",
    },
  },
  {
    id: "cinematic_vs_burst",
    name: "انفجار الإجابة وشاشة VS",
    category: "editorial_glass",
    tagline: "مقارنات حماسية وشرارات كشف احتفالية عند النتيجة",
    suggestedSlideTheme: "light",
    palette: pickPaletteById("crimson_editorial"),
    visualStyle: {
      presentationPackId: "cinematic_vs_burst",
      backgroundPattern: "concentric",
      fontPreset: "changa",
      cardStyle: "glass",
      motionStyle: "cinematic_burst",
      cameraMotion: "on",
      patternOpacity: 1.0,
    },
    overlayPatch: {
      transition: "flip_pop",
      progressBarStyle: "segments",
      captionHighlightStyle: "pill",
    },
  },
  {
    id: "mindmap_branch_glow",
    name: "خرائط التفكيك المتوهّجة",
    category: "dark_neon",
    tagline: "نبضات ضوئية تسري عبر تفرّعات المعادلة وخرائط الشرح",
    suggestedSlideTheme: "dark",
    palette: pickPaletteById("cyber_violet"),
    visualStyle: {
      presentationPackId: "mindmap_branch_glow",
      backgroundPattern: "isometric",
      fontPreset: "readex",
      cardStyle: "neon_glow",
      motionStyle: "branch_cascade",
      cameraMotion: "auto",
      patternOpacity: 1.1,
    },
    overlayPatch: {
      transition: "fade",
      progressBarStyle: "continuous",
      captionHighlightStyle: "glow",
    },
  },
  {
    id: "stamp_slam_shorts",
    name: "الختم السريع والماتش-كت",
    category: "kinetic",
    tagline: "ختم درامي ببطاقة العنوان · ربط بصري للمعادلات · اهتزاز لحظة الكشف",
    suggestedSlideTheme: "dark",
    palette: pickPaletteById("obsidian_gold"),
    visualStyle: {
      presentationPackId: "stamp_slam_shorts",
      backgroundPattern: "diagonal",
      fontPreset: "changa",
      cardStyle: "sharp_editorial",
      motionStyle: "kinetic_slam",
      cameraMotion: "on",
      patternOpacity: 1.05,
    },
    overlayPatch: {
      transition: "match_cut",
      progressBarStyle: "segments",
      captionHighlightStyle: "pill",
    },
  },
  {
    id: "calculus_riemann_studio",
    name: "استوديو التفاضل وريمان",
    category: "editorial_glass",
    tagline: "تدرّج مستطيلات ريمان · توهّج هندسي · مسح دائري بين المشاهد",
    suggestedSlideTheme: "navy",
    palette: pickPaletteById("ocean_cyan"),
    visualStyle: {
      presentationPackId: "calculus_riemann_studio",
      backgroundPattern: "grid",
      fontPreset: "readex",
      cardStyle: "glass",
      motionStyle: "calculus_riemann",
      cameraMotion: "auto",
      patternOpacity: 1.05,
    },
    overlayPatch: {
      transition: "iris_wipe",
      progressBarStyle: "top_line",
      captionHighlightStyle: "glow",
    },
  },
  {
    id: "audio_pulse_neon",
    name: "المطياف الصوتي النيوني",
    category: "dark_neon",
    tagline: "مطياف 16 عمود يتفاعل مع الصوت · سحب سريع Whip Pan · توهّج حي",
    suggestedSlideTheme: "dark",
    palette: pickPaletteById("cyber_violet"),
    visualStyle: {
      presentationPackId: "audio_pulse_neon",
      backgroundPattern: "aurora_mesh",
      fontPreset: "cairo",
      cardStyle: "neon_glow",
      motionStyle: "audio_reactive",
      audioVisualizer: true,
      cameraMotion: "auto",
      patternOpacity: 1.15,
    },
    overlayPatch: {
      transition: "whip_pan",
      progressBarStyle: "continuous",
      captionHighlightStyle: "glow",
    },
  },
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

export function resolveEffectiveMotionStyle(
  theme: SlideTheme,
  visualStyle?: BrandVisualStyle
): StageMotionPreset {
  if (visualStyle?.motionStyle) return visualStyle.motionStyle;
  if (theme === "chalkboard") return "chalk_sketch";
  if (theme === "paper") return "handwriting_flow";
  if (theme === "navy") return "manim_glow";
  if (visualStyle?.cardStyle === "neon_glow") return "neon_pulse";
  return "smooth_glide";
}

export function resolveActivePresentationPack(brand?: ChannelBrand): PresentationStylePack | null {
  const packId = brand?.visualStyle?.presentationPackId;
  if (!packId) return null;
  return PRESENTATION_STYLE_PACKS.find((p) => p.id === packId) || null;
}

export function buildBrandPatchForPresentationPack(
  currentBrand: ChannelBrand,
  packId: string
): {
  pack: PresentationStylePack;
  suggestedSlideTheme: SlideTheme;
  brandPatch: Partial<ChannelBrand>;
} | null {
  const pack = PRESENTATION_STYLE_PACKS.find((p) => p.id === packId);
  if (!pack) return null;
  return {
    pack,
    suggestedSlideTheme: pack.suggestedSlideTheme,
    brandPatch: {
      customTheme: { ...pack.palette, enabled: true },
      visualStyle: { ...pack.visualStyle },
      overlaySettings: {
        ...currentBrand.overlaySettings,
        ...pack.overlayPatch,
      },
    },
  };
}

export function stepPresentationStylePack(
  currentBrand: ChannelBrand,
  delta: 1 | -1,
  category: PresentationStyleCategory = "all"
): {
  pack: PresentationStylePack;
  indexInPool: number;
  poolLength: number;
  suggestedSlideTheme: SlideTheme;
  brandPatch: Partial<ChannelBrand>;
} {
  const pool =
    category === "all"
      ? PRESENTATION_STYLE_PACKS
      : PRESENTATION_STYLE_PACKS.filter((p) => p.category === category);
  const effectivePool = pool.length > 0 ? pool : PRESENTATION_STYLE_PACKS;
  const activeId = currentBrand.visualStyle?.presentationPackId;
  const curIdx = effectivePool.findIndex((p) => p.id === activeId);
  const nextIdx =
    curIdx < 0
      ? delta > 0
        ? 0
        : effectivePool.length - 1
      : (curIdx + delta + effectivePool.length) % effectivePool.length;
  const pack = effectivePool[nextIdx];
  return {
    pack,
    indexInPool: nextIdx,
    poolLength: effectivePool.length,
    suggestedSlideTheme: pack.suggestedSlideTheme,
    brandPatch: {
      customTheme: { ...pack.palette, enabled: true },
      visualStyle: { ...pack.visualStyle },
      overlaySettings: {
        ...currentBrand.overlaySettings,
        ...pack.overlayPatch,
      },
    },
  };
}

export interface VisualDirectionHint {
  paletteId?: string;
  backgroundPattern?: BackgroundPattern;
  fontPreset?: FontStylePreset;
  cardStyle?: CardStylePreset;
  motionStyle?: StageMotionPreset;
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
    "iris_wipe",
    "whip_pan",
    "match_cut",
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

  const capStyles: CaptionHighlightStyle[] = ["pill", "tiktok_pop", "text", "underline", "glow"];
  const validAiCap =
    aiHint?.captionHighlightStyle && capStyles.includes(aiHint.captionHighlightStyle)
      ? aiHint.captionHighlightStyle
      : undefined;
  const captionHighlightStyle =
    validAiCap && validAiCap !== prevCap ? validAiCap : pickRandomExcluding(capStyles, prevCap);

  const motionIds = STAGE_MOTION_OPTIONS.map((m) => m.id);
  const validAiMotion =
    aiHint?.motionStyle && motionIds.includes(aiHint.motionStyle) ? aiHint.motionStyle : undefined;
  const motionStyle =
    validAiMotion && validAiMotion !== currentBrand?.visualStyle?.motionStyle
      ? validAiMotion
      : pickRandomExcluding(motionIds, currentBrand?.visualStyle?.motionStyle);

  const bgLabel = BACKGROUND_PATTERN_OPTIONS.find((b) => b.id === backgroundPattern)?.label || backgroundPattern;
  const fontLabel = FONT_PRESET_OPTIONS.find((f) => f.id === fontPreset)?.previewName || fontPreset;

  return {
    labelSummary: `${paletteLabel} · ${bgLabel} · خط ${fontLabel}`,
    suggestedSlideTheme,
    customTheme,
    visualStyle: {
      presentationPackId: undefined,
      backgroundPattern,
      fontPreset,
      cardStyle,
      motionStyle,
      patternOpacity: 1,
    },
    overlayPatch: {
      transition,
      progressBarStyle,
      captionHighlightStyle,
    },
    signature: `${customTheme.paletteId}|${backgroundPattern}|${fontPreset}|${cardStyle}|${motionStyle}|${transition}`,
  };
}
