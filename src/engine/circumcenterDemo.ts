import type { ChannelBrand, GeometryConstructionData, MathProject } from "../types";

export const DEFAULT_CIRCUMCENTER_CASES = [
  {
    id: "acute",
    labelAr: "مثلث حاد الزوايا",
    labelEn: "Acute Triangle",
    vertices: {
      A: { x: -4.2, y: -2.2 },
      B: { x: 4.4, y: -2.2 },
      C: { x: 0.8, y: 4.1 },
    },
    noteAr: "في المثلث حاد الزوايا يقع المركز O داخل المثلث تماماً.",
    noteEn: "In an acute triangle, the circumcenter O lies strictly inside.",
  },
  {
    id: "right",
    labelAr: "مثلث قائم الزاوية",
    labelEn: "Right Triangle",
    vertices: {
      A: { x: -4.5, y: -2.0 },
      B: { x: 4.5, y: -2.0 },
      C: { x: -4.5, y: 3.4 },
    },
    noteAr: "في المثلث القائم يقع المركز O على منتصف الوتر BC تماماً.",
    noteEn: "In a right triangle, the circumcenter O sits on the midpoint of hypotenuse BC.",
  },
  {
    id: "obtuse",
    labelAr: "مثلث منفرج الزاوية",
    labelEn: "Obtuse Triangle",
    vertices: {
      A: { x: -4.0, y: -0.6 },
      B: { x: 2.2, y: -0.6 },
      C: { x: 4.6, y: 1.9 },
    },
    noteAr: "في المثلث المنفرج يقع المركز O خارج المثلث تماماً.",
    noteEn: "In an obtuse triangle, the circumcenter O lies outside the triangle.",
  },
];

/**
 * Mandatory verified construction covering all 14 sequential steps:
 * 1. Draw triangle ABC progressively
 * 2. Align ruler to AB
 * 3. Compute exact midpoint M of AB
 * 4. Equality ticks AM = MB
 * 5. Draw perpendicular bisector of AB
 * 6. Exact 90° right-angle mark
 * 7. Repeat midpoint N & perpendicular bisector for BC
 * 8. Compute intersection circumcenter O
 * 9. Draw segments OA, OB, OC
 * 10. Display verified OA = OB = OC
 * 11. Compass needle pinned at O opened to OA
 * 12. Draw circumcircle passing accurately through A, B, C
 */
