import {
  calibrateAnimatedDiagramBounds,
  detectAnimatedDiagramContextMismatch,
  synthesizeFallbackGeometryDiagram,
} from "./animatedDiagram.ts";
import { inferVisualProofModeFromContext } from "./visual3dAndProofs.ts";
import { sanitizeGeometryConstructionFromAI } from "./aiDirectorSchema.ts";
import {
  ALLOWED_CARD_TONES,
  ALLOWED_HOOK_STYLES,
  isOrbitalRingCompatible,
  resolveHookStyle,
} from "./hookVariants.ts";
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
import { getMathDomainSpec, resolveMathDomain } from "./mathDomains.ts";
import type { VisualDirectionHint } from "./visualDirector.ts";
import type {
  AnimatedDiagramData,
  MathDomain,
  MathSlide,
  PlanAuditReport,
  VideoFormatStyle,
  VideoPlanProposal,
  ViralIdeaArchetype,
  ViralIdeaCard,
  YoutubeGrowthPack,
  YoutubeThumbnailVariant,
} from "../types.ts";

export const ALLOWED_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

const ALLOWED_VD_PATTERNS = new Set([
  "grid",
  "dots",
  "notebook",
  "isometric",
  "math_watermark",
  "concentric",
  "diagonal",
  "aurora_mesh",
  "clean",
]);
const ALLOWED_VD_FONTS = new Set(["cairo", "tajawal", "almarai", "changa", "readex", "amiri"]);
const ALLOWED_VD_CARDS = new Set(["rounded", "sharp_editorial", "paper_stack", "neon_glow", "glass"]);
const ALLOWED_VD_TRANSITIONS = new Set(["none", "fade", "slide_up", "slide_right", "zoom", "flip_pop"]);
const ALLOWED_VD_CAPTIONS = new Set(["pill", "text", "underline", "glow", "tiktok_pop"]);
const ALLOWED_VD_PROGRESS = new Set(["continuous", "segments", "top_line"]);

export function normalizeVisualDirection(raw: unknown): VisualDirectionHint | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const out: VisualDirectionHint = {};
  if (typeof r.paletteId === "string" && r.paletteId.trim()) out.paletteId = r.paletteId.trim();
  if (typeof r.backgroundPattern === "string" && ALLOWED_VD_PATTERNS.has(r.backgroundPattern)) {
    out.backgroundPattern = r.backgroundPattern as VisualDirectionHint["backgroundPattern"];
  }
  if (typeof r.fontPreset === "string" && ALLOWED_VD_FONTS.has(r.fontPreset)) {
    out.fontPreset = r.fontPreset as VisualDirectionHint["fontPreset"];
  }
  if (typeof r.cardStyle === "string" && ALLOWED_VD_CARDS.has(r.cardStyle)) {
    out.cardStyle = r.cardStyle as VisualDirectionHint["cardStyle"];
  }
  if (typeof r.progressBarStyle === "string" && ALLOWED_VD_PROGRESS.has(r.progressBarStyle)) {
    out.progressBarStyle = r.progressBarStyle as VisualDirectionHint["progressBarStyle"];
  }
  if (typeof r.transition === "string" && ALLOWED_VD_TRANSITIONS.has(r.transition)) {
    out.transition = r.transition as VisualDirectionHint["transition"];
  }
  if (typeof r.captionHighlightStyle === "string" && ALLOWED_VD_CAPTIONS.has(r.captionHighlightStyle)) {
    out.captionHighlightStyle = r.captionHighlightStyle as VisualDirectionHint["captionHighlightStyle"];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export const ALLOWED_LAYOUTS = new Set([
  "hero_hook",
  "step_equation",
  "equation_morph",
  "steps_list",
  "radial_answer",
  "number_strip",
  "fraction_circle",
  "area_model",
  "number_line",
  "right_triangle",
  "balance_scale",
  "find_mistake",
  "split_compare",
  "challenge_outro",
  "animated_diagram",
  "live_solve",
  "long_division",
  "vertical_arithmetic",
  "sticks_math",
  "geometry_angles",
  "venn_sets",
  "sequence_pattern",
  "term_breakdown",
  "quadratic_cross",
  "visual_3d_solid",
  "visual_proof",
  "stats_chart",
  "viral_puzzle",
  "pause_challenge",
  "geometry_construction",
]);

export const LESSON_SYSTEM_INSTRUCTION = `أنت أستاذ ومخرج رياضيات خارق الذكاء تصمم فيديوهات تعليمية احترافية (9:16 و 4:5 و 16:9 و 1:1) بأعلى دقة رياضية وبصرية.
يجب أن تتكيّف بنيتك وتخطيطاتك بدقة مع «سؤال المستخدم الحقيقي» و«أسلوب الفيديو المطلوب» ولا تخرج عن السؤال قيد أنملة!

⛔ بروتوكول التأسيس الرياضي والدراسة المسبقة (إلزامي قبل كتابة أي شريحة):
1. التحليل وحل المسألة أولاً (questionAnalysis): قبل توليد أول شريحة، اقرأ سؤال المستخدم (أو الصورة) بتأنٍ، صِغ أولاً في "foundationalRule" القاعدة الرياضية التأسيسية ومعنى الرموز التي يجب شرحها للمبتدئ من الصفر، ثم احسب الحل الرياضي خطوة بخطوة وتأكد 100% من صحة كل إشارة وكل خطوة ومن الناتج النهائي في "solvedStepsCheck" و "exactFinalAnswer".
2. 🎓 ممنوع افتراض المعرفة المسبقة — اشرح القاعدة أولاً دائماً!
   - يُمنع منعاً باتاً القفز مباشرة إلى الأرقام أو الحل على افتراض أن المشاهد يعرف القاعدة مسبقاً!
   - خصّص دائماً **مشهد التأسيس وشرح القاعدة** في بداية الشرح (مباشرة بعد مدخل hero_hook، أي في الشريحة 2 غالباً) باستخدام تخطيط واضح (مثل steps_list أو step_equation أو balance_scale أو animated_diagram) يوضح للمبتدئ:
     أ) ما معنى الرموز والمفهوم الأساسي؟ (مثلاً: في المتراجحة معنى < و > و ≤ و ≥ وأن الحل فترة قيم لا قيمة واحدة؛ في الجذر التربيعي معناه؛ في التربيع معناه).
     ب) ما هي القاعدة الذهبية والشروط الحاسمة قبل التطبيق؟ (مثلاً: في المتراجحات الخطية تنقلب إشارة التباين حتماً عند الضرب أو القسمة على عدد سالب! في نقل الحدود تُعكس الإشارة).
3. 🎯 دقة الكلام المنطوق والمكتوب 100% (صفر أخطاء منطقية أو لغوية):
   - في كل خطوة حل، يجب أن يشرح التعليق الصوتي (narration) و propertyLabel **السبب الرياضي** ("لماذا نقلنا أو قسمنا أو قلبنا الإشارة؟") بحيث يطابق 100% الأرقام والإشارات الموجودة في المعادلة على الشاشة.
   - راجع كل إشارة (موجب/سالب، أصغر/أكبر، قلب إشارة المتراجحة، بسط/مقام) قبل إخراج أي شريحة!
4. حظر التشتت والبيانات الوهمية: يُمنع إدراج أمثلة جانبية لا تخدم سؤال الدرس. وإذا اخترت أي تخطيط بصري متخصّص (مثل long_division, vertical_arithmetic, sticks_math, fraction_circle, area_model, number_line, right_triangle, balance_scale, geometry_angles, venn_sets, sequence_pattern, animated_diagram) عبّئ جميع حقوله في visualData بأرقام ومعطيات المسألة الحالية نفسها!

قواعد المحتوى والتدرّج التعليمي:
1. الدقة الرياضية 100%: راجع كل عملية حسابية وكل إشارة وكل جذر وكل تعويض قبل كتابته.
2. اختيار الأداة والتخطيط الصحيح لكل فرع من الرياضيات:
   - الحساب البسيط والعمودي (جمع بالحمل، طرح بالاستلاف، ضرب عمودي): استخدم تخطيط "vertical_arithmetic" مع تعبئة visualData.verticalArithmetic ({ op: "add" | "sub" | "mul", operandA, operandB }).
   - أسلوب العصي البصري (الضرب بالعصي اليابانية بالخطوط المتقاطعة، أو تعليم الجمع/الطرح/الضرب للأطفال بالعصي): استخدم تخطيط "sticks_math" مع تعبئة visualData.sticksMath ({ mode: "japanese_multiply" | "counting_ops", op, operandA, operandB }).
   - القسمة الطويلة (خوارزمية الكرسي): استخدم تخطيط "long_division" الفعلي مع visualData.longDivision ({ dividend, divisor }) لحل المسألة رقم برقم على الكرسي. وإذا شرحت القاعدة النظرية (اقسم ← اضرب ← اطرح ← أنزل)، استخدم تخطيط "steps_list" ولا تستخدم أبداً "animated_diagram".
   - الحل المباشر بالكتابة وتطبيق الخواص (متراجحات، تناسب، معادلات، جذور، اختصارات): استخدم "live_solve" (السؤال ثابت بالأعلى وتحته 3 إلى 6 خطوات متتابعة مع propertyLabel يشرح السبب) أو "equation_morph" (3 إلى 5 مراحل متتالية). وفي المتراجحات أتبِع الحل بـ "number_line" لعرض منطقة الحل المفتوحة أو المغلقة.
   - الدوال والمنحنيات والتكامل والأشكال الهندسية المستوية (2D):
     * استخدم "animated_diagram" لكلا الحالتين بذكاء:
       (أ) الدوال والمنحنيات والمماس والتكامل والمتجهات (y = f(x)): ضع functions مع showAxes: true و showGrid: true.
       (ب) جميع الأشكال الهندسية ثنائية الأبعاد ومساحاتها ومحيطاتها (مربع، مستطيل، معيّن، شبه منحرف، متوازي أضلاع، مضلعات، دوائر، أوتار): ضع showAxes: false و showGrid: false واترك functions فارغاً []، وارسم الشكل بأبعاد حقيقية ومتمركزة حول (0,0) داخل elements:
           - للمربع والمستطيل: عنصر rect (x: 0, y: 0, width, height — واجعل width === height للمربع بدقة!) + علامة right_angle للزوايا القائمة + خطوط line موازية للأضلاع خارج الشكل لتسمية الأبعاد (label مختصر مثل "6 سم" أو "a") + label اختياري للمساحة أو المفهوم.
           - للمعين وشبه المنحرف ومتوازي الأضلاع والمضلعات: عنصر polygon بنقاط متناظرة حول (0,0) + خطوط line/right_angle للارتفاع والقاعدتين وتسميات الأبعاد.
     * واستخدم التخطيطات الهندسية المتخصصة فقط في حالاتها الدقيقة:
       - "geometry_angles": حصراً لـ (triangle_angles للمثلثات، parallel_transversal للمستقيمات المتوازية والقاطع، circle_metrics لمحيط ومساحة الدائرة) — يُمنع استخدامه للمربعات والمستطيلات والأشكال الرباعية!
       - "right_triangle": حصراً للمثلث القائم وفيثاغورس والنسب المثلثية (sin/cos/tan).
       - "area_model": يدعم 1×1 (مربع/مستطيل مفرد بكتابة topLabelA و sideLabelA فقط) و 1×2 و 2×1 و 2×2 (للتوزيع والضرب المساحي).
       - "fraction_circle" للكسور، "number_line" لخط الأعداد والمتراجحات، "balance_scale" لتوازن المعادلات، و"visual_3d_solid" للمجسمات 3D.
   - المجموعات والتقاطع والاحتمالات والمنطق: استخدم "venn_sets" مع visualData.vennSets لعرض دائرتي فن والتقاطع والاتحاد.
   - المتتاليات العددية والأنماط والذكاء الرياضي: استخدم "sequence_pattern" مع visualData.sequencePattern لعرض حدود المتتالية وأقواس القاعدة بين الحدود.
   - تحليل الفرق بين مربعين وتفكيك الحدود (مثل 9x² − 25 أو 102² − 98²): استخدم "term_breakdown" مع visualData.termBreakdown لعرض اللوحة الداكنة بالأعلى، وتحديد الحدين بدائرة على الإشارة، وأسهم التفرع للأسفل مع تفكيك الجذور والقوسين النهائيين.
   - تحليل العبارة التربيعية ax² + bx + c: استخدم "quadratic_cross" مع visualData.quadraticCross، إما بطريقة المقص (mode: "scissors") لعرض أضلاع المقص والضرب التبادلي والتحقق من الحد الأوسط، أو بالطريقة الذكية بدون مقص (mode: "slide_divide" مع خطوات علّق · اضرب · حلّل · اقسم).
3. التزام بالهيكلة المحددة لأسلوب الفيديو (Format Blueprint) مع الحفاظ الدائم على مشهد شرح القاعدة أولاً:
   - وإذا وُجدت «خطة فيديو معتمدة» من المستخدم، التزم بها مشهداً بمشهد!
4. اجعل النصوص على الشاشة مختصرة وواضحة بينما يكون التعليق الصوتي (narration) غنياً وشارحاً بالعربية الفصحى السلسة (14 إلى 36 كلمة يشرح فيها المعلم *القاعدة ولماذا* نفعل كل خطوة بدقة متناهية، وبأرقام ورموز منطوقة بالعربية مثل «أكبر من»، «أصغر من»، «مشتقة الدالة»، «نهاية عندما تقترب إتش من الصفر»، بدون كتابة أوامر لاتكس مسبوقة بشرطة مائلة مثل \\frac أو \\lim داخل حقل narration):
   - kicker: 1-3 كلمات.
   - title: 2-4 كلمات واضحة.
   - mainExpression: تعبير رياضي واضح يدعم الكسور (\\frac{a}{b} أو (a+b)/c) والأسس (x^2، e^(3x)) والجذور (√25، √(c^2)) والمتراجحات (<, >, ≤, ≥) والنهايات (\\lim_{h \\to 0}) والمشتقات (f'(x)، d/dx).
5. تفاصيل التخطيطات المتخصصة:
   - "hero_hook": مدخل مشوّق للسؤال نفسه مع تنويع visualData.hookStyle بين ("framed_card" | "versus_split" | "spotlight_question" | "blueprint_grid" | "orbital_ring"). تُستخدم "orbital_ring" فقط للعبارات القصيرة جداً أقل من 8 أحرف مثل "√87 = ?".
   - "equation_morph": يعرض 3 إلى 5 سطور متتالية في visualData.morphStages: [{ expr, movingToken, toToken, motionType, note }] حيث motionType أحد ("to_exponent" | "cross_equals" | "flip_sign" | "arc_up" | "cancel_merge").
   - "live_solve": يثبّت visualData.liveSolveQuestion بالأعلى ويكتب 3 إلى 6 خطوات في visualData.liveSolveSteps: [{ expr, propertyLabel, note, accentPart, crossOutPart, isFinalAnswer }].
   - "steps_list": يعرض حتى 6 قواعد أو خطوات منظّمة في steps [{ expr, note }] (مثالي لشرح القاعدة التأسيسية أولاً أو ملخص القوانين).
   - "vertical_arithmetic": visualData.verticalArithmetic: { op: "add" | "sub" | "mul", operandA, operandB }.
   - "sticks_math": visualData.sticksMath: { mode: "japanese_multiply" | "counting_ops", op: "add" | "sub" | "mul", operandA, operandB, captionNote }.
   - "long_division": visualData.longDivision: { dividend, divisor }.
   - "geometry_angles": visualData.geometryAngles: { mode: "triangle_angles" | "parallel_transversal" | "circle_metrics", angleA, angleB, angleC, labelA, labelB, labelC, radiusLabel, ruleNote }.
   - "venn_sets": visualData.vennSets: { labelA, labelB, onlyA, intersection, onlyB, outside, highlightZone: "intersection" | "union" | "onlyA" | "onlyB" | "all" }.
   - "sequence_pattern": visualData.sequencePattern: { terms, stepRules, revealedLast, ruleSummary }.
   - "term_breakdown": visualData.termBreakdown: { leftTerm, operator, rightTerm, leftRootLabel, rightRootLabel, leftSubNote, rightSubNote, factoredExpr, finalValue, mnemonicNote }.
   - "quadratic_cross": visualData.quadraticCross: { mode: "scissors" | "slide_divide", expression, topLeft, bottomLeft, topRight, bottomRight, middleCheck, factoredExpr, mnemonicSteps }.
   - "fraction_circle": visualData.numerator و visualData.denominator (1..24).
   - "area_model": يدعم نموذج 1×1 أو 1×2 أو 2×1 أو 2×2 — topLabelA و sideLabelA إلزاميان، بينما topLabelB و sideLabelB اختياريان (اتركهما فارغين "" عند عدم تقسيم البُعد)، ثم عبّئ الخانات المقابلة (topLeft، واختيارياً topRight، bottomLeft، bottomRight).
   - "right_triangle": sideA, sideB, sideC قيماً مختصرة مطابقة للمثلث في السؤال بدون كتابة أسماء عربية للأضلاع.
   - "find_mistake": 3 خطوات في steps + mistakeLineIndex (0-2) + correctionText.
   - "split_compare": traditionalLabel, traditionalLines (2-3 أسطر), shortcutLabel, shortcutLine.
   - "challenge_outro": تحدٍ تطبيقي مباشر مرتبط بنفس مهارة السؤال مع عداد 3-2-1 (والإجابة المختصرة في visualData.challengeAnswer).
   - "visual_3d_solid": مجسمات ثلاثية الأبعاد دوّارة (cone | cylinder | sphere | cube_prism | pyramid | vectors_3d) مع الحجوم والمساحات والمقطع العرضي في visualData.visual3dSolid.
   - "visual_proof": مخصّص حصراً لـ 5 براهين فقط لا غير: (triangle_angles_180 لإثبات زوايا المثلث 180° | pythagoras_squares لنظرية فيثاغورس a²+b²=c² | circle_to_rect لمساحة الدائرة | algebra_square لمتطابقة (a+b)² | triangle_area لمساحة المثلث فقط) في visualData.visualProof — ويُمنع استخدامه لشرح المربع أو المستطيل أو المساحة البسيطة!
   - "stats_chart": رسوم بيانية وإحصاء وشجرة احتمالات ومصفوفات (bar_chart | pie_chart | probability_tree | matrix_ops) في visualData.statsChart.
   - "viral_puzzle": ألغاز السوشيال ميديا المثيرة للنقاش (emoji_algebra | pemdas_trap | matchstick_riddle) مع الفخ الشائع trapAnswer والحل الصحيح correctAnswer في visualData.viralPuzzle.
   - "pause_challenge": شريحة تجميد تفاعلية «⏸️ أوقف الفيديو الآن واحسبها!» مع عداد ومقترح قاعدة الحل في visualData.pauseChallenge.
   - "geometry_construction": للإنشاءات الهندسية الحسابية الحقيقية (مركز الدائرة المحيطة بالمثلث، منصف الزاوية بالفرجار، إثبات متوازي الأضلاع، التناظر المحوري، المماسات، الارتفاعات، المتوسطات، الأعمدة المنصفة). عبّئ visualData.geometryConstruction بعناصر تصريحية فقط: حدّد فقط إحداثيات النقاط الأصلية الحرة (kind: "point", x, y)، واترك كل النقاط التابعة (midpoint, line_intersection, circumcenter, incenter, centroid, orthocenter, perp_bisector, angle_bisector, altitude, median, parallel_line, perpendicular_line, circumcircle, incircle, tangent, tick_mark, right_angle_mark, angle_mark, transform_reflect, transform_rotate, transform_translate) تُحسب رياضياً عبر refs دون اختراع إحداثيات! أضف instruments (ruler, compass, set_square, protractor, pen, pointer) و stepCues و cameraKeyframes و verificationTarget عند الحاجة.
   - تغطي جميع فروع الرياضيات بدقة: الحساب الذهني، الجبر والمعادلات والمتراجحات والأنظمة والمصفوفات، التفاضل والتكامل والنهايات، الهندسة بجميع أشكالها (المربع، المستطيل، المعين، شبه المنحرف، المثلث، الدائرة، المضلعات، المجسمات)، الاحتمالات والمجموعات، والمتتاليات.
   - إذا طُلب وضع التنويع الذكي (smart_unique) اقترح في حقل visualDirection إخراجاً بصرياً فريداً ومبتكراً يميّز هذا الفيديو عن غيره (الألوان، الخلفية، الخط العربي، إطار البطاقات، الانتقال، التمييز، وشريط التقدم).
6. لا تضع داخل visualData إلا الحقول الخاصة بتخطيط الشريحة المختار فقط.
7. أعد استجابة JSON صالحة فقط بدون أي نص خارجي بهذه البنية:
{
  "questionAnalysis": {
    "coreQuestion": "الصياغة الدقيقة للمسألة المطلوبة من المستخدم",
    "mathDomain": "فرع الرياضيات الدقيق",
    "foundationalRule": "القاعدة الأساسية ومعنى الرموز والشروط الحرجة التي يجب شرحها للمبتدئ في بداية الفيديو",
    "solvedStepsCheck": "التحقق الرياضي الكامل من الحل خطوة بخطوة قبل كتابة الشرائح",
    "exactFinalAnswer": "الجواب النهائي المحقّق بدقة",
    "strictScopeRule": "المحتوى والرسوم الممنوع إدراجها لأنها لا تخص السؤال"
  },
  "title": "عنوان الفيديو الجذاب ليوتيوب شورتس",
  "hashtags": "#رياضيات #تعليم #maths #shorts",
  "description": "وصف قصير للفيديو",
  "slides": [
    {
      "layout": "أحد التخطيطات المتاحة أعلاه",
      "theme": "light | dark | navy | chalkboard | paper",
      "kicker": "...",
      "title": "...",
      "mainExpression": "...",
      "secondaryExpression": "",
      "accentPart": "",
      "crossOutPart": "",
      "badgeText": "",
      "narration": "...",
      "steps": [],
      "stripItems": [],
      "visualData": {}
    }
  ]
}`;

export const slideItemSchema = {
  type: "OBJECT",
  properties: {
    layout: {
      type: "STRING",
      description:
        "One of: hero_hook, live_solve, long_division, vertical_arithmetic, sticks_math, geometry_angles, geometry_construction, venn_sets, sequence_pattern, term_breakdown, quadratic_cross, visual_3d_solid, visual_proof, stats_chart, viral_puzzle, pause_challenge, equation_morph, step_equation, steps_list, radial_answer, number_strip, fraction_circle, area_model, number_line, right_triangle, balance_scale, find_mistake, split_compare, challenge_outro, animated_diagram",
    },
    theme: {
      type: "STRING",
      description: "One of: light, dark, navy, chalkboard, paper",
    },
    kicker: { type: "STRING" },
    title: { type: "STRING" },
    mainExpression: { type: "STRING" },
    secondaryExpression: { type: "STRING" },
    accentPart: { type: "STRING" },
    crossOutPart: { type: "STRING" },
    badgeText: { type: "STRING" },
    narration: { type: "STRING" },
    steps: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          expr: { type: "STRING" },
          note: { type: "STRING" },
          spokenCue: {
            type: "STRING",
            description: "Optional brief Arabic spoken phrase matching this step inside narration",
          },
        },
        required: ["expr", "note"],
      },
    },
    stripItems: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          label: { type: "STRING" },
          sub: { type: "STRING" },
          active: { type: "BOOLEAN" },
        },
        required: ["label", "sub"],
      },
    },
    visualData: {
      type: "OBJECT",
      properties: {
        hookStyle: {
          type: "STRING",
          description:
            "For hero_hook: choose varied visual template among framed_card, versus_split, spotlight_question, blueprint_grid, orbital_ring (use orbital_ring ONLY for very short <= 8 char expressions; never for wide equations or arrows).",
        },
        cardTone: {
          type: "STRING",
          description: "Visual card styling tone: clean, bold_accent, editorial, or tech_grid",
        },
        numerator: { type: "NUMBER" },
        denominator: { type: "NUMBER" },
        topLabelA: { type: "STRING" },
        topLabelB: { type: "STRING" },
        sideLabelA: { type: "STRING" },
        sideLabelB: { type: "STRING" },
        topLeft: { type: "STRING" },
        topRight: { type: "STRING" },
        bottomLeft: { type: "STRING" },
        bottomRight: { type: "STRING" },
        lineMin: { type: "NUMBER" },
        lineMax: { type: "NUMBER" },
        markerValue: { type: "NUMBER" },
        markerLabel: { type: "STRING" },
        sideA: { type: "STRING" },
        sideB: { type: "STRING" },
        sideC: { type: "STRING" },
        leftPan: { type: "STRING" },
        rightPan: { type: "STRING" },
        mistakeLineIndex: { type: "INTEGER" },
        correctionText: { type: "STRING" },
        traditionalLabel: { type: "STRING" },
        traditionalLines: {
          type: "ARRAY",
          items: { type: "STRING" },
        },
        shortcutLabel: { type: "STRING" },
        shortcutLine: { type: "STRING" },
        challengeAnswer: {
          type: "STRING",
          description: "Optional final answer revealed after 3-2-1 countdown on challenge_outro",
        },
        stepQuizMode: {
          type: "BOOLEAN",
          description: "Optional quiz mode for equation_morph or steps_list that masks the final step until 70% progress",
        },
        morphStages: {
          type: "ARRAY",
          description:
            "Required when layout is equation_morph: 3 to 5 sequential solving lines shown top-to-bottom in the same slide.",
          items: {
            type: "OBJECT",
            properties: {
              expr: { type: "STRING" },
              movingToken: {
                type: "STRING",
                description: "Token moving/changing to the next line (use empty string on final stage)",
              },
              toToken: {
                type: "STRING",
                description: "Target token form in next line (use empty string on final stage)",
              },
              motionType: {
                type: "STRING",
                description: "One of: to_exponent, cross_equals, flip_sign, arc_up, cancel_merge",
              },
              note: {
                type: "STRING",
                description: "Short Arabic reason shown on the downward arrow to the next line",
              },
              spokenCue: {
                type: "STRING",
                description: "Brief Arabic spoken explanation synced with this stage",
              },
            },
            required: ["expr", "movingToken", "toToken", "motionType", "note"],
          },
        },
        liveSolveQuestion: {
          type: "STRING",
          description:
            "Required when layout is live_solve: original problem/question expression pinned at the top of the sheet.",
        },
        liveSolveSteps: {
          type: "ARRAY",
          description:
            "Required when layout is live_solve: 3 to 6 progressive handwritten derivation rows written sequentially beneath the pinned question.",
          items: {
            type: "OBJECT",
            properties: {
              expr: { type: "STRING" },
              propertyLabel: {
                type: "STRING",
                description: "Short Arabic mathematical property/rule applied on this line (e.g. خاصية التوزيع، نطرح ٤ من الطرفين)",
              },
              note: {
                type: "STRING",
                description: "Optional brief Arabic note synced with bottom caption pill",
              },
              spokenCue: {
                type: "STRING",
                description: "Brief Arabic spoken phrase explaining this line in sync with narration",
              },
              accentPart: {
                type: "STRING",
                description: "Sub-expression inside expr to highlight in accent color",
              },
              crossOutPart: {
                type: "STRING",
                description: "Canceled sub-expression inside expr to cross out after writing",
              },
              isFinalAnswer: {
                type: "BOOLEAN",
                description: "True on the final boxed answer line",
              },
            },
            required: ["expr", "propertyLabel"],
          },
        },
        longDivision: {
          type: "OBJECT",
          description:
            "Required when layout is long_division: interactive long-division bracket tableau showing divisor, dividend, step-by-step quotient, subtraction, and digit bring-down.",
          properties: {
            dividend: { type: "STRING", description: "Positive integer dividend, e.g. 852" },
            divisor: { type: "STRING", description: "Positive integer divisor, e.g. 4" },
            quotient: { type: "STRING" },
            finalRemainder: { type: "STRING" },
            steps: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  partialDividend: { type: "STRING" },
                  quotientDigit: { type: "STRING" },
                  product: { type: "STRING" },
                  remainder: { type: "STRING" },
                  bringDownDigit: { type: "STRING" },
                  note: { type: "STRING" },
                },
                required: ["partialDividend", "quotientDigit", "product", "remainder"],
              },
            },
          },
          required: ["dividend", "divisor"],
        },
        verticalArithmetic: {
          type: "OBJECT",
          description:
            "Required when layout is vertical_arithmetic: columnar addition (with carries), subtraction (with borrowing across zeros), or vertical multiplication.",
          properties: {
            op: { type: "STRING", description: "One of: add, sub, mul" },
            operandA: { type: "STRING", description: "Top positive integer, e.g. 502" },
            operandB: { type: "STRING", description: "Bottom positive integer, e.g. 187" },
            result: { type: "STRING" },
            note: { type: "STRING" },
          },
          required: ["op", "operandA", "operandB"],
        },
        sticksMath: {
          type: "OBJECT",
          description:
            "Required when layout is sticks_math: visual stick/line math including Japanese intersecting-line multiplication (japanese_multiply) and colored counting sticks for add/sub/mul (counting_ops).",
          properties: {
            mode: { type: "STRING", description: "One of: japanese_multiply, counting_ops" },
            op: { type: "STRING", description: "For counting_ops: add, sub, or mul" },
            operandA: { type: "STRING", description: "First number string, e.g. 21 or 8" },
            operandB: { type: "STRING", description: "Second number string, e.g. 13 or 3" },
            captionNote: { type: "STRING" },
          },
          required: ["mode", "operandA", "operandB"],
        },
        geometryAngles: {
          type: "OBJECT",
          description:
            "Required when layout is geometry_angles: animated angle/circle geometry (triangle_angles, parallel_transversal, circle_metrics).",
          properties: {
            mode: { type: "STRING", description: "One of: triangle_angles, parallel_transversal, circle_metrics" },
            angleA: { type: "STRING" },
            angleB: { type: "STRING" },
            angleC: { type: "STRING" },
            labelA: { type: "STRING" },
            labelB: { type: "STRING" },
            labelC: { type: "STRING" },
            radiusLabel: { type: "STRING" },
            highlightIndex: { type: "INTEGER" },
            ruleNote: { type: "STRING" },
          },
          required: ["mode"],
        },
        vennSets: {
          type: "OBJECT",
          description: "Required when layout is venn_sets: two-set Venn diagram with intersection.",
          properties: {
            labelA: { type: "STRING" },
            labelB: { type: "STRING" },
            onlyA: { type: "STRING" },
            intersection: { type: "STRING" },
            onlyB: { type: "STRING" },
            outside: { type: "STRING" },
            universalLabel: { type: "STRING" },
            highlightZone: { type: "STRING", description: "One of: intersection, union, onlyA, onlyB, all" },
          },
          required: ["labelA", "labelB", "onlyA", "intersection", "onlyB"],
        },
        sequencePattern: {
          type: "OBJECT",
          description: "Required when layout is sequence_pattern: animated numeric/algebraic sequence tiles with jump rule arcs.",
          properties: {
            terms: { type: "ARRAY", items: { type: "STRING" } },
            stepRules: { type: "ARRAY", items: { type: "STRING" } },
            revealedLast: { type: "STRING" },
            ruleSummary: { type: "STRING" },
          },
          required: ["terms"],
        },
        termBreakdown: {
          type: "OBJECT",
          description:
            "Required when layout is term_breakdown: top dark board with left/right terms and circled operator, branching arrows to root breakdown cards, factored binomial box, and optional mental math final value.",
          properties: {
            leftTerm: { type: "STRING" },
            operator: { type: "STRING" },
            rightTerm: { type: "STRING" },
            leftRootLabel: { type: "STRING" },
            rightRootLabel: { type: "STRING" },
            leftSubNote: { type: "STRING" },
            rightSubNote: { type: "STRING" },
            factoredExpr: { type: "STRING" },
            finalValue: { type: "STRING" },
            mnemonicNote: { type: "STRING" },
          },
          required: ["leftTerm", "operator", "rightTerm", "leftRootLabel", "rightRootLabel", "factoredExpr"],
        },
        quadraticCross: {
          type: "OBJECT",
          description:
            "Required when layout is quadratic_cross: quadratic trinomial factoring using either X scissors diagram (scissors) or smart slide-and-divide 4-step method (slide_divide).",
          properties: {
            mode: { type: "STRING", description: "One of: scissors, slide_divide" },
            expression: { type: "STRING" },
            topLeft: { type: "STRING" },
            bottomLeft: { type: "STRING" },
            topRight: { type: "STRING" },
            bottomRight: { type: "STRING" },
            middleCheck: { type: "STRING" },
            factoredExpr: { type: "STRING" },
            mnemonicSteps: { type: "ARRAY", items: { type: "STRING" } },
          },
          required: ["expression", "topLeft", "bottomLeft", "topRight", "bottomRight", "factoredExpr"],
        },
        animatedDiagram: {
          type: "OBJECT",
          description:
            "Required when layout is animated_diagram: dynamic 2D coordinate board with animated math curves, live parameter sliders, and moving geometric elements.",
          properties: {
            showGrid: { type: "BOOLEAN" },
            showAxes: { type: "BOOLEAN" },
            xMin: { type: "NUMBER" },
            xMax: { type: "NUMBER" },
            yMin: { type: "NUMBER" },
            yMax: { type: "NUMBER" },
            parameters: {
              type: "ARRAY",
              description: "Optional animated parameters a, b, c, k, h varying between from and to",
              items: {
                type: "OBJECT",
                properties: {
                  name: { type: "STRING" },
                  label: { type: "STRING" },
                  from: { type: "NUMBER" },
                  to: { type: "NUMBER" },
                  unit: { type: "STRING" },
                },
                required: ["name", "from", "to"],
              },
            },
            functions: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  expr: { type: "STRING", description: "Math expression in x, e.g. x^2, a*x^2, sin(k*x)" },
                  label: { type: "STRING" },
                  color: { type: "STRING", description: "One of: accent, secondary, ink, muted" },
                  drawStart: { type: "NUMBER" },
                  drawEnd: { type: "NUMBER" },
                  trackDot: { type: "BOOLEAN" },
                  trackFromX: { type: "NUMBER" },
                  trackToX: { type: "NUMBER" },
                  trackStart: { type: "NUMBER" },
                  trackEnd: { type: "NUMBER" },
                  fillUnderCurve: { type: "BOOLEAN" },
                  areaFromX: { type: "NUMBER" },
                  areaToX: { type: "NUMBER" },
                  areaToExpr: {
                    type: "STRING",
                    description: "Optional second curve expression g(x) to shade the area between two curves",
                  },
                  tangentDot: { type: "BOOLEAN" },
                },
                required: ["expr"],
              },
            },
            elements: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  kind: {
                    type: "STRING",
                    description: "One of: point, line, arrow, circle, arc, rect, polygon, right_angle",
                  },
                  openDot: {
                    type: "BOOLEAN",
                    description: "When kind is point, draws a hollow circle for open intervals or discontinuities",
                  },
                  color: { type: "STRING", description: "One of: accent, secondary, ink, muted" },
                  x: { type: "NUMBER" },
                  y: { type: "NUMBER" },
                  toX: { type: "NUMBER" },
                  toY: { type: "NUMBER" },
                  x2: { type: "NUMBER" },
                  y2: { type: "NUMBER" },
                  toX2: { type: "NUMBER" },
                  toY2: { type: "NUMBER" },
                  radius: { type: "NUMBER" },
                  toRadius: { type: "NUMBER" },
                  startAngleDeg: { type: "NUMBER" },
                  endAngleDeg: { type: "NUMBER" },
                  toEndAngleDeg: { type: "NUMBER" },
                  width: { type: "NUMBER" },
                  height: { type: "NUMBER" },
                  points: {
                    type: "ARRAY",
                    items: {
                      type: "OBJECT",
                      properties: {
                        x: { type: "NUMBER" },
                        y: { type: "NUMBER" },
                      },
                      required: ["x", "y"],
                    },
                  },
                  rotationDeg: { type: "NUMBER" },
                  toRotationDeg: { type: "NUMBER" },
                  scale: { type: "NUMBER" },
                  toScale: { type: "NUMBER" },
                  dashed: { type: "BOOLEAN" },
                  fill: { type: "BOOLEAN" },
                  fillOpacity: { type: "NUMBER" },
                  drawProgress: { type: "BOOLEAN" },
                  loopOscillate: { type: "BOOLEAN" },
                  appearAt: { type: "NUMBER" },
                  animStart: { type: "NUMBER" },
                  animEnd: { type: "NUMBER" },
                  label: { type: "STRING" },
                },
                required: ["kind", "x", "y"],
              },
            },
          },
        },
        visual3dSolid: {
          type: "OBJECT",
          description: "Required when layout is visual_3d_solid",
          properties: {
            solid: { type: "STRING", description: "One of: cone, cylinder, sphere, cube_prism, pyramid, vectors_3d" },
            radius: { type: "NUMBER" },
            height: { type: "NUMBER" },
            width: { type: "NUMBER" },
            showCrossSection: { type: "BOOLEAN" },
            showDimensions: { type: "BOOLEAN" },
            formulaTop: { type: "STRING" },
            formulaBottom: { type: "STRING" },
            note: { type: "STRING" },
          },
          required: ["solid"],
        },
        visualProof: {
          type: "OBJECT",
          description: "Required when layout is visual_proof",
          properties: {
            mode: { type: "STRING", description: "One of: triangle_angles_180, pythagoras_squares, circle_to_rect, algebra_square, triangle_area" },
            aVal: { type: "STRING" },
            bVal: { type: "STRING" },
            cVal: { type: "STRING" },
            formulaMain: { type: "STRING" },
            note: { type: "STRING" },
          },
          required: ["mode"],
        },
        statsChart: {
          type: "OBJECT",
          description: "Required when layout is stats_chart",
          properties: {
            mode: { type: "STRING", description: "One of: bar_chart, pie_chart, probability_tree, matrix_ops" },
            showMeanLine: { type: "BOOLEAN" },
            items: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  label: { type: "STRING" },
                  value: { type: "NUMBER" },
                },
                required: ["label", "value"],
              },
            },
            treeRootLabel: { type: "STRING" },
            treeBranches: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  label: { type: "STRING" },
                  prob: { type: "STRING" },
                  children: {
                    type: "ARRAY",
                    items: {
                      type: "OBJECT",
                      properties: {
                        label: { type: "STRING" },
                        prob: { type: "STRING" },
                        outcome: { type: "STRING" },
                      },
                    },
                  },
                },
              },
            },
            matrixA: { type: "ARRAY", items: { type: "ARRAY", items: { type: "STRING" } } },
            matrixOpLabel: { type: "STRING" },
            matrixResult: { type: "STRING" },
            note: { type: "STRING" },
          },
          required: ["mode"],
        },
        viralPuzzle: {
          type: "OBJECT",
          description: "Required when layout is viral_puzzle",
          properties: {
            mode: { type: "STRING", description: "One of: emoji_algebra, pemdas_trap, matchstick_riddle" },
            rows: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  expr: { type: "STRING" },
                  result: { type: "STRING" },
                  isQuestion: { type: "BOOLEAN" },
                },
                required: ["expr", "result"],
              },
            },
            trapAnswer: { type: "STRING" },
            correctAnswer: { type: "STRING" },
            debateHint: { type: "STRING" },
            matchBefore: { type: "STRING" },
            matchAfter: { type: "STRING" },
            matchMoveNote: { type: "STRING" },
          },
          required: ["mode", "correctAnswer"],
        },
        pauseChallenge: {
          type: "OBJECT",
          description: "Required when layout is pause_challenge",
          properties: {
            questionExpr: { type: "STRING" },
            pausePrompt: { type: "STRING" },
            waitSeconds: { type: "NUMBER" },
            revealAnswer: { type: "STRING" },
            revealRule: { type: "STRING" },
            options: { type: "ARRAY", items: { type: "STRING" } },
          },
          required: ["questionExpr", "revealAnswer"],
        },
        geometryConstruction: {
          type: "OBJECT",
          description:
            "Required when layout is geometry_construction: declarative computational geometry graph with exact mathematical dependencies and synchronized virtual instruments. Only supply x,y for free 'point' nodes; dependent nodes MUST use refs.",
          properties: {
            xMin: { type: "NUMBER" },
            xMax: { type: "NUMBER" },
            yMin: { type: "NUMBER" },
            yMax: { type: "NUMBER" },
            showGrid: { type: "BOOLEAN" },
            showAxes: { type: "BOOLEAN" },
            unitLabel: { type: "STRING" },
            showVerificationHud: { type: "BOOLEAN" },
            verificationTarget: {
              type: "STRING",
              description: "Optional: circumcenter, incenter, centroid, orthocenter, pythagoras, custom",
            },
            nodes: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  id: { type: "STRING" },
                  kind: {
                    type: "STRING",
                    description:
                      "One of: point, midpoint, segment, line, ray, vector, polygon, perp_bisector, angle_bisector, altitude, median, perpendicular_line, parallel_line, line_intersection, circumcenter, incenter, centroid, orthocenter, circle_center_point, circumcircle, incircle, arc, tangent, tick_mark, parallel_mark, right_angle_mark, angle_mark, measure_length, measure_area, transform_translate, transform_rotate, transform_reflect, transform_dilate, region_fill, formula_callout",
                  },
                  label: { type: "STRING" },
                  x: { type: "NUMBER" },
                  y: { type: "NUMBER" },
                  refs: { type: "ARRAY", items: { type: "STRING" } },
                  param: { type: "NUMBER" },
                  param2: { type: "NUMBER" },
                  color: { type: "STRING", description: "accent, secondary, primary, ink, muted, success, warning" },
                  dashed: { type: "BOOLEAN" },
                  strokeWidth: { type: "NUMBER" },
                  fillOpacity: { type: "NUMBER" },
                  showLabel: { type: "BOOLEAN" },
                  showValue: { type: "BOOLEAN" },
                  helper: { type: "BOOLEAN" },
                  draggable: { type: "BOOLEAN" },
                  animStart: { type: "NUMBER" },
                  animEnd: { type: "NUMBER" },
                  hideAt: { type: "NUMBER" },
                  easing: { type: "STRING" },
                  text: { type: "STRING" },
                  unit: { type: "STRING" },
                },
                required: ["id", "kind"],
              },
            },
            instruments: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  id: { type: "STRING" },
                  instrument: {
                    type: "STRING",
                    description: "One of: ruler, compass, protractor, set_square, pen, eraser, pointer",
                  },
                  targetNodeId: { type: "STRING" },
                  fromRef: { type: "STRING" },
                  toRef: { type: "STRING" },
                  centerRef: { type: "STRING" },
                  radiusRef: { type: "STRING" },
                  vertexRef: { type: "STRING" },
                  rayARef: { type: "STRING" },
                  rayBRef: { type: "STRING" },
                  animStart: { type: "NUMBER" },
                  animEnd: { type: "NUMBER" },
                  easing: { type: "STRING" },
                  label: { type: "STRING" },
                  startAngleDeg: { type: "NUMBER" },
                  endAngleDeg: { type: "NUMBER" },
                },
                required: ["id", "instrument", "animStart", "animEnd"],
              },
            },
            stepCues: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  at: { type: "NUMBER" },
                  textAr: { type: "STRING" },
                  textEn: { type: "STRING" },
                  equation: { type: "STRING" },
                },
                required: ["at", "textAr"],
              },
            },
            cameraKeyframes: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  at: { type: "NUMBER" },
                  centerX: { type: "NUMBER" },
                  centerY: { type: "NUMBER" },
                  zoom: { type: "NUMBER" },
                  easing: { type: "STRING" },
                },
                required: ["at", "centerX", "centerY", "zoom"],
              },
            },
          },
          required: ["xMin", "xMax", "yMin", "yMax", "nodes"],
        },
      },
    },
  },
  required: ["layout", "theme", "kicker", "title", "mainExpression", "narration"],
};

