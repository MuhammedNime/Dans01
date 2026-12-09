import {
  buildLongDivisionDataObject,
  extractDivisionOperandsFromExpr,
} from "./longDivisionTimeline.ts";
import {
  buildSticksMathDataObject,
  extractSticksOperandsFromExpr,
} from "./sticksMathTimeline.ts";
import {
  buildVerticalArithmeticDataObject,
  extractVerticalOperands,
} from "./verticalArithmeticTimeline.ts";
import type { MathDomain, MathSlide, SlideLayout } from "../types.ts";

export interface MathDomainSpec {
  value: MathDomain;
  label: string;
  badge: string;
  shortDesc: string;
  preferredLayouts: SlideLayout[];
  allowedLayouts: SlideLayout[];
  forbiddenLayouts: SlideLayout[];
  promptDirective: string;
  starterIdeas: string[];
}

const UNIVERSAL_STRUCTURAL_LAYOUTS: SlideLayout[] = [
  "hero_hook",
  "steps_list",
  "step_equation",
  "radial_answer",
  "challenge_outro",
  "find_mistake",
  "split_compare",
];

export const MATH_DOMAIN_OPTIONS: MathDomainSpec[] = [
  {
    value: "auto",
    label: "تلقائي (يحدّده الذكاء حسب السؤال)",
    badge: "تلقائي ذكي",
    shortDesc: "يقرأ المسألة ويختار الفرع والتخطيط الأنسب تلقائياً.",
    preferredLayouts: ["live_solve", "equation_morph", "steps_list"],
    allowedLayouts: [
      ...UNIVERSAL_STRUCTURAL_LAYOUTS,
      "live_solve",
      "equation_morph",
      "long_division",
      "vertical_arithmetic",
      "sticks_math",
      "fraction_circle",
      "area_model",
      "number_line",
      "number_strip",
      "balance_scale",
      "right_triangle",
      "geometry_angles",
      "venn_sets",
      "sequence_pattern",
      "term_breakdown",
      "quadratic_cross",
      "animated_diagram",
    ],
    forbiddenLayouts: [],
    promptDirective: "",
    starterIdeas: [
      "اقترح لي فكرة فيديو بالضرب بالعصي اليابانية بأسلوب ممتع",
      "أريد خطة لفيديو سؤال وجواب سريع في الكسور أو النسبة المئوية",
      "ناقش معي فكرة صح أم خطأ تكسر خطأً شائعاً عند الطلاب",
      "ساعدني بخطة شرح الطرح بالاستلاف مع الأصفار مثل 502 - 187",
    ],
  },
  {
    value: "algebra_equations",
    label: "الجبر والمعادلات والمتباينات",
    badge: "قسم الجبر",
    shortDesc: "معادلات خطية وتربيعية، جذور، أسس، تناسب، متباينات، ونموذج المساحة.",
    preferredLayouts: ["live_solve", "equation_morph", "term_breakdown", "quadratic_cross", "balance_scale", "area_model", "number_line"],
    allowedLayouts: [
      ...UNIVERSAL_STRUCTURAL_LAYOUTS,
      "live_solve",
      "equation_morph",
      "term_breakdown",
      "quadratic_cross",
      "balance_scale",
      "area_model",
      "number_line",
      "number_strip",
    ],
    forbiddenLayouts: ["animated_diagram", "long_division", "vertical_arithmetic", "sticks_math", "geometry_angles", "right_triangle", "venn_sets"],
    promptDirective: `🔒 قسم مقفول: [الجبر والمعادلات والمتباينات]
- ركّز حصراً على الحل الجبري المتسلسل باستخدام: "live_solve" (كتابة وحل مباشر بالخواص)، "equation_morph" (انتقال الحدود وعكس الإشارة والاختصار)، "term_breakdown" (تحليل الفرق بين مربعين وتفكيك الحدود)، "quadratic_cross" (تحليل العبارة التربيعية بالمقص أو الطريقة الذكية علّق·اضرب·حلّل·اقسم)، "balance_scale" (ميزان المعادلات)، "area_model" (فك الأقواس مثل (x+3)²)، و "number_line" (تمثيل حل المتباينات والفترات).
- يُمنع منعاً باتاً إدراج تخطيطات الرسم البياني الديكارتي (animated_diagram) أو القسمة الطويلة (long_division) أو العصي (sticks_math) أو الهندسة (geometry_angles / right_triangle) داخل هذا القسم.`,
    starterIdeas: [
      "تحليل العبارة التربيعية 2x² + 7x + 3 بالمقص وبأسهل طريقة ذكية (علّق·اضرب·حلّل·اقسم)",
      "تحليل الفرق بين مربعين 9x² − 25 وتوظيفه في الحساب الذهني 102² − 98²",
      "كشف الفخ الشائع في فك القوس (x + 3)² مع نموذج المساحة 2×2",
      "حل معادلة بميزان المعادلات والانتقال عبر إشارة المساواة: 3x + 5 = 20",
      "حل المتباينة وتمثيلها على خط الأعداد المتحرك",
    ],
  },
  {
    value: "geometry_trig",
    label: "الهندسة والزوايا وحساب المثلثات",
    badge: "قسم الهندسة والمثلثات",
    shortDesc: "فيثاغورس، زوايا المثلث، التوازي والقاطع، الدائرة، والمثلث القائم.",
    preferredLayouts: ["geometry_angles", "right_triangle", "animated_diagram", "live_solve"],
    allowedLayouts: [
      ...UNIVERSAL_STRUCTURAL_LAYOUTS,
      "geometry_angles",
      "right_triangle",
      "animated_diagram",
      "live_solve",
      "equation_morph",
      "area_model",
    ],
    forbiddenLayouts: ["long_division", "vertical_arithmetic", "sticks_math", "fraction_circle", "venn_sets", "sequence_pattern"],
    promptDirective: `🔒 قسم مقفول: [الهندسة والزوايا وحساب المثلثات]
- ركّز حصراً على الرسوم الهندسية الدقيقة والتطبيقية: "geometry_angles" (زوايا المثلث 180°، المستقيمات المتوازية والقاطع، الدائرة)، "right_triangle" (مثلث فيثاغورس القائم بأضلاع حقيقية)، أو "animated_diagram" لعناصر هندسية متحركة/مثلث/دائرة وحدة بدون محاور دالة عشوائية.
- يُمنع منعاً باتاً استخدام تخطيطات الحساب العمودي أو القسمة الطويلة أو العصي أو أشكال فن داخل هذا القسم.`,
    starterIdeas: [
      "شرح نظرية فيثاغورس من الصفر بمثلث 3-4-5 ثم إيجاد ضلع مجهول",
      "حساب الزاوية المجهولة في المثلث والمستقيمات المتوازية والقاطع",
      "فهم sin و cos على دائرة الوحدة والمثلث القائم بالرسم المتحرك",
      "محيط ومساحة الدائرة مع تطبيق عملي بصري",
    ],
  },
  {
    value: "functions_calculus",
    label: "الدوال والمنحنيات والتفاضل والتكامل",
    badge: "قسم الدوال والتفاضل",
    shortDesc: "رسم الدوال، المماس والمشتقة، المساحة بالتكامل، النهايات، والمتجهات.",
    preferredLayouts: ["animated_diagram", "live_solve", "equation_morph", "number_line"],
    allowedLayouts: [
      ...UNIVERSAL_STRUCTURAL_LAYOUTS,
      "animated_diagram",
      "live_solve",
      "equation_morph",
      "number_line",
      "number_strip",
    ],
    forbiddenLayouts: ["long_division", "vertical_arithmetic", "sticks_math", "fraction_circle", "geometry_angles", "venn_sets"],
    promptDirective: `🔒 قسم مقفول: [الدوال والمنحنيات والتفاضل والتكامل]
- استخدم "animated_diagram" لرسم المنحنيات البيانية الحقيقية للمسألة مع تفعيل: نقطة متحركة تتبع المنحنى (trackDot)، خط المماس وحساب الميل (tangentDot)، أو تظليل المساحة تحت المنحنى/بين منحنيين (fillUnderCurve + areaToExpr).
- اتبع الرسم البياني بشرائح اشتقاق أو تكامل واضحة في "live_solve" أو "equation_morph".
- تأكد من مطابقة معادلة المنحنى في animatedDiagram.functions لنفس معادلة الدرس حرفياً، ويُمنع استخدام الحساب العمودي أو القسمة الطويلة أو العصي.`,
    starterIdeas: [
      "المعنى الهندسي للمشتقة: المماس المتحرك على منحنى y = x²",
      "حساب المساحة بين المنحنيين y = x و y = x² بالتكامل المحدود",
      "رسم الدالة الكسرية y = 1/x وخطوط التقارب والنقطة المفرغة",
      "مقارنة حركتي sin(x) و cos(x) بيانياً مع نقطة تتبع",
    ],
  },
  {
    value: "division_long",
    label: "القسمة الطويلة (خوارزمية الكرسي)",
    badge: "قسم القسمة الطويلة",
    shortDesc: "قسمة رقم برقم على الكرسي المتحرك: اقسم، اضرب، اطرح، أنزل الرقم.",
    preferredLayouts: ["long_division", "steps_list", "vertical_arithmetic"],
    allowedLayouts: [
      ...UNIVERSAL_STRUCTURAL_LAYOUTS,
      "long_division",
      "vertical_arithmetic",
      "area_model",
    ],
    forbiddenLayouts: ["animated_diagram", "sticks_math", "geometry_angles", "right_triangle", "venn_sets", "sequence_pattern", "balance_scale", "fraction_circle"],
    promptDirective: `🔒 قسم مقفول: [القسمة الطويلة — الكرسي]
- اجعل "long_division" هو التخطيط المحوري لكل مثال قسمة، مع تعبئة visualData.longDivision: { dividend, divisor } بأرقام المسألة الحقيقية.
- لقواعد القسمة الأربع (اقسم ÷، اضرب ×، اطرح −، أنزل ↓) استخدم "steps_list" فقط.
- يُمنع منعاً باتاً استخدام "animated_diagram" (لا محاور ولا منحنيات!) أو العصي أو الهندسة في هذا القسم.`,
    starterIdeas: [
      "تعليم القسمة الطويلة على الكرسي من الصفر: 852 ÷ 4 و 743 ÷ 5",
      "قسمة أعداد كبيرة على رقمين بخوارزمية الكرسي خطوة بخطوة",
      "أين يخطئ الطلاب في أصفار الناتج أثناء القسمة الطويلة (مثل 816 ÷ 4)؟",
    ],
  },
  {
    value: "arithmetic_vertical",
    label: "الحساب العمودي (جمع / طرح / ضرب)",
    badge: "قسم الحساب العمودي",
    shortDesc: "جمع بالحمل، طرح بالاستلاف عبر الصفر، وضرب عمودي خانة بخانة.",
    preferredLayouts: ["vertical_arithmetic", "number_line", "area_model", "steps_list"],
    allowedLayouts: [
      ...UNIVERSAL_STRUCTURAL_LAYOUTS,
      "vertical_arithmetic",
      "number_line",
      "number_strip",
      "area_model",
    ],
    forbiddenLayouts: ["animated_diagram", "long_division", "sticks_math", "geometry_angles", "right_triangle", "venn_sets", "balance_scale"],
    promptDirective: `🔒 قسم مقفول: [الحساب العمودي]
- استخدم "vertical_arithmetic" مع تعبئة visualData.verticalArithmetic: { op: "add" | "sub" | "mul", operandA, operandB } لعرض الخانات والحمل والاستلاف عمودياً بدقة.
- يُمنع منعاً باتاً استخدام "animated_diagram" أو "long_division" أو "sticks_math" أو التخطيطات الهندسية.`,
    starterIdeas: [
      "الطرح العمودي بالاستلاف عبر الصفر: 502 − 187 خطوة بخطوة",
      "الجمع العمودي مع الحمل المتتالي: 487 + 365",
      "مقارنة الضرب العمودي 34 × 26 مع نموذج المساحة الذهنية",
    ],
  },
  {
    value: "sticks_mental",
    label: "العصي اليابانية والحيل الذهنية",
    badge: "قسم العصي والحيل",
    shortDesc: "الضرب بالخطوط المتقاطعة، عدّ العصي، وحيل الضرب والحساب السريع.",
    preferredLayouts: ["sticks_math", "term_breakdown", "split_compare", "area_model", "number_strip"],
    allowedLayouts: [
      ...UNIVERSAL_STRUCTURAL_LAYOUTS,
      "sticks_math",
      "term_breakdown",
      "area_model",
      "number_strip",
      "number_line",
      "live_solve",
    ],
    forbiddenLayouts: ["animated_diagram", "long_division", "geometry_angles", "right_triangle", "venn_sets", "balance_scale"],
    promptDirective: `🔒 قسم مقفول: [العصي اليابانية والحيل الذهنية]
- لمسائل العصي، استخدم "sticks_math" مع تعبئة visualData.sticksMath ({ mode: "japanese_multiply" | "counting_ops", op, operandA, operandB }).
- للحيل الذهنية السريعة والفرق بين مربعين مثل 102² − 98²، استخدم "term_breakdown" و "split_compare" و "area_model" و "number_strip".
- يُمنع منعاً باتاً استخدام "animated_diagram" أو "geometry_angles" أو "right_triangle" في هذا القسم.`,
    starterIdeas: [
      "حيلة الحساب الذهني بالفرق بين مربعين: حساب 102² − 98² و 53² − 47² في ثانيتين",
      "الضرب بالعصي اليابانية خطوة بخطوة على مثال 21 × 13 و 32 × 12",
      "الجمع والطرح البسيط بالعصي الملونة للأطفال: 5 + 3 و 9 − 4",
      "حيلة الضرب في 11 ذهنياً في ثانيتين: 45 × 11 و 78 × 11",
    ],
  },
  {
    value: "fractions_ratios",
    label: "الكسور والنسب المئوية والتناسب",
    badge: "قسم الكسور والنسب",
    shortDesc: "دوائر الكسور، جمع وطرح الكسور، النسب المئوية، التناسب، وخط الأعداد.",
    preferredLayouts: ["fraction_circle", "live_solve", "number_line", "split_compare", "area_model"],
    allowedLayouts: [
      ...UNIVERSAL_STRUCTURAL_LAYOUTS,
      "fraction_circle",
      "live_solve",
      "equation_morph",
      "number_line",
      "number_strip",
      "area_model",
      "balance_scale",
    ],
    forbiddenLayouts: ["animated_diagram", "long_division", "sticks_math", "geometry_angles", "right_triangle", "venn_sets"],
    promptDirective: `🔒 قسم مقفول: [الكسور والنسب المئوية والتناسب]
- استخدم "fraction_circle" (مع numerator و denominator من 1..24) لتمثيل الكسور والنسب بصرياً، و"live_solve" أو "equation_morph" لتوحيد المقامات أو حل التناسب، و"number_line" لمقارنة الكسور.
- يُمنع منعاً باتاً استخدام "animated_diagram" أو "long_division" أو "sticks_math" أو الهندسة.`,
    starterIdeas: [
      "جمع الكسور المختلفة المقام بطريقة الفراشة: 2/3 + 3/5",
      "فهم الكسور والنسب المئوية بصرياً: مقارنة 3/4 و 2/5",
      "حل التناسب والكسور الجبرية خطوة بخطوة: (x + 2)/6 = 5/3",
    ],
  },
  {
    value: "sets_sequences",
    label: "المجموعات والمتتاليات والاحتمالات",
    badge: "قسم المجموعات والمتتاليات",
    shortDesc: "أشكال فن (التقاطع والاتحاد)، المتتاليات والأنماط العددية، وألغاز المنطق.",
    preferredLayouts: ["venn_sets", "sequence_pattern", "number_strip", "steps_list"],
    allowedLayouts: [
      ...UNIVERSAL_STRUCTURAL_LAYOUTS,
      "venn_sets",
      "sequence_pattern",
      "number_strip",
      "number_line",
      "live_solve",
    ],
    forbiddenLayouts: ["animated_diagram", "long_division", "vertical_arithmetic", "sticks_math", "geometry_angles", "right_triangle", "fraction_circle"],
    promptDirective: `🔒 قسم مقفول: [المجموعات والمتتاليات والاحتمالات]
- استخدم "venn_sets" لمسائل المجموعات والتقاطع والاتحاد والاحتمالات، و"sequence_pattern" للمتتاليات واكتشاف النمط الحدّي (مع terms و stepRules و revealedLast).
- يُمنع منعاً باتاً استخدام "animated_diagram" أو القسمة الطويلة أو الحساب العمودي أو العصي أو الهندسة.`,
    starterIdeas: [
      "مسألة أشكال فن: التقاطع والاتحاد في طلاب الرياضيات والفيزياء",
      "اكتشف الرقم الناقص في المتتالية: 3، 7، 13، 21، 31، ؟",
      "سؤال وجواب سريع في الأنماط العددية والاحتمالات",
    ],
  },
];