export function buildCircumcenterConstructionData(
  caseId: "acute" | "right" | "obtuse" = "acute"
): GeometryConstructionData {
  const active =
    DEFAULT_CIRCUMCENTER_CASES.find((c) => c.id === caseId) || DEFAULT_CIRCUMCENTER_CASES[0];

  return {
    xMin: -7.5,
    xMax: 7.5,
    yMin: -6.5,
    yMax: 6.5,
    showGrid: true,
    showAxes: false,
    unitLabel: "cm",
    verificationTarget: "circumcenter",
    showVerificationHud: true,
    activeCaseId: caseId,
    cases: DEFAULT_CIRCUMCENTER_CASES,
    nodes: [
      // Free draggable vertices
      { id: "A", kind: "point", label: "A", x: active.vertices.A.x, y: active.vertices.A.y, color: "ink", draggable: true, showLabel: true, animStart: 0.01, animEnd: 0.06, easing: "easeOutBack" },
      { id: "B", kind: "point", label: "B", x: active.vertices.B.x, y: active.vertices.B.y, color: "ink", draggable: true, showLabel: true, animStart: 0.04, animEnd: 0.09, easing: "easeOutBack" },
      { id: "C", kind: "point", label: "C", x: active.vertices.C.x, y: active.vertices.C.y, color: "ink", draggable: true, showLabel: true, animStart: 0.07, animEnd: 0.12, easing: "easeOutBack" },

      // Step 1: Draw triangle ABC progressively
      { id: "polyABC", kind: "region_fill", refs: ["A", "B", "C"], color: "secondary", fillOpacity: 0.08, animStart: 0.08, animEnd: 0.18 },
      { id: "AB", kind: "segment", refs: ["A", "B"], color: "ink", strokeWidth: 4.5, animStart: 0.05, animEnd: 0.12 },
      { id: "BC", kind: "segment", refs: ["B", "C"], color: "ink", strokeWidth: 4.5, animStart: 0.10, animEnd: 0.16 },
      { id: "CA", kind: "segment", refs: ["C", "A"], color: "ink", strokeWidth: 4.5, animStart: 0.14, animEnd: 0.20 },

      // Step 3: Exact midpoint M of AB
      { id: "M", kind: "midpoint", label: "M", refs: ["A", "B"], color: "secondary", showLabel: true, animStart: 0.24, animEnd: 0.30, easing: "easeOutBack" },

      // Step 4: Equality tick marks AM = MB
      { id: "tickAM", kind: "tick_mark", refs: ["A", "M"], param: 1, color: "secondary", animStart: 0.29, animEnd: 0.34 },
      { id: "tickMB", kind: "tick_mark", refs: ["M", "B"], param: 1, color: "secondary", animStart: 0.31, animEnd: 0.36 },

      // Step 5: Perpendicular bisector of AB
      { id: "perpAB", kind: "perp_bisector", label: "d₁", refs: ["A", "B"], color: "accent", dashed: true, strokeWidth: 3.2, animStart: 0.35, animEnd: 0.45 },

      // Step 6: Exact 90° right-angle mark at M
      { id: "rightM", kind: "right_angle_mark", refs: ["AB", "perpAB"], color: "accent", animStart: 0.42, animEnd: 0.47 },

      // Step 7: Repeat for BC -> midpoint N, double ticks, perp bisector, 90° mark
      { id: "N", kind: "midpoint", label: "N", refs: ["B", "C"], color: "secondary", showLabel: true, animStart: 0.48, animEnd: 0.53, easing: "easeOutBack" },
      { id: "tickBN", kind: "tick_mark", refs: ["B", "N"], param: 2, color: "secondary", animStart: 0.51, animEnd: 0.55 },
      { id: "tickNC", kind: "tick_mark", refs: ["N", "C"], param: 2, color: "secondary", animStart: 0.52, animEnd: 0.56 },
      { id: "perpBC", kind: "perp_bisector", label: "d₂", refs: ["B", "C"], color: "accent", dashed: true, strokeWidth: 3.2, animStart: 0.54, animEnd: 0.63 },
      { id: "rightN", kind: "right_angle_mark", refs: ["BC", "perpBC"], color: "accent", animStart: 0.60, animEnd: 0.65 },

      // Step 8: Intersection O = circumcenter
      { id: "O", kind: "line_intersection", label: "O", refs: ["perpAB", "perpBC"], color: "success", showLabel: true, animStart: 0.65, animEnd: 0.71, easing: "spring" },

      // Step 9: Draw segments OA, OB, OC
      { id: "OA", kind: "segment", label: "OA", refs: ["O", "A"], color: "success", dashed: true, strokeWidth: 3, showValue: true, animStart: 0.71, animEnd: 0.76 },
      { id: "OB", kind: "segment", label: "OB", refs: ["O", "B"], color: "success", dashed: true, strokeWidth: 3, showValue: true, animStart: 0.74, animEnd: 0.79 },
      { id: "OC", kind: "segment", label: "OC", refs: ["O", "C"], color: "success", dashed: true, strokeWidth: 3, showValue: true, animStart: 0.77, animEnd: 0.82 },

      // Step 12: Exact circumcircle centered at O passing through A, B, C
      { id: "circumcircle", kind: "circumcircle", refs: ["A", "B", "C"], color: "primary", strokeWidth: 4.5, animStart: 0.83, animEnd: 0.96, easing: "easeInOutSine" },
    ],
    instruments: [
      // Step 2: Ruler aligned exactly to AB while measuring midpoint M
      { id: "inst_ruler_ab", instrument: "ruler", fromRef: "A", toRef: "B", animStart: 0.19, animEnd: 0.34, label: "AB" },
      // Step 5: Set square aligned to AB at midpoint M drawing perpendicular bisector
      { id: "inst_sq_ab", instrument: "set_square", centerRef: "M", toRef: "B", animStart: 0.34, animEnd: 0.46 },
      // Step 7: Ruler on BC then set square at N
      { id: "inst_ruler_bc", instrument: "ruler", fromRef: "B", toRef: "C", animStart: 0.47, animEnd: 0.54, label: "BC" },
      { id: "inst_sq_bc", instrument: "set_square", centerRef: "N", toRef: "C", animStart: 0.54, animEnd: 0.64 },
      // Highlight intersection O with laser pointer
      { id: "inst_ptr_o", instrument: "pointer", centerRef: "O", animStart: 0.66, animEnd: 0.74 },
      // Step 11 & 12: Compass needle pinned at O opened to exact radius OA rotating 360° in exact lockstep with circumcircle arc
      { id: "inst_compass", instrument: "compass", centerRef: "O", radiusRef: "A", animStart: 0.83, animEnd: 0.96, startAngleDeg: 0, endAngleDeg: 360, easing: "easeInOutSine" },
    ],
    stepCues: [
      { at: 0.0, textAr: "١) نرسم المثلث ABC تدريجياً", textEn: "1) Draw triangle ABC progressively" },
      { at: 0.20, textAr: "٢) نطابق المسطرة على الضلع AB ونحدد المنتصف M", textEn: "2) Align ruler on AB and compute midpoint M" },
      { at: 0.30, textAr: "٣) نضع علامتي التساوي AM = MB", textEn: "3) Mark equality ticks AM = MB", equation: "AM = MB" },
      { at: 0.36, textAr: "٤) نرسم العمود المنصف لـ AB بزاوية 90° دقيقة", textEn: "4) Draw perpendicular bisector of AB (exact 90°)", equation: "d_1 \\perp AB" },
      { at: 0.48, textAr: "٥) نكرر الخطوات للضلع BC (المنتصف N والعمود المنصف)", textEn: "5) Repeat for BC (midpoint N & perp bisector)", equation: "d_2 \\perp BC" },
      { at: 0.65, textAr: "٦) نقطة التقاطع O هي مركز الدائرة المحيطة بالمثلث", textEn: "6) Intersection O is the circumcenter", equation: "O = d_1 \\cap d_2" },
      { at: 0.72, textAr: "٧) نتحقق من تساوي أنصاف الأقطار OA = OB = OC", textEn: "7) Verify OA = OB = OC", equation: "OA = OB = OC = R" },
      { at: 0.82, textAr: "٨) نثبّت الفرجار في O ونفتح حتى A ونرسم الدائرة المحيطة!", textEn: "8) Pin compass at O with radius OA and draw circumcircle" },
    ],
  };
}