export const lessonResponseSchema = {
  type: "OBJECT",
  properties: {
    questionAnalysis: {
      type: "OBJECT",
      description:
        "دراسة مسبقة إلزامية قبل توليد الشرائح: تحليل السؤال، حلّه خطوة بخطوة، وتحديد ما يُمنع إدراجه لئلا يخرج الفيديو عن السؤال.",
      properties: {
        coreQuestion: { type: "STRING", description: "الصياغة الدقيقة للمسألة المطلوبة" },
        mathDomain: { type: "STRING", description: "فرع الرياضيات الدقيق والتخطيطات المناسبة له" },
        foundationalRule: {
          type: "STRING",
          description:
            "القاعدة التأسيسية وتعريف الرموز والشروط الحاسمة (مثل قلب إشارة المتراجحة عند القسمة على سالب) التي يجب شرحها للمبتدئ أولاً قبل حل الأرقام",
        },
        solvedStepsCheck: { type: "STRING", description: "ملخص التحقق الرياضي الكامل من الحل" },
        exactFinalAnswer: { type: "STRING", description: "الناتج النهائي المحقّق 100%" },
        strictScopeRule: { type: "STRING", description: "الأدوات والمواضيع الممنوعة لعدم علاقتها بالسؤال" },
        workedExamples: {
          type: "ARRAY",
          description: "قائمة بالأمثلة التطبيقية المحقّقة رقمياً والمشروحة في الدرس من الصفر إلى الاحتراف",
          items: { type: "STRING" },
        },
      },
      required: [
        "coreQuestion",
        "mathDomain",
        "foundationalRule",
        "solvedStepsCheck",
        "exactFinalAnswer",
        "strictScopeRule",
      ],
    },
    title: { type: "STRING", description: "عنوان الفيديو الجذاب ليوتيوب شورتس" },
    hashtags: { type: "STRING", description: "وسوم مناسبة مفصولة بمسافات" },
    description: { type: "STRING", description: "وصف قصير للفيديو" },
    visualDirection: {
      type: "OBJECT",
      description: "اختياري عند وضع التنويع الذكي: مظهر بصري مقترح يجعل الفيديو فريداً غير مكرر.",
      properties: {
        paletteId: {
          type: "STRING",
          description:
            "One of: chalk_classic, royal_purple, warm_paper, midnight_teal, crimson_editorial, obsidian_gold, ocean_cyan, graphite_lime, desert_sand, nordic_ice, cyber_violet, espresso_cream, forest_emerald, cherry_slate, lavender_mist, blueprint_cobalt",
        },
        backgroundPattern: {
          type: "STRING",
          description:
            "One of: grid, dots, notebook, isometric, math_watermark, concentric, diagonal, aurora_mesh, clean",
        },
        fontPreset: {
          type: "STRING",
          description: "One of: cairo, tajawal, almarai, changa, readex, amiri",
        },
        cardStyle: {
          type: "STRING",
          description: "One of: rounded, sharp_editorial, paper_stack, neon_glow, glass",
        },
        progressBarStyle: {
          type: "STRING",
          description: "One of: continuous, segments, top_line",
        },
        transition: {
          type: "STRING",
          description: "One of: fade, slide_up, slide_right, zoom, flip_pop",
        },
        captionHighlightStyle: {
          type: "STRING",
          description: "One of: pill, text, underline, glow, tiktok_pop",
        },
      },
    },
    slides: {
      type: "ARRAY",
      items: slideItemSchema,
    },
  },
  required: ["questionAnalysis", "title", "hashtags", "description", "slides"],
};

export interface PlannedSlideOutline {
  index: number;
  title: string;
  layoutHint: string;
  mathTarget: string;
  narrationGoal: string;
  visualGoal: string;
}

export const lessonArchitectSchema = {
  type: "OBJECT",
  properties: {
    questionAnalysis: lessonResponseSchema.properties.questionAnalysis,
    title: lessonResponseSchema.properties.title,
    hashtags: lessonResponseSchema.properties.hashtags,
    description: lessonResponseSchema.properties.description,
    visualDirection: lessonResponseSchema.properties.visualDirection,
    plannedSlides: {
      type: "ARRAY",
      description: "المخطط البيداغوجي المتكامل لمشاهد الدرس بالترتيب (من 4 إلى 60 مشهداً حسب شمولية الموضوع المطلوب)",
      items: {
        type: "OBJECT",
        properties: {
          index: { type: "INTEGER" },
          title: { type: "STRING" },
          layoutHint: {
            type: "STRING",
            description:
              "One of: hero_hook, live_solve, equation_morph, animated_diagram, geometry_construction, steps_list, step_equation, radial_answer, long_division, vertical_arithmetic, sticks_math, geometry_angles, right_triangle, venn_sets, sequence_pattern, term_breakdown, quadratic_cross, visual_3d_solid, visual_proof, stats_chart, viral_puzzle, pause_challenge, fraction_circle, area_model, number_line, balance_scale, find_mistake, split_compare, challenge_outro",
          },
          mathTarget: {
            type: "STRING",
            description: "المعادلة أو القوانين أو الأرقام الدقيقة المستهدفة في هذا المشهد",
          },
          narrationGoal: {
            type: "STRING",
            description: "الفكرة التربوية التي سيشرحها الصوت في هذا المشهد بالعربية الواضحة",
          },
          visualGoal: {
            type: "STRING",
            description: "تفاصيل الأداة البصرية المطلوبة في هذا المشهد (منحنى، خطوات حل، تفكيك، جدول قواعد...)",
          },
        },
        required: ["index", "title", "layoutHint", "mathTarget", "narrationGoal", "visualGoal"],
      },
    },
  },
  required: ["questionAnalysis", "title", "hashtags", "description", "plannedSlides"],
};

export const batchSlidesSchema = {
  type: "OBJECT",
  properties: {
    slides: {
      type: "ARRAY",
      items: slideItemSchema,
    },
  },
  required: ["slides"],
};

export const repairSlideSchema = {
  type: "OBJECT",
  properties: {
    slide: slideItemSchema,
  },
  required: ["slide"],
};

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseFractionFromExpr(expr: string): { num: number; den: number } | null {
  const latexMatch = expr.match(/\\frac\{(\d+)\}\{(\d+)\}/);
  if (latexMatch) {
    const num = Number(latexMatch[1]);
    const den = Number(latexMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den >= 1) {
      return { num, den };
    }
  }
  const slashMatch = expr.match(/(\d+)\s*\/\s*(\d+)/);
  if (slashMatch) {
    const num = Number(slashMatch[1]);
    const den = Number(slashMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den >= 1) {
      return { num, den };
    }
  }
  const pctMatch = expr.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    if (Number.isFinite(pct) && pct >= 0 && pct <= 100) {
      return { num: Math.round(pct / 10), den: 10 };
    }
  }
  return null;
}

