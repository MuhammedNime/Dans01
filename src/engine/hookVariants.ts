import type { HookVisualStyle, MathSlide, TemplateVisualTone } from "../types";

export const ALLOWED_HOOK_STYLES: readonly HookVisualStyle[] = [
  "framed_card",
  "versus_split",
  "spotlight_question",
  "orbital_ring",
  "blueprint_grid",
] as const;

export const ALLOWED_CARD_TONES: readonly TemplateVisualTone[] = [
  "clean",
  "bold_accent",
  "editorial",
  "tech_grid",
] as const;

export const HOOK_STYLE_OPTIONS: {
  value: HookVisualStyle;
  label: string;
  desc: string;
}[] = [
  {
    value: "framed_card",
    label: "بطاقة الأضواء",
    desc: "إطار بارز نظيف بدون دوائر متداخلة",
  },
  {
    value: "versus_split",
    label: "مقارنة وصدمة",
    desc: "بطاقتان متقابلتان للسؤال والفكرة",
  },
  {
    value: "spotlight_question",
    label: "بقعة ضوء حركية",
    desc: "توهج سينمائي وخط توكيد متحرك",
  },
  {
    value: "blueprint_grid",
    label: "لوحة هندسية دقيقة",
    desc: "زوايا قياس ومسطرة تفاعلية",
  },
  {
    value: "orbital_ring",
    label: "حلقة إشعاعية متوافقة",
    desc: "تناسب تلقائي للمعادلات القصيرة",
  },
];

function stripLatexFormatting(expr: string): string {
  return (expr || "")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "$1/$2")
    .replace(/\\sqrt\{([^}]*)\}/g, "√$1")
    .replace(/\\(?:left|right|text|mathrm|boxed)\{?([^}]*)\}?/g, "$1")
    .replace(/\\[a-zA-Z]+/g, "x")
    .replace(/[{}]/g, "")
    .trim();
}

/**
 * Estimates horizontal visual span of a math expression at a given base font size.
 * Used to ensure radial/circular decorations never overlap long equations.
 */
export function estimateExpressionVisualScore(expr: string): number {
  const clean = stripLatexFormatting(expr);
  if (!clean) return 0;
  let score = 0;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === " ") {
      score += 0.38;
    } else if (ch === "^" || ch === "_") {
      score += 0.15;
    } else if (ch === "→" || ch === "⇒" || ch === "←") {
      score += 1.35;
    } else if (/[\u0600-\u06FF]/.test(ch)) {
      score += 0.72;
    } else {
      score += 0.78;
    }
  }
  return score;
}

export function estimateExpressionWidthPx(expr: string, baseFontPx: number): number {
  const score = estimateExpressionVisualScore(expr);
  return Math.round(score * baseFontPx * 0.62);
}

/**
 * Orbital circular ticks only look sharp & unobstructed when the primary expression
 * fits comfortably inside the inner circle without crowding or crossing tick marks.
 */
export function isOrbitalRingCompatible(slide: Pick<MathSlide, "mainExpression" | "secondaryExpression">): boolean {
  const main = (slide.mainExpression || "").trim();
  if (!main) return false;
  if (main.includes("->") || main.includes("→") || main.includes("⇒") || main.includes("|")) {
    return false;
  }
  const score = estimateExpressionVisualScore(main);
  return score <= 9.5;
}

function hashSlideSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Picks a diverse, visually harmonious hook style for hero_hook slides.
 * Respects explicit slide.visualData.hookStyle, while preventing orbital_ring collisions
 * on wide equations when auto-selecting or normalizing.
 */