export function createCircumcenterDemoProject(baseBrand: ChannelBrand): MathProject {
  return {
    id: `demo_circumcenter_${Date.now()}`,
    title: "كيفية إيجاد مركز الدائرة المحيطة بالمثلث",
    category: "geometry",
    aspectRatio: "9:16",
    exportQuality: "1080p",
    hashtags: "#هندسة #رياضيات #الدائرة_المحيطة #تعليم",
    description:
      "مشروع تطبيقي موثّق رياضياً يوضح بالمسطرة والمثلث القائم والفرجار الافتراضي كيفية إيجاد مركز الدائرة المحيطة بالمثلث في جميع حالاته (حاد، قائم، منفرج).",
    createdAt: new Date().toISOString(),
    questionAnalysis: {
      coreQuestion: "كيف نحدد مركز الدائرة المحيطة بالمثلث بدقة هندسية؟",
      mathDomain: "geometry_trig",
      foundationalRule: "مركز الدائرة المحيطة O هو نقطة تقاطع الأعمدة المنصفة لأضلاع المثلث ويبعد نفس البعد عن الرؤوس الثلاثة.",
      solvedStepsCheck: "OA = OB = OC = R",
      exactFinalAnswer: "O = d₁ ∩ d₂",
      verificationBadges: { mathVerified: true, fromZeroVerified: true, examplesVerified: true },
    },
    brand: {
      ...baseBrand,
      visualStyle: {
        ...baseBrand.visualStyle,
        motionTemplate: "engineering_notebook",
        teacherCharacter: { enabled: true, style: "engineer", position: "bottom_left", scale: 0.9 },
      },
    },
    slides: [
      {
        id: "cc_slide_1",
        layout: "hero_hook",
        theme: "navy",
        kicker: "هندسة حسابية • خطوة بخطوة",
        title: "مركز الدائرة المحيطة بالمثلث",
        mainExpression: "OA = OB = OC = R",
        badgeText: "بالمسطرة والفرجار بدقة 100%",
        narration:
          "في هذا الدرس سنتعلم كيف نجد مركز الدائرة التي تمر بجميع رؤوس المثلث الثلاثة بدقة هندسية كاملة باستخدام المسطرة والمثلث القائم والفرجار.",
        durationSec: 4.5,
      },
      {
        id: "cc_slide_2",
        layout: "geometry_construction",
        theme: "light",
        kicker: "الإنشاء الهندسي الكامل",
        title: "رسم الأعمدة المنصفة والدائرة المحيطة",
        mainExpression: "O = d_1 \\cap d_2",
        badgeText: "OA = OB = OC",
        narration:
          "نرسم المثلث ABC، ثم نطابق المسطرة على الضلع AB ونحدد المنتصف M بحيث AM يساوي MB. باستخدام المثلث القائم نرسم العمود المنصف بزاوية تسعين درجة دقيقة. نكرر نفس الخطوات للضلع BC عند المنتصف N. تتقاطع الأعمدة في المركز O. الآن نصل OA و OB و OC ونجدها متساوية تماماً. أخيراً نثبت الفرجار عند O ونفتحه حتى A ليرسم الدائرة المحيطة التي تمر بدقة بجميع الرؤوس.",
        durationSec: 16,
        visualData: {
          geometryConstruction: buildCircumcenterConstructionData("acute"),
        },
      },
      {
        id: "cc_slide_3",
        layout: "geometry_construction",
        theme: "paper",
        kicker: "الحالة الثانية",
        title: "المثلث قائم الزاوية",
        mainExpression: "O = \\text{منتصف الوتر } BC",
        badgeText: "المركز على الوتر",
        narration:
          "عندما يكون المثلث قائم الزاوية، يقع مركز الدائرة المحيطة O على منتصف الوتر BC تماماً ويكون الوتر قطراً للدائرة المحيطة.",
        durationSec: 8,
        visualData: {
          geometryConstruction: buildCircumcenterConstructionData("right"),
        },
      },
      {
        id: "cc_slide_4",
        layout: "geometry_construction",
        theme: "chalkboard",
        kicker: "الحالة الثالثة",
        title: "المثلث منفرج الزاوية",
        mainExpression: "O \\notin \\triangle ABC",
        badgeText: "المركز خارج المثلث",
        narration:
          "أما في المثلث منفرج الزاوية، فتتقاطع الأعمدة المنصفة خارج المثلث، لذلك يقع المركز O خارج المثلث ومع ذلك يبقى OA يساوي OB يساوي OC بدقة تامة.",
        durationSec: 8,
        visualData: {
          geometryConstruction: buildCircumcenterConstructionData("obtuse"),
        },
      },
    ],
  };
}