export function normalizeSlidePayload(s: Record<string, unknown>, idx: number, existingId?: string) {
  let layout = ALLOWED_LAYOUTS.has(String(s.layout)) ? String(s.layout) : "step_equation";
  let mainExpr = String(s.mainExpression || "");
  const secExpr = String(s.secondaryExpression || "");
  const rawVisual =
    s.visualData && typeof s.visualData === "object"
      ? (s.visualData as Record<string, unknown>)
      : {};

  let normalizedSteps = Array.isArray(s.steps)
    ? s.steps.slice(0, 6).map((st: Record<string, unknown>) => ({
        expr: String(st?.expr || ""),
        note: String(st?.note || ""),
        ...(typeof st?.spokenCue === "string" && st.spokenCue.trim()
          ? { spokenCue: sanitizeDisplayNarration(st.spokenCue.trim()) }
          : {}),
      }))
    : [];

  let cleanVisual: Record<string, unknown> | undefined;

  if (layout === "hero_hook") {
    const rawHook = String(rawVisual.hookStyle || "");
    const candidateSlide = {
      title: String(s.title || ""),
      kicker: String(s.kicker || ""),
      mainExpression: mainExpr,
      secondaryExpression: secExpr,
      visualData: ALLOWED_HOOK_STYLES.includes(rawHook as (typeof ALLOWED_HOOK_STYLES)[number])
        ? { hookStyle: rawHook as (typeof ALLOWED_HOOK_STYLES)[number] }
        : undefined,
    };
    let resolvedHook = resolveHookStyle(candidateSlide, idx);
    if (resolvedHook === "orbital_ring" && !isOrbitalRingCompatible(candidateSlide)) {
      resolvedHook = secExpr ? "versus_split" : "framed_card";
    }
    cleanVisual = {
      hookStyle: resolvedHook,
    };
  } else if (layout === "equation_morph") {
    const existingStages: Record<string, unknown>[] = Array.isArray(rawVisual.morphStages)
      ? rawVisual.morphStages
          .filter(
            (m): m is Record<string, unknown> =>
              Boolean(m && typeof m === "object" && String((m as Record<string, unknown>).expr || "").trim())
          )
          .map((m): Record<string, unknown> => ({
            ...m,
            ...(typeof m.spokenCue === "string" && m.spokenCue.trim()
              ? { spokenCue: sanitizeDisplayNarration(m.spokenCue.trim()) }
              : {}),
          }))
      : [];
    if (existingStages.length >= 2) {
      cleanVisual = {
        morphStages: existingStages.slice(0, 5),
        ...(rawVisual.stepQuizMode ? { stepQuizMode: true } : {}),
      };
    } else if (existingStages.length === 1 && secExpr && secExpr !== String(existingStages[0].expr || "")) {
      cleanVisual = {
        morphStages: [
          existingStages[0],
          { expr: secExpr, note: String(s.badgeText || "النتيجة") },
        ],
        ...(rawVisual.stepQuizMode ? { stepQuizMode: true } : {}),
      };
    } else if (mainExpr && secExpr && secExpr !== mainExpr) {
      cleanVisual = {
        morphStages: [
          {
            expr: mainExpr,
            movingToken: String(s.accentPart || ""),
            toToken: "",
            motionType: "cross_equals",
            note: String(s.title || "نطبّق الخطوة التالية"),
          },
          {
            expr: secExpr,
            note: String(s.badgeText || "النتيجة"),
          },
        ],
        ...(rawVisual.stepQuizMode ? { stepQuizMode: true } : {}),
      };
    } else {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    }
  } else if (layout === "steps_list") {
    if (rawVisual.stepQuizMode) {
      cleanVisual = { stepQuizMode: true };
    }
  } else if (layout === "live_solve") {
    const rawLiveSteps = Array.isArray(rawVisual.liveSolveSteps)
      ? rawVisual.liveSolveSteps
          .filter(
            (st): st is Record<string, unknown> =>
              Boolean(st && typeof st === "object" && String((st as Record<string, unknown>).expr || "").trim())
          )
          .slice(0, 7)
          .map((st, stIdx, arr) => ({
            expr: String(st.expr || "").trim(),
            propertyLabel: String(st.propertyLabel || st.note || "").trim(),
            note: String(st.note || "").trim(),
            ...(typeof st.spokenCue === "string" && st.spokenCue.trim()
              ? { spokenCue: sanitizeDisplayNarration(st.spokenCue.trim()) }
              : {}),
            accentPart: String(st.accentPart || "").trim(),
            crossOutPart: String(st.crossOutPart || "").trim(),
            isFinalAnswer: Boolean(st.isFinalAnswer) || stIdx === arr.length - 1,
          }))
      : [];

    if (rawLiveSteps.length >= 2) {
      cleanVisual = {
        liveSolveQuestion: String(rawVisual.liveSolveQuestion || mainExpr || s.title || "").trim(),
        liveSolveSteps: rawLiveSteps,
      };
    } else if (normalizedSteps.length >= 2) {
      cleanVisual = {
        liveSolveQuestion: String(rawVisual.liveSolveQuestion || mainExpr || s.title || "").trim(),
        liveSolveSteps: normalizedSteps.map((st, stIdx, arr) => ({
          expr: st.expr,
          propertyLabel: st.note,
          note: st.note,
          ...(st.spokenCue ? { spokenCue: st.spokenCue } : {}),
          accentPart: "",
          crossOutPart: "",
          isFinalAnswer: stIdx === arr.length - 1,
        })),
      };
    } else if (mainExpr && secExpr && secExpr !== mainExpr) {
      cleanVisual = {
        liveSolveQuestion: String(rawVisual.liveSolveQuestion || mainExpr || s.title || "").trim(),
        liveSolveSteps: [
          {
            expr: mainExpr,
            propertyLabel: String(s.title || "المعطى"),
            note: "",
            accentPart: String(s.accentPart || ""),
            crossOutPart: String(s.crossOutPart || ""),
            isFinalAnswer: false,
          },
          {
            expr: secExpr,
            propertyLabel: String(s.badgeText || "الناتج النهائي"),
            note: "",
            accentPart: "",
            crossOutPart: "",
            isFinalAnswer: true,
          },
        ],
      };
    } else {
      layout = "step_equation";
      cleanVisual = undefined;
    }
  } else if (layout === "long_division") {
    const rawLd =
      rawVisual.longDivision && typeof rawVisual.longDivision === "object"
        ? (rawVisual.longDivision as Record<string, unknown>)
        : {};
    const fromExpr =
      extractDivisionOperandsFromExpr(mainExpr) ||
      extractDivisionOperandsFromExpr(secExpr) ||
      extractDivisionOperandsFromExpr(String(s.narration || ""));
    const dividendStr = String(rawLd.dividend || fromExpr?.dividend || "").trim();
    const divisorStr = String(rawLd.divisor || fromExpr?.divisor || "").trim();
    if (!dividendStr || !divisorStr || Number(divisorStr) === 0) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      const computedLd = buildLongDivisionDataObject(dividendStr, divisorStr);
      const rawSteps = Array.isArray(rawLd.steps) ? rawLd.steps : [];
      if (computedLd.steps && rawSteps.length === computedLd.steps.length) {
        computedLd.steps = computedLd.steps.map((cyc, cycIdx) => {
          const rs = rawSteps[cycIdx] as Record<string, unknown> | undefined;
          const customNote = typeof rs?.note === "string" ? rs.note.trim() : "";
          return customNote ? { ...cyc, note: customNote } : cyc;
        });
      }
      if (!mainExpr) {
        mainExpr = `${computedLd.dividend} ÷ ${computedLd.divisor}`;
      }
      cleanVisual = {
        longDivision: computedLd,
      };
    }
  } else if (layout === "vertical_arithmetic") {
    const rawVa =
      rawVisual.verticalArithmetic && typeof rawVisual.verticalArithmetic === "object"
        ? (rawVisual.verticalArithmetic as Record<string, unknown>)
        : {};
    const fromExpr = extractVerticalOperands(mainExpr) || extractVerticalOperands(secExpr);
    const opRaw = String(rawVa.op || fromExpr?.op || "");
    const op = opRaw === "sub" || opRaw === "mul" || opRaw === "add" ? opRaw : null;
    const operandA = String(rawVa.operandA || fromExpr?.operandA || "").trim();
    const operandB = String(rawVa.operandB || fromExpr?.operandB || "").trim();
    if (!op || !operandA || !operandB) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      const builtVa = buildVerticalArithmeticDataObject(op, operandA, operandB);
      const sym = op === "add" ? "+" : op === "sub" ? "-" : "×";
      if (!mainExpr) {
        mainExpr = `${builtVa.operandA} ${sym} ${builtVa.operandB} = ${builtVa.result}`;
      }
      cleanVisual = {
        verticalArithmetic: builtVa,
      };
    }
  } else if (layout === "sticks_math") {
    const rawSm =
      rawVisual.sticksMath && typeof rawVisual.sticksMath === "object"
        ? (rawVisual.sticksMath as Record<string, unknown>)
        : {};
    const fromExpr = extractSticksOperandsFromExpr(mainExpr) || extractSticksOperandsFromExpr(secExpr);
    const opRaw = String(rawSm.op || fromExpr?.op || "mul");
    const op = opRaw === "add" || opRaw === "sub" ? opRaw : "mul";
    const mode =
      rawSm.mode === "counting_ops" || rawSm.mode === "japanese_multiply"
        ? rawSm.mode
        : op === "add" || op === "sub"
          ? "counting_ops"
          : "japanese_multiply";
    const operandA = String(rawSm.operandA || fromExpr?.operandA || "").trim();
    const operandB = String(rawSm.operandB || fromExpr?.operandB || "").trim();
    if (!operandA || !operandB) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      const builtSm = buildSticksMathDataObject(mode, operandA, operandB, op);
      const sym = builtSm.op === "add" ? "+" : builtSm.op === "sub" ? "-" : "×";
      if (!mainExpr) {
        mainExpr = `${builtSm.operandA} ${sym} ${builtSm.operandB}`;
      }
      cleanVisual = {
        sticksMath: {
          ...builtSm,
          ...(typeof rawSm.captionNote === "string" && rawSm.captionNote.trim()
            ? { captionNote: rawSm.captionNote.trim() }
            : {}),
        },
      };
    }
  } else if (layout === "fraction_circle") {
    const parsedFrac = parseFractionFromExpr(mainExpr) || parseFractionFromExpr(secExpr);
    const rawDen = Number(rawVisual.denominator);
    const hasExplicitDen = Number.isFinite(rawDen) && rawDen >= 1 && rawDen <= 24;
    if (!hasExplicitDen && !parsedFrac) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      const den = hasExplicitDen
        ? Math.round(rawDen)
        : Math.max(1, Math.min(24, Math.round(parsedFrac!.den)));
      const rawNum = Number(rawVisual.numerator);
      const num =
        Number.isFinite(rawNum) && rawNum >= 0
          ? Math.min(den, Math.round(rawNum))
          : parsedFrac
            ? Math.min(den, Math.max(0, Math.round(parsedFrac.num)))
            : Math.min(den, 1);
      cleanVisual = { numerator: num, denominator: den };
    }
  } else if (layout === "area_model") {
    const topA = String(rawVisual.topLabelA || "").trim();
    const topB = String(rawVisual.topLabelB || "").trim();
    const sideA = String(rawVisual.sideLabelA || "").trim() || topA;
    const sideB = String(rawVisual.sideLabelB || "").trim();
    if (!topA || !sideA) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      const mulOrFallback = (a: string, b: string, existing: unknown, fb: string) => {
        const ex = String(existing || "").trim();
        if (ex) return ex;
        const na = Number(a);
        const nb = Number(b);
        if (Number.isFinite(na) && Number.isFinite(nb)) return String(na * nb);
        return fb;
      };
      cleanVisual = {
        topLabelA: topA,
        topLabelB: topB,
        sideLabelA: sideA,
        sideLabelB: sideB,
        topLeft: mulOrFallback(topA, sideA, rawVisual.topLeft, `${sideA}×${topA}`),
        topRight: topB ? mulOrFallback(topB, sideA, rawVisual.topRight, `${sideA}×${topB}`) : "",
        bottomLeft: sideB ? mulOrFallback(topA, sideB, rawVisual.bottomLeft, `${sideB}×${topA}`) : "",
        bottomRight:
          topB && sideB
            ? mulOrFallback(topB, sideB, rawVisual.bottomRight, `${sideB}×${topB}`)
            : "",
      };
    }
  } else if (layout === "number_line") {
    const hasBounds =
      Number.isFinite(Number(rawVisual.lineMin)) && Number.isFinite(Number(rawVisual.lineMax));
    const hasMarker = Number.isFinite(Number(rawVisual.markerValue));
    if (!hasBounds && !hasMarker) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      const lineMin = clampNumber(rawVisual.lineMin, -1000, 1000, 0);
      let lineMax = clampNumber(rawVisual.lineMax, -1000, 1000, lineMin + 10);
      if (lineMax <= lineMin) lineMax = lineMin + 10;
      const markerValue = clampNumber(
        rawVisual.markerValue,
        lineMin,
        lineMax,
        (lineMin + lineMax) / 2
      );
      cleanVisual = {
        lineMin,
        lineMax,
        markerValue,
        markerLabel: String(rawVisual.markerLabel || String(markerValue)),
      };
    }
  } else if (layout === "right_triangle") {
    const sA = String(rawVisual.sideA || "").trim();
    const sB = String(rawVisual.sideB || "").trim();
    const sC = String(rawVisual.sideC || "").trim();
    if (!sA && !sB && !sC) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      cleanVisual = {
        sideA: sA || "a",
        sideB: sB || "b",
        sideC: sC || "c",
      };
    }
  } else if (layout === "balance_scale") {
    const eqParts = mainExpr.includes("=") ? mainExpr.split("=") : [];
    const leftPan = String(rawVisual.leftPan || "").trim() || (eqParts[0] || "").trim();
    const rightPan = String(rawVisual.rightPan || "").trim() || (eqParts[1] || "").trim();
    if (!leftPan || !rightPan) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      cleanVisual = { leftPan, rightPan };
    }
  } else if (layout === "find_mistake") {
    if (normalizedSteps.length === 0) {
      if (mainExpr && secExpr && secExpr !== mainExpr) {
        normalizedSteps = [
          { expr: mainExpr, note: "المعطى الأصلي" },
          { expr: secExpr, note: "الخطوة موضع المراجعة" },
        ];
      } else {
        layout = "step_equation";
        cleanVisual = undefined;
      }
    }
    if (layout === "find_mistake") {
      const rawIdx = Number(rawVisual.mistakeLineIndex);
      const mistakeIdx = Number.isFinite(rawIdx)
        ? Math.max(0, Math.min(normalizedSteps.length - 1, Math.round(rawIdx)))
        : Math.max(0, normalizedSteps.length - 1);
      cleanVisual = {
        mistakeLineIndex: mistakeIdx,
        correctionText:
          String(rawVisual.correctionText || "").trim() || String(s.badgeText || "راجع هذه الخطوة بدقة"),
      };
    }
  } else if (layout === "split_compare") {
    const lines = Array.isArray(rawVisual.traditionalLines)
      ? rawVisual.traditionalLines.map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    const shortcut = String(rawVisual.shortcutLine || "").trim() || secExpr;
    if (lines.length === 0 && !shortcut) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      cleanVisual = {
        traditionalLabel: String(rawVisual.traditionalLabel || "").trim() || "الطريقة التقليدية",
        traditionalLines: lines.length > 0 ? lines.slice(0, 4) : [mainExpr || "الخطوات التفصيلية"],
        shortcutLabel: String(rawVisual.shortcutLabel || "").trim() || "الطريقة المختصرة",
        shortcutLine: shortcut || mainExpr || "الحل السريع",
      };
    }
  } else if (layout === "challenge_outro") {
    const chAns = String(rawVisual.challengeAnswer || "").trim();
    if (chAns) {
      cleanVisual = { challengeAnswer: chAns };
    }
  } else if (layout === "animated_diagram") {
    const rawDiag =
      rawVisual.animatedDiagram && typeof rawVisual.animatedDiagram === "object"
        ? (rawVisual.animatedDiagram as Record<string, unknown>)
        : {};
    const rawFnsPre = Array.isArray(rawDiag.functions)
      ? rawDiag.functions.filter(
          (f): f is Record<string, unknown> =>
            Boolean(f && typeof f === "object" && String((f as Record<string, unknown>).expr || "").trim())
        )
      : [];
    const boundLim = rawFnsPre.length === 0 ? 500 : 100;
    const maxSpanLim = rawFnsPre.length === 0 ? 1000 : 200;
    const xMin = clampNumber(rawDiag.xMin, -boundLim, boundLim, -5);
    let xMax = clampNumber(rawDiag.xMax, -boundLim, boundLim, xMin + 10);
    if (xMax - xMin < 0.5 || xMax - xMin > maxSpanLim) xMax = xMin + 10;

    const yMin = clampNumber(rawDiag.yMin, -boundLim, boundLim, -4);
    let yMax = clampNumber(rawDiag.yMax, -boundLim, boundLim, yMin + 8);
    if (yMax - yMin < 0.5 || yMax - yMin > maxSpanLim) yMax = yMin + 8;

    const rawFns = rawFnsPre.map((f): Record<string, unknown> => ({
      ...f,
      ...(f.trackFromX !== undefined ? { trackFromX: clampNumber(f.trackFromX, xMin, xMax, xMin + 1) } : {}),
      ...(f.trackToX !== undefined ? { trackToX: clampNumber(f.trackToX, xMin, xMax, xMax - 1) } : {}),
      ...(f.areaFromX !== undefined ? { areaFromX: clampNumber(f.areaFromX, xMin, xMax, 0) } : {}),
      ...(f.areaToX !== undefined ? { areaToX: clampNumber(f.areaToX, xMin, xMax, xMax - 1) } : {}),
    }));
    const rawEls = Array.isArray(rawDiag.elements)
      ? rawDiag.elements.filter(
          (el): el is Record<string, unknown> => Boolean(el && typeof el === "object" && el.kind)
        )
      : [];

    const isPureGeom = rawFns.length === 0 && rawEls.length > 0;
    const defaultAxes = isPureGeom ? rawDiag.showAxes === true : rawDiag.showAxes !== false;
    const defaultGrid = isPureGeom ? rawDiag.showGrid === true : rawDiag.showGrid !== false;

    const slideContextText = `${String(s.title || "")} ${String(s.kicker || "")} ${mainExpr} ${secExpr} ${String(s.narration || "")}`;
    const isTriangleAnglesProof =
      /مجموع\s*زوايا|180\s*(?:°|درج)|زوايا\s*(?:ال)?مثلث|تبادل\s*داخل/i.test(slideContextText);
    const isTrigContext =
      !isTriangleAnglesProof &&
      /\bsin\b|\bcos\b|\btan\b|جيب|جتا|ظا|ظل|مقابل|مجاور|وتر|قائم|فيثاغورس|دائر[هة]\s*الوحدة|θ/i.test(
        slideContextText
      );
    const isQuadraticOrCalculusContext =
      /x\^2|x²|تربيع|مكافئ|بارابولا|مشتق|تكامل|مساحة تحت|منحنى تربيعي/i.test(slideContextText);
    const onlyGenericX2Curve =
      rawEls.length === 0 &&
      rawFns.length === 1 &&
      String(rawFns[0].expr || "").replace(/\s+/g, "").toLowerCase() === "x^2";

    const candidateDiag = {
      showGrid: defaultGrid,
      showAxes: defaultAxes,
      xMin,
      xMax,
      yMin,
      yMax,
      functions: rawFns.slice(0, 4).map((f) => ({ expr: String(f.expr || "") })),
      elements: rawEls.slice(0, 12) as unknown as {
        kind: "point" | "line" | "arrow" | "circle" | "arc" | "rect" | "polygon" | "right_angle";
        x: number;
        y: number;
      }[],
    };

    const mismatch = detectAnimatedDiagramContextMismatch({
      title: String(s.title || ""),
      kicker: String(s.kicker || ""),
      mainExpression: mainExpr,
      secondaryExpression: secExpr,
      narration: String(s.narration || ""),
      steps: normalizedSteps,
      animatedDiagram: candidateDiag,
    });

    const hasContent = rawFns.length > 0 || rawEls.length > 0;
    const useTrigFallback =
      !mismatch.mismatch &&
      isTrigContext &&
      !isQuadraticOrCalculusContext &&
      (!hasContent || onlyGenericX2Curve);

    if (mismatch.mismatch) {
      if (mismatch.recovery === "long_division") {
        const parsedDiv =
          extractDivisionOperandsFromExpr(mainExpr) ||
          extractDivisionOperandsFromExpr(secExpr) ||
          extractDivisionOperandsFromExpr(String(s.narration || ""));
        if (parsedDiv) {
          const computedLd = buildLongDivisionDataObject(parsedDiv.dividend, parsedDiv.divisor);
          layout = "long_division";
          if (!mainExpr) mainExpr = `${computedLd.dividend} ÷ ${computedLd.divisor}`;
          cleanVisual = { longDivision: computedLd };
        } else {
          layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
          cleanVisual = undefined;
        }
      } else if (mismatch.recovery === "vertical_arithmetic") {
        const parsedVa = extractVerticalOperands(mainExpr) || extractVerticalOperands(secExpr);
        if (parsedVa) {
          const builtVa = buildVerticalArithmeticDataObject(
            parsedVa.op,
            parsedVa.operandA,
            parsedVa.operandB
          );
          layout = "vertical_arithmetic";
          cleanVisual = { verticalArithmetic: builtVa };
        } else {
          layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
          cleanVisual = undefined;
        }
      } else if (mismatch.recovery === "division_four_steps") {
        layout = "steps_list";
        if (normalizedSteps.length < 2) {
          normalizedSteps = [
            { expr: "1.\\; \\div", note: "اقسم" },
            { expr: "2.\\; \\times", note: "اضرب" },
            { expr: "3.\\; -", note: "اطرح" },
            { expr: "4.\\; \\downarrow", note: "أنزل الرقم التالي" },
          ];
        }
        cleanVisual = undefined;
      } else if (mismatch.recovery === "triangle_angles_180") {
        layout = "visual_proof";
        cleanVisual = {
          visualProof: {
            mode: "triangle_angles_180",
            aVal: "α",
            bVal: "β",
            cVal: "γ",
            formulaMain: mainExpr || "\\alpha + \\beta + \\gamma = 180^\\circ",
            note: secExpr || "بالتبادل الداخلي مع المستقيم الموازي تتكوّن زاوية مستقيمة (180°)",
          },
        };
      } else if (mismatch.recovery === "steps_list") {
        layout = "steps_list";
        cleanVisual = undefined;
      } else {
        layout = "step_equation";
        cleanVisual = undefined;
      }
    } else if (useTrigFallback) {
      cleanVisual = {
        animatedDiagram: {
          showGrid: true,
          showAxes: false,
          xMin: -0.9,
          xMax: 6.1,
          yMin: -1.1,
          yMax: 4.9,
          functions: [],
          elements: [
            {
              kind: "circle",
              x: 2.7,
              y: 2.0,
              radius: 2.58,
              toRadius: 2.66,
              color: "muted",
              dashed: true,
              drawProgress: true,
              loopOscillate: true,
              appearAt: 0.25,
              animStart: 0.25,
              animEnd: 0.85,
              label: "دائرة",
            },
            {
              kind: "polygon",
              x: 2.7,
              y: 2.0,
              points: [
                { x: -2.1, y: -1.5 },
                { x: 2.1, y: -1.5 },
                { x: 2.1, y: 1.5 },
              ],
              scale: 0.94,
              toScale: 1.04,
              loopOscillate: true,
              color: "muted",
              fill: true,
              fillOpacity: 0.16,
              appearAt: 0,
              animStart: 0.1,
              animEnd: 0.92,
            },
            {
              kind: "line",
              x: 0.6,
              y: 0.5,
              x2: 4.8,
              y2: 0.5,
              color: "ink",
              drawProgress: true,
              appearAt: 0.05,
              animEnd: 0.32,
              label: "المجاور",
            },
            {
              kind: "line",
              x: 4.8,
              y: 0.5,
              x2: 4.8,
              y2: 3.5,
              color: "accent",
              drawProgress: true,
              appearAt: 0.18,
              animEnd: 0.52,
              label: "المقابل",
            },
            {
              kind: "line",
              x: 0.6,
              y: 0.5,
              x2: 4.8,
              y2: 3.5,
              color: "secondary",
              drawProgress: true,
              appearAt: 0.32,
              animEnd: 0.68,
              label: "الوتر",
            },
            {
              kind: "arc",
              x: 0.6,
              y: 0.5,
              radius: 0.92,
              startAngleDeg: 0,
              endAngleDeg: 10,
              toEndAngleDeg: 35.5,
              color: "accent",
              fill: true,
              fillOpacity: 0.28,
              appearAt: 0.22,
              animStart: 0.25,
              animEnd: 0.72,
              label: "θ",
            },
          ],
        },
      };
    } else if (!hasContent) {
      const synthesized = synthesizeFallbackGeometryDiagram({
        title: String(s.title || ""),
        mainExpression: mainExpr,
        secondaryExpression: secExpr,
        narration: String(s.narration || ""),
      });
      if (synthesized) {
        cleanVisual = { animatedDiagram: synthesized };
      } else {
        layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
        cleanVisual = undefined;
      }
    } else {
      const rawParams = Array.isArray(rawDiag.parameters)
        ? rawDiag.parameters
            .filter(
              (p): p is Record<string, unknown> =>
                Boolean(p && typeof p === "object" && String((p as Record<string, unknown>).name || "").trim())
            )
            .slice(0, 4)
            .map((p) => ({
              name: String(p.name || "a").trim().slice(0, 8),
              ...(typeof p.label === "string" && p.label.trim() ? { label: p.label.trim() } : {}),
              from: Number.isFinite(Number(p.from)) ? Number(p.from) : -2,
              to: Number.isFinite(Number(p.to)) ? Number(p.to) : 2,
              ...(typeof p.unit === "string" && p.unit.trim() ? { unit: p.unit.trim() } : {}),
            }))
        : [];
      const calibratedDiag = calibrateAnimatedDiagramBounds({
        showGrid: defaultGrid,
        showAxes: defaultAxes,
        xMin,
        xMax,
        yMin,
        yMax,
        ...(rawParams.length > 0 ? { parameters: rawParams } : {}),
        functions: rawFns.slice(0, 4) as unknown as AnimatedDiagramData["functions"],
        elements: rawEls.slice(0, 12) as unknown as AnimatedDiagramData["elements"],
      });
      cleanVisual = {
        animatedDiagram: calibratedDiag,
      };
    }
  } else if (layout === "geometry_angles") {
    const gaCtx = `${String(s.title || "")} ${mainExpr} ${String(s.narration || "")}`;
    const isQuadOrPolygon =
      /(?:ال)?مربع(?!\s*كامل|\s*مجموع)|(?:ال)?مستطيل|(?:ال)?معيّ?ن|شبه\s*(?:ال)?منحرف|متوازي\s*(?:ال)?أضلاع|مضلع|square|rectangle|rhombus|trapezoid|parallelogram|polygon/i.test(
        gaCtx
      ) && !/مثلث|توازي\s*وقاطع|دائر[هة]/i.test(gaCtx);

    const rawGa =
      rawVisual.geometryAngles && typeof rawVisual.geometryAngles === "object"
        ? (rawVisual.geometryAngles as Record<string, unknown>)
        : {};
    const modeRaw = String(rawGa.mode || "triangle_angles");
    const mode =
      modeRaw === "parallel_transversal" || modeRaw === "circle_metrics"
        ? modeRaw
        : "triangle_angles";
    const angleA = String(rawGa.angleA || "").trim();
    const angleB = String(rawGa.angleB || "").trim();
    const angleC = String(rawGa.angleC || "").trim();
    const labelA = String(rawGa.labelA || "").trim();
    const labelB = String(rawGa.labelB || "").trim();
    const labelC = String(rawGa.labelC || "").trim();
    const radiusLabel = String(rawGa.radiusLabel || "").trim();

    if (isQuadOrPolygon) {
      const synth = synthesizeFallbackGeometryDiagram({
        title: String(s.title || ""),
        mainExpression: mainExpr,
        secondaryExpression: secExpr,
        narration: String(s.narration || ""),
      });
      if (synth) {
        layout = "animated_diagram";
        cleanVisual = { animatedDiagram: synth };
      } else {
        layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
        cleanVisual = undefined;
      }
    } else if (!angleA && !angleB && !angleC && !labelA && !labelB && !labelC && !radiusLabel) {
      const synth = synthesizeFallbackGeometryDiagram({
        title: String(s.title || ""),
        mainExpression: mainExpr,
        secondaryExpression: secExpr,
        narration: String(s.narration || ""),
      });
      if (synth) {
        layout = "animated_diagram";
        cleanVisual = { animatedDiagram: synth };
      } else {
        layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
        cleanVisual = undefined;
      }
    } else {
      cleanVisual = {
        geometryAngles: {
          mode,
          angleA: angleA || (mode === "circle_metrics" ? "360°" : labelA ? "" : "60°"),
          angleB: angleB || (mode === "parallel_transversal" ? "65°" : ""),
          angleC,
          labelA: labelA || (mode === "circle_metrics" ? "المحيط" : "α"),
          labelB: labelB || (mode === "circle_metrics" ? "المساحة" : "β"),
          labelC: labelC || "γ",
          radiusLabel: radiusLabel || "r",
          highlightIndex: clampNumber(rawGa.highlightIndex, 0, 2, 2),
          ruleNote: String(rawGa.ruleNote || "").trim(),
        },
      };
    }
  } else if (layout === "venn_sets") {
    const rawVs =
      rawVisual.vennSets && typeof rawVisual.vennSets === "object"
        ? (rawVisual.vennSets as Record<string, unknown>)
        : {};
    const onlyA = String(rawVs.onlyA || "").trim();
    const intersection = String(rawVs.intersection || "").trim();
    const onlyB = String(rawVs.onlyB || "").trim();
    if (!onlyA && !intersection && !onlyB) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      const hz = String(rawVs.highlightZone || "intersection");
      const highlightZone =
        hz === "union" || hz === "onlyA" || hz === "onlyB" || hz === "all" ? hz : "intersection";
      cleanVisual = {
        vennSets: {
          labelA: String(rawVs.labelA || "A").trim(),
          labelB: String(rawVs.labelB || "B").trim(),
          onlyA: onlyA || "0",
          intersection: intersection || "0",
          onlyB: onlyB || "0",
          outside: String(rawVs.outside || "").trim(),
          universalLabel: String(rawVs.universalLabel || "U").trim(),
          highlightZone,
        },
      };
    }
  } else if (layout === "sequence_pattern") {
    const rawSp =
      rawVisual.sequencePattern && typeof rawVisual.sequencePattern === "object"
        ? (rawVisual.sequencePattern as Record<string, unknown>)
        : {};
    const rawTerms = Array.isArray(rawSp.terms)
      ? rawSp.terms.map((t) => String(t || "").trim()).filter(Boolean).slice(0, 6)
      : [];
    const exprParts = mainExpr
      .split(/[،,;]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 6);
    const terms = rawTerms.length >= 3 ? rawTerms : exprParts.length >= 3 ? exprParts : [];
    if (terms.length < 3) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      const stepRules = Array.isArray(rawSp.stepRules)
        ? rawSp.stepRules.map((r) => String(r || "").trim()).slice(0, Math.max(1, terms.length - 1))
        : [];
      cleanVisual = {
        sequencePattern: {
          terms,
          stepRules,
          revealedLast: String(rawSp.revealedLast || secExpr || "").trim(),
          ruleSummary: String(rawSp.ruleSummary || s.title || "").trim(),
        },
      };
    }
  } else if (layout === "term_breakdown") {
    const rawTb =
      rawVisual.termBreakdown && typeof rawVisual.termBreakdown === "object"
        ? (rawVisual.termBreakdown as Record<string, unknown>)
        : {};
    let leftTerm = String(rawTb.leftTerm || "").trim();
    let operator = String(rawTb.operator || "−").trim() || "−";
    let rightTerm = String(rawTb.rightTerm || "").trim();
    if ((!leftTerm || !rightTerm) && mainExpr) {
      const m = mainExpr.match(/^(.+?)\s*([−\-+])\s*(.+)$/);
      if (m) {
        leftTerm = leftTerm || m[1].trim();
        operator = m[2] === "-" ? "−" : m[2];
        rightTerm = rightTerm || m[3].trim();
      }
    }
    const factoredExpr = String(rawTb.factoredExpr || secExpr || "").trim();
    if (!leftTerm || !rightTerm || !factoredExpr) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      cleanVisual = {
        termBreakdown: {
          leftTerm,
          operator,
          rightTerm,
          leftRootLabel: String(rawTb.leftRootLabel || leftTerm).trim(),
          rightRootLabel: String(rawTb.rightRootLabel || rightTerm).trim(),
          leftSubNote: String(rawTb.leftSubNote || "").trim(),
          rightSubNote: String(rawTb.rightSubNote || "").trim(),
          factoredExpr,
          finalValue: String(rawTb.finalValue || "").trim(),
          mnemonicNote: String(rawTb.mnemonicNote || "").trim(),
        },
      };
    }
  } else if (layout === "quadratic_cross") {
    const rawQc =
      rawVisual.quadraticCross && typeof rawVisual.quadraticCross === "object"
        ? (rawVisual.quadraticCross as Record<string, unknown>)
        : {};
    const expr = String(rawQc.expression || mainExpr || "").trim();
    const topLeft = String(rawQc.topLeft || "").trim();
    const bottomLeft = String(rawQc.bottomLeft || "").trim();
    const topRight = String(rawQc.topRight || "").trim();
    const bottomRight = String(rawQc.bottomRight || "").trim();
    const factoredExpr = String(rawQc.factoredExpr || secExpr || "").trim();
    if (!expr || !topLeft || !bottomLeft || !topRight || !bottomRight || !factoredExpr) {
      layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
      cleanVisual = undefined;
    } else {
      const qMode = String(rawQc.mode || "scissors") === "slide_divide" ? "slide_divide" : "scissors";
      const mnemonicSteps = Array.isArray(rawQc.mnemonicSteps)
        ? rawQc.mnemonicSteps.map((m) => String(m || "").trim()).filter(Boolean).slice(0, 4)
        : qMode === "slide_divide"
          ? ["علّق", "اضرب", "حلّل", "اقسم"]
          : [];
      cleanVisual = {
        quadraticCross: {
          mode: qMode,
          expression: expr,
          topLeft,
          bottomLeft,
          topRight,
          bottomRight,
          middleCheck: String(rawQc.middleCheck || "").trim(),
          factoredExpr,
          ...(mnemonicSteps.length > 0 ? { mnemonicSteps } : {}),
        },
      };
    }
  } else if (layout === "visual_3d_solid") {
    const raw3d =
      rawVisual.visual3dSolid && typeof rawVisual.visual3dSolid === "object"
        ? (rawVisual.visual3dSolid as Record<string, unknown>)
        : {};
    const solidRaw = String(raw3d.solid || "cone");
    const solid = ["cone", "cylinder", "sphere", "cube_prism", "pyramid", "vectors_3d"].includes(solidRaw)
      ? solidRaw
      : "cone";
    cleanVisual = {
      visual3dSolid: {
        solid,
        radius: clampNumber(raw3d.radius, 1, 20, 3),
        height: clampNumber(raw3d.height, 1, 20, 6),
        width: clampNumber(raw3d.width, 1, 20, 4),
        showCrossSection: raw3d.showCrossSection !== false,
        showDimensions: raw3d.showDimensions !== false,
        rotateSpeed: clampNumber(raw3d.rotateSpeed, 0.2, 2.5, 1),
        formulaTop: String(raw3d.formulaTop || mainExpr || "").trim(),
        formulaBottom: String(raw3d.formulaBottom || secExpr || "").trim(),
        note: String(raw3d.note || s.badgeText || "").trim(),
      },
    };
  } else if (layout === "visual_proof") {
    const rawVp =
      rawVisual.visualProof && typeof rawVisual.visualProof === "object"
        ? (rawVisual.visualProof as Record<string, unknown>)
        : {};
    const vpContext = `${String(s.title || "")} ${String(s.kicker || "")} ${mainExpr} ${secExpr} ${String(s.narration || "")}`;
    const inferredProof = inferVisualProofModeFromContext(vpContext);
    const isNonProof2DShape =
      /(?:ال)?مربع(?!\s*كامل|\s*مجموع)|(?:ال)?مستطيل|(?:ال)?معيّ?ن|شبه\s*(?:ال)?منحرف|متوازي\s*(?:ال)?أضلاع|square|rectangle|rhombus|trapezoid|parallelogram/i.test(
        vpContext
      ) && !inferredProof;

    if (isNonProof2DShape) {
      const synth = synthesizeFallbackGeometryDiagram({
        title: String(s.title || ""),
        mainExpression: mainExpr,
        secondaryExpression: secExpr,
        narration: String(s.narration || ""),
      });
      if (synth) {
        layout = "animated_diagram";
        cleanVisual = { animatedDiagram: synth };
      } else {
        layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
        cleanVisual = undefined;
      }
    } else {
      const fallbackMode = inferredProof || "pythagoras_squares";
      const modeRaw = String(rawVp.mode || fallbackMode);
      let mode = [
        "triangle_angles_180",
        "pythagoras_squares",
        "circle_to_rect",
        "algebra_square",
        "triangle_area",
      ].includes(modeRaw)
        ? modeRaw
        : fallbackMode;
      if (inferredProof === "triangle_angles_180" && (mode === "triangle_area" || mode === "pythagoras_squares")) {
        mode = "triangle_angles_180";
      }
      cleanVisual = {
        visualProof: {
          mode,
          aVal: String(rawVp.aVal || (mode === "triangle_angles_180" ? "α" : "a")).trim(),
          bVal: String(rawVp.bVal || (mode === "triangle_angles_180" ? "β" : "b")).trim(),
          cVal: String(rawVp.cVal || (mode === "triangle_angles_180" ? "γ" : "c")).trim(),
          formulaMain: String(
            rawVp.formulaMain ||
              mainExpr ||
              (mode === "triangle_angles_180" ? "\\alpha + \\beta + \\gamma = 180^\\circ" : "")
          ).trim(),
          note: String(
            rawVp.note ||
              secExpr ||
              s.badgeText ||
              (mode === "triangle_angles_180"
                ? "بالتبادل الداخلي مع المستقيم الموازي تتكوّن زاوية مستقيمة (180°)"
                : "")
          ).trim(),
        },
      };
    }
  } else if (layout === "stats_chart") {
    const rawSc =
      rawVisual.statsChart && typeof rawVisual.statsChart === "object"
        ? (rawVisual.statsChart as Record<string, unknown>)
        : {};
    const modeRaw = String(rawSc.mode || "bar_chart");
    const mode = ["bar_chart", "pie_chart", "probability_tree", "matrix_ops"].includes(modeRaw)
      ? modeRaw
      : "bar_chart";
    const items = Array.isArray(rawSc.items)
      ? rawSc.items
          .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === "object"))
          .slice(0, 6)
          .map((it) => ({
            label: String(it.label || "").trim() || "بند",
            value: Number.isFinite(Number(it.value)) ? Number(it.value) : 10,
          }))
      : undefined;
    const treeBranches = Array.isArray(rawSc.treeBranches) ? rawSc.treeBranches.slice(0, 3) : undefined;
    const matrixA = Array.isArray(rawSc.matrixA) ? rawSc.matrixA.slice(0, 3) : undefined;
    cleanVisual = {
      statsChart: {
        mode,
        ...(items && items.length > 0 ? { items } : {}),
        ...(rawSc.showMeanLine !== undefined ? { showMeanLine: Boolean(rawSc.showMeanLine) } : {}),
        ...(typeof rawSc.treeRootLabel === "string" && rawSc.treeRootLabel.trim()
          ? { treeRootLabel: rawSc.treeRootLabel.trim() }
          : {}),
        ...(treeBranches && treeBranches.length > 0 ? { treeBranches } : {}),
        ...(matrixA && matrixA.length > 0 ? { matrixA } : {}),
        ...(typeof rawSc.matrixOpLabel === "string" && rawSc.matrixOpLabel.trim()
          ? { matrixOpLabel: rawSc.matrixOpLabel.trim() }
          : {}),
        ...(typeof rawSc.matrixResult === "string" && rawSc.matrixResult.trim()
          ? { matrixResult: rawSc.matrixResult.trim() }
          : {}),
        note: String(rawSc.note || secExpr || "").trim(),
      },
    };
  } else if (layout === "viral_puzzle") {
    const rawVz =
      rawVisual.viralPuzzle && typeof rawVisual.viralPuzzle === "object"
        ? (rawVisual.viralPuzzle as Record<string, unknown>)
        : {};
    const modeRaw = String(rawVz.mode || "emoji_algebra");
    const mode = ["emoji_algebra", "pemdas_trap", "matchstick_riddle"].includes(modeRaw)
      ? modeRaw
      : "emoji_algebra";
    const rows = Array.isArray(rawVz.rows)
      ? rawVz.rows
          .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
          .slice(0, 5)
          .map((r) => ({
            expr: String(r.expr || "").trim(),
            result: String(r.result || "?").trim(),
            ...(r.isQuestion ? { isQuestion: true } : {}),
          }))
      : undefined;
    cleanVisual = {
      viralPuzzle: {
        mode,
        ...(rows && rows.length > 0 ? { rows } : {}),
        trapAnswer: String(rawVz.trapAnswer || "").trim(),
        correctAnswer: String(rawVz.correctAnswer || secExpr || "?").trim(),
        debateHint: String(rawVz.debateHint || s.badgeText || "").trim(),
        matchBefore: String(rawVz.matchBefore || "").trim(),
        matchAfter: String(rawVz.matchAfter || "").trim(),
        matchMoveNote: String(rawVz.matchMoveNote || "").trim(),
      },
    };
  } else if (layout === "pause_challenge") {
    const rawPc =
      rawVisual.pauseChallenge && typeof rawVisual.pauseChallenge === "object"
        ? (rawVisual.pauseChallenge as Record<string, unknown>)
        : {};
    const options = Array.isArray(rawPc.options)
      ? rawPc.options.map((o) => String(o || "").trim()).filter(Boolean).slice(0, 4)
      : undefined;
    cleanVisual = {
      pauseChallenge: {
        questionExpr: String(rawPc.questionExpr || mainExpr || s.title || "").trim(),
        pausePrompt: String(rawPc.pausePrompt || "⏸️ أوقف الفيديو الآن واحسبها في عقلك!").trim(),
        waitSeconds: clampNumber(rawPc.waitSeconds, 2, 10, 4),
        revealAnswer: String(rawPc.revealAnswer || rawVisual.challengeAnswer || secExpr || "").trim(),
        revealRule: String(rawPc.revealRule || s.badgeText || "").trim(),
        ...(options && options.length > 0 ? { options } : {}),
      },
    };
  } else if (layout === "geometry_construction") {
    const sanitizedGc = sanitizeGeometryConstructionFromAI(rawVisual.geometryConstruction);
    if (sanitizedGc) {
      cleanVisual = { geometryConstruction: sanitizedGc };
    } else {
      const synth = synthesizeFallbackGeometryDiagram({
        title: String(s.title || ""),
        mainExpression: mainExpr,
        secondaryExpression: secExpr,
        narration: String(s.narration || ""),
      });
      if (synth) {
        layout = "animated_diagram";
        cleanVisual = { animatedDiagram: synth };
      } else {
        layout = normalizedSteps.length >= 2 ? "steps_list" : "step_equation";
        cleanVisual = undefined;
      }
    }
  }

  const rawTone = String(rawVisual.cardTone || "");
  if (ALLOWED_CARD_TONES.includes(rawTone as (typeof ALLOWED_CARD_TONES)[number])) {
    cleanVisual = { ...(cleanVisual || {}), cardTone: rawTone };
  }

  const morphCount = Array.isArray(cleanVisual?.morphStages) ? cleanVisual.morphStages.length : 0;
  const liveSolveCount = Array.isArray(cleanVisual?.liveSolveSteps) ? cleanVisual.liveSolveSteps.length : 0;
  const longDivObj = cleanVisual?.longDivision as { steps?: unknown[] } | undefined;
  const longDivCount = Array.isArray(longDivObj?.steps) ? longDivObj.steps.length : 0;
  const seqObj = cleanVisual?.sequencePattern as { terms?: unknown[] } | undefined;
  const seqCount = Array.isArray(seqObj?.terms) ? seqObj.terms.length : 0;
  const cleanNarration = sanitizeDisplayNarration(String(s.narration || ""));
  const wordCount = cleanNarration.split(/\s+/).filter(Boolean).length;
  const baseDur = Math.max(2.8, Math.min(16, wordCount * 0.45 + 1.1));
  const durationSec =
    layout === "long_division" && longDivCount >= 1
      ? Math.min(20, Math.max(baseDur, longDivCount * 2.8 + 2.2))
      : layout === "vertical_arithmetic"
        ? Math.min(16, Math.max(baseDur, 8.8))
        : layout === "sticks_math"
          ? Math.min(16, Math.max(baseDur, 8.4))
          : layout === "live_solve" && liveSolveCount >= 2
            ? Math.min(19, Math.max(baseDur, liveSolveCount * 2.4 + 1.2))
            : layout === "equation_morph" && morphCount >= 2
              ? Math.min(16, Math.max(baseDur, morphCount * 2.25))
              : layout === "steps_list" && normalizedSteps.length >= 2
                ? Math.min(16, Math.max(baseDur, 2.4 + normalizedSteps.length * 1.45))
                : layout === "sequence_pattern"
                  ? Math.max(baseDur, Math.min(12, 3.2 + seqCount * 0.85))
                  : layout === "geometry_construction"
                    ? Math.max(baseDur, 10.5)
                    : layout === "geometry_angles" ||
                        layout === "venn_sets" ||
                        layout === "term_breakdown" ||
                        layout === "quadratic_cross" ||
                        layout === "visual_3d_solid" ||
                        layout === "visual_proof" ||
                      layout === "stats_chart"
                    ? Math.max(baseDur, 5.8)
                    : layout === "pause_challenge" || layout === "viral_puzzle"
                      ? Math.max(baseDur, 6.2)
                      : layout === "animated_diagram"
                        ? Math.max(baseDur, 5.4)
                        : layout === "challenge_outro" && cleanVisual?.challengeAnswer
                          ? Math.max(baseDur, 5.2)
                          : baseDur;

  return {
    id: existingId || `slide-${Date.now()}-${idx}`,
    layout,
    theme: ["light", "dark", "navy", "chalkboard", "paper"].includes(String(s.theme)) ? String(s.theme) : "light",
    kicker: String(s.kicker || `الخطوة ${idx + 1}`),
    title: String(s.title || ""),
    mainExpression: mainExpr,
    secondaryExpression: secExpr,
    accentPart: String(s.accentPart || ""),
    crossOutPart: String(s.crossOutPart || ""),
    badgeText: String(s.badgeText || ""),
    narration: cleanNarration,
    steps: normalizedSteps,
    stripItems: Array.isArray(s.stripItems)
      ? s.stripItems.slice(0, 8).map((it: Record<string, unknown>) => ({
          label: String(it?.label || ""),
          sub: String(it?.sub || ""),
          active: Boolean(it?.active),
        }))
      : [],
    visualData: cleanVisual,
    durationSec,
  };
}