export function resolveHookStyle(
  slide: Pick<MathSlide, "title" | "kicker" | "mainExpression" | "secondaryExpression" | "visualData">,
  slideIndex = 0
): HookVisualStyle {
  const explicit = slide.visualData?.hookStyle;
  if (explicit && (ALLOWED_HOOK_STYLES as readonly string[]).includes(explicit)) {
    // Even if explicitly saved as orbital_ring earlier on a wide formula, keep it compatible
    // by checking width; if extremely wide (like multi-step arrow formulas), switch cleanly.
    if (explicit === "orbital_ring" && estimateExpressionVisualScore(slide.mainExpression) > 13.5) {
      return slide.secondaryExpression ? "versus_split" : "framed_card";
    }
    return explicit;
  }

  const main = (slide.mainExpression || "").trim();
  const sec = (slide.secondaryExpression || "").trim();
  const seed = `${slide.title || ""}|${slide.kicker || ""}|${main}|${slideIndex}`;
  const h = hashSlideSeed(seed);

  // Comparison / transformation hooks shine with split contrast
  if (main.includes("->") || main.includes("→") || main.includes("⇒") || main.includes("≠")) {
    const splitPool: HookVisualStyle[] = ["versus_split", "framed_card", "blueprint_grid"];
    return splitPool[h % splitPool.length];
  }

  // Compact hero expressions can occasionally use a properly fitted orbital ring,
  // while still keeping strong variety across all 5 hook templates.
  if (isOrbitalRingCompatible(slide)) {
    const fullPool: HookVisualStyle[] = [
      "framed_card",
      "spotlight_question",
      "versus_split",
      "blueprint_grid",
      "orbital_ring",
    ];
    return fullPool[h % fullPool.length];
  }

  // Wide equations never auto-pick orbital_ring — choose between clean unobstructed designs
  const widePool: HookVisualStyle[] = sec
    ? ["framed_card", "versus_split", "spotlight_question", "blueprint_grid"]
    : ["framed_card", "spotlight_question", "blueprint_grid"];
  return widePool[h % widePool.length];
}

export function resolveCardTone(
  slide: Pick<MathSlide, "layout" | "title" | "mainExpression" | "visualData">,
  slideIndex = 0
): TemplateVisualTone {
  const explicit = slide.visualData?.cardTone;
  if (explicit && (ALLOWED_CARD_TONES as readonly string[]).includes(explicit)) {
    return explicit;
  }
  const h = hashSlideSeed(`${slide.layout}|${slide.title || ""}|${slide.mainExpression || ""}|${slideIndex}`);
  return ALLOWED_CARD_TONES[h % ALLOWED_CARD_TONES.length];
}

export interface OrbitalRingGeometry {
  cx: number;
  cy: number;
  innerR: number;
  outerR: number;
  exprMaxWidthPx: number;
  exprFontPx: number;
  secondaryY: number;
  badgeY: number;
}

/**
 * Computes non-overlapping geometry for orbital_ring & radial layouts so tick marks
 * cleanly frame the inner expression and secondary/badge text always sits safely outside.
 */
export function computeOrbitalRingGeometry(
  mainExpr: string,
  stageCenterY: number,
  options?: { baseCyOffset?: number; minInnerR?: number; maxInnerR?: number; baseFontPx?: number }
): OrbitalRingGeometry {
  const cy = stageCenterY + (options?.baseCyOffset ?? -85);
  const minInnerR = options?.minInnerR ?? 210;
  const maxInnerR = options?.maxInnerR ?? 275;
  const score = estimateExpressionVisualScore(mainExpr);

  // Dynamically expand innerR within safe bounds for medium expressions
  const targetInner = Math.round(minInnerR + Math.max(0, score - 5) * 14);
  const innerR = Math.max(minInnerR, Math.min(maxInnerR, targetInner));
  const outerR = innerR + 38;

  // Keep expression chord strictly inside the inner circle with comfortable padding
  const exprMaxWidthPx = Math.round(innerR * 1.56);
  const baseFontPx = options?.baseFontPx ?? 108;
  const exprFontPx = score > 8 ? Math.max(66, Math.round(baseFontPx * (8.5 / score))) : baseFontPx;

  const secondaryY = cy + outerR + 68;
  const badgeY = cy + outerR + 178;

  return {
    cx: 540,
    cy,
    innerR,
    outerR,
    exprMaxWidthPx,
    exprFontPx,
    secondaryY,
    badgeY,
  };
}