export const ALLOWED_MATH_DOMAINS = new Set<string>(MATH_DOMAIN_OPTIONS.map((d) => d.value));

export function resolveMathDomain(raw?: string | null): MathDomain {
  if (raw && ALLOWED_MATH_DOMAINS.has(raw)) {
    return raw as MathDomain;
  }
  return "auto";
}

export function getMathDomainSpec(domain?: string | null): MathDomainSpec {
  const resolved = resolveMathDomain(domain);
  return MATH_DOMAIN_OPTIONS.find((d) => d.value === resolved) || MATH_DOMAIN_OPTIONS[0];
}

/**
 * Deterministic post-generation guardrail:
 * If the user locked a specific math domain (not "auto") and the model accidentally
 * emitted a forbidden/off-domain layout (e.g. animated_diagram inside long division or algebra),
 * safely convert the slide to a strictly in-domain layout while preserving its math & narration.
 */
export function enforceLessonDomainGuardrails(
  slides: MathSlide[],
  rawDomain?: string | null
): MathSlide[] {
  const domain = resolveMathDomain(rawDomain);
  if (domain === "auto") return slides;

  const spec = getMathDomainSpec(domain);
  const allowed = new Set<SlideLayout>(spec.allowedLayouts);
  const forbidden = new Set<SlideLayout>(spec.forbiddenLayouts);

  return slides.map((slide) => {
    const isOut = forbidden.has(slide.layout) || !allowed.has(slide.layout);
    if (!isOut) return slide;

    const vd = { ...(slide.visualData || {}) };
    delete vd.animatedDiagram;
    delete vd.longDivision;
    delete vd.verticalArithmetic;
    delete vd.sticksMath;
    delete vd.geometryAngles;
    delete vd.vennSets;
    delete vd.sequencePattern;
    delete vd.termBreakdown;
    delete vd.quadraticCross;

    // 1) Division domain -> try recovering long_division from expressions/narration
    if (domain === "division_long") {
      const parsedDiv =
        extractDivisionOperandsFromExpr(slide.mainExpression || "") ||
        extractDivisionOperandsFromExpr(slide.secondaryExpression || "") ||
        extractDivisionOperandsFromExpr(slide.narration || "");
      if (parsedDiv) {
        return {
          ...slide,
          layout: "long_division",
          mainExpression: slide.mainExpression || `${parsedDiv.dividend} ÷ ${parsedDiv.divisor}`,
          visualData: {
            ...vd,
            longDivision: buildLongDivisionDataObject(parsedDiv.dividend, parsedDiv.divisor),
          },
        };
      }
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }

    // 2) Vertical arithmetic domain -> try recovering vertical_arithmetic
    if (domain === "arithmetic_vertical") {
      const parsedVa =
        extractVerticalOperands(slide.mainExpression || "") ||
        extractVerticalOperands(slide.secondaryExpression || "");
      if (parsedVa) {
        return {
          ...slide,
          layout: "vertical_arithmetic",
          visualData: {
            ...vd,
            verticalArithmetic: buildVerticalArithmeticDataObject(
              parsedVa.op,
              parsedVa.operandA,
              parsedVa.operandB
            ),
          },
        };
      }
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }

    // 3) Sticks mental domain -> try recovering sticks_math
    if (domain === "sticks_mental") {
      const parsedSm =
        extractSticksOperandsFromExpr(slide.mainExpression || "") ||
        extractSticksOperandsFromExpr(slide.secondaryExpression || "");
      if (parsedSm) {
        const mode =
          parsedSm.op === "add" || parsedSm.op === "sub" ? "counting_ops" : "japanese_multiply";
        return {
          ...slide,
          layout: "sticks_math",
          visualData: {
            ...vd,
            sticksMath: buildSticksMathDataObject(
              mode,
              parsedSm.operandA,
              parsedSm.operandB,
              parsedSm.op
            ),
          },
        };
      }
    }

    // 4) Algebra / general fallback -> preserve steps in live_solve or steps_list or step_equation
    if (
      allowed.has("live_solve") &&
      slide.steps &&
      slide.steps.length >= 2
    ) {
      return {
        ...slide,
        layout: "live_solve",
        visualData: {
          ...vd,
          liveSolveQuestion: slide.mainExpression || slide.title || "",
          liveSolveSteps: slide.steps.map((st, idx, arr) => ({
            expr: st.expr,
            propertyLabel: st.note,
            note: st.note,
            isFinalAnswer: idx === arr.length - 1,
          })),
        },
      };
    }

    if (slide.steps && slide.steps.length >= 2) {
      return {
        ...slide,
        layout: "steps_list",
        visualData: vd,
      };
    }

    return {
      ...slide,
      layout: "step_equation",
      visualData: vd,
    };
  });
}