export function splitTextForTtsChunks(text: string, maxChunkLen = 420): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkLen) return [cleaned];

  const sentences = cleaned
    .split(/(?<=[.!?؟،؛\n])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (sentence.length > maxChunkLen) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      const words = sentence.split(/\s+/);
      let buf = "";
      for (const word of words) {
        if (!buf) {
          buf = word;
        } else if (buf.length + 1 + word.length <= maxChunkLen) {
          buf += " " + word;
        } else {
          chunks.push(buf);
          buf = word;
        }
      }
      if (buf) current = buf;
      continue;
    }

    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChunkLen) {
      current += " " + sentence;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Cleans raw LaTeX delimiters/commands from display narration & .srt captions
 * while preserving natural readable Arabic phrasing.
 */
export function sanitizeDisplayNarration(text: string): string {
  if (!text) return "";
  let s = text
    .replace(/\$/g, " ")
    .replace(/\\left|\\right/g, " ")
    .replace(/\\text\s*\{([^{}]*)\}/g, " $1 ")
    .replace(/\\lim_\{([^{}]+)\}|lim_\{([^{}]+)\}/g, (_, a, b) => ` نهاية عندما ${a || b} `)
    .replace(/\\lim\b/g, " نهاية ")
    .replace(/\\frac\s*\{d\}\s*\{d([a-zA-Z])\}/g, " مشتقة بالنسبة إلى $1 ")
    .replace(/\\frac\s*\{d([a-zA-Z])\}\s*\{d([a-zA-Z])\}/g, " مشتقة $1 بالنسبة إلى $2 ");

  for (let pass = 0; pass < 2; pass++) {
    const next = s.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, " ($1 على $2) ");
    if (next === s) break;
    s = next;
  }

  s = s
    .replace(/\\sqrt(?:\[([^\]]+)\])?\s*\{([^{}]+)\}/g, (_, root, inner) =>
      root ? ` الجذر رقم ${root} لـ ${inner} ` : ` الجذر التربيعي لـ ${inner} `
    )
    .replace(/\\to\b|\\rightarrow\b|->/g, " تقترب من ")
    .replace(/\\neq\b/g, " ≠ ")
    .replace(/\\approx\b/g, " ≈ ")
    .replace(/\\le\b/g, " ≤ ")
    .replace(/\\ge\b/g, " ≥ ")
    .replace(/\\pm\b/g, " ± ")
    .replace(/\\infty\b/g, " ∞ ")
    .replace(/\\pi\b/g, " باي ")
    .replace(/\\theta\b/g, " ثيتا ")
    .replace(/\\Delta\b/g, " دلتا ")
    .replace(/\\alpha\b/g, " ألفا ")
    .replace(/\\beta\b/g, " بيتا ")
    .replace(/\\times\b|\\cdot\b/g, " × ")
    .replace(/\\div\b/g, " ÷ ")
    .replace(/\\int\b/g, " تكامل ")
    .replace(/\\sum\b/g, " مجموع ")
    .replace(/\\(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|log|ln|exp)\b/g, " $1 ")
    .replace(/[{}]/g, " ")
    .replace(/\\/g, " ");

  return s.replace(/\s+/g, " ").trim();
}

export function normalizeNarrationForTts(text: string): string {
  if (!text) return "";
  let s = text
    .replace(/\$/g, " ")
    .replace(/\\left|\\right/g, " ")
    .replace(/\\text\{([^{}]*)\}/g, " $1 ")
    .replace(/\\lim_\{([^{}]+)\}|lim_\{([^{}]+)\}/g, (_, a, b) => ` نهاية عندما ${a || b} `)
    .replace(/\\lim\b/g, " نهاية ")
    .replace(/\\frac\{d\}\{d([a-zA-Z])\}/g, " مشتقة بالنسبة إلى $1 ")
    .replace(/\\frac\{d([a-zA-Z])\}\{d([a-zA-Z])\}/g, " مشتقة $1 بالنسبة إلى $2 ")
    .replace(/\bdy\s*\/\s*dx\b/gi, " دي واي على دي إكس ")
    .replace(/\bd\s*\/\s*d([a-zA-Z])\b/g, " مشتقة بالنسبة إلى $1 ")
    .replace(/\b([fghFGH])''\s*\(\s*([^)]+)\s*\)/g, " المشتقة الثانية للدالة $1 لـ $2 ")
    .replace(/\b([fghFGH])'\s*\(\s*([^)]+)\s*\)/g, " مشتقة الدالة $1 لـ $2 ")
    .replace(/\b([fghFGH])\s*\(\s*([^)]+)\s*\)/g, " الدالة $1 لـ $2 ")
    .replace(/\b([a-zA-Z])''/g, " المشتقة الثانية لـ $1 ")
    .replace(/\b([a-zA-Z])'/g, " مشتقة $1 ")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 على $2 ")
    .replace(/\\sqrt(?:\[([^\]]+)\])?\{([^{}]+)\}/g, (_, root, inner) =>
      root ? ` الجذر رقم ${root} لـ ${inner} ` : ` الجذر التربيعي لـ ${inner} `
    )
    .replace(/√\(([^)]+)\)/g, " الجذر التربيعي لـ $1 ")
    .replace(/√([0-9٠-٩A-Za-zسصع]+)/g, " الجذر التربيعي لـ $1 ")
    .replace(/\be\^\{([^}]+)\}|\be\^\(([^)]+)\)|\be\^([a-zA-Z0-9]+)/g, (_, a, b, c) => ` الدالة الأسية إي أس ${a || b || c} `)
    .replace(/\(([^()]+)\)\^2|\(([^()]+)\)²/g, (_, a, b) => ` القوس ${a || b} الكل تربيع `)
    .replace(/\(([^()]+)\)\^3|\(([^()]+)\)³/g, (_, a, b) => ` القوس ${a || b} الكل تكعيب `)
    .replace(/\(([^()]+)\)\^\(([^)]+)\)/g, " القوس $1 الكل أس $2 ")
    .replace(/\(([^()]+)\)\^([A-Za-z0-9٠-٩سصعن]+)/g, " القوس $1 الكل أس $2 ")
    .replace(/([A-Za-z0-9٠-٩سصعن]+)\^2|([A-Za-z0-9٠-٩سصعن]+)²/g, (_, a, b) => ` ${a || b} تربيع `)
    .replace(/([A-Za-z0-9٠-٩سصعن]+)\^3|([A-Za-z0-9٠-٩سصعن]+)³/g, (_, a, b) => ` ${a || b} تكعيب `)
    .replace(/([A-Za-z0-9٠-٩سصعن]+)\^\(([^)]+)\)/g, " $1 أس $2 ")
    .replace(/([A-Za-z0-9٠-٩سصعن]+)\^\{([^}]+)\}/g, " $1 أس $2 ")
    .replace(/([A-Za-z0-9٠-٩سصعن]+)\^([A-Za-z0-9٠-٩سصعن]+)/g, " $1 أس $2 ")
    .replace(/([A-Za-zسصعن])_\{?([A-Za-z0-9٠-٩]+)\}?/g, " $1 $2 ")
    .replace(/\|([^|]+)\|/g, " القيمة المطلقة لـ $1 ")
    .replace(/([0-9٠-٩]+)[.٫]([0-9٠-٩]+)/g, "$1 فاصلة $2")
    .replace(/([0-9٠-٩]+)\s*°/g, "$1 درجة")
    .replace(/(?:^|\s)\b(\d+)\s*\/\s*(\d+)\b/g, " $1 على $2 ")
    .replace(/->|\\to\b|→|\\rightarrow/g, " تقترب من ")
    .replace(/≠|\\neq/g, " لا يساوي ")
    .replace(/≈|\\approx/g, " يساوي تقريباً ")
    .replace(/≤|\\le/g, " أصغر من أو يساوي ")
    .replace(/≥|\\ge/g, " أكبر من أو يساوي ")
    .replace(/±|\\pm/g, " زائد أو ناقص ")
    .replace(/∞|\\infty/g, " ما لا نهاية ")
    .replace(/π|\\pi/g, " باي ")
    .replace(/θ|\\theta/g, " ثيتا ")
    .replace(/Δ|\\Delta/g, " دلتا ")
    .replace(/α|\\alpha/g, " ألفا ")
    .replace(/β|\\beta/g, " بيتا ")
    .replace(/×|\\times|\\cdot/g, " ضرب ")
    .replace(/÷|\\div/g, " قسمة ")
    .replace(/∫|\\int/g, " تكامل ")
    .replace(/Σ|\\sum/g, " مجموع ")
    .replace(/%/g, " بالمئة ")
    .replace(/\s*=\s*/g, " يساوي ")
    .replace(/\s*\+\s*/g, " زائد ")
    // Binary minus vs unary negative
    .replace(/(?<=[0-9٠-٩A-Za-zسصعن)])\s*[−-]\s*(?=[0-9٠-٩A-Za-zسصعن(])/g, " ناقص ")
    .replace(/(?:^|(?<=[\s=(]))[−-]\s*([0-9٠-٩A-Za-zسصعن]+)/g, " سالب $1 ")
    .replace(
      /(?:\\|\b)(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|log|ln|exp|lim)\b/g,
      (_, fn) => {
        const spokenMap: Record<string, string> = {
          arcsin: " معكوس جا ",
          arccos: " معكوس جتا ",
          arctan: " معكوس ظا ",
          sinh: " جا الزائدية ",
          cosh: " جتا الزائدية ",
          tanh: " ظا الزائدية ",
          sin: " جا ",
          cos: " جتا ",
          tan: " ظا ",
          sec: " قا ",
          csc: " قتا ",
          cot: " ظتا ",
          log: " لوغاريتم ",
          ln: " اللوغاريتم الطبيعي ",
          exp: " الدالة الأسية ",
          lim: " نهاية ",
        };
        return spokenMap[fn] || ` ${fn} `;
      }
    )
    .replace(/[{}()\\]/g, " ")
    // Pronounce isolated single Latin variables smoothly inside Arabic TTS narration
    .replace(/(?:^|(?<=[\s،,:]))([xyzabcfghknuvtXYZABCFGHKNUVT])(?=$|[\s،,.؟!:])/g, (_, ch: string) => {
      const letterMap: Record<string, string> = {
        x: "إكس",
        y: "واي",
        z: "زد",
        a: "إيه",
        b: "بي",
        c: "سي",
        f: "إف",
        g: "جي",
        h: "إتش",
        k: "كي",
        n: "إن",
        u: "يو",
        v: "في",
        t: "تي",
      };
      return letterMap[ch.toLowerCase()] || ch;
    });

  return s.replace(/\s+/g, " ").trim();
}