export function createAlgebraDemoProject(baseBrand: ChannelBrand): MathProject {
  return {
    id: `demo_algebra_${Date.now()}`,
    title: "حل المعادلة التربيعية خطوة بخطوة",
    category: "algebra",
    aspectRatio: "9:16",
    exportQuality: "1080p",
    hashtags: "#جبر #معادلات #رياضيات",
    description: "شرح بصري متدرج لحل المعادلة x² − 5x + 6 = 0 مع التحليل والتبرير الرياضي لكل خطوة.",
    createdAt: new Date().toISOString(),
    brand: baseBrand,
    slides: [
      {
        id: "alg_1",
        layout: "hero_hook",
        theme: "dark",
        kicker: "جبر • خطوة بخطوة",
        title: "حل المعادلة التربيعية",
        mainExpression: "x^2 - 5x + 6 = 0",
        badgeText: "طريقة التحليل السريع",
        narration: "لحل المعادلة التربيعية اكس مربع ناقص خمسة اكس زائد ستة يساوي صفر، نبحث عن عددين حاصل ضربهما ستة ومجموعهما سالب خمسة.",
        durationSec: 5,
      },
      {
        id: "alg_2",
        layout: "live_solve",
        theme: "light",
        kicker: "الحل المبرّر",
        title: "تحليل العبارة وإيجاد الجذرين",
        mainExpression: "(x - 2)(x - 3) = 0",
        narration: "العددان هما سالب اثنان وسالب ثلاثة. نكتب المعادلة على شكل حاصل ضرب قوسين. نساوي كل قوس بالصفر فنحصل على الجذرين اثنان وثلاثة.",
        durationSec: 10,
        visualData: {
          liveSolveQuestion: "x^2 - 5x + 6 = 0",
          liveSolveSteps: [
            { expr: "x^2 - 5x + 6 = 0", propertyLabel: "المعادلة الأصلية", note: "معامل x² يساوي 1" },
            { expr: "(-2) + (-3) = -5", propertyLabel: "مجموع العددين", note: "(-2) × (-3) = +6" },
            { expr: "(x - 2)(x - 3) = 0", propertyLabel: "التحليل إلى عوامل", note: "خاصية الضرب الصفري" },
            { expr: "x = 2 \\;\\text{أو}\\; x = 3", propertyLabel: "الحل النهائي", isFinalAnswer: true },
          ],
        },
      },
    ],
  };
}