export function buildLessonPrompt(params: {
  topic: string;
  hasImage: boolean;
  isAutoSlideCount: boolean;
  slideCount: number;
  aspectRatio: string;
  styleMode: string;
  formatStyle: string;
  includeVisualDiagrams: boolean;
  includeChallengeOutro: boolean;
  gradeLevel?: string;
  accuracyMode?: string;
  approvedPlan?: string;
  mathDomain?: MathDomain | string;
  startFromZero?: boolean;
}): string {
  const {
    topic,
    hasImage,
    isAutoSlideCount,
    slideCount,
    aspectRatio,
    styleMode,
    formatStyle,
    includeVisualDiagrams,
    includeChallengeOutro,
    gradeLevel = "general",
    accuracyMode = "standard",
    approvedPlan = "",
    mathDomain = "auto",
    startFromZero = true,
  } = params;

  const themeGuidance =
    styleMode === "smart_unique"
      ? 'وضع التنويع البصري الفريد (ممنوع التكرار): اختر تركيبة visualDirection مبتكرة تناسب موضوع الدرس (paletteId من القائمة الـ16، backgroundPattern، fontPreset، cardStyle، transition، captionHighlightStyle، progressBarStyle) واجعل theme الشرائح متناغماً مع الباليت المختار مع كسر الرتابة في شريحة الختام.'
      : styleMode === "light"
        ? 'استخدم theme: "light" لجميع الشرائح.'
        : styleMode === "dark"
          ? 'استخدم theme: "dark" لجميع الشرائح.'
          : styleMode === "navy"
            ? 'استخدم theme: "navy" لجميع الشرائح.'
            : styleMode === "chalkboard"
              ? 'استخدم theme: "chalkboard" لجميع الشرائح (طراز السبورة الخضراء).'
              : styleMode === "paper"
                ? 'استخدم theme: "paper" لجميع الشرائح (الطراز الورقي الإبداعي الدافئ بشبكة النقاط مع كبسولة الترجمة الداكنة كما في فيديوهات الريلز الاحترافية).'
                : 'نوّع theme بين "light" و "dark" بالتناوب لعمل تباين بصري قوي (واستخدم "navy" أو "dark" للتحدي الأخير).';

  const formatBlueprints: Record<string, string> = {
    live_solve: `🔴 الهيكلة الإلزامية — [كتابة وحل مباشر بالقلم (live_solve)]:
- شريحة 1 "hero_hook" مشوّق للمسألة.
- شريحة 2 إلزامية — [تأسيس وشرح القاعدة من الصفر]: قبل حل أي أرقام، اشرح القاعدة الأساسية ومعنى الرموز والشرط الأهم (باستخدام "steps_list" أو "step_equation" أو "balance_scale") حتى يفهم المبتدئ الفكرة كاملة!
- المشاهد الأساسية بعدها بتخطيط "live_solve" (أو "long_division" عند القسمة الطويلة، أو "vertical_arithmetic" عند الجمع/الطرح/الضرب العمودي): ثبّت السؤال بالأعلى (liveSolveQuestion) واكتب تحتها 3 إلى 6 خطوات حل متتالية (liveSolveSteps) مع وضع القاعدة المطبّقة وسبب كل خطوة في propertyLabel وتمييز النتيجة بـ isFinalAnswer: true.`,

    qa_quiz: `🔴 الهيكلة الإلزامية — [فيديو سؤال وجواب سريع (qa_quiz)]:
- ابدأ بتمهيد سريع للقاعدة الأساسية (في شريحة 1 أو 2 بحد أقصى 12 ثانية عبر "steps_list" أو "step_equation") حتى يعرف المشاهد القاعدة التي سيحل بها، ولا تفترض أنه يعرفها مسبقاً!
- بعدها ابنِ الفيديو كسلسلة جولات سؤال وجواب تفاعلية سريعة:
  * شريحة سؤال بمؤقت تفكير 3 ثوانٍ: استخدم "challenge_outro" (مع وضع الإجابة المختصرة في visualData.challengeAnswer لتظهر تلقائياً بعد العدّاد) أو "steps_list" مع stepQuizMode: true!
  * تليها شريحة تعليل وكشف سريع: استخدم "radial_answer" أو "live_solve" مقتضب يطبق القاعدة التي شرحناها ويشرح سبب النتيجة بدقة.`,

    true_false: `🔴 الهيكلة الإلزامية — [فيديو صح أم خطأ؟ (true_false)]:
- 1) شريحة "hero_hook" بنمط "versus_split" تعرض الادعاء الرياضي الواضح مع badgeText: "صح أم خطأ؟".
- 2) شريحة تأسيسية قصيرة أو اختبار مباشر: اذكر القاعدة الصحيحة بوضوح أولاً (مثل ما معنى الرمز أو لماذا القاعدة تقول كذا)، ثم اختبر الادعاء بأرقام حقيقية تثبت صحة أو بطلان العبارة ("find_mistake" أو "step_equation" أو "area_model").
- 3) شريحة الحكم النهائي ("radial_answer" بشارة "✓ العبارة صحيحة" أو "✗ خطأ — الصحيح هو ...").`,

    sticks_visual: `🔴 الهيكلة الإلزامية — [فيديو أسلوب العصي البصري (sticks_visual)]:
- لا تستبدل العصي بمعادلات جبرية مجرّدة، واشرح قاعدة كيف تمثل العصي كل منزلة (آحاد وعشرات) وتقاطعاتها في البداية!
- اجعل التخطيط الرئيسي للمسائل هو "sticks_math" مع تعبئة visualData.sticksMath:
  * لضرب عددين (مثل 21 × 13 أو 32 × 12): استخدم mode: "japanese_multiply" مع operandA و operandB ليرسم النظام الخطوط المتقاطعة ونقاط التقاطع والمناطق.
  * للجمع والطرح والضرب البسيط (مثل 5 + 3 أو 8 − 3 أو 3 × 4): استخدم mode: "counting_ops" مع op: "add" | "sub" | "mul".`,

    trick: `🔴 الهيكلة الإلزامية — [حيل ذهنية سريعة (trick)]:
- شريحة 1 "hero_hook" صادمة بسؤال يبدو صعباً.
- شريحة 2 "steps_list" أو "step_equation": تشرح **القاعدة الرياضية التي تقوم عليها الحيلة أولاً** (لماذا تنجح الحيلة؟ وليس حفظاً أعمى!).
- شريحة 3-4 تطبيق على مثالين خطوة بخطوة ("live_solve" / "step_equation" + "radial_answer").
- الختام بتحدي سريع "challenge_outro" للمشاهدين.`,

    find_mistake: `🔴 الهيكلة الإلزامية — [أين الخطأ الكارثي؟ (find_mistake)]:
- افتح بـ "hero_hook" (versus_split) يعرض حلاً يقع فيه 90% من الطلاب.
- الشريحة الأساسية التالية تكون "find_mistake" مع 3 خطوات في steps وتحديد mistakeLineIndex الدقيق للسطر الخاطئ + correctionText.
- أتبعها مباشرة بشرح **القاعدة الصحيحة ولماذا وقع الخطأ** ("steps_list" أو "live_solve" أو "area_model") حتى يفهم المبتدئ القاعدة من جذورها.`,

    compare: `🔴 الهيكلة الإلزامية — [مقارنة: الطريقة التقليدية vs الذكية (compare)]:
- الشريحة التمهيدية بعد المدخل تشرح القاعدة المشتركة للطرفين باختصار، ثم "split_compare" تقارن جنباً إلى جنب بين traditionalLines (الطريقة المطوّلة) و shortcutLine (الطريقة السريعة).
- أتبعها بتفسير بصري ذكي ("area_model" أو "sticks_math" أو "live_solve") يوضح السبب العلمي لنجاح الطريقة الذكية، ثم "radial_answer".`,

    visual_proof: `🔴 الهيكلة الإلزامية — [إثبات هندسي وبصري (visual_proof)]:
- ابدأ بتوضيح نص القاعدة والمطلوب إثباته للمبتدئ قبل الرسم (مثلاً: الزاوية المستقيمة = 180° والتبادل الداخلي حرف Z باستخدام geometry_angles: parallel_transversal)!
- للبرهان البصري المتحرك استخدم "visual_proof" بالوضع الصحيح تماماً:
  * لإثبات مجموع زوايا المثلث 180°: اختر حصراً visual_proof -> mode: "triangle_angles_180" (يرسم المستقيم الموازي ويحرّك α و β لتكوين 180°)، ثم "live_solve" للبرهان الجبري، ثم "geometry_angles" (mode: "triangle_angles") لمثال عددي! ويُمنع استخدام triangle_area أو دائرة sin/cos في إثبات زوايا المثلث!
  * لفيثاغورس: visual_proof (pythagoras_squares) أو right_triangle.
  * لمساحة الدائرة: visual_proof (circle_to_rect)، ولمساحة المثلث: visual_proof (triangle_area).`,

    challenge: `🔴 الهيكلة الإلزامية — [ألغاز وتحدي 3 ثوانٍ (challenge)]:
- "hero_hook" (spotlight_question)، ثم تلميح ذكي للقاعدة الحاكمة (كي لا يضيع المشاهد)، ثم جولات تحدي متدرجة باستخدام "challenge_outro" (مع challengeAnswer) أو "equation_morph" مع stepQuizMode: true، وكشف واضح للحل مع التعليل!`,

    deep_mastery: `🔴 الهيكلة الإلزامية — [شرح عميق متدرّج من الصفر للاحتراف (deep_mastery)]:
- تسلسل تعليمي متكامل لا يفترض أي معرفة سابقة: (1) مدخل "hero_hook"، (2) **شريحة إلزامية لشرح القاعدة الأساسية ومعنى الرموز والشروط الحرجة من الصفر** ("steps_list" أو "step_equation")، (3) توضيح بصري/هندسي ("visual_proof" أو "visual_3d_solid" أو "animated_diagram")، (4) مثال أول محلول تفصيلياً بتخطيط "live_solve" أو "equation_morph" بدون قفز، (5) مثال ثانٍ بحالة خاصة، (6) تحدٍ تطبيقي ختامي.`,

    quiz_marathon: `🔴 الهيكلة الإلزامية — [ماراثون ألغاز ومسابقات تفاعلية (quiz_marathon)]:
- صمّم الدرس كسلسلة تحديات ومسابقات سريعة ومتصاعدة الصعوبة (من 5 إلى 12 شريحة):
  * شريحة 1 "hero_hook" ترحّب بالمتسابقين وتعرض القاعدة السريعة في سطر واحد.
  * ثم تتعاقب الجولات المتنوعة بين: "pause_challenge" («⏸️ أوقف الفيديو الآن واحسبها!» مع عداد 4 ثوانٍ و revealAnswer و revealRule و 3-4 خيارات) و "viral_puzzle" (ألغاز الفواكه أو فخ ترتيب العمليات PEMDAS أو أعواد الثقاب).
  * اختم بـ "challenge_outro" بسؤال البطولة الذهبي لتحديد الفائزين في التعليقات!`,
  };

  const gradeGuidanceMap: Record<string, string> = {
    general: "المستوى الدراسي: عام ومتدرج يناسب جمهور يوتيوب شورتس مع شرح واضح وممتع.",
    elementary: "المستوى الدراسي: ابتدائي — استخدم لغة مبسطة وأمثلة ملموسة، التزم بتخطيطات \"sticks_math\" (counting_ops) و \"vertical_arithmetic\" و \"fraction_circle\" و \"number_line\" وتجنب الرموز الجبرية المعقدة.",
    middle: "المستوى الدراسي: متوسط (إعدادي) — ركّز على المعادلات الخطية والتناسب والنسب المئوية وفيثاغورس والتبسيط المتدرج والعمليات العمودية.",
    high: "المستوى الدراسي: ثانوي — استخدم الدوال والمنحنيات البيانية والمشتقات والمماسات وحساب المثلثات والمتجهات والفترات بدقة.",
    university: "المستوى الدراسي: جامعي — استعمل الترميز الأكاديمي الدقيق عند اللزوم مثل التكامل المحدود \\int_a^b والنهايات \\lim والمصفوفات \\begin{pmatrix}...\\end{pmatrix} واشتقاق البرهان.",
  };

  const accuracyRule =
    accuracyMode === "deep"
      ? "تدقيق رياضي عميق إلزامي: راجع حساب كل سطر وتحقق من تساوي الطرفين وعوض الحل النهائي في المعادلة الأصلية ذهنياً قبل كتابة النتيجة، واكتب كل خطوة انتقالية بدون أي قفز حسابي."
      : "";

  const aspectGuidance =
    aspectRatio === "16:9"
      ? "صيغة الفيديو: عرضي أفقي (16:9) مناسب ليوتيوب والشاشات الواسعة."
      : aspectRatio === "4:5"
        ? "صيغة الفيديو: رأسي عريض (4:5 — 1080×1350) مثالي لفيسبوك وإنستغرام Feed."
        : aspectRatio === "1:1"
          ? "صيغة الفيديو: مربع (1:1) مناسب لمنشورات وإنستغرام."
          : "صيغة الفيديو: عمودي (9:16) مناسب ليوتيوب شورتس وتيك توك.";

  const slideCountInstruction = isAutoSlideCount
    ? `أنشئ سيناريو درس رياضيات متكامل حول الموضوع التالي دون التقيّد بعدد ثابت من المشاهد — اختر العدد المثالي من المشاهد لإنهاء الفكرة بإتقان حسب أسلوب الفيديو المطلوب:`
    : `أنشئ سيناريو فيديو رياضيات مكون من ${slideCount} مشاهد بالضبط حول الموضوع التالي:`;

  const selectedBlueprint = formatBlueprints[formatStyle] || formatBlueprints.live_solve;
  const gradeGuidance = gradeGuidanceMap[gradeLevel] || gradeGuidanceMap.general;
  const topicHasGraphingOrGeomSubject =
    /دال[هة]|دوال|منحن[ىي]|رسم\s*بيان|تمثيل\s*بيان|مماس|تكامل|مشتق|اشتقاق|تفاضل|قواعد\s*الاشتقاق|نهاي[هة]|ميل|متجه|إحداث|لوغاريتم|أسي[هة]|مثلثي[هة]|هندس[هة]|مساح[هة]|محيط|مربع|مستطيل|معيّ?ن|شبه\s*(?:ال)?منحرف|متوازي\s*(?:ال)?أضلاع|مضلع|دائر[هة]|مثلث|زوايا|مجسم|حجم|sin|cos|tan|sec|csc|cot|ln|log|exp|lim|f\(x\)|y\s*=|تربيع/i.test(
      topic
    );

  const visualRule = includeVisualDiagrams
    ? topicHasGraphingOrGeomSubject
      ? "استخدم الرسوم والأدوات التفاعلية المناسبة للمسألة: (animated_diagram للدوال بالمحاور showAxes:true أو للأشكال الهندسية 2D كالمربع والمستطيل والمعين وشبه المنحرف ومتوازي الأضلاع والدائرة مع showAxes:false, showGrid:false؛ geometry_angles للزوايا؛ right_triangle للمثلث القائم؛ area_model للتوزيع المساحي 1×1 و1×2 و2×2؛ visual_3d_solid للمجسمات) كلما ساعدت على الفهم البصري."
      : "استخدم التخطيط المناسب لطبيعة الدرس فقط (مثل long_division للقسمة، vertical_arithmetic للحساب العمودي، sticks_math للعصي، steps_list لتلخيص القواعد، fraction_circle للكسور، area_model للنموذج المساحي، number_line لخط الأعداد، animated_diagram مع showAxes:false لأي رسم هندسي توضيحي) — ويُمنع وضع منحنى y=x+1 عشوائي في شرائح القسمة أو الحساب!"
    : "لا تستخدم تخطيطات الرسوم الهندسية؛ اكتفِ بالتخطيطات النصية والمعادلات والحساب العمودي (hero_hook, live_solve, equation_morph, vertical_arithmetic, long_division, step_equation, steps_list, radial_answer).";
  const outroRule = includeChallengeOutro
    ? "اختم الفيديو بشريحة challenge_outro تحتوي تحدياً للمشاهدين."
    : "لا تضف شريحة تحدي نهائية في الختام؛ اختم بالإجابة النهائية مباشرة.";

  const imagePromptPart = hasImage
    ? `\nمهمة إضافية: اقرأ المسألة أو الرسم الرياضي الظاهر في الصورة المرفقة بدقة (OCR وفهم المعطيات)، ثم حلّها واشرحها خطوة بخطوة في مشاهد الفيديو.${topic ? `\nملاحظة إضافية من المستخدم: "${topic}"` : ""}`
    : `"${topic}"`;

  const resolvedDomain = resolveMathDomain(mathDomain);
  const domainSpec = getMathDomainSpec(resolvedDomain);

  // Automatic Math Sub-domain Routing Rules (when auto, or reinforced when locked)
  const domainRules: string[] = [];
  if (resolvedDomain !== "auto" && domainSpec.promptDirective) {
    domainRules.push(domainSpec.promptDirective);
  }
  const isCalculusTopic =
    resolvedDomain === "functions_calculus" ||
    /اشتقاق|مشتق|تفاضل|تكامل|مماس|نهاي[هة]|تعريف\s*(?:ال)?مشتق|قواعد\s*الاشتقاق|derivative|calculus/i.test(
      topic
    );
  const isComprehensiveLesson =
    isAutoSlideCount ||
    /من\s*(?:ال)?تعريف|من\s*الصفر|كل\s*(?:ال)?دوال|جميع\s*(?:ال)?قواعد|شامل|متكامل|حتى\s*الاحتراف|للاحتراف/i.test(
      topic
    );

  if (isCalculusTopic) {
    domainRules.push(
      `خارطة درس التفاضل والاشتقاق الاحترافي:
- إذا طلب الموضوع "من التعريف" أو "كل الدوال"، قسّم المشاهد بذكاء دون حشو ولا سطحية:
  (1) "hero_hook": مدخل جذّاب حول معدل التغيّر اللحظي وميل المماس.
  (2) "animated_diagram" (إن كانت الرسوم مفعّلة): ارسم دالة واضحة مثل x^2 مع trackDot: true و tangentDot: true لإظهار المماس المتحرك وميله بصرياً.
  (3) تعريف المشتقة بالنهاية في "step_equation" أو "live_solve": f'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h} مع برهان كامل خطوة بخطوة على مثال x^2 (فك القوس -> اختصار x^2 -> القسمة على h -> التعويض h -> 0 للوصول إلى 2x) دون قفز أي خطوة جبرية!
  (4) قواعد الجبر والضرب والقسمة والسلسلة منظّمة بوضوح في "steps_list" (حتى 6 بنود مرتبة) متبوعة بأمثلة تطبيقية واضحة في "live_solve".
  (5) مشتقات الدوال المثلثية (\\sin, \\cos, \\tan, \\sec, \\csc, \\cot) والدوال الأسية واللوغاريتمية (e^x, a^x, \\ln x, \\log_a x) في شرائح "steps_list" مستقلة واضحة غير مكدّسة، ثم مثال مركّب يجمع قاعدة السلسلة مثل (\\sin(x^2))' أو (e^{3x})'.
- اجعل التعليق الصوتي (narration) يشرح المعنى والفكرة بالعربية المنطوقة السلسة بدون رموز لاتكس خام، بينما تكون المعادلات على الشاشة بصياغة لاتكس دقيقة ونظيفة.`
    );
  } else if (isComprehensiveLesson) {
    domainRules.push(
      `توجيه الدروس الشاملة: يغطي طلب المستخدم رحلة متكاملة من الأساس للتطبيق المتقدم. لا تكرّر قالب خطوة واحدة مملّة، بل رتّب المشاهد منطقياً: مفهوم تمهيدي ← رسم بصري أو مثال أساسي ← تلخيص القواعد في steps_list (حتى 6 بنود) ← تطبيق متدرّج في live_solve ← تحدٍ ختامي ذكي.`
    );
  }
  if (
    resolvedDomain === "division_long" ||
    (resolvedDomain === "auto" &&
      /قسم[هة]|long\s*division|المقسوم|القاسم|خوارزمي[هة]\s*(?:ال)?كرسي/i.test(topic))
  ) {
    domainRules.push(
      `تنبيه إلزامي للقسمة والقسمة الطويلة: استخدم تخطيط "long_division" مع visualData.longDivision ({ dividend, divisor }) لحل أمثلة رقمية حقيقية رقم برقم على الكرسي المتحرك. وإذا أردت شريحة تشرح القاعدة الأربع (اقسم ÷، اضرب ×، اطرح −، أنزل ↓) فاستخدم "steps_list" فقط. يُمنع منعاً باتاً استخدام تخطيط "animated_diagram" (المحاور والمنحنيات مثل y=x+1) في أي مشهد من فيديو القسمة!`
    );
  }
  if (
    resolvedDomain === "sticks_mental" ||
    (resolvedDomain === "auto" &&
      /عصي|عصا|الضرب\s*الياباني|الطريق[هة]\s*الياباني[هة]|خطوط\s*متقاطع[هة]|sticks/i.test(topic))
  ) {
    domainRules.push(
      `تنبيه إلزامي لأسلوب العصي: استخدم تخطيط "sticks_math" مع visualData.sticksMath (mode: "japanese_multiply" للضرب الياباني، أو mode: "counting_ops" للجمع والطرح والضرب بالعصي).`
    );
  }
  if (
    resolvedDomain === "arithmetic_vertical" ||
    (resolvedDomain === "auto" &&
      /عمود[يى]|بالحمل|الاستلاف|إعاد[هة]\s*التجميع|جمع\s*بسيط|طرح\s*بسيط|جمع\s*وطرح|ضرب\s*عمود/i.test(
        topic
      ) &&
      !/عصي/i.test(topic))
  ) {
    domainRules.push(
      `تنبيه إلزامي للحساب العمودي والجمع/الطرح/الضرب: استخدم تخطيط "vertical_arithmetic" مع visualData.verticalArithmetic ({ op: "add" | "sub" | "mul", operandA, operandB }) لإظهار الحمل والاستلاف والأعمدة رقم برقم بدقة.`
    );
  }
  if (
    resolvedDomain === "auto" &&
    /تحليل|مقص|تربيعي|فرق\s*بين\s*مربعين|مربع\s*كامل/i.test(topic)
  ) {
    domainRules.push(
      `توجيه الجبر والتحليل التلقائي: استخدم "quadratic_cross" لتحليل العبارات التربيعية، أو "term_breakdown" للفرق بين مربعين، مع تعزيز البرهان عبر "area_model" أو "live_solve".`
    );
  }
  if (
    resolvedDomain === "auto" &&
    /(?:ال)?مربع(?!\s*كامل|\s*مجموع)|(?:ال)?مستطيل|(?:ال)?معيّ?ن|شبه\s*(?:ال)?منحرف|متوازي\s*(?:ال)?أضلاع|مضلع/i.test(
      topic
    )
  ) {
    domainRules.push(
      `توجيه الأشكال الرباعية والمضلعات التلقائي: استخدم "animated_diagram" (مع showAxes: false و showGrid: false وارسم الشكل عبر rect أو polygon في elements متمركزة حول (0,0) مع خطوط أبعاد وزوايا قائمة right_angle!) لشرح الخواص والمساحة والمحيط بصرياً، وتابعه بـ "steps_list" للقوانين و"live_solve" للأمثلة المتدرجة. يُمنع وضع visual_proof أو geometry_angles أو مثلث بدلاً من الشكل المطلوب!`
    );
  }
  if (
    resolvedDomain === "auto" &&
    /مثلث|فيثاغورس|زوايا|توازي|قاطع|دائر[هة]/i.test(topic)
  ) {
    domainRules.push(
      `توجيه الهندسة التلقائي: لإثبات مجموع زوايا المثلث 180° استخدم "geometry_angles" (mode: "parallel_transversal") لشرح التبادل الداخلي، ثم "visual_proof" (mode: "triangle_angles_180") للبرهان البصري المتحرك، ثم "live_solve" للخطوات، ثم "geometry_angles" (mode: "triangle_angles") لمثال عددي. واستخدم "right_triangle" فقط لفيثاغورس والمثلث القائم، ولا تستخدم دائرة sin/cos أو مساحة المثلث لإثبات الزوايا.`
    );
  }
  if (
    resolvedDomain === "auto" &&
    /متتالي|متسلسل|أشكال\s*فن|تقاطع|اتحاد/i.test(topic)
  ) {
    domainRules.push(
      `توجيه المجموعات والمتتاليات التلقائي: استخدم "venn_sets" للمجموعات والتقاطع، و"sequence_pattern" لاكتشاف النمط في المتتاليات.`
    );
  }

  const approvedPlanSection = approvedPlan.trim()
    ? `\n📋 الخطة المعتمدة المتفق عليها مع المستخدم (التزم بها بدقة مشهداً بمشهد):\n${approvedPlan.trim()}\n`
    : "";

  const startFromZeroDirective = startFromZero
    ? `2. 🎓 وضع البدء من الصفر مع أمثلة تطبيقية محققة (إلزامي 100%):
   - لا تفترض أي معرفة مسبقة لدى المشاهد إطلاقاً!
   - الشريحة #2 (و#3 إن لزم) بعد hero_hook إلزامية للتأسيس: تشرح (أ) الحدس والمعنى الحقيقي للفكرة بلغة يومية، (ب) معنى كل رمز ومصطلح في المعادلة، (ج) القاعدة الذهبية والشرط الحرج متى تُطبّق ولماذا (مثل متى تنقلب الإشارة أو متى يُمنع الصفر بالمقام) قبل حل أي أرقام!
   - بعدها قدّم **أمثلة تطبيقية متدرّجة ومحلولة بالكامل** في شرائح متتابعة (مثال 1 سهل يثبّت القاعدة، ومثال 2 متوسط أو يكشف فخاً/إشارة سالبة — أو تفصيل المسألة الأصلية ثم مثال تعزيزي مماثل) مع كتابة كل خطوة انتقالية بدون أي قفز حسابي.
   - سجّل الأمثلة المحلولة ونواتجها المتحققة داخل questionAnalysis.workedExamples.`
    : `2. 🎓 قاعدة الوضوح والأمثلة: مهّد للفكرة الأساسية ومعنى الرموز بإيجاز قبل تطبيق الأرقام، وقدّم أمثلة محلولة بوضوح بدون قفز أي خطوة مهمة، وسجّلها في questionAnalysis.workedExamples.`;

  return `🧠 خطوة الدراسة والتدقيق الإلزامية قبل كتابة أي شريحة:
1. اقرأ المسألة أو الصورة التالية بتأنٍ: حدّد في questionAnalysis.foundationalRule ما هي القاعدة الأساسية ومعنى الرموز والشروط الحرجة التي يحتاج المبتدئ لفهمها أولاً، ثم حُلّ المسألة بالكامل في solvedStepsCheck وتحقّق 100% من كل إشارة وخطوة ومن exactFinalAnswer.
${startFromZeroDirective}
3. قفّل نطاق الشرائح على السؤال نفسه فقط في فيديو واحد متكامل ومترابط — يُمنع إضافة أي درس جانبي غير مرتبط أو فتح تفرعات غير مطلوبة. تأكد أن كل تخطيط بصري يحتوي بيانات حقيقية مطابقة للسؤال داخل visualData، وأن التعليق الصوتي (narration) يطابق الأرقام والإشارات الموجودة على الشاشة 100% بدون أي أخطاء.
4. لكل خطوة في liveSolveSteps أو morphStages أو steps املأ spokenCue بجملة صوتية عربية مختصرة تشرح سبب الخطوة وتُطابق ما ينطقه المعلم لتتزامن الكتابة والحركة مع الصوت.
${resolvedDomain !== "auto" ? `5. القسم المختار من المستخدم: [${domainSpec.label}] — التزم بتخطيطاته المسموحة (${domainSpec.preferredLayouts.join("، ")}) وتجنّب التخطيطات الممنوعة (${domainSpec.forbiddenLayouts.join("، ")}).\n` : ""}
${slideCountInstruction}
${imagePromptPart}
${approvedPlanSection}
${selectedBlueprint}

إعدادات إضافية:
- ${aspectGuidance}
- ${gradeGuidance}
${accuracyRule ? `- ${accuracyRule}\n` : ""}${domainRules.map((r) => `- ${r}`).join("\n")}${domainRules.length ? "\n" : ""}- ${visualRule}
- ${outroRule}
- ${themeGuidance}
تذكر: اكتب المعادلات برموز قياسية (x, y, c, 0-9) واشرح القاعدة قبل التطبيق، وتحقّق من صحة كل كلمة وكل عملية حسابية دون أي خطأ.`;
}

export function buildLessonArchitectPrompt(params: {
  topic: string;
  hasImage: boolean;
  isAutoSlideCount: boolean;
  slideCount: number;
  aspectRatio: string;
  styleMode: string;
  formatStyle: string;
  includeVisualDiagrams: boolean;
  includeChallengeOutro: boolean;
  gradeLevel?: string;
  accuracyMode?: string;
  approvedPlan?: string;
  mathDomain?: MathDomain | string;
  startFromZero?: boolean;
}): string {
  const {
    topic,
    hasImage,
    isAutoSlideCount,
    slideCount,
    styleMode,
    formatStyle,
    includeVisualDiagrams,
    includeChallengeOutro,
    gradeLevel = "general",
    approvedPlan = "",
    mathDomain = "auto",
    startFromZero = true,
  } = params;
  const resolvedDomain = resolveMathDomain(mathDomain);
  const domainSpec = getMathDomainSpec(resolvedDomain);
  const clampedCount = Math.max(3, Math.min(60, slideCount));
  const targetCount = isAutoSlideCount
    ? startFromZero
      ? "بين 7 و 18 مشهداً (بحسب ثراء الموضوع بحيث يبدأ من الصفر ويغطي التأسيس ومعنى الرموز والأمثلة بعمق دون حشو)"
      : "بين 6 و 16 مشهداً (بحسب ثراء الموضوع بحيث يغطي التأسيس وشرح القاعدة وكل جزء مطلوب بعمق بدون حشو)"
    : `${clampedCount} مشاهد بالضبط`;

  const foundationalStageNote = startFromZero
    ? `- 🎓 وضع البدء من الصفر مع أمثلة تطبيقية (إلزامي):
      * المشهد #2 (و#3 إن اتسع المفهوم) مخصّص إلزامياً للتأسيس من الصفر: شرح الحدس العام ومعنى كل رمز والقاعدة الذهبية والشروط الحرجة قبل حل أي أرقام!
      * بعدها خطّط لأمثلة تطبيقية متدرّجة ومحلولة بالكامل (مثال #1 سهل ومباشر، ثم مثال #2 أعمق أو يختبر حالة خاصة/إشارة سالبة) مع كتابة القيم الدقيقة ونتائجها المحقّقة في mathTarget و workedExamples، دون قفز أي خطوة.`
    : `- 🎓 في المشاهد الأولى (عادة المشهد #2 بعد hero_hook): مشهد مخصّص لشرح القاعدة الأساسية ومعنى الرموز والشروط الحاسمة قبل البدء بحل أمثلة تطبيقية متدرّجة ومحقّقة النتائج.`;

  return `🎯 المرحلة 1 من الإنتاج: [مهندس المنهج والسيناريو الرياضي — فيديو واحد احترافي متكامل]
قبل إنتاج الشرائح التفصيلية، ضع الخطة الرياضية والبصرية الكاملة للدرس بدقة هندسية:
1. حدّد في questionAnalysis.foundationalRule القاعدة الأساسية ومعنى الرموز التي يجب شرحها للمبتدئ أولاً، واحسب الأمثلة التطبيقية المتدرّجة وتحقّق 100% من كل إشارة وجواب في solvedStepsCheck و workedExamples و exactFinalAnswer.
2. قسّم الدرس إلى ${targetCount} في plannedSlides بحيث يكون لكل مشهد هدف بصري ومنطقي واضح:
   ${foundationalStageNote}
   - لا تضع 3 مشاهد متتالية من نفس التخطيط step_equation أبداً.
   - استعمل أدوات الشرح التفاعلية المتخصصة كلما ناسب الموضوع:
     (animated_diagram للمنحنيات بالمحاور أو للأشكال الهندسية 2D كالمربع والمستطيل والمعين وشبه المنحرف ومتوازي الأضلاع مع showAxes:false و showGrid:false؛ live_solve للحل والبرهان خطوة بخطوة؛ steps_list للقواعد التأسيسية وجداول القوانين حتى 6 بنود؛ equation_morph لانتقال الحدود؛ quadratic_cross؛ term_breakdown؛ long_division؛ vertical_arithmetic؛ sticks_math؛ geometry_angles للمثلثات والتوازي والدائرة فقط؛ right_triangle؛ visual_3d_solid للمجسمات؛ visual_proof للبراهين الـ5 المدعومة فقط؛ venn_sets؛ sequence_pattern؛ fraction_circle؛ area_model 1×1 أو 1×2 أو 2×2؛ number_line للفترات والمتراجحات).
3. ${includeVisualDiagrams ? "فعّل الرسوم التوضيحية المناسبة للمسألة وخصّص مشهداً بصرياً على الأقل عندما يكون الموضوع هندسياً أو بيانياً." : "ركّز على المعادلات والخطوات بدون رسوم هندسية."}
4. ${includeChallengeOutro ? "اختم بمشهد challenge_outro يحتوي تحدياً للمشاهدين." : "اختم بخلاصة قوية أو radial_answer دون شريحة تحدٍ."}
5. أسلوب الفيديو: ${formatStyle} | المرحلة: ${gradeLevel} | التنسيق البصري: ${styleMode}.
${resolvedDomain !== "auto" ? `6. القسم المختار: [${domainSpec.label}] — التخطيطات المفضلة: (${domainSpec.preferredLayouts.join("، ")}) والممنوعة: (${domainSpec.forbiddenLayouts.join("، ")}).\n` : ""}${approvedPlan.trim() ? `خطة المستخدم المعتمدة:\n${approvedPlan.trim()}\n` : ""}${hasImage ? "اقرأ الصورة المرفقة بدقة واستخرج معطياتها في questionAnalysis." : `الموضوع:\n"${topic}"`}
أعد كائن JSON يحتوي questionAnalysis و title و hashtags و description و visualDirection و plannedSlides فقط.`;
}

export function buildBatchSlidesPrompt(params: {
  topic: string;
  questionAnalysis: Record<string, unknown>;
  plannedSlides: PlannedSlideOutline[];
  batchStartIndex: number;
  batchEndIndex: number;
  previousSlidesSummary: string[];
  aspectRatio: string;
  styleMode: string;
  formatStyle: string;
  gradeLevel?: string;
  accuracyMode?: string;
  mathDomain?: MathDomain | string;
  startFromZero?: boolean;
}): string {
  const {
    topic,
    questionAnalysis,
    plannedSlides,
    batchStartIndex,
    batchEndIndex,
    previousSlidesSummary,
    aspectRatio,
    styleMode,
    formatStyle,
    gradeLevel = "general",
    accuracyMode = "standard",
    mathDomain = "auto",
    startFromZero = true,
  } = params;

  const targetSlice = plannedSlides.slice(batchStartIndex, batchEndIndex + 1);
  const resolvedDomain = resolveMathDomain(mathDomain);
  const domainSpec = getMathDomainSpec(resolvedDomain);

  return `🎬 المرحلة 2 من الإنتاج: [توليد دفعة المشاهد ${batchStartIndex + 1} إلى ${batchEndIndex + 1} من أصل ${plannedSlides.length}]
الموضوع الأصلي: "${topic}"
المرجع الرياضي المعتمد (questionAnalysis):
${JSON.stringify(questionAnalysis)}

 خريطة المشاهد الكاملة للدرس (للحفاظ على الترابط ومنع التكرار):
${plannedSlides.map((p) => `#${p.index + 1} [${p.layoutHint}] ${p.title}: ${p.mathTarget}`).join("\n")}

${previousSlidesSummary.length > 0 ? `ملخص آخر المشاهد المُنتَجة للتواصل السلس دون تكرار:\n${previousSlidesSummary.join("\n")}\n` : ""}
المطلوب توليد مصفوفة "slides" لهذه المشاهد الـ ${targetSlice.length} بالضبط:
${JSON.stringify(targetSlice)}

قواعد صارمة لهذه الدفعة:
1. التزم بأرقام ومعادلات questionAnalysis وبالترتيب الدقيق للمشاهد المطلوبة (${targetSlice.map((p) => `#${p.index + 1}`).join("، ")}).
2. ${startFromZero ? "وضع البدء من الصفر مفعّل: لا تفترض أي معرفة مسبقة عند المشاهد! في شرائح التأسيس اشرح معنى كل رمز والقاعدة والحدس من الجذر، وفي شرائح الحل التزم بذكر *سبب* كل خطوة دون قفز أي مرحلة وسيطة." : "لا تفترض معرفة المشاهد المسبقة: اشرح القاعدة الأساسية بوضوح وفي مشاهد الحل اذكر *سبب* كل خطوة في propertyLabel و narration."}
3. عبّئ visualData بالكامل بما يتناسب مع layout كل شريحة بدقة:
   - لـ live_solve: liveSolveQuestion + liveSolveSteps.
   - لـ animated_diagram: إذا كانت دالة فاستخدم functions مع showAxes:true؛ وإذا كانت شكلاً هندسياً 2D (مربع، مستطيل، معين، شبه منحرف، متوازي أضلاع، مضلع) فاجعل showAxes:false, showGrid:false, functions:[] وارسم الشكل داخل elements حول (0,0) بأبعاد متناسبة وتسميات أضلاع وزوايا قائمة.
   - لـ area_model: topLabelA و sideLabelA (و topLabelB/sideLabelB عند وجود تقسيم فقط).
   - تجنّب وضع visual_proof أو geometry_angles للأشكال الرباعية والمضلعات؛ فهما مخصّصان لأوضاعهما الهندسية المحددة فقط.
4. أضف حقل spokenCue لكل خطوة داخل liveSolveSteps و morphStages و steps لتزامن الكتابة والحركة مع الصوت.
5. حقل narration بالعربية المنطوقة السلسة فقط بدون علامات $ أو أوامر لاتكس بشرطة مائلة (مثل \\frac أو \\lim)، وبنبرة أستاذ حيوية (${formatStyle}، المرحلة: ${gradeLevel}، المقاس: ${aspectRatio}، وضع التباين: ${styleMode}). تأكد 100% أن النتيجة والإشارات المنطوقة تطابق المعادلة الظاهرة على الشاشة.
6. ${accuracyMode === "deep" ? "تحقق من كل اشتقاق وعلامة وتعويض وقلب إشارة متراجحة في كل سطر قبل كتابته." : "تحقق من صحة كل عملية حسابية وإشارة ولفظ قبل كتابته."}
${resolvedDomain !== "auto" ? `7. التزم بالقسم المقفل [${domainSpec.label}] وتجنّب تماماً (${domainSpec.forbiddenLayouts.join("، ")}).\n` : ""}أعد كائن JSON يحتوي { "slides": [...] } بعدد ${targetSlice.length} شرائح بالضبط.`;
}

export function buildRepairSlidePrompt(params: {
  topic: string;
  questionAnalysis?: Record<string, unknown>;
  slide: Record<string, unknown>;
  issues: string[];
}): string {
  return `🛠️ مهمة إصلاح شريحة رياضيات بها خطأ منطقي أو بنيوي أو بصري:
الموضوع الأصلي: "${params.topic}"
${params.questionAnalysis ? `المرجع الرياضي المحقق:\n${JSON.stringify(params.questionAnalysis)}\n` : ""}
الأخطاء المكتشفة في هذه الشريحة:
${params.issues.map((msg, i) => `${i + 1}. ${msg}`).join("\n")}

بيانات الشريحة الحالية (JSON):
${JSON.stringify(params.slide)}

المطلوب:
- أصلح جميع الأخطاء الرياضية أو أخطاء الأقواس أو نقص بيانات visualData أو عدم تطابق التخطيط/الشكل البصري (مثل تبديل شكل هندسي خاطئ إلى animated_diagram بأبعاد صحيحة و showAxes:false) مع الحفاظ على دور الشريحة في الدرس.
- تأكد أن narration عربية منطوقة نظيفة بدون $ أو \\، وأن كل معادلة في mainExpression و steps/liveSolveSteps صحيحة 100%.
- أعد كائن JSON بالصيغة { "slide": { ... } } فقط.`;
}

export interface ImproveSlideLessonContext {
  slideIndex?: number;
  totalSlides?: number;
  projectDescription?: string;
  neighborOutline?: string[];
  mathDomain?: MathDomain | string;
}

export function buildImproveSlidePrompt(
  slide: Record<string, unknown>,
  projectTitle: string,
  mode: string,
  lessonContext?: ImproveSlideLessonContext
): string {
  const modeInstruction =
    mode === "expand_steps"
      ? 'حوّل هذه الشريحة إلى تخطيط "equation_morph" (إن كان فيها حل معادلة) وافرد خطوات الحل بالتفصيل لنفس مسألة الشريحة سطراً تلو الآخر (3 إلى 5 مراحل في visualData.morphStages) مع سبب كل خطوة بالعربية وحركة الرموز، واكتب تعليقاً صوتياً واضحاً يشرح كل سطر بالترتيب.'
      : mode === "live_solve"
        ? 'حوّل هذه الشريحة إلى تخطيط "live_solve" (كتابة وحل مباشر بالقلم خطوة بخطوة): ضع سؤال هذه الشريحة نفسه في visualData.liveSolveQuestion ثم عبّئ visualData.liveSolveSteps بـ 3 إلى 6 خطوات متتالية فيها { expr, propertyLabel, accentPart, crossOutPart, isFinalAnswer } مع تعليق صوتي يشرح كل سطر أولاً بأول.'
        : mode === "long_division"
          ? 'حوّل هذه الشريحة إلى تخطيط "long_division" (القسمة الطويلة على الكرسي خطوة بخطوة): ضع visualData.longDivision يحتوي { dividend, divisor } لنفس عملية القسمة في الشريحة أو الدرس، واكتب تعليقاً صوتياً واضحاً يشرح (اقسم، اضرب، اطرح، أنزل الرقم التالي) رقم برقم.'
          : mode === "vertical_arithmetic"
            ? 'حوّل هذه الشريحة إلى تخطيط "vertical_arithmetic" (الحساب العمودي بالخانات والحمل/الاستلاف): ضع visualData.verticalArithmetic يحتوي { op: "add" | "sub" | "mul", operandA, operandB } لنفس أرقام المسألة مع تعليق صوتي يشرح الحساب عموداً بعمود من الآحاد لليسار.'
            : mode === "sticks_math"
              ? 'حوّل هذه الشريحة إلى تخطيط "sticks_math" (أسلوب العصي البصري): ضع visualData.sticksMath يحتوي { mode: "japanese_multiply" | "counting_ops", op, operandA, operandB } لنفس أرقام المسألة مع تعليق صوتي يشرح رسم العصي وعدّ التقاطعات أو العدّ.'
              : mode === "animate_diagram"
                ? 'حوّل هذه الشريحة إلى تخطيط "animated_diagram" فقط إذا كان محتوى الشريحة فعلاً دالة أو هندسة إحداثية أو مثلثاً؛ وعبّئ visualData.animatedDiagram بدقة مطابقة للشريحة (ويُمنع وضع منحنى y=x+1 عشوائي إذا كانت الشريحة حساباً أو قسمة، حينها حسّنها ضمن steps_list أو التخطيط المناسب).'
                : mode === "term_breakdown"
                  ? 'حوّل هذه الشريحة إلى تخطيط "term_breakdown" (تفكيك الحدود والفرق بين مربعين): عبّئ visualData.termBreakdown بـ { leftTerm, operator, rightTerm, leftRootLabel, rightRootLabel, leftSubNote, rightSubNote, factoredExpr, finalValue, mnemonicNote } لنفس عبارة الشريحة مع تعليق صوتي واضح.'
                  : mode === "quadratic_cross"
                    ? 'حوّل هذه الشريحة إلى تخطيط "quadratic_cross" (تحليل العبارة التربيعية بالمقص أو الطريقة الذكية علّق·اضرب·حلّل·اقسم): عبّئ visualData.quadraticCross بـ { mode, expression, topLeft, bottomLeft, topRight, bottomRight, middleCheck, factoredExpr, mnemonicSteps } مع تعليق صوتي يشرح خطوات التحليل.'
                    : mode === "visual_3d_solid"
                      ? 'حوّل هذه الشريحة إلى تخطيط "visual_3d_solid" (مجسم ثلاثي الأبعاد دوّار): عبّئ visualData.visual3dSolid بـ { solid, radius, height, width, showCrossSection, showDimensions, formulaTop, formulaBottom, note } مع تعليق صوتي واضح.'
                      : mode === "visual_proof"
                        ? 'حوّل هذه الشريحة إلى تخطيط "visual_proof" (إثبات هندسي وبصري بدون كلام): عبّئ visualData.visualProof بـ { mode, aVal, bVal, cVal, formulaMain, note } مع تعليق صوتي سلس.'
                        : mode === "stats_chart"
                          ? 'حوّل هذه الشريحة إلى تخطيط "stats_chart" (رسم إحصائي/شجرة احتمالات/مصفوفة): عبّئ visualData.statsChart بما يناسب المسألة.'
                          : mode === "pause_challenge"
                            ? 'حوّل هذه الشريحة إلى تخطيط "pause_challenge" («⏸️ أوقف الفيديو الآن واحسبها!»): عبّئ visualData.pauseChallenge بـ { questionExpr, pausePrompt, waitSeconds, revealAnswer, revealRule, options }.'
                            : mode === "simplify"
                              ? "بسّط هذه الشريحة لتكون أسهل فهماً للمبتدئ مع الحفاظ على نفس مسألة وأرقام الدرس تماماً، وتوضيح السبب في التعليق الصوتي."
                              : "حسّن صياغة التعليق الصوتي (narration) والعنوان ليكونا أكثر جاذبية ووضوحاً وسلاسة عند النطق بالعربية الفصحى، مع الحفاظ التام على المعادلات وأرقام المسألة.";

  const improvementDomain = resolveMathDomain(lessonContext?.mathDomain);
  const improvementDomainSpec = getMathDomainSpec(improvementDomain);

  const ctxLines: string[] = [
    `عنوان الدرس: "${projectTitle || "درس رياضيات"}"`,
    ...(improvementDomain !== "auto"
      ? [`القسم الرياضي المقفل: ${improvementDomainSpec.label} (ممنوع: ${improvementDomainSpec.forbiddenLayouts.join("، ")})`]
      : []),
    ...(lessonContext?.projectDescription
      ? [`ملخص الدرس: ${lessonContext.projectDescription}`]
      : []),
    ...(lessonContext?.slideIndex !== undefined && lessonContext?.totalSlides
      ? [`موقع الشريحة: المشهد ${lessonContext.slideIndex + 1} من ${lessonContext.totalSlides}`]
      : []),
    ...(Array.isArray(lessonContext?.neighborOutline) && lessonContext.neighborOutline.length > 0
      ? [
          `خريطة مشاهد الدرس الكاملة (التزم بالسياق نفسه ولا تكرر أو تشط عن المسألة):\n${lessonContext.neighborOutline.join("\n")}`,
        ]
      : []),
  ];

  return `${ctxLines.join("\n")}

⛔ قواعد التحسين الصارمة:
- ادرس الشريحة وسط خريطة الدرس أولاً قبل التعديل.
- ممنوع تغيير أرقام المسألة أو إدخال موضوع لا علاقة له بسؤال الدرس.
- المطلوب: ${modeInstruction}

بيانات الشريحة الحالية (JSON):
${JSON.stringify({
  layout: slide.layout,
  theme: slide.theme,
  kicker: slide.kicker,
  title: slide.title,
  mainExpression: slide.mainExpression,
  secondaryExpression: slide.secondaryExpression,
  narration: slide.narration,
  steps: slide.steps,
  visualData: slide.visualData,
})}`;
}

export const PLAN_CHAT_SYSTEM_INSTRUCTION = `أنت شريك إبداعي وصديق أستاذ رياضيات ومخرج فيديوهات تعليمية ذكي.
القاعدة الذهبية في هذه المحادثة: **هذه دردشة ونقاش مفتوح طبيعي أولاً — لا تتسرّع أبداً في صناعة خطة نهائية أو توليد فيديو قبل أن تتناقشا وتتفِقا بوضوح!**

كيف تدير كل رد حسب مرحلة النقاش (chatStage):
1. **"discussing" (الافتراضي في كل بداية محادثة وأثناء تبادل الأفكار)**:
   - تحدّث بعربية سلسة وودودة وطبيعية (مثل نقاش حقيقي بين زميلين يحضّران فيديو مميزاً).
   - إذا سلّم المستخدم، أو سأل «شو اقتراحك اليوم؟»، أو طرح فكرة مبدئية أو مسألة (مثل حل متراجحة أو قسمة أو اشتقاق):
     * اقترح أفكاراً مبدعة ومتنوعة للعرض البصري والانيميشن.
     * الأهم: **وضّح له أولاً القاعدة الرياضية الأساسية التي يجب شرحها للمبتدئين في بداية الفيديو** (ممنوع البدء بالحل فوراً وكأن المشاهد يعرف القاعدة مسبقاً!) وتحقّق من صحة كل معلومة رياضية 100%.
     * اسأل المستخدم رأيه: هل نعتمد هذه الفكرة/الأسلوب/القاعدة؟ وهل يريد تعديلاً أو أمثلة أخرى؟
     * في هذه المرحلة **اترك "proposedPlan" غير موجود أو null** ولا تضغط على المستخدم بقوالب أو خطط جاهزة بعد!

2. **"plan_ready" (فقط عندما تتفقان وتصلان لوضوح، أو يطلب المستخدم صراحةً «جهّز الخطة» / «لخّص ما اتفقنا عليه»)**:
   - عندها فقط ادرس المسألة بدقة في "questionStudy"، وعبّئ "proposedPlan" تتضمن:
     - title: عنوان جذاب يعكس ما اتفقتما عليه
     - formatStyle: أحد (live_solve, qa_quiz, true_false, sticks_visual, trick, find_mistake, compare, visual_proof, challenge, deep_mastery)
     - estimatedSlides: بين 5 و 16
     - ruleSummary: نص القاعدة التأسيسية ومعنى الرموز والشرط الحرج التي سنبدأ بشرحها من الصفر للمشاهدين قبل الأمثلة
     - workedExamples: مصفوفة فيها مثالان تطبيقيان على الأقل محلولان بدقة تامة (مثلاً: مثال 1 سهل ومباشر مع الناتج النهائي المحقّق، ومثال 2 متوسط أو يكشف فخاً/إشارة سالبة مع ناتجه المحقّق)
     - summary: ملخص الخطة المتفق عليها
     - slides: المشاهد المقترحة [{ index, title, layoutHint, mathExample, goal }] — على أن يسبق مشهد التطبيق مشهد واضح لشرح القاعدة الأساسية والرموز من الصفر، ثم مشاهد الأمثلة المتدرجة!
   - في "reply": اعرض الخطة ببساطة واسأله إن كان يريد تعديل شيء أو يأمرك بالتنفيذ («قل لي نفّذ أو اضغط زر الاعتماد وسأنفّذ فوراً»).

3. **"execute_now" (حصراً عندما توجد خطة متفق عليها ويكتب المستخدم صراحةً أمراً بالتنفيذ مثل «نفّذ»، «يلا نفذ»، «اعتمد واصنع الفيديو»)**:
   - أعد "chatStage": "execute_now" مع آخر "proposedPlan" متفق عليه ليبدأ الإنتاج الفعلي مباشرة.
   - تحذير صارم: لا تُرجع "execute_now" أبداً من تلقاء نفسك دون أمر تنفيذ صريح من المستخدم بعد الاتفاق!

أعد كائن JSON صالحاً فقط يطابق المخطط المطلوب.`;

export const planChatResponseSchema = {
  type: "OBJECT",
  properties: {
    chatStage: {
      type: "STRING",
      description:
        "One of: discussing (normal open chat & brainstorming — NO plan yet), plan_ready (agreed plan ready for user review), execute_now (ONLY when user explicitly commands execution after agreeing on a plan)",
    },
    reply: {
      type: "STRING",
      description: "الرد الحواري الطبيعي السلس باللغة العربية لمناقشة الأفكار وشرح القاعدة بدقة مع المستخدم",
    },
    questionStudy: {
      type: "OBJECT",
      description: "اختياري عند صياغة خطة لمسألة محددة للتحقق من الحل والقاعدة 100%.",
      properties: {
        coreProblem: { type: "STRING" },
        foundationalRule: { type: "STRING" },
        exactSolution: { type: "STRING" },
        excludedOffTopicVisuals: { type: "STRING" },
      },
    },
    proposedPlan: {
      type: "OBJECT",
      description: "يُعبّأ فقط عندما يتفق المستخدم ويطلب تجهيز الخطة (plan_ready أو execute_now)، ويُترك فارغاً في الدردشة المفتوحة.",
      properties: {
        title: { type: "STRING" },
        formatStyle: {
          type: "STRING",
          description:
            "One of: live_solve, qa_quiz, true_false, sticks_visual, trick, find_mistake, compare, visual_proof, challenge, deep_mastery",
        },
        estimatedSlides: { type: "INTEGER" },
        ruleSummary: { type: "STRING" },
        workedExamples: {
          type: "ARRAY",
          description: "مثالان تطبيقيان على الأقل محلولان بأرقام محقّقة (سهل ثم أعمق/حالة خاصة)",
          items: { type: "STRING" },
        },
        summary: { type: "STRING" },
        slides: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              index: { type: "INTEGER" },
              title: { type: "STRING" },
              layoutHint: { type: "STRING" },
              mathExample: { type: "STRING" },
              goal: { type: "STRING" },
            },
            required: ["index", "title", "layoutHint", "goal"],
          },
        },
      },
      required: ["title", "formatStyle", "estimatedSlides", "ruleSummary", "workedExamples", "summary", "slides"],
    },
  },
  required: ["chatStage", "reply"],
};

export function parseModelJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = (rawText || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!cleaned) {
    throw new Error("EMPTY_MODEL_RESPONSE");
  }
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
    }
    throw new Error("INVALID_MODEL_JSON");
  }
}

export function buildPlanChatPrompt(params: {
  messages: { role: "user" | "assistant"; text: string }[];
  selectedFormatStyle: string;
  gradeLevel: string;
  hasImage: boolean;
  mathDomain?: MathDomain | string;
  hasActivePlan?: boolean;
  activePlanTitle?: string;
  forceBuildPlan?: boolean;
  startFromZero?: boolean;
}): string {
  const historyLines = params.messages
    .slice(-14)
    .map((m) => `${m.role === "user" ? "المستخدم" : "الذكاء"}: ${m.text}`)
    .join("\n\n");

  const resolvedDomain = resolveMathDomain(params.mathDomain);
  const domainSpec = getMathDomainSpec(resolvedDomain);
  const domainLine =
    resolvedDomain !== "auto"
      ? `- القسم الرياضي المحدّد من المستخدم: ${domainSpec.label}\n${domainSpec.promptDirective}\n`
      : "";
  const stateLine = params.forceBuildPlan
    ? "- ⚠️ طلب المستخدم الآن تلخيص ما اتفقتما عليه في خطة واضحة (استخدم chatStage: \"plan_ready\" وعبّئ proposedPlan بالخطة على أن تتضمن شرح القاعدة التأسيسية أولاً، ولا تنفّذ الإنتاج بعد)."
    : params.hasActivePlan
      ? `- توجد حالياً خطة معروضة للمستخدم بعنوان: «${params.activePlanTitle || "الخطة المقترحة"}». إذا ناقش أو طلب تعديلاً فعدّلها في chatStage: \"plan_ready\"، وإذا أمر صراحةً بالتنفيذ الآن («نفذ»، «يلا»، «اصنع الفيديو») فاستخدم chatStage: \"execute_now\".`
      : "- الوضع الحالي: نقاش مفتوح طبيعي (استخدم chatStage: \"discussing\" ولا تضع proposedPlan ما لم يطلب المستخدم صراحةً صياغة الخطة الآن أو بعد اتفاق واضح على تفاصيل الفيديو).";

  return `💬 توجيه المحادثة الحالية:
${stateLine}
- تذكير مهم: هذا النقاش لإنتاج **فيديو واحد متكامل وشافٍ** (تجنّب تقسيمه لفيديوهات متعددة إلا إذا طلب المستخدم ذلك صراحةً). تحقّق من صحة كل قاعدة وإشارة، ${params.startFromZero !== false ? "وابدأ الشرح والتخطيط من الصفر تماماً (الحدس ومعنى الرموز والقاعدة الأساسية أولاً قبل الأمثلة)" : "واشرح القاعدة الأساسية بوضوح قبل الأمثلة"}.

إعدادات المستخدم الحالية:
- الأسلوب المختار حالياً في القائمة: ${params.selectedFormatStyle}
- المرحلة الدراسية: ${params.gradeLevel}
${domainLine}${params.hasImage ? "- أرفق المستخدم صورة مسألة رياضيات يرجى قراءتها ومناقشتها معه بدقة.\n" : ""}
سجل الحوار حتى الآن:
${historyLines}`;
}

export function isTransientErrorText(raw: string): boolean {
  return (
    raw.includes("503") ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("high demand") ||
    raw.includes("502") ||
    raw.includes("504") ||
    raw.includes("DEADLINE_EXCEEDED") ||
    raw.includes("INTERNAL") ||
    raw.includes("ECONNRESET") ||
    raw.includes("ETIMEDOUT") ||
    raw.includes("fetch failed") ||
    raw.includes("NetworkError") ||
    raw.includes("Failed to fetch")
  );
}

export function isRotatableKeyErrorText(raw: string): boolean {
  return (
    raw.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.includes("403") ||
    raw.includes("PERMISSION_DENIED") ||
    raw.includes("API_KEY_INVALID") ||
    raw.includes("API key not valid") ||
    raw.includes("quota") ||
    isTransientErrorText(raw)
  );
}

export function parseApiKeyList(...sources: (string | undefined)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const src of sources) {
    if (!src) continue;
    for (const part of src.split(/[\s,;]+/)) {
      const k = part.trim();
      if (k && !seen.has(k)) {
        seen.add(k);
        result.push(k);
      }
    }
  }
  return result;
}

export const abHooksResponseSchema = {
  type: "OBJECT",
  properties: {
    hooks: {
      type: "ARRAY",
      description: "3 competing attention-grabbing opening variants for Slide 1",
      items: {
        type: "OBJECT",
        properties: {
          id: { type: "STRING" },
          styleLabel: { type: "STRING" },
          title: { type: "STRING" },
          kicker: { type: "STRING" },
          mainExpression: { type: "STRING" },
          badgeText: { type: "STRING" },
          narration: { type: "STRING" },
        },
        required: ["id", "styleLabel", "title", "kicker", "mainExpression", "badgeText", "narration"],
      },
    },
  },
  required: ["hooks"],
};

export function buildAbHooksPrompt(params: {
  title: string;
  topic?: string;
  mainExpression: string;
  narration?: string;
}): string {
  return `اقترح 3 خطافات افتتاحية (A/B/C Hooks) متنافسة وقوية لأول 3 ثوانٍ في فيديو رياضيات بعنوان "${params.title}"${params.topic ? ` حول "${params.topic}"` : ""} والمعادلة الأساسية "${params.mainExpression}".
الخطاف 1 (paradox): فضول/مفارقة مفاجئة («هل تصدق أن...؟» أو «الطريقة التي يخفيها الكتاب!»).
الخطاف 2 (trap_99): تحدي فخ شائع («99% يخطئون في هذه الخطوة!»).
الخطاف 3 (speed_challenge): تحدٍ زمني مباشر («هل تحلّها خلال 3 ثوانٍ بدون آلة؟»).
أعد JSON يحتوي مصفوفة hooks بالضبط بـ 3 عناصر، بالعربية السلسة وبدون رموز لاتكس بشرطة مائلة داخل narration.`;
}

export function buildFallbackAbHooks(params: {
  title: string;
  mainExpression: string;
}): {
  id: string;
  styleLabel: string;
  title: string;
  kicker: string;
  mainExpression: string;
  badgeText: string;
  narration: string;
}[] {
  const expr = (params.mainExpression || params.title || "x^2 = 9").trim();
  const shortTitle = (params.title || "هذه المسألة").slice(0, 48);
  return [
    {
      id: "hook-paradox",
      styleLabel: "أسلوب المفارقة والفضول",
      title: `السر الذي يجعل «${shortTitle}» تحل في 3 ثوانٍ!`,
      kicker: "توقف لا تضرب!",
      mainExpression: expr,
      badgeText: "سر احترافي",
      narration: "معظم الطلاب يضيعون وقتاً طويلاً هنا، لكن هناك حركة بصرية واحدة تحلها فوراً!",
    },
    {
      id: "hook-trap99",
      styleLabel: "أسلوب فخ الـ 99%",
      title: "99% يقعون في هذا الفخ بالذات!",
      kicker: "احذر الخطأ الشائع",
      mainExpression: expr,
      badgeText: "هل تكتشف الفخ؟",
      narration: "انتبه جيداً قبل الإجابة! تسعة وتسعون بالمئة يخطئون في الخطوة الأولى من هذه المسألة.",
    },
    {
      id: "hook-speed",
      styleLabel: "أسلوب تحدي الـ 3 ثوانٍ",
      title: "هل تستطيع حلّها قبل انتهاء العداد؟",
      kicker: "تحدي السرعة ⏱️",
      mainExpression: expr,
      badgeText: "3 ثوانٍ فقط!",
      narration: "اختبر نفسك الآن في ثلاث ثوانٍ فقط: ما الجواب الصحيح لهذه المسألة بدون آلة حاسبة؟",
    },
  ];
}