export function createCalculusDemoProject(baseBrand: ChannelBrand): MathProject {
  return {
    id: `demo_calculus_${Date.now()}`,
    title: "الدالة التربيعية والمماس والتكامل",
    category: "algebra",
    aspectRatio: "9:16",
    exportQuality: "1080p",
    hashtags: "#تفاضل #تكامل #رسوم_بيانية",
    description: "رسم بياني دقيق للدالة f(x) = x² مع المماس والمساحة تحت المنحنى.",
    createdAt: new Date().toISOString(),
    brand: baseBrand,
    slides: [
      {
        id: "calc_1",
        layout: "animated_diagram",
        theme: "navy",
        kicker: "الدوال والتفاضل",
        title: "المنحنى والمماس والمساحة تحت المنحنى",
        mainExpression: "f(x) = 0.25x^2, \\; f'(x) = 0.5x",
        badgeText: "رسم بياني حسابي دقيق",
        narration: "نلاحظ منحنى الدالة التربيعية المحسوب رياضياً مع نقطة متحركة ومماس يوضح ميل المنحنى في كل لحظة وتظليل المساحة التكاملية تحته.",
        durationSec: 10,
        visualData: {
          animatedDiagram: {
            showGrid: true,
            showAxes: true,
            xMin: -5,
            xMax: 5,
            yMin: -1,
            yMax: 7,
            functions: [
              {
                expr: "0.25 * x^2",
                label: "f(x)=0.25x²",
                color: "accent",
                drawStart: 0.05,
                drawEnd: 0.4,
                trackDot: true,
                trackFromX: -3,
                trackToX: 3,
                trackStart: 0.35,
                trackEnd: 0.9,
                tangentDot: true,
                fillUnderCurve: true,
                areaFromX: 0,
                areaToX: 3,
              },
            ],
          },
        },
      },
    ],
  };
}

export function createFractionsDemoProject(baseBrand: ChannelBrand): MathProject {
  return {
    id: `demo_fractions_${Date.now()}`,
    title: "جمع الكسور بصرياً",
    category: "tricks",
    aspectRatio: "9:16",
    exportQuality: "1080p",
    hashtags: "#كسور #رياضيات_مبسطة",
    description: "تمثيل بصري لتوحيد وجمع الكسور.",
    createdAt: new Date().toISOString(),
    brand: baseBrand,
    slides: [
      {
        id: "frac_1",
        layout: "fraction_circle",
        theme: "paper",
        kicker: "الكسور والنسب",
        title: "فهم الكسر 3/4 بصرياً",
        mainExpression: "\\frac{1}{2} + \\frac{1}{4} = \\frac{2}{4} + \\frac{1}{4} = \\frac{3}{4}",
        badgeText: "المقام المشترك = 4",
        narration: "لجمع النصف مع الربع نوحد المقامات إلى أربعة، فيصبح النصف ربعين، ومجموع ربعين وربع يساوي ثلاثة أرباع.",
        durationSec: 7,
        visualData: { numerator: 3, denominator: 4 },
      },
    ],
  };
}

export function create3DDemoProject(baseBrand: ChannelBrand): MathProject {
  return {
    id: `demo_3d_${Date.now()}`,
    title: "حجم المخروط ومقطعه ثلاثي الأبعاد",
    category: "geometry",
    aspectRatio: "9:16",
    exportQuality: "1080p",
    hashtags: "#هندسة_فراغية #ثلاثي_الأبعاد",
    description: "مجسم مخروط ثلاثي الأبعاد مع مقطع عرضي وقانون الحجم الدقيق.",
    createdAt: new Date().toISOString(),
    brand: baseBrand,
    slides: [
      {
        id: "d3_1",
        layout: "visual_3d_solid",
        theme: "dark",
        kicker: "الهندسة الفراغية",
        title: "المخروط الدائري القائم",
        mainExpression: "V = \\frac{1}{3}\\pi r^2 h",
        badgeText: "ثلث حجم الأسطوانة",
        narration: "هذا المخروط ثلاثي الأبعاد مع مقطعه العرضي، وحجمه يساوي تماماً ثلث مساحة القاعدة ضرب الارتفاع.",
        durationSec: 9,
        visualData: {
          visual3dSolid: {
            solid: "cone",
            radius: 3,
            height: 6,
            showCrossSection: true,
            showDimensions: true,
            formulaTop: "V = \\frac{1}{3}\\pi r^2 h",
            formulaBottom: "V = \\frac{1}{3}\\pi (3^2)(6) = 18\\pi",
            note: "المقطع الموازي للقاعدة دائرة",
          },
        },
      },
    ],
  };
}