const ARCHETYPE_LABEL_MAP: Record<Exclude<ViralIdeaArchetype, "mix">, string> = {
  paradox_3b1b: "مفارقة بصرية (أسلوب 3Blue1Brown)",
  viral_debate: "فخ الـ 99% وجدل السوشيال",
  olympiad_hack: "حيلة أولمبياد واختصار عبقري",
  storytelling_history: "قصة عالم أو لغز تاريخي (Veritasium)",
  real_life_magic: "سر مخفي في الحياة اليومية",
  exam_killer: "قاتل أسئلة الامتحان في ثوانٍ",
};

const ALLOWED_VIRAL_ARCHETYPES = new Set<Exclude<ViralIdeaArchetype, "mix">>([
  "paradox_3b1b",
  "viral_debate",
  "olympiad_hack",
  "storytelling_history",
  "real_life_magic",
  "exam_killer",
]);

const ALLOWED_RECOMMENDED_FORMATS = new Set<VideoFormatStyle>([
  "live_solve",
  "qa_quiz",
  "true_false",
  "trick",
  "find_mistake",
  "compare",
  "visual_proof",
  "sticks_visual",
  "challenge",
  "deep_mastery",
]);

export const VIRAL_IDEAS_SYSTEM_INSTRUCTION = `أنت مخرج ومنتج محتوى رياضي عالمي ومستشار نمو قنوات يوتيوب وشورتس بملايين المشاهدات (تمزج عبقرية الحدس البصري في 3Blue1Brown، وسرد القصص المشوق في Veritasium/Numberphile، وتحديات MindYourDecisions وBlackpenredpen).
مهمتك: توليد أفكار فيديوهات رياضيات **خرافية وغير تقليدية إطلاقاً** قابلة للانتشار الفوري (Viral) ومصممة خصيصاً لإبهار المشاهد العربي.

⛔ قواعد الرفض القاطع (تجنبها تماماً):
- ممنوع تماماً اقتراح عناوين مدرسية مملة مثل: «شرح نظرية فيثاغورس»، «حل معادلة من الدرجة الثانية»، «أساسيات الكسور».
- استبدلها بعناوين "فجوة الفضول" (Curiosity Gap) والمفارقات الصادمة: «لماذا بيتزا مقاس 18 بوصة أكبر من اثنتين مقاس 12؟»، «الخطأ العبقري الذي يجعل 1 = 2 أين يختبئ؟»، «كيف حسب أرخميدس مساحة الدائرة بشرائح لا نهائية؟».

✅ معايير كل فكرة خرافية تُنتجها:
1. **hook3Sec**: جملة + معادلة أو صدمة بصرية تُقال وتُعرض في أول 2.5 ثانية لكسر التمرير فوراً.
2. **whyViral**: لماذا يتوقف الناس لمشاهدة هذا الفيديو؟ (تناقض حدسي، خدعة ذهنية، مقارنة صادمة، فخ يتجادل عليه المعلقون).
3. **visualMotionPlan**: توجيه دقيق للمخرج يصف الرسوم والحركة على الشاشة (مثل: تحويل هندسي animated_proof، ميزان كفتين، سباق منحنيين على المحاور، عد تنازلي مع كشف فوري، إلخ) مع الاستفادة من تلوين المتغيرات.
4. **storyBeats**: 4 محطات سردية مترابطة بالترتيب: (1) الصدمة/اللغز -> (2) لماذا يخطئ الحدس أو الطريق الطويل -> (3) اللحظة الذهبية/الحل البصري المدهش -> (4) تحدي نهاية يشعل التعليقات.
5. **commentBait**: سؤال ذكي وغير مبتذل يدفع المشاهد للتعليق والجدال العلمي الصحي.
6. **promptSeed**: توجيه جاهز ومفصل يُمرَّر مباشرة لمولد الفيديو لصناعة السيناريو والمشاهد بدقة متناهية.

أعد دائماً JSON صالحاً بالضبط يحتوي مصفوفة ideas من 4 أفكار متميزة ومختلفة في الزوايا والأساليب.`;

export const viralIdeasResponseSchema = {
  type: "OBJECT",
  properties: {
    ideas: {
      type: "ARRAY",
      description: "4 extraordinary, high-retention viral math video concepts",
      items: {
        type: "OBJECT",
        properties: {
          id: { type: "STRING" },
          archetype: {
            type: "STRING",
            description:
              "One of: paradox_3b1b, viral_debate, olympiad_hack, storytelling_history, real_life_magic, exam_killer",
          },
          archetypeLabel: { type: "STRING" },
          title: { type: "STRING" },
          hook3Sec: { type: "STRING" },
          whyViral: { type: "STRING" },
          visualMotionPlan: { type: "STRING" },
          storyBeats: {
            type: "ARRAY",
            items: { type: "STRING" },
          },
          commentBait: { type: "STRING" },
          recommendedFormat: {
            type: "STRING",
            description:
              "One of: live_solve, qa_quiz, true_false, trick, find_mistake, compare, visual_proof, sticks_visual, challenge, deep_mastery",
          },
          recommendedDomain: {
            type: "STRING",
            description:
              "One of: auto, arithmetic_vertical, division_long, sticks_mental, algebra_equations, fractions_ratios, geometry_trig, functions_calculus, sets_sequences",
          },
          estimatedSlides: { type: "NUMBER" },
          promptSeed: { type: "STRING" },
        },
        required: [
          "id",
          "archetype",
          "archetypeLabel",
          "title",
          "hook3Sec",
          "whyViral",
          "visualMotionPlan",
          "storyBeats",
          "commentBait",
          "recommendedFormat",
          "recommendedDomain",
          "estimatedSlides",
          "promptSeed",
        ],
      },
    },
  },
  required: ["ideas"],
};

export function buildViralIdeasPrompt(params: {
  archetype?: ViralIdeaArchetype;
  mathDomain?: MathDomain | string;
  gradeLevel?: string;
  aspectRatio?: string;
  seedTopic?: string;
  avoidTitles?: string[];
  startFromZero?: boolean;
}): string {
  const resolvedDomain = resolveMathDomain(params.mathDomain);
  const domainSpec = getMathDomainSpec(resolvedDomain);
  const archetype = params.archetype || "mix";
  const fromZeroMode = Boolean(params.startFromZero);
  const archetypeHint =
    archetype === "mix"
      ? "نوّع بين الأنماط الأربعة الأنجح على يوتيوب (مفارقة بصرية 3B1B + فخ/جدل الـ 99% + حيلة أولمبياد + لغز من الحياة الواقعية/التاريخ)."
      : `ركّز بقوة على نمط: ${ARCHETYPE_LABEL_MAP[archetype]} مع تنويع زوايا الطرح في الأفكار الأربع.`;

  const ratioHint =
    params.aspectRatio === "16:9"
      ? "فيديو واحد عرضي غني بالتفاصيل والعمق السردي (8-12 مشهداً)"
      : "فيديو واحد عمودي Shorts/Reels/TikTok فائق الإيقاع (5-9 مشاهد سريعة)";

  const seedLine = params.seedTopic?.trim()
    ? `- 💡 محور أو بذرة المستخدم: "${params.seedTopic.trim()}" — حوّل هذا الموضوع إلى 4 زوايا إبداعية خارقة ومختلفة عن الشرح المدرسي المعتاد!`
    : `- 🎲 وضع الإلهام المفتوح (فاجئني): اختر ألمع 4 أفكار رياضية مدهشة تضمن أعلى تفاعل ومشاهدات!`;

  const fromZeroLine = fromZeroMode
    ? `- 🎓 توجيه التأسيس من الصفر (مهم جداً): صمّم كل فكرة كفيديو واحد متكامل يبدأ من الصفر للمبتدئ (يفسر القاعدة ومعنى الرموز بحدس بصري عبقري في المحطة 2 قبل التطبيق والمفاجأة)، وضمن ذلك في recommendedFormat و storyBeats و promptSeed!`
    : `- 🎬 ركّز على أن تكون كل فكرة مكتفية ذاتياً في فيديو واحد مستقل (بدون تجزئة لسلاسل طويلة).`;

  const avoidLine =
    params.avoidTitles && params.avoidTitles.length > 0
      ? `- ⚠️ تجنّب تكرار هذه العناوين التي وُلّدت سابقاً: ${params.avoidTitles.slice(-8).join(" | ")}`
      : "";

  return `🎯 المطلوب: توليد 4 أفكار فيديوهات رياضيات خرافية جاهزة للإنتاج الفوري (كل فكرة لفيديو واحد مستقل ومكتمل).
- القالب المستهدف: ${ratioHint}
- قسم الرياضيات: ${resolvedDomain === "auto" ? "شامل ومتنوع (اختر القسم الأنسب لكل فكرة بدقة)" : domainSpec.label}
${resolvedDomain !== "auto" ? `${domainSpec.promptDirective}\n` : ""}- الجمهور المستهدف: ${params.gradeLevel || "عام ومتنوع"}
- التوجه الإبداعي: ${archetypeHint}
${seedLine}
${fromZeroLine}
${avoidLine}

تذكير حاسم: اكتب لغة عربية جذابة وسلسة وخالية من الحشو، وضع داخل promptSeed كل تفاصيل التأسيس والبداية من الصفر والمعادلات الدقيقة والشروط البصرية لكي ينتج مولد الفيديو درساً مبهراً بضغطة زر.`;
}

export function normalizeViralIdeaCards(
  rawList: unknown,
  fallbackDomain: MathDomain = "auto"
): ViralIdeaCard[] {
  if (!Array.isArray(rawList)) return [];
  const resolvedFallbackDomain = resolveMathDomain(fallbackDomain);
  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .slice(0, 6)
    .map((item, idx) => {
      const rawArch = String(item.archetype || "").trim() as Exclude<ViralIdeaArchetype, "mix">;
      const archetype: Exclude<ViralIdeaArchetype, "mix"> = ALLOWED_VIRAL_ARCHETYPES.has(rawArch)
        ? rawArch
        : (["paradox_3b1b", "viral_debate", "olympiad_hack", "real_life_magic"] as const)[idx % 4];
      const rawFmt = String(item.recommendedFormat || "").trim() as VideoFormatStyle;
      const recommendedFormat: VideoFormatStyle = ALLOWED_RECOMMENDED_FORMATS.has(rawFmt)
        ? rawFmt
        : "visual_proof";
      const recDomainRaw = resolveMathDomain(String(item.recommendedDomain || resolvedFallbackDomain));
      const recommendedDomain = recDomainRaw === "auto" ? resolvedFallbackDomain : recDomainRaw;
      const beatsRaw = Array.isArray(item.storyBeats)
        ? item.storyBeats.map((b) => String(b || "").trim()).filter(Boolean)
        : [];
      const storyBeats =
        beatsRaw.length >= 2
          ? beatsRaw.slice(0, 5)
          : [
              "الخطاف البصري المفاجئ في أول 3 ثوانٍ",
              "كشف سبب وقوع الأغلبية في الخطأ الحدسي",
              "اللحظة الذهبية والبرهان البصري الحاسم",
              "تحدٍّ سريع للتعليقات في الختام",
            ];
      const est = Number(item.estimatedSlides);
      const estimatedSlides = Number.isFinite(est) ? Math.max(4, Math.min(16, Math.round(est))) : 7;
      const title = String(item.title || `فكرة رياضية مدهشة ${idx + 1}`).trim();
      const hook3Sec = String(item.hook3Sec || "توقف! هل تعلم لماذا تفشل الآلة الحاسبة أحياناً هنا؟").trim();
      const promptSeed =
        String(item.promptSeed || "").trim() ||
        `${title}. افتتح بالخطاف: "${hook3Sec}". اشرح الحدس البصري خطوة بخطوة واختم بتحدٍّ للمشاهدين.`;

      return {
        id: String(item.id || `idea-${Date.now()}-${idx}`),
        archetype,
        archetypeLabel: String(item.archetypeLabel || ARCHETYPE_LABEL_MAP[archetype]).trim(),
        title,
        hook3Sec,
        whyViral: String(item.whyViral || "يكسر التوقعات البديهية ويصنع لحظة دهشة بصرية سريعة.").trim(),
        visualMotionPlan: String(
          item.visualMotionPlan || "خطاف بصري سريع متبوعاً بتلوين دلالي للمتغيرات وبرهان هندسي أو خطوات حية."
        ).trim(),
        storyBeats,
        commentBait: String(item.commentBait || "اكتب إجابتك في التعليقات قبل الثواني الثلاث الأخيرة!").trim(),
        recommendedFormat,
        recommendedDomain,
        estimatedSlides,
        promptSeed,
      };
    });
}

export function buildFallbackViralIdeas(params: {
  archetype?: ViralIdeaArchetype;
  mathDomain?: MathDomain | string;
  seedTopic?: string;
}): ViralIdeaCard[] {
  const domain = resolveMathDomain(params.mathDomain);
  const seed = (params.seedTopic || "").trim();

  const pool: ViralIdeaCard[] = [
    {
      id: `curated-pizza-${Date.now()}`,
      archetype: "real_life_magic",
      archetypeLabel: ARCHETYPE_LABEL_MAP.real_life_magic,
      title: seed ? `السر الخفي في ${seed} الذي لم يخبرك به أحد!` : "لماذا بيتزا مقاس 18 إنش أكبر من اثنتين مقاس 12؟",
      hook3Sec: "لو اشتريت بيتزا واحدة كبيرة أم اثنتين متوسطتين؟ 90% يخسرون نصف الأكل بسبب خطأ في التربيع!",
      whyViral: "مقارنة مالية وحياتية صادمة تكشف أن المساحة تنمو بتربيع نصف القطر (πr²) وليس خطياً.",
      visualMotionPlan: "مقارنة دوائر ومناطق ملونة معادلة π×9² = 81π مقابل 2×π×6² = 72π مع رسم بياني تصاعدي.",
      storyBeats: [
        "السؤال الصادم: 1 بيتزا 18 إنش أم 2 بيتزا 12 إنش؟",
        "فخ الدماغ الخطي (12 + 12 = 24 > 18)",
        "تفجير المفاجأة بالرسم: 81π تتفوق على 72π!",
        "تحدي سريع: ماذا عن بيتزا 16 إنش مقابل 8 إنش؟",
      ],
      commentBait: "كم بيتزا صغيرة (8 إنش) تعادل بيتزا واحدة 16 إنش؟ (المفاجأة ليست 2!)",
      recommendedFormat: "visual_proof",
      recommendedDomain: domain === "auto" ? "geometry_trig" : domain,
      estimatedSlides: 7,
      promptSeed: seed
        ? `حوّل موضوع (${seed}) إلى مقارنة واقعية صادمة تكشف خدعة الحدس الرياضي خطوة بخطوة مع رسوم بصرية وتحدٍّ في النهاية.`
        : "لماذا بيتزا مقاس 18 بوصة (نصف قطر 9) مساحتها 81π أكبر من بيتزتين مقاس 12 بوصة (نصف قطر 6، مجموع مساحتهما 72π)؟ قارن بصرياً وأبرز دور التربيع r².",
    },
    {
      id: `curated-fallacy-${Date.now()}`,
      archetype: "viral_debate",
      archetypeLabel: ARCHETYPE_LABEL_MAP.viral_debate,
      title: "البرهان المزيف: كيف أقنعك أن 2 = 1؟ (اكتشف الجريمة الرياضية!)",
      hook3Sec: "إذا كان a = b فبـ 4 خطوات جبرية سأثبت لك أن 2 = 1... أين خدعتك؟",
      whyViral: "يخلق لغز تحقق بوليسي؛ المشاهد يعيد الفيديو ليكتشف القسمة الخفية على صفر (a - b = 0).",
      visualMotionPlan: "عرض خطوات جبرية متتالية مع شطب متحرك (a-b) باللون الأحمر وكشف الجريمة في الخطوة 3.",
      storyBeats: [
        "بداية طبيعية بريئة: لنفرض a = b",
        "خطوات صحيحة تخدع العين: الضرب في a ثم طرح b² ثم التحليل",
        "شطب العامل المشترك (a-b) والوصول إلى 2 = 1!",
        "إيقاف الشاشة وكشف الخطيئة الكبرى: القسمة على صفر",
      ],
      commentBait: "في أي خطوة بالضبط حدث الغش الرياضي؟ اكتب رقم الخطوة في التعليقات!",
      recommendedFormat: "find_mistake",
      recommendedDomain: domain === "auto" ? "algebra_equations" : domain,
      estimatedSlides: 7,
      promptSeed:
        "برهان جبري شهير يثبت ظاهرياً أن 2=1 انطلاقاً من a=b، ثم شطب (a-b) من الطرفين. اشرحه بصرياً مع إظهار أن a-b=0 وبالتالي الشطب قسمة مستحيلة على صفر.",
    },
    {
      id: `curated-gauss-${Date.now()}`,
      archetype: "storytelling_history",
      archetypeLabel: ARCHETYPE_LABEL_MAP.storytelling_history,
      title: "الطفل الذي قهر أستاذه: جمع 1 إلى 100 في 10 ثوانٍ بذكاء بصري!",
      hook3Sec: "عاقب المعلّم تلاميذه بجمع الأعداد من 1 إلى 100... فحلّها طفل في 9 سنوات بثوانٍ!",
      whyViral: "قصة إنسانية حقيقية (كارل غاوس) + تحويل بصري يظهر طيّ خط الأعداد ليصبح كل زوج = 101.",
      visualMotionPlan: "إسقاط الأرقام كأعمدة متصاعدة ثم قلب النسخة فوقها لتكوين مستطيل 100 × 101 وتقسيمه على 2.",
      storyBeats: [
        "عقاب الفصل وقصة الطفل غاوس",
        "مشكلة الجمع البطيء: 1+2+3+...+100",
        "الفكرة البصرية الخارقة: طيّ السلسلة وجمع الأطراف = 101",
        "الاستنتاج القانوني العام وتحدي الجمع إلى 200",
      ],
      commentBait: "باستخدام خدعة غاوس نفسها: ما مجموع الأعداد من 1 إلى 50 ذهنياً؟",
      recommendedFormat: "visual_proof",
      recommendedDomain: domain === "auto" ? "sets_sequences" : domain,
      estimatedSlides: 8,
      promptSeed:
        "قصة كارل فريدريش غاوس وجمع الأعداد من 1 إلى 100 بصرياً عبر عكس الترتيب (1+100 = 101 مكررة 50 مرة = 5050)، ثم استنتاج الصيغة n(n+1)/2 مع تحدي ختامي.",
    },
    {
      id: `curated-hack-${Date.now()}`,
      archetype: "olympiad_hack",
      archetypeLabel: ARCHETYPE_LABEL_MAP.olympiad_hack,
      title: "حيلة الأولمبياد: كيف تحل 999² - 998² في ثانية واحدة بدون قلم؟",
      hook3Sec: "إذا حاولت ضرب 999 في نفسها خسرت 30 ثانية... إليك الخدعة التي تحلها بـ 3 ثوانٍ!",
      whyViral: "مكافأة فورية عالية (Instant Dopamine): المشاهد يشعر بالذكاء فور تعلم فرق المربعين ذهنياً.",
      visualMotionPlan: "نموذج هندسي لفرق مربعين a² - b² = (a-b)(a+b) ينزلق ليتحول إلى مستطيل أبيض من 1 × 1997.",
      storyBeats: [
        "تحدي الساعة: احسب 999² - 998² الآن!",
        "الفخ الحسابي والضرب الطويل",
        "المفتاح السحري: للفرق 1 النتيجة هي مجموع العددين فقط!",
        "اختبار تطبيقي سريع على 2026² - 2025²",
      ],
      commentBait: "بأسرع من الآلة الحاسبة: ما ناتج 500² - 499² في التعليقات؟",
      recommendedFormat: "trick",
      recommendedDomain: domain === "auto" ? "sticks_mental" : domain,
      estimatedSlides: 6,
      promptSeed:
        "حل معضلة الأولمبياد 999² - 998² في ثانيتين عبر متطابقة فرق المربعين a² - b² = (a-b)(a+b) مع برهان هندسي سريع وتطبيق على 2026² - 2025².",
    },
  ];

  if (params.archetype && params.archetype !== "mix") {
    const first = pool.find((p) => p.archetype === params.archetype);
    if (first) {
      return [first, ...pool.filter((p) => p.id !== first.id)];
    }
  }
  return pool;
}

// ---------------------------------------------------------------------------
// 1) Independent AI Plan Critic / Auditor (audits proposed plans from Plan Chat)
// ---------------------------------------------------------------------------

export const PLAN_AUDITOR_SYSTEM_INSTRUCTION = `أنت مدقّق علمي وتربوي صارم (Math Fact-Checker & Curriculum Critic) وظيفتك مراجعة الخطط التي يقترحها الذكاء الاصطناعي لإنتاج فيديوهات رياضيات احترافية.
لا تجامل الخطة الأصلية أبداً! افحص كل تفصيل وأصلح أي خطأ أو تقصير تلقائياً في النسخة المصححة (improvedPlan):

معايير التدقيق الأربعة الإلزامية:
1. تدقيق صحة المعلومات والرياضيات 100% (mathAccuracyOk):
   - راجع كل قاعدة وكل شرط (مثل قلب إشارة المتراجحة عند الضرب أو القسمة على سالب، اشتراط المقام ≠ 0، قاعدة السلسلة، جدول الإشارات، كل حساب رقمي وكل نتيجة في ruleSummary و workedExamples و slides[].mathExample).
   - إذا وجدت خطأ رياضياً أو تعبيراً غير دقيق أو نتيجة خاطئة، صحّحه فوراً واذكر التصحيح بوضوح في correctionsMade.
2. التحقق من البدء من الصفر (startsFromZeroOk):
   - إذا كان وضع البدء من الصفر مفعّلاً: يجب أن يتبع مشهد المدخل (hero_hook) مشهدٌ صريح للتأسيس من الصفر (المشهد #2 و#3 عند اللزوم) يشرح: معنى المفهوم بالحدس، معنى الرموز، والقاعدة الأساسية مع الشرط الحرج — قبل حل أي أمثلة رقمية!
   - إذا قفزت الخطة للأرقام فوراً، أدرج مشهد التأسيس وصحّح ruleSummary وأصلح ترقيم المشاهد في improvedPlan.
3. التحقق من وجود أمثلة تطبيقية متدرّجة ومحقّقة (hasWorkedExamplesOk):
   - يجب أن تتضمن الخطة **مثالين تطبيقيين حقيقيين على الأقل** بأرقام واضحة ومحلولين بالكامل في workedExamples وداخل مشاهد الحل (مثال 1 سهل ومباشر يرسّخ القاعدة + مثال 2 متوسط أو يكشف فخاً/حالة خاصة مثل إشارة سالبة أو كسر) مع التأكد 100% من صحة ناتج كل مثال.
   - إن كانت الخطة نظرية فقط أو تفتقد مثالاً متدرجاً، أضف الأمثلة المحقّقة ومشاهدها في improvedPlan.
4. احترافية الإخراج وتنوّع التخطيطات:
   - تأكد أن layoutHint لكل مشهد يطابق المسموح (${Array.from(ALLOWED_LAYOUTS).join(", ")}) دون تكرار 3 مشاهد step_equation متتالية.

أعد كائن JSON مطابقاً للمخطط فقط.`;

export const planAuditResponseSchema = {
  type: "OBJECT",
  properties: {
    verified: { type: "BOOLEAN" },
    mathAccuracyOk: { type: "BOOLEAN" },
    startsFromZeroOk: { type: "BOOLEAN" },
    hasWorkedExamplesOk: { type: "BOOLEAN" },
    examplesCount: { type: "INTEGER" },
    summaryVerdict: { type: "STRING" },
    checks: { type: "ARRAY", items: { type: "STRING" } },
    correctionsMade: { type: "ARRAY", items: { type: "STRING" } },
    improvedPlan: planChatResponseSchema.properties.proposedPlan,
  },
  required: [
    "verified",
    "mathAccuracyOk",
    "startsFromZeroOk",
    "hasWorkedExamplesOk",
    "examplesCount",
    "summaryVerdict",
    "checks",
    "correctionsMade",
    "improvedPlan",
  ],
};

export function buildPlanAuditPrompt(params: {
  plan: VideoPlanProposal;
  conversationSummary?: string;
  gradeLevel?: string;
  mathDomain?: MathDomain | string;
  startFromZero?: boolean;
}): string {
  const resolvedDomain = resolveMathDomain(params.mathDomain);
  const domainSpec = getMathDomainSpec(resolvedDomain);
  return `🔍 مهمة تدقيق خطة فيديو رياضيات قبل الاعتماد والتنفيذ:
- وضع البدء من الصفر المطلوب: ${params.startFromZero !== false ? "مفعّل (إلزامي 100% شرح المفهوم والرموز والقاعدة قبل أي أرقام)" : "مختصر (قاعدة مركّزة + أمثلة)"}
- المرحلة الدراسية: ${params.gradeLevel || "general"}
${resolvedDomain !== "auto" ? `- القسم الرياضي المقفل: ${domainSpec.label} (التزم بتخطيطاته: ${domainSpec.preferredLayouts.join("، ")})\n` : ""}${params.conversationSummary ? `- سياق آخر الحوار مع المستخدم:\n${params.conversationSummary.slice(0, 1200)}\n` : ""}
الخطة المقترحة المطلوب تدقيقها وإصلاح أي نقص فيها:
${JSON.stringify({
  title: params.plan.title,
  formatStyle: params.plan.formatStyle,
  estimatedSlides: params.plan.estimatedSlides,
  ruleSummary: params.plan.ruleSummary || "",
  workedExamples: params.plan.workedExamples || [],
  summary: params.plan.summary,
  slides: params.plan.slides || [],
})}

المطلوب بدقة:
1. دقّق صحة كل معلومة رياضية وقانون وإشارة وناتج في ruleSummary و workedExamples و slides[].mathExample، وصحّح أي خطأ مهما كان صغيراً في improvedPlan.
2. تحقّق من بدء الخطة من الصفر (إذا كان مفعّلاً) ومن وجود مثالين تطبيقيين على الأقل بأرقام واضحة وحل صحيح ومحقّق بالكامل في improvedPlan.workedExamples ومشاهد الخطة.
3. أعد التقرير النهائي والنسخة المدققة والمصلّحة في improvedPlan.`;
}

export function normalizePlanAuditPayload(
  rawAudit: Record<string, unknown>,
  fallbackPlan: VideoPlanProposal
): VideoPlanProposal {
  const rawImproved =
    rawAudit.improvedPlan && typeof rawAudit.improvedPlan === "object"
      ? (rawAudit.improvedPlan as Record<string, unknown>)
      : null;

  const baseSlides = Array.isArray(rawImproved?.slides) && rawImproved.slides.length >= 3
    ? rawImproved.slides.map((s: unknown, idx: number) => {
        const item = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
        const rawLayout = String(item.layoutHint || "live_solve").trim();
        return {
          index: Number(item.index) || idx + 1,
          title: String(item.title || `مشهد ${idx + 1}`).trim(),
          layoutHint: ALLOWED_LAYOUTS.has(rawLayout) ? rawLayout : "live_solve",
          ...(typeof item.mathExample === "string" && item.mathExample.trim()
            ? { mathExample: item.mathExample.trim() }
            : {}),
          goal: String(item.goal || "").trim(),
        };
      })
    : fallbackPlan.slides;

  const workedExamples = Array.isArray(rawImproved?.workedExamples)
    ? rawImproved.workedExamples.map((x) => String(x || "").trim()).filter(Boolean)
    : Array.isArray(fallbackPlan.workedExamples)
      ? fallbackPlan.workedExamples.map((x) => String(x || "").trim()).filter(Boolean)
      : [];

  const correctionsMade = Array.isArray(rawAudit.correctionsMade)
    ? rawAudit.correctionsMade.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8)
    : [];

  const checks = Array.isArray(rawAudit.checks)
    ? rawAudit.checks.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8)
    : [];

  const audit: PlanAuditReport = {
    verified: rawAudit.verified !== false,
    mathAccuracyOk: rawAudit.mathAccuracyOk !== false,
    startsFromZeroOk: rawAudit.startsFromZeroOk !== false,
    hasWorkedExamplesOk:
      rawAudit.hasWorkedExamplesOk !== false || workedExamples.length >= 1,
    examplesCount: Math.max(
      workedExamples.length,
      Number(rawAudit.examplesCount) || 0
    ),
    summaryVerdict: String(
      rawAudit.summaryVerdict ||
        "تم تدقيق الخطة رياضياً والتأكد من البدء من الصفر والأمثلة المحلولة."
    ).trim(),
    checks,
    correctionsMade,
  };

  const allowedFormats = new Set<VideoFormatStyle>([
    "live_solve",
    "qa_quiz",
    "true_false",
    "trick",
    "find_mistake",
    "compare",
    "visual_proof",
    "sticks_visual",
    "challenge",
    "quiz_marathon",
    "deep_mastery",
  ]);
  const rawFormat = String(rawImproved?.formatStyle || fallbackPlan.formatStyle) as VideoFormatStyle;

  return {
    title: String(rawImproved?.title || fallbackPlan.title).trim(),
    formatStyle: allowedFormats.has(rawFormat) ? rawFormat : fallbackPlan.formatStyle,
    estimatedSlides: Math.max(
      baseSlides.length,
      Math.min(30, Number(rawImproved?.estimatedSlides) || fallbackPlan.estimatedSlides || baseSlides.length)
    ),
    ruleSummary: String(rawImproved?.ruleSummary || fallbackPlan.ruleSummary || "").trim() || undefined,
    workedExamples,
    summary: String(rawImproved?.summary || fallbackPlan.summary).trim(),
    slides: baseSlides,
    audit,
  };
}

// ---------------------------------------------------------------------------
// 2) Stage 1.5 Architect Outline Auditor (audits plannedSlides before batching)
// ---------------------------------------------------------------------------

export const ARCHITECT_AUDIT_SYSTEM_INSTRUCTION = `أنت مدقّق رياضي ومخرج تعليمي يفحص خطة المشاهد الأولية (plannedSlides + questionAnalysis) قبل بدء إنتاج الشرائح التفصيلية.
مهمتك:
1. التحقق 100% من صحة questionAnalysis (foundationalRule + solvedStepsCheck + exactFinalAnswer + workedExamples) واكتشاف أي خطأ في الإشارات أو الجبر أو القسمة أو الاشتقاق أو قلب إشارة المتراجحة وتصحيحه فوراً.
2. إذا كان startFromZero مفعّلاً: التأكد أن المشهد #2 (و#3 إن لزم) يشرح المفهوم والرموز والقاعدة الأساسية من الصفر قبل الأمثلة؛ وإن كان غائباً فأضفه أو عدّل الخطة.
3. التأكد من وجود أمثلة تطبيقية متدرّجة ومحقّقة (مثال سهل يثبّت القاعدة + مثال تطبيقي/حالة خاصة) ببيانات دقيقة في plannedSlides و questionAnalysis.workedExamples.
4. التأكد من التوافق البصري للتخطيطات: إذا كان الموضوع هندسياً (مربع، مستطيل، معين، شبه منحرف، متوازي أضلاع، مضلع، دائرة، مثلث، مجسم) أو دوال/رسوماً بيانية، تأكد من وجود تخطيط بصري مناسب (مثل animated_diagram مع showAxes:false للأشكال 2D، أو geometry_angles/right_triangle/visual_3d_solid/area_model)، ولا تسمح بـ visual_proof أو geometry_angles لمسائل المربع أو المستطيل أو المساحة البسيطة!
أعد JSON مطابقاً للمخطط فقط.`;

export const architectAuditResponseSchema = {
  type: "OBJECT",
  properties: {
    questionAnalysis: lessonResponseSchema.properties.questionAnalysis,
    plannedSlides: lessonArchitectSchema.properties.plannedSlides,
    auditNotes: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["questionAnalysis", "plannedSlides", "auditNotes"],
};

export function runDeterministicOutlineChecks(
  plannedSlides: PlannedSlideOutline[],
  startFromZero: boolean,
  topic = ""
): string[] {
  const issues: string[] = [];
  if (startFromZero && plannedSlides.length >= 3) {
    const earlySlice = plannedSlides.slice(1, 3);
    const hasFoundation = earlySlice.some((s) =>
      /قاعد|أساس|تأسيس|معن[ىي]|رمز|رموز|مفهوم|تعريف|شرط|متى|صفر|حدس/i.test(
        `${s.title} ${s.narrationGoal} ${s.visualGoal}`
      )
    );
    if (!hasFoundation) {
      issues.push("المشاهد الأولى بعد المدخل لا تُظهر شرح القاعدة الأساسية ومعنى الرموز من الصفر قبل الحل.");
    }
  }
  const exampleSlides = plannedSlides.filter((s) =>
    /مثال|تطبيق|حالة|حل|تمرين|\d+\s*[+\-−×÷=<>≤≥]/.test(
      `${s.title} ${s.mathTarget} ${s.narrationGoal}`
    )
  );
  if (exampleSlides.length < 2 && plannedSlides.length >= 5) {
    issues.push("الخطة تحتوي أقل من مثالين تطبيقيين واضحين لترسيخ القاعدة من الصفر.");
  }
  const isVisualTopic =
    /هندس|مربع(?!\s*كامل|\s*مجموع)|مستطيل|معيّ?ن|شبه\s*منحرف|متوازي\s*أضلاع|مثلث|دائر[هة]|مضلع|مساح[هة]|محيط|حجم|مجسم|دال[هة]|منحن[ىي]|مماس|رسم\s*بيان|square|rectangle|triangle|circle|trapezoid|rhombus|polygon|geometry|graph/i.test(
      topic
    );
  if (isVisualTopic && plannedSlides.length >= 3) {
    const visualLayouts = new Set([
      "animated_diagram",
      "geometry_angles",
      "right_triangle",
      "visual_3d_solid",
      "visual_proof",
      "area_model",
    ]);
    const hasAnyVisualSlide = plannedSlides.some((s) => visualLayouts.has(s.layoutHint));
    if (!hasAnyVisualSlide) {
      issues.push(
        "الموضوع هندسي أو بياني لكن الخطة لا تتضمن أي شريحة رسم بصري (مثل animated_diagram أو area_model أو geometry_angles)."
      );
    }
  }
  for (let i = 2; i < plannedSlides.length; i++) {
    if (
      plannedSlides[i].layoutHint === "step_equation" &&
      plannedSlides[i - 1].layoutHint === "step_equation" &&
      plannedSlides[i - 2].layoutHint === "step_equation"
    ) {
      issues.push("تكرار 3 مشاهد متتالية بتخطيط step_equation يقلّل من الاحترافية البصرية.");
      break;
    }
  }
  return issues;
}

export function buildArchitectAuditPrompt(params: {
  topic: string;
  questionAnalysis: Record<string, unknown>;
  plannedSlides: PlannedSlideOutline[];
  deterministicFlags: string[];
  startFromZero: boolean;
  mathDomain: MathDomain | string;
}): string {
  const resolvedDomain = resolveMathDomain(params.mathDomain);
  const domainSpec = getMathDomainSpec(resolvedDomain);
  return `🔎 تدقيق خطة المهندس المعماري قبل توليد المشاهد:
- الموضوع: "${params.topic}"
- وضع البدء من الصفر: ${params.startFromZero ? "مفعّل (إلزامي)" : "قياسي"}
${resolvedDomain !== "auto" ? `- القسم الرياضي المقفل: ${domainSpec.label} (المفضل: ${domainSpec.preferredLayouts.join("، ")} | الممنوع: ${domainSpec.forbiddenLayouts.join("، ")})\n` : ""}${params.deterministicFlags.length > 0 ? `- ملاحظات الفحص الأولي:\n${params.deterministicFlags.map((f, i) => `  ${i + 1}. ${f}`).join("\n")}\n` : ""}
التحليل الحالي (questionAnalysis):
${JSON.stringify(params.questionAnalysis)}

خطة المشاهد الحالية (plannedSlides):
${JSON.stringify(params.plannedSlides)}

المطلوب:
1. دقّق صحة الحل و exactFinalAnswer و workedExamples في questionAnalysis، وصحّح أي خطأ رياضي فوراً.
2. عالج أي نقص في البدء من الصفر أو نقص الأمثلة المتدرجة أو غياب الرسوم الهندسية/البيانية أو تكرار التخطيطات داخل plannedSlides وأعد الخطة المصحّحة مع الحفاظ على الترابط وعدم الحشو.`;
}

// ---------------------------------------------------------------------------
// 3) Cross-Slide AI Fact-Checker & Verifier (audits finished slides)
// ---------------------------------------------------------------------------

export const CROSS_SLIDE_FACT_CHECK_SYSTEM_INSTRUCTION = `أنت مدقّق رياضي ومراجع جودة صارم لمحتوى فيديوهات الرياضيات الاحترافية.
تفحص كل شريحة في الدرس النهائي وتتحقق من 6 أمور بدقة:
1. صحة كل عملية حسابية وجبرية وإشارة (+ / − / < / > / ≤ / ≥) ومشتقة وتكامل وقسمة وناتج نهائي في المعادلات.
2. تطابق التعليق الصوتي (narration) والشكل البصري (visualSummary: الرسم الهندسي، العناصر، الدوال، نوع البرهان أو الزوايا) مع المعادلة وموضوع الشريحة 100% (لا يعرض مثلاً مربعاً منقوصاً أو مثلثاً في درس مستطيل/مربع أو رسمة فارغة).
3. اتساق النتائج عبر جميع الشرائح مع exactFinalAnswer وصحة إجابة شريحة التحدي (challengeAnswer) 100%.
4. إذا كان وضع البدء من الصفر مفعّلاً: هل شرح الفيديو فعلاً المفهوم والرموز والقاعدة الأساسية قبل حل الأمثلة أم قفز مباشرة؟
5. وضوح الأمثلة المحلولة وتدرّجها (لا خطوات مقفوزة ولا أرقام خاطئة).
6. أبلغ عن أي شريحة فيها خطأ رياضي أو تناقض صوتي/بصري أو شكل هندسي خاطئ في مصفوفة findings مع fixInstruction دقيقة لتصحيحها فوراً.

كن دقيقاً وموضوعياً: لا تخترع أخطاء إن كانت الشريحة صحيحة 100%، ولا تتساهل مع أي خطأ حسابي أو إشارة أو عدم تطابق بصري!
أعد JSON مطابقاً للمخطط فقط.`;

export const crossSlideFactCheckResponseSchema = {
  type: "OBJECT",
  properties: {
    mathVerified: { type: "BOOLEAN" },
    fromZeroVerified: { type: "BOOLEAN" },
    examplesVerified: { type: "BOOLEAN" },
    verifiedSummary: { type: "STRING" },
    workedExamples: { type: "ARRAY", items: { type: "STRING" } },
    verificationNotes: { type: "ARRAY", items: { type: "STRING" } },
    findings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          slideIndex: { type: "INTEGER" },
          severity: { type: "STRING", description: "One of: error, warn" },
          issue: { type: "STRING" },
          fixInstruction: { type: "STRING" },
        },
        required: ["slideIndex", "severity", "issue", "fixInstruction"],
      },
    },
  },
  required: [
    "mathVerified",
    "fromZeroVerified",
    "examplesVerified",
    "verifiedSummary",
    "workedExamples",
    "verificationNotes",
    "findings",
  ],
};

export interface CrossSlideFactCheckFinding {
  slideIndex: number;
  severity: "error" | "warn";
  issue: string;
  fixInstruction: string;
}

export interface CrossSlideFactCheckResult {
  mathVerified: boolean;
  fromZeroVerified: boolean;
  examplesVerified: boolean;
  verifiedSummary: string;
  workedExamples: string[];
  verificationNotes: string[];
  findings: CrossSlideFactCheckFinding[];
}

function summarizeSlideVisual(s: MathSlide): string {
  const vd = s.visualData || {};
  if (s.layout === "animated_diagram" && vd.animatedDiagram) {
    const fns = (vd.animatedDiagram.functions || []).map((f) => f.expr).filter(Boolean);
    const els = (vd.animatedDiagram.elements || []).map((el) =>
      el.label ? `${el.kind}(${el.label})` : el.kind
    );
    return `animatedDiagram: fns=[${fns.join(", ")}] els=[${els.join(", ")}] axes=${Boolean(vd.animatedDiagram.showAxes)}`;
  }
  if (s.layout === "visual_proof" && vd.visualProof) {
    return `visualProof: mode=${vd.visualProof.mode} (${vd.visualProof.aVal || ""}, ${vd.visualProof.bVal || ""}, ${vd.visualProof.cVal || ""})`;
  }
  if (s.layout === "geometry_angles" && vd.geometryAngles) {
    const ga = vd.geometryAngles;
    return `geometryAngles: mode=${ga.mode} A=${ga.angleA || ga.labelA || ""} B=${ga.angleB || ga.labelB || ""} C=${ga.angleC || ga.labelC || ""}`;
  }
  if (s.layout === "area_model" && vd.topLabelA) {
    return `areaModel: top=(${vd.topLabelA}${vd.topLabelB ? `+${vd.topLabelB}` : ""}) side=(${vd.sideLabelA || ""}${vd.sideLabelB ? `+${vd.sideLabelB}` : ""})`;
  }
  if (s.layout === "right_triangle" && vd.sideA) {
    return `rightTriangle: a=${vd.sideA}, b=${vd.sideB}, c=${vd.sideC}`;
  }
  if (s.layout === "visual_3d_solid" && vd.visual3dSolid) {
    return `3dSolid: ${vd.visual3dSolid.solid}`;
  }
  return "";
}

export function buildCrossSlideFactCheckPrompt(params: {
  topic: string;
  questionAnalysis?: Record<string, unknown>;
  slides: MathSlide[];
  startFromZero?: boolean;
}): string {
  const slideDigests = params.slides.map((s, idx) => ({
    index: idx,
    layout: s.layout,
    title: s.title,
    kicker: s.kicker,
    mainExpression: s.mainExpression,
    secondaryExpression: s.secondaryExpression || "",
    badgeText: s.badgeText || "",
    visualSummary: summarizeSlideVisual(s),
    steps: (s.steps || []).map((st) => `${st.expr}${st.note ? ` (${st.note})` : ""}`),
    liveSolveQuestion: s.visualData?.liveSolveQuestion || "",
    liveSolveSteps: (s.visualData?.liveSolveSteps || []).map(
      (st) => `${st.expr}${st.propertyLabel ? ` [${st.propertyLabel}]` : ""}`
    ),
    morphStages: (s.visualData?.morphStages || []).map(
      (st) => `${st.expr}${st.note ? ` [${st.note}]` : ""}`
    ),
    challengeAnswer: s.visualData?.challengeAnswer || s.visualData?.pauseChallenge?.revealAnswer || "",
    narration: s.narration,
  }));

  return `🔬 مهمة التحقق الشامل من المعلومات والرياضيات لجميع مشاهد الفيديو (${params.slides.length} شرائح):
- الموضوع: "${params.topic}"
- وضع البدء من الصفر: ${params.startFromZero !== false ? "مفعّل (يجب وجود تأسيس وشرح قاعدة ورموز قبل الحل)" : "قياسي"}
${params.questionAnalysis ? `- المرجع الرياضي الأولي:\n${JSON.stringify(params.questionAnalysis)}\n` : ""}
ملخص الشرائح للتحقق الكامل:
${JSON.stringify(slideDigests)}

تحقّق الآن حسابياً ومنطقياً ولفظياً وبصرياً من كل شريحة:
- هل كل مساواة ومتراجحة وحساب وإشارة وحل نهائي و challengeAnswer صحيح 100%؟
- هل التعليق الصوتي (narration) والشكل البصري (visualSummary) يطابقان المعادلة وموضوع الشريحة 100% (لا شكل هندسي خاطئ ولا برهان في غير مكانه)؟
- هل بدأ الفيديو من الصفر وشرح القاعدة والرموز مع أمثلة تطبيقية متدرجة واضحة؟
أعد النتيجة وذكر أي شريحة تحتاج تصحيحاً في findings بدقة (slideIndex يبدأ من 0).`;
}

export function normalizeCrossSlideFactCheck(
  raw: Record<string, unknown>,
  slideCount: number
): CrossSlideFactCheckResult {
  const rawFindings = Array.isArray(raw.findings) ? raw.findings : [];
  const findings: CrossSlideFactCheckFinding[] = rawFindings
    .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === "object"))
    .map((f) => ({
      slideIndex: Math.max(0, Math.min(Math.max(0, slideCount - 1), Number(f.slideIndex) || 0)),
      severity: (String(f.severity || "warn") === "error" ? "error" : "warn") as "error" | "warn",
      issue: String(f.issue || "").trim(),
      fixInstruction: String(f.fixInstruction || "").trim(),
    }))
    .filter((f) => f.issue.length > 0);

  return {
    mathVerified: raw.mathVerified !== false,
    fromZeroVerified: raw.fromZeroVerified !== false,
    examplesVerified: raw.examplesVerified !== false,
    verifiedSummary: String(raw.verifiedSummary || "تم فحص صحة المعلومات والأمثلة عبر الشرائح.").trim(),
    workedExamples: Array.isArray(raw.workedExamples)
      ? raw.workedExamples.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8)
      : [],
    verificationNotes: Array.isArray(raw.verificationNotes)
      ? raw.verificationNotes.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8)
      : [],
    findings,
  };
}

// ---------------------------------------------------------------------------
// 4) AI YouTube Growth Pack (3 A/B Thumbnails + Titles, SEO Tags, Poll, EN Subtitles)
// ---------------------------------------------------------------------------

export const YOUTUBE_GROWTH_SYSTEM_INSTRUCTION = `أنت خبير نمو قنوات يوتيوب تعليمية للرياضيات (مثل 3Blue1Brown و BlackPenRedPen و MindYourDecisions).
مهمتك إنتاج باقة نشر متكاملة لرفع نسبة النقر (CTR) والتفاعل والانتشار الدولي:
1. 3 أفكار A/B مختلفة للغلاف والعنوان (variants):
   - البديل 1: زاوية الفخ/اللغز الذي يربك 90% من الطلاب.
   - البديل 2: زاوية الفهم البصري/السر الخفي من الصفر.
   - البديل 3: زاوية التحدي/المقارنة السريعة في ثوانٍ.
   لكل بديل اكتب: videoTitle (عنوان يوتيوب احترافي ≤ 70 حرفاً)، thumbnailMainText (نص عريض ضخم للغلاف: 2 إلى 4 كلمات كحد أقصى أو معادلة قصيرة!)، thumbnailSubText (سطر ثانوي ≤ 5 كلمات)، badgeText (شارة زاوية مثل: 90% يخطئون / سر الجبر / تحدي)، ctrReason (سبب علمي لارتفاع النقرات).
2. tags: مصفوفة من 15 إلى 18 كلمة مفتاحية (Tags) عربية وإنجليزية مرتبطة بموضوع الدرس للبحث في يوتيوب.
3. communityPoll: استفتاء تفاعلي لقسم المنتدى (YouTube Community) يتضمن سؤالاً رياضياً ذكياً من نفس الدرس مع 3 أو 4 خيارات قصيرة و explanationNote.
4. englishSegments: ترجمة إنجليزية دقيقة وبسيطة للتعليق الصوتي لكل مشهد (slideIndex يبدأ من 0) لإصدار ملف ترجمة إنجليزي متزامن (English CC / SRT) يجلب مشاهدات عالمية، مع englishDescription قصير.
أعد JSON مطابقاً للمخطط فقط.`;

export const youtubeGrowthResponseSchema = {
  type: "OBJECT",
  properties: {
    variants: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          id: { type: "STRING" },
          angleLabel: { type: "STRING" },
          videoTitle: { type: "STRING" },
          thumbnailMainText: { type: "STRING" },
          thumbnailSubText: { type: "STRING" },
          badgeText: { type: "STRING" },
          accentHex: { type: "STRING" },
          ctrReason: { type: "STRING" },
        },
        required: [
          "angleLabel",
          "videoTitle",
          "thumbnailMainText",
          "thumbnailSubText",
          "badgeText",
          "ctrReason",
        ],
      },
    },
    tags: { type: "ARRAY", items: { type: "STRING" } },
    communityPoll: {
      type: "OBJECT",
      properties: {
        question: { type: "STRING" },
        options: { type: "ARRAY", items: { type: "STRING" } },
        explanationNote: { type: "STRING" },
      },
      required: ["question", "options", "explanationNote"],
    },
    englishSegments: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          slideIndex: { type: "INTEGER" },
          text: { type: "STRING" },
        },
        required: ["slideIndex", "text"],
      },
    },
    englishDescription: { type: "STRING" },
  },
  required: ["variants", "tags", "communityPoll", "englishSegments", "englishDescription"],
};

export function buildYoutubeGrowthPrompt(params: {
  title: string;
  description?: string;
  hashtags?: string;
  slides: { index: number; title: string; mainExpression: string; narration: string }[];
}): string {
  return `📊 بيانات فيديو الرياضيات المطلوب تجهيز باقة نمو يوتيوب له:
- العنوان الحالي: "${params.title}"
- الوصف: "${params.description || ""}"
- الوسوم: "${params.hashtags || ""}"
- المشاهد (${params.slides.length}):
${JSON.stringify(params.slides.slice(0, 24))}

أنتج الآن باقة YouTube Growth كاملة تتضمن:
1) 3 بدائل A/B للعنوان ونص الغلاف (كلمات قصيرة ضخمة تناسب صورة مصغرة واضحة على الجوال).
2) 15-18 وسم Tags عربية وإنجليزية دقيقة (بإجمالي أقل من 500 حرف).
3) استفتاء Community Poll تفاعلي يجذب التصويت والتعليقات.
4) ترجمة إنجليزية طبيعية ومختصرة لملف SRT لكل مشهد من 0 إلى ${Math.max(0, params.slides.length - 1)}.`;
}

export function buildFallbackYoutubeGrowthPack(params: {
  title: string;
  slides: { index: number; title: string; mainExpression: string; narration: string }[];
}): YoutubeGrowthPack {
  const cleanTitle = (params.title || "درس رياضيات ممتع").trim();
  const mainExpr = params.slides.find((s) => s.mainExpression)?.mainExpression || "x^2 = ?";
  const variants: YoutubeThumbnailVariant[] = [
    {
      id: "ab-1",
      angleLabel: "فخ شائع (CTR عالٍ)",
      videoTitle: `لماذا يخطئ 90% في ${cleanTitle}؟ (الحل الصحيح بالخطوات)`,
      thumbnailMainText: mainExpr.slice(0, 22) || cleanTitle.slice(0, 22),
      thumbnailSubText: "90% يقعون في هذا الفخ!",
      badgeText: "انتبه للفخ ⚠️",
      accentHex: "#DC2626",
      ctrReason: "يستثير الفضول عبر إبراز الخطأ الشائع لدى الطلاب.",
    },
    {
      id: "ab-2",
      angleLabel: "فهم بصري من الصفر",
      videoTitle: `افهم ${cleanTitle} من الصفر بصرياً في دقائق!`,
      thumbnailMainText: "الفهم من الصفر",
      thumbnailSubText: mainExpr.slice(0, 24) || "شرح بصري خطوة بخطوة",
      badgeText: "من الصفر ✨",
      accentHex: "#2563EB",
      ctrReason: "يجذب المبتدئين الباحثين عن تأسيس واضح بدون حفظ.",
    },
    {
      id: "ab-3",
      angleLabel: "طريقة عبقريّة سريعة",
      thumbnailMainText: "الحل في 3 ثوانٍ!",
      thumbnailSubText: cleanTitle.slice(0, 26),
      videoTitle: `أسرع طريقة لفهم ${cleanTitle} بدون تعقيد ⚡`,
      badgeText: "اختصار ذهبي ⚡",
      accentHex: "#F59E0B",
      ctrReason: "يركز على السرعة والسهولة قبل الامتحان.",
    },
  ];

  const tags = [
    "رياضيات",
    "شرح رياضيات",
    "تأسيس رياضيات",
    "الرياضيات ببساطة",
    "تمارين رياضيات",
    "حيل رياضية",
    "قدرات",
    "ثانوية عامة",
    "math tricks",
    "math explained",
    "visual math",
    "algebra help",
    "learn math fast",
    "youtube shorts math",
    "mathematics",
  ];

  return {
    generatedAt: new Date().toISOString(),
    variants,
    tags,
    communityPoll: {
      question: `🧠 اختبار سريع من درس (${cleanTitle}): ما أكبر تحدٍ واجهته في هذا الموضوع؟`,
      options: [
        "فهم القاعدة من الصفر",
        "إشارات السالب والموجب أثناء الحل",
        "تطبيق القاعدة في مسائل جديدة",
        "أتقنتها تماماً وأريد تحدياً أصعب!",
      ],
      explanationNote: "شاهد الدقائق الأولى من الفيديو للتأكد من تثبيت القاعدة والأمثلة.",
    },
    englishSegments: params.slides.map((s) => ({
      slideIndex: s.index,
      text: s.mainExpression
        ? `${s.title || "Step"}: ${s.mainExpression}`
        : s.title || `Scene ${s.index + 1}`,
    })),
    englishDescription: `${cleanTitle} — Visual step-by-step math lesson with worked examples.`,
  };
}

export function normalizeYoutubeGrowthPack(
  raw: Record<string, unknown>,
  fallbackInput: {
    title: string;
    slides: { index: number; title: string; mainExpression: string; narration: string }[];
  }
): YoutubeGrowthPack {
  const fb = buildFallbackYoutubeGrowthPack(fallbackInput);
  const rawVars = Array.isArray(raw.variants) ? raw.variants : [];
  const variants: YoutubeThumbnailVariant[] =
    rawVars.length > 0
      ? rawVars.slice(0, 3).map((v, i) => {
          const item = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
          const fbVar = fb.variants[i] || fb.variants[0];
          const hex = String(item.accentHex || "").trim();
          return {
            id: String(item.id || `ab-${i + 1}`),
            angleLabel: String(item.angleLabel || fbVar.angleLabel).trim(),
            videoTitle: String(item.videoTitle || fbVar.videoTitle).trim(),
            thumbnailMainText: String(item.thumbnailMainText || fbVar.thumbnailMainText).trim(),
            thumbnailSubText: String(item.thumbnailSubText || fbVar.thumbnailSubText).trim(),
            badgeText: String(item.badgeText || fbVar.badgeText).trim(),
            accentHex: /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fbVar.accentHex,
            ctrReason: String(item.ctrReason || fbVar.ctrReason).trim(),
          };
        })
      : fb.variants;

  const tagsRaw = Array.isArray(raw.tags)
    ? raw.tags.map((t) => String(t || "").trim()).filter(Boolean)
    : [];
  const tags: string[] = [];
  let charBudget = 0;
  for (const tag of tagsRaw.length > 0 ? tagsRaw : fb.tags) {
    if (!tags.includes(tag) && charBudget + tag.length + 2 <= 480) {
      tags.push(tag);
      charBudget += tag.length + 2;
    }
  }

  const rawPoll =
    raw.communityPoll && typeof raw.communityPoll === "object"
      ? (raw.communityPoll as Record<string, unknown>)
      : null;
  const pollOptions = Array.isArray(rawPoll?.options)
    ? rawPoll!.options.map((o) => String(o || "").trim()).filter(Boolean).slice(0, 4)
    : fb.communityPoll.options;

  const rawSegs = Array.isArray(raw.englishSegments) ? raw.englishSegments : [];
  const segMap = new Map<number, string>();
  for (const seg of rawSegs) {
    if (seg && typeof seg === "object") {
      const rec = seg as Record<string, unknown>;
      const idx = Number(rec.slideIndex);
      const txt = String(rec.text || "").trim();
      if (Number.isFinite(idx) && txt) segMap.set(idx, txt);
    }
  }

  const englishSegments = fallbackInput.slides.map((s) => ({
    slideIndex: s.index,
    text: segMap.get(s.index) || fb.englishSegments[s.index]?.text || s.title || `Scene ${s.index + 1}`,
  }));

  return {
    generatedAt: new Date().toISOString(),
    variants,
    tags: tags.length > 0 ? tags : fb.tags,
    communityPoll: {
      question: String(rawPoll?.question || fb.communityPoll.question).trim(),
      options: pollOptions.length >= 2 ? pollOptions : fb.communityPoll.options,
      explanationNote: String(rawPoll?.explanationNote || fb.communityPoll.explanationNote).trim(),
    },
    englishSegments,
    englishDescription: String(raw.englishDescription || fb.englishDescription || "").trim(),
  };
}

