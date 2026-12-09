import {
  ALLOWED_CARD_TONES,
  ALLOWED_HOOK_STYLES,
  isOrbitalRingCompatible,
  resolveHookStyle,
} from "./hookVariants.ts";

export const ALLOWED_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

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
]);

export const LESSON_SYSTEM_INSTRUCTION = `أنت أستاذ ومخرج رياضيات محترف تصمم فيديوهات تعليمية عمودية (9:16) بأسلوب الشرح العميق «من الصفر إلى الاحتراف» على السبورة المتحركة.
مهمتك شرح الفكرة من أساسها وتفصيل خطوات الحل سطراً تلو الآخر داخل نفس الشريحة دون قفز أو اختصار مُخلّ.

قواعد صارمة للمحتوى والتدرّج التعليمي:
1. الدقة الرياضية 100%: راجع كل عملية حسابية وكل إشارة وكل جذر قبل كتابته.
2. الشرح من الصفر للاحتراف:
   - لا تقفز أبداً من معادلة مثل c^2 = 25 إلى 5 في الشريحة التالية مباشرة! بل اشرح على نفس الشريحة كيف نصل للحل خطوة بخطوة: نأخذ الجذر التربيعي للطرفين √(c^2) = √25، ثم نختصر الجذر مع التربيع، ثم نوجد الناتج c = 5.
   - ابنِ الدرس بتسلسل معلم متقن: (1) تمهيد وفهم القاعدة من الصفر ولماذا تصح، (2) توضيح بصري/هندسي، (3) حل مثال أول تفصيلياً بتخطيط "equation_morph"، (4) مثال ثانٍ بمستوى أعلى (مثل إيجاد ضلع مجهول بالطرح أو نقل حد بعكس الإشارة)، (5) خلاصة أو تحدٍ ختامي.
3. اجعل النصوص المختصرة مناسبة للشاشة بينما يكون التعليق الصوتي غنياً وشارحاً:
   - kicker: 1-3 كلمات.
   - title: 2-4 كلمات واضحة.
   - mainExpression: تعبير رياضي واضح يدعم الكسور (8/9 أو (a+b)/c) والأسس (x^2، 8^(x-4)) والجذور (√25، √(c^2)).
   - narration: شرح صوتي واضح ومترابط بالعربية الفصحى السلسة (10 إلى 24 كلمة يشرح فيها المعلم *لماذا* نفعل كل خطوة في الشريحة بالترتيب، وبأرقام مكتوبة حروفاً لتُقرأ بدقة).
4. استخدام التخطيطات (layout) بإتقان:
   - "hero_hook": مدخل مشوّق يطرح السؤال أو الفكرة الأساسية. **تنويع إلزامي للشكل البصري**: حدّد \`visualData.hookStyle\` بأحد القوالب الخمسة ولا تكرر نفس الشكل في كل فيديو:
     * \`"framed_card"\`: بطاقة أضواء بارزة بإطار نظيف وتفصيل سفلي (الأفضل للمعادلات المتوسطة والطويلة).
     * \`"versus_split"\`: بطاقتان متقابلتان للسؤال والمقارنة أو الفخ (الأفضل للأخطاء الشائعة والمقارنات ومعادلات التحويل ذات الأسهم \`->\`).
     * \`"spotlight_question"\`: بقعة ضوء سينمائية وخط توكيد متحرك.
     * \`"blueprint_grid"\`: لوحة هندسية بزوايا قياس ومسطرة (ممتازة للهندسة والرسوم والجبر الدقيق).
     * \`"orbital_ring"\`: حلقة إشعاعية دائرية — **تُستخدم فقط** عندما تكون \`mainExpression\` قصيرة جداً (أقل من 8 أحرف مثل \`√87 = ?\` أو \`sin(30)\`)؛ يُمنع تماماً اختيار \`orbital_ring\` للمعادلات الطويلة أو التي تحتوي \`->\` أو أكثر من حد!
   - يمكنك أيضاً تحديد \`visualData.cardTone\` (\`"clean" | "bold_accent" | "editorial" | "tech_grid"\`) لإعطاء القوالب طابعاً بصرياً مختلفاً ومتجدداً لكل درس.
   - "equation_morph": **مهم جداً عند حل أي معادلة أو اشتقاق!** يعرض 3 إلى 5 سطور متتالية تنزل لأسفل السبورة داخل نفس الشريحة! يجب تعبئة visualData.morphStages بمصفوفة من 3 إلى 5 عناصر متسلسلة:
     كل مرحلة تحتوي { expr, movingToken, toToken, motionType, note } حيث:
     * expr: المعادلة في هذا السطر (مثل "c^2 = 25" ثم "√(c^2) = √25" ثم "c = 5")
     * movingToken: الرمز أو العدد الذي يتحرك من هذا السطر للسطر التالي (مثل "^2" أو "- 4" أو "2")
     * toToken: شكله في السطر التالي (مثل "√" أو "+ 4" أو "^2")
     * motionType: أحد ("to_exponent" | "cross_equals" | "flip_sign" | "arc_up" | "cancel_merge") — استخدم "cancel_merge" فقط لاختصار حدود متعاكسة، واستخدم "arc_up" للتعويض أو الحساب مثل sin(30) إلى 0.5.
     * note: سبب الخطوة بالعربية باختصار (مثل "بأخذ الجذر التربيعي للطرفين"، "نختصر الجذر مع التربيع").
     لا تضع عنصراً واحداً فقط في morphStages أبداً؛ ضع 3 إلى 5 مراحل متكاملة حتى يصل للحل النهائي!
   - "live_solve": **أسلوب الكتابة الحية بالقلم مع الشرح أولاً بأول!** يثبّت السؤال في أعلى الصفحة ثم يكتب سطور الحل واحداً تلو الآخر كأنه خط يد حقيقي متزامن مع الشرح الصوتي، مع إظهار الخاصية أو القاعدة المطبّقة أسفل كل سطر وشطب الحدود المختصرة وتأطير الناتج النهائي. يجب تعبئة:
     * visualData.liveSolveQuestion: نص السؤال أو المعادلة الأصلية المثبّتة بالأعلى (مثل "8^(x-4) = 9^(x-4)" أو "√87 = ?" أو "x/6 = 4/8").
     * visualData.liveSolveSteps: مصفوفة من 3 إلى 6 خطوات متتالية { expr, propertyLabel, note, accentPart, crossOutPart, isFinalAnswer }:
       - expr: سطر المعادلة المكتوب في هذه الخطوة بالرموز القياسية.
       - propertyLabel: الخاصية أو القاعدة الرياضية المطبّقة هنا بالعربية (مثل "تناسب: الضرب التبادلي" أو "خاصية: أ⁰ = 1" أو "اختصار العامل المشترك").
       - accentPart / crossOutPart: الجزء المراد تمييزه أو شطبه تلقائياً عند الانتهاء من كتابة السطر.
       - isFinalAnswer: true للسطر الأخير فقط لإحاطته بإطار النتيجة النهائية.
   - "step_equation": تحويل بسيط من خطوتين (أعلى ثم أسفل) مع إمكانية crossOutPart.
   - "steps_list": قائمة من 2 إلى 4 خطوات { expr, note }.
   - "radial_answer": إبراز الناتج النهائي داخل حلقة إشعاعية.
   - "number_strip": شريط أرقام متسلسل (stripItems: [{ label, sub, active }]).
   - "fraction_circle": دائرة كسور/نسب مئوية متحركة: يجب تعبئة كل من visualData.numerator (البسط) و visualData.denominator (المقام عدد صحيح بين 1 و 24).
   - "area_model": نموذج مساحة 2×2: يجب تعبئة جميع الحقول الثمانية (topLabelA, topLabelB, sideLabelA, sideLabelB, topLeft, topRight, bottomLeft, bottomRight) بالكامل.
   - "number_line": خط أعداد مع مؤشر متحرك (lineMin, lineMax, markerValue, markerLabel).
   - "right_triangle": مثلث فيثاغورس قائم الزاوية: ضع قيماً مختصرة ونظيفة فقط في sideA, sideB, sideC مثل "3", "4", "5" أو "x" أو "?" بدون كتابة (المقابل)/(المجاور)/(الوتر) داخل الأقواس لأن القالب يظهرها تلقائياً أسفل كل ضلع.
   - "balance_scale": ميزان المعادلات بكفتين (leftPan, rightPan).
   - "find_mistake": عرض 3 خطوات في مصفوفة steps فيها خطأ شائع + visualData.mistakeLineIndex (رقم السطر الخاطئ 0-2) + visualData.correctionText (التصحيح المختصر).
   - "split_compare": مقارنة الطريقة التقليدية بالذكية: يجب تعبئة traditionalLabel, traditionalLines (مصفوفة من سطرين أو 3 أسطر), shortcutLabel, shortcutLine.
   - "challenge_outro": تحدٍ مع عداد 3-2-1 للمشاهدين (ويمكن وضع الإجابة المختصرة في visualData.challengeAnswer لتظهر بعد انتهاء العد).
   - "animated_diagram": **لوحة رسم بياني وهندسي متحرك في الزمن الحقيقي!** استخدمه فقط عندما يطابق الرسم موضوع الشريحة تماماً:
     * أضف حيوية متزامنة مع الشرح: مثلثات ومضلعات تتنفس وتكبر/تصغر (scale و toScale مع loopOscillate: true)، أسهم أو أعمدة مساعدة (arrow بتسمية "عود")، ودوائر مساعدة (circle بتسمية "دائرة") وأقواس زاوية (arc بتسمية "θ") لتضيء وتتفاعل لحظة نطق أسمائها في الصوت!
     * لدروس حساب المثلثات (\`sin, cos, tan\`، المقابل والوتر) أو الهندسة: ارسم مثلثاً قائماً أو دائرة وحدة عبر \`elements\` (\`polygon\`, \`line\`, \`arc\`, \`arrow\` مع \`label: "المقابل"\` / \`"الوتر"\` / \`"θ"\` و \`showAxes: false\`) أو منحنى \`sin(x)\` — يُمنع تماماً رسم \`x^2\` في دروس حساب المثلثات أو الكسور!
     * لدروس التربيع والتفاضل والتكامل فقط: استخدم منحنى \`x^2\` أو الدالة المذكورة مع \`tangentDot\` أو \`fillUnderCurve\`.
     * الإحداثيات: \`xMin, xMax, yMin, yMax\` يجب أن تكون أرقاماً صغيرة منطقية بين \`-20\` و \`20\` مثل \`xMin: -5, xMax: 5, yMin: -2, yMax: 10\` مع \`showGrid: true, showAxes: true\`.
     * \`functions\`: مصفوفة دوال \`{ expr, label, color, drawStart, drawEnd, trackDot, trackFromX, trackToX, trackStart, trackEnd, fillUnderCurve, areaFromX, areaToX, tangentDot }\` حيث \`expr\` بصيغة قياسية بالإنجليزية مثل \`"2*x + 1"\` أو \`"sin(x)"\` أو \`"x^2"\`.
     * \`elements\`: مصفوفة عناصر هندسية متحركة \`{ kind, x, y, toX, toY, x2, y2, toX2, toY2, radius, toRadius, startAngleDeg, endAngleDeg, toEndAngleDeg, width, height, points, rotationDeg, toRotationDeg, color, fill, fillOpacity, dashed, drawProgress, loopOscillate, appearAt, animStart, animEnd, label }\` حيث \`kind\` أحد (\`point\`, \`line\`, \`arrow\`, \`circle\`, \`arc\`, \`rect\`, \`polygon\`) والأوقات \`appearAt/animStart/animEnd\` نسب بين 0 و 1.
5. لا تضع داخل visualData إلا الحقول الخاصة بتخطيط الشريحة المختار فقط.
6. أعد استجابة JSON صالحة فقط بدون أي نص خارجي، بهذه البنية:
{
  "title": "عنوان الفيديو الجذاب ليوتيوب شورتس",
  "hashtags": "#رياضيات #تعليم #maths #shorts",
  "description": "وصف قصير للفيديو",
  "slides": [
    {
      "layout": "أحد التخطيطات الـ 15 المذكورة أعلاه",
      "theme": "light | dark | navy | chalkboard",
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
        "One of: hero_hook, live_solve, equation_morph, step_equation, steps_list, radial_answer, number_strip, fraction_circle, area_model, number_line, right_triangle, balance_scale, find_mistake, split_compare, challenge_outro, animated_diagram",
    },
    theme: {
      type: "STRING",
      description: "One of: light, dark, navy, chalkboard",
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
        animatedDiagram: {
          type: "OBJECT",
          description:
            "Required when layout is animated_diagram: dynamic 2D coordinate board with animated math curves and moving/rotating geometric elements.",
          properties: {
            showGrid: { type: "BOOLEAN" },
            showAxes: { type: "BOOLEAN" },
            xMin: { type: "NUMBER" },
            xMax: { type: "NUMBER" },
            yMin: { type: "NUMBER" },
            yMax: { type: "NUMBER" },
            functions: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  expr: { type: "STRING", description: "Math expression in x, e.g. x^2, 0.5*x+1, sin(x)" },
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
      },
    },
  },
  required: ["layout", "theme", "kicker", "title", "mainExpression", "narration"],
};

export const lessonResponseSchema = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING", description: "عنوان الفيديو الجذاب ليوتيوب شورتس" },
    hashtags: { type: "STRING", description: "وسوم مناسبة مفصولة بمسافات" },
    description: { type: "STRING", description: "وصف قصير للفيديو" },
    slides: {
      type: "ARRAY",
      items: slideItemSchema,
    },
  },
  required: ["title", "hashtags", "description", "slides"],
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
  const layout = ALLOWED_LAYOUTS.has(String(s.layout)) ? String(s.layout) : "step_equation";
  const mainExpr = String(s.mainExpression || "");
  const secExpr = String(s.secondaryExpression || "");
  const rawVisual =
    s.visualData && typeof s.visualData === "object"
      ? (s.visualData as Record<string, unknown>)
      : {};

  let normalizedSteps = Array.isArray(s.steps)
    ? s.steps.slice(0, 4).map((st: Record<string, unknown>) => ({
        expr: String(st?.expr || ""),
        note: String(st?.note || ""),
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
    const existingStages = Array.isArray(rawVisual.morphStages)
      ? rawVisual.morphStages.filter(
          (m): m is Record<string, unknown> =>
            Boolean(m && typeof m === "object" && String((m as Record<string, unknown>).expr || "").trim())
        )
      : [];
    if (existingStages.length < 2) {
      const first = existingStages[0] || {
        expr: mainExpr || "x^2 = 25",
        movingToken: String(s.accentPart || "^2"),
        toToken: "√",
        motionType: "cross_equals",
        note: String(s.title || "نطبّق الخطوة التالية"),
      };
      const fallbackSecondExpr =
        secExpr && secExpr !== String(first.expr)
          ? secExpr
          : String(first.expr);
      cleanVisual = {
        morphStages: [
          first,
          {
            expr: fallbackSecondExpr,
            note: String(s.badgeText || "النتيجة"),
          },
        ],
        ...(rawVisual.stepQuizMode ? { stepQuizMode: true } : {}),
      };
    } else {
      cleanVisual = {
        morphStages: existingStages.slice(0, 5),
        ...(rawVisual.stepQuizMode ? { stepQuizMode: true } : {}),
      };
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
            accentPart: String(st.accentPart || "").trim(),
            crossOutPart: String(st.crossOutPart || "").trim(),
            isFinalAnswer: Boolean(st.isFinalAnswer) || stIdx === arr.length - 1,
          }))
      : [];

    const fallbackSteps =
      rawLiveSteps.length >= 2
        ? rawLiveSteps
        : normalizedSteps.length >= 2
          ? normalizedSteps.map((st, stIdx, arr) => ({
              expr: st.expr,
              propertyLabel: st.note,
              note: st.note,
              accentPart: "",
              crossOutPart: "",
              isFinalAnswer: stIdx === arr.length - 1,
            }))
          : [
              {
                expr: mainExpr || "2x + 4 = 14",
                propertyLabel: String(s.title || "نكتب المعطى"),
                note: "",
                accentPart: String(s.accentPart || ""),
                crossOutPart: String(s.crossOutPart || ""),
                isFinalAnswer: false,
              },
              {
                expr: secExpr && secExpr !== mainExpr ? secExpr : "x = 5",
                propertyLabel: String(s.badgeText || "الناتج النهائي"),
                note: "",
                accentPart: "",
                crossOutPart: "",
                isFinalAnswer: true,
              },
            ];

    cleanVisual = {
      liveSolveQuestion: String(rawVisual.liveSolveQuestion || mainExpr || s.title || "").trim(),
      liveSolveSteps: fallbackSteps,
    };
  } else if (layout === "fraction_circle") {
    const parsedFrac = parseFractionFromExpr(mainExpr) || parseFractionFromExpr(secExpr);
    const rawDen = Number(rawVisual.denominator);
    const den =
      Number.isFinite(rawDen) && rawDen >= 1 && rawDen <= 24
        ? Math.round(rawDen)
        : parsedFrac
          ? Math.max(1, Math.min(24, Math.round(parsedFrac.den)))
          : 4;
    const rawNum = Number(rawVisual.numerator);
    const num =
      Number.isFinite(rawNum) && rawNum > 0
        ? Math.min(den, Math.round(rawNum))
        : parsedFrac
          ? Math.min(den, Math.max(0, Math.round(parsedFrac.num)))
          : Number.isFinite(rawNum) && rawNum === 0
            ? 0
            : Math.min(den, 3);
    cleanVisual = { numerator: num, denominator: den };
  } else if (layout === "area_model") {
    const topA = String(rawVisual.topLabelA || "").trim() || "10";
    const topB = String(rawVisual.topLabelB || "").trim() || "4";
    const sideA = String(rawVisual.sideLabelA || "").trim() || topA;
    const sideB = String(rawVisual.sideLabelB || "").trim() || "2";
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
      topRight: mulOrFallback(topB, sideA, rawVisual.topRight, `${sideA}×${topB}`),
      bottomLeft: mulOrFallback(topA, sideB, rawVisual.bottomLeft, `${sideB}×${topA}`),
      bottomRight: mulOrFallback(topB, sideB, rawVisual.bottomRight, `${sideB}×${topB}`),
    };
  } else if (layout === "number_line") {
    const lineMin = clampNumber(rawVisual.lineMin, -1000, 1000, 0);
    let lineMax = clampNumber(rawVisual.lineMax, -1000, 1000, lineMin + 10);
    if (lineMax <= lineMin) lineMax = lineMin + 10;
    const markerValue = clampNumber(rawVisual.markerValue, lineMin, lineMax, (lineMin + lineMax) / 2);
    cleanVisual = {
      lineMin,
      lineMax,
      markerValue,
      markerLabel: String(rawVisual.markerLabel || String(markerValue)),
    };
  } else if (layout === "right_triangle") {
    cleanVisual = {
      sideA: String(rawVisual.sideA || "").trim() || "3",
      sideB: String(rawVisual.sideB || "").trim() || "4",
      sideC: String(rawVisual.sideC || "").trim() || "5",
    };
  } else if (layout === "balance_scale") {
    cleanVisual = {
      leftPan: String(rawVisual.leftPan || "").trim() || mainExpr.split("=")[0]?.trim() || "2x + 4",
      rightPan: String(rawVisual.rightPan || "").trim() || mainExpr.split("=")[1]?.trim() || "14",
    };
  } else if (layout === "find_mistake") {
    if (normalizedSteps.length === 0) {
      normalizedSteps = [
        { expr: mainExpr || "(x + 3)^2", note: "المسألة الأصلية" },
        { expr: secExpr || "x^2 + 9", note: "خطوة فيها خطأ شائع" },
      ];
    }
    const rawIdx = Number(rawVisual.mistakeLineIndex);
    const mistakeIdx = Number.isFinite(rawIdx)
      ? Math.max(0, Math.min(normalizedSteps.length - 1, Math.round(rawIdx)))
      : Math.max(0, normalizedSteps.length - 1);
    cleanVisual = {
      mistakeLineIndex: mistakeIdx,
      correctionText: String(rawVisual.correctionText || "").trim() || String(s.badgeText || "راجع هذه الخطوة بدقة"),
    };
  } else if (layout === "split_compare") {
    const lines = Array.isArray(rawVisual.traditionalLines)
      ? rawVisual.traditionalLines.map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    cleanVisual = {
      traditionalLabel: String(rawVisual.traditionalLabel || "").trim() || "الطريقة التقليدية",
      traditionalLines: lines.length > 0 ? lines.slice(0, 4) : [mainExpr || "حساب مطوّل خطوة بخطوة"],
      shortcutLabel: String(rawVisual.shortcutLabel || "").trim() || "الطريقة الذهنية السريعة",
      shortcutLine: String(rawVisual.shortcutLine || "").trim() || secExpr || mainExpr || "الاختصار الذكي",
    };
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
    const xMin = clampNumber(rawDiag.xMin, -100, 100, -5);
    let xMax = clampNumber(rawDiag.xMax, -100, 100, xMin + 10);
    if (xMax - xMin < 0.5 || xMax - xMin > 200) xMax = xMin + 10;

    const yMin = clampNumber(rawDiag.yMin, -100, 100, -4);
    let yMax = clampNumber(rawDiag.yMax, -100, 100, yMin + 8);
    if (yMax - yMin < 0.5 || yMax - yMin > 200) yMax = yMin + 8;

    const rawFns = Array.isArray(rawDiag.functions)
      ? rawDiag.functions
          .filter(
            (f): f is Record<string, unknown> =>
              Boolean(f && typeof f === "object" && String((f as Record<string, unknown>).expr || "").trim())
          )
          .map((f): Record<string, unknown> => ({
            ...f,
            ...(f.trackFromX !== undefined ? { trackFromX: clampNumber(f.trackFromX, xMin, xMax, xMin + 1) } : {}),
            ...(f.trackToX !== undefined ? { trackToX: clampNumber(f.trackToX, xMin, xMax, xMax - 1) } : {}),
            ...(f.areaFromX !== undefined ? { areaFromX: clampNumber(f.areaFromX, xMin, xMax, 0) } : {}),
            ...(f.areaToX !== undefined ? { areaToX: clampNumber(f.areaToX, xMin, xMax, xMax - 1) } : {}),
          }))
      : [];
    const rawEls = Array.isArray(rawDiag.elements)
      ? rawDiag.elements.filter(
          (el): el is Record<string, unknown> => Boolean(el && typeof el === "object" && el.kind)
        )
      : [];

    const slideContextText = `${String(s.title || "")} ${String(s.kicker || "")} ${mainExpr} ${secExpr} ${String(s.narration || "")}`;
    const isTrigContext =
      /sin|cos|tan|جيب|ظل|مثلث|مقابل|مجاور|وتر|فيثاغورس|زاوية|θ/i.test(slideContextText);
    const isQuadraticOrCalculusContext =
      /x\^2|x²|تربيع|مكافئ|بارابولا|مشتق|تكامل|مساحة تحت|منحنى تربيعي/i.test(slideContextText);
    const onlyGenericX2Curve =
      rawEls.length === 0 &&
      rawFns.length === 1 &&
      String(rawFns[0].expr || "").replace(/\s+/g, "").toLowerCase() === "x^2";

    const hasContent = rawFns.length > 0 || rawEls.length > 0;
    const useTrigFallback =
      isTrigContext && !isQuadraticOrCalculusContext && (!hasContent || onlyGenericX2Curve);

    if (useTrigFallback) {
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
              kind: "arrow",
              x: 2.7,
              y: 2.0,
              x2: 4.8,
              y2: 0.5,
              color: "secondary",
              dashed: true,
              drawProgress: true,
              appearAt: 0.42,
              animStart: 0.42,
              animEnd: 0.78,
              label: "عود",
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
    } else {
      cleanVisual = {
        animatedDiagram: {
          showGrid: rawDiag.showGrid !== false,
          showAxes: rawDiag.showAxes !== false,
          xMin,
          xMax,
          yMin,
          yMax,
          functions: hasContent
            ? rawFns.slice(0, 4)
            : [
                {
                  expr: isQuadraticOrCalculusContext ? "x^2" : "x + 1",
                  label: isQuadraticOrCalculusContext ? "y = x²" : "y = x + 1",
                  color: "accent",
                  drawStart: 0.05,
                  drawEnd: 0.5,
                  trackDot: true,
                  trackFromX: xMin + 1,
                  trackToX: xMax - 1,
                  trackStart: 0.4,
                  trackEnd: 0.92,
                },
              ],
          elements: rawEls.slice(0, 10),
        },
      };
    }
  }

  const rawTone = String(rawVisual.cardTone || "");
  if (ALLOWED_CARD_TONES.includes(rawTone as (typeof ALLOWED_CARD_TONES)[number])) {
    cleanVisual = { ...(cleanVisual || {}), cardTone: rawTone };
  }

  const morphCount = Array.isArray(cleanVisual?.morphStages) ? cleanVisual.morphStages.length : 0;
  const liveSolveCount = Array.isArray(cleanVisual?.liveSolveSteps) ? cleanVisual.liveSolveSteps.length : 0;
  const wordCount = String(s.narration || "").split(/\s+/).filter(Boolean).length;
  const baseDur = Math.max(2.8, Math.min(11, wordCount * 0.45 + 1.0));
  const durationSec =
    layout === "live_solve" && liveSolveCount >= 2
      ? Math.min(18, Math.max(baseDur, liveSolveCount * 2.35 + 1.2))
      : layout === "equation_morph" && morphCount >= 2
        ? Math.min(15, Math.max(baseDur, morphCount * 2.25))
        : layout === "animated_diagram"
          ? Math.max(baseDur, 4.8)
          : layout === "challenge_outro" && cleanVisual?.challengeAnswer
            ? Math.max(baseDur, 5.2)
            : baseDur;

  return {
    id: existingId || `slide-${Date.now()}-${idx}`,
    layout,
    theme: ["light", "dark", "navy", "chalkboard"].includes(String(s.theme)) ? String(s.theme) : "light",
    kicker: String(s.kicker || `الخطوة ${idx + 1}`),
    title: String(s.title || ""),
    mainExpression: mainExpr,
    secondaryExpression: secExpr,
    accentPart: String(s.accentPart || ""),
    crossOutPart: String(s.crossOutPart || ""),
    badgeText: String(s.badgeText || ""),
    narration: String(s.narration || ""),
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

export function normalizeNarrationForTts(text: string): string {
  if (!text) return "";
  let s = text
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 على $2 ")
    .replace(/\\sqrt(?:\[([^\]]+)\])?\{([^{}]+)\}/g, (_, root, inner) =>
      root ? ` الجذر رقم ${root} لـ ${inner} ` : ` الجذر التربيعي لـ ${inner} `
    )
    .replace(/√\(([^)]+)\)/g, " الجذر التربيعي لـ $1 ")
    .replace(/√([0-9٠-٩A-Za-zسصع]+)/g, " الجذر التربيعي لـ $1 ")
    .replace(/(\S+)\^2|\b(\S+)²/g, (_, a, b) => ` ${a || b} تربيع `)
    .replace(/(\S+)\^3|\b(\S+)³/g, (_, a, b) => ` ${a || b} تكعيب `)
    .replace(/([A-Za-z0-9٠-٩سصعن]+)\^\(([^)]+)\)/g, " $1 أس $2 ")
    .replace(/([A-Za-z0-9٠-٩سصعن]+)\^([A-Za-z0-9٠-٩سصعن]+)/g, " $1 أس $2 ")
    .replace(/([0-9٠-٩]+)\s*°/g, "$1 درجة")
    .replace(/\b(\d+)\s*\/\s*(\d+)\b/g, "$1 على $2")
    .replace(/≠/g, " لا يساوي ")
    .replace(/≈/g, " يساوي تقريباً ")
    .replace(/≤/g, " أصغر من أو يساوي ")
    .replace(/≥/g, " أكبر من أو يساوي ")
    .replace(/±/g, " زائد أو ناقص ")
    .replace(/∞/g, " ما لا نهاية ")
    .replace(/π/g, " باي ")
    .replace(/θ/g, " ثيتا ")
    .replace(/×/g, " ضرب ")
    .replace(/÷/g, " قسمة ")
    .replace(/%/g, " بالمئة ")
    .replace(/\s*=\s*/g, " يساوي ")
    .replace(/\s+\+\s+/g, " زائد ")
    .replace(/(?<=\d|[A-Za-zسصع])\s*-\s*(?=\d|[A-Za-zسصع])/g, " ناقص ")
    .replace(/\\(sin|cos|tan|log|ln)\b/g, (_, fn) =>
      fn === "sin"
        ? " جا "
        : fn === "cos"
          ? " جتا "
          : fn === "tan"
            ? " ظا "
            : fn === "log"
              ? " لوغاريتم "
              : " اللوغاريتم الطبيعي "
    )
    .replace(/[{}\\]/g, " ");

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
  } = params;

  const themeGuidance =
    styleMode === "light"
      ? 'استخدم theme: "light" لجميع الشرائح.'
      : styleMode === "dark"
        ? 'استخدم theme: "dark" لجميع الشرائح.'
        : styleMode === "navy"
          ? 'استخدم theme: "navy" لجميع الشرائح.'
          : styleMode === "chalkboard"
            ? 'استخدم theme: "chalkboard" لجميع الشرائح (طراز السبورة الخضراء).'
            : 'نوّع theme بين "light" و "dark" بالتناوب لعمل تباين بصري قوي (واستخدم "navy" أو "dark" للتحدي الأخير).';

  const formatGuidanceMap: Record<string, string> = {
    trick: "ركّز على الحيلة الذهنية السريعة مع بداية خطافية (hero_hook) وخطوات واضحة وإجابة إشعاعية (radial_answer).",
    live_solve:
      "أسلوب الكتابة الحية بالقلم (مثل شورتس الحل المباشر على السبورة): اجعل المشاهد الأساسية بتخطيط \"live_solve\" بحيث يظهر السؤال مثبّتاً في أعلى اللوحة (liveSolveQuestion) ثم تُكتب تحته 3 إلى 6 خطوات حل متتالية (liveSolveSteps) بالترتيب مع كتابة الخاصية/القاعدة الرياضية تحت كل سطر (propertyLabel) وشطب الاختصارات (crossOutPart) وتمييز الناتج النهائي (isFinalAnswer: true)، واجعل narration يشرح كل سطر لحظة كتابته أولاً بأول.",
    find_mistake: "ابدأ بفخ مشهور في الشريحة الأولى، ثم استخدم تخطيط find_mistake لإبراز السطر الخاطئ وتصحيحه، وأتبعها بإثبات بصري.",
    compare: "استخدم تخطيط split_compare للمقارنة بين الطريقة التقليدية الطويلة والطريقة الذكية السريعة.",
    visual_proof: "ركّز على الرسوم البصرية الهندسية المناسبة للمسألة لتوضيح السبب وليس الحفظ فقط.",
    challenge: "قدّم لغزاً رياضياً مشوقاً مع خطوات التفكير ثم الحل.",
  };

  const gradeGuidanceMap: Record<string, string> = {
    general: "المستوى الدراسي: عام ومتدرج يناسب جمهور يوتيوب شورتس مع شرح واضح وممتع.",
    elementary: "المستوى الدراسي: ابتدائي — استخدم لغة مبسطة وأمثلة ملموسة ونماذج المساحة ودوائر الكسور وخطوط الأعداد وتجنب الرموز المعقدة.",
    middle: "المستوى الدراسي: متوسط (إعدادي) — ركّز على المعادلات الخطية والتناسب والنسب المئوية وفيثاغورس والتبسيط المتدرج.",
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
      : aspectRatio === "1:1"
        ? "صيغة الفيديو: مربع (1:1) مناسب لمنشورات وإنستغرام."
        : "صيغة الفيديو: عمودي (9:16) مناسب ليوتيوب شورتس وتيك توك.";

  const slideCountInstruction = isAutoSlideCount
    ? `أنشئ سيناريو درس رياضيات شامل ومتكامل من الصفر للاحتراف حول الموضوع التالي دون التقيّد بعدد ثابت من المشاهد — خُذ راحتك الكاملة وأنشئ العدد الذي يكفي لإنهاء شرح المفهوم بالكامل بتدرج منطقي (من التأسيس والبصريات إلى أمثلة محلولة وحالات خاصة وتطبيقات متقدمة حتى يكتمل فهم الطالب تماماً):`
    : `أنشئ سيناريو درس رياضيات متكامل من الصفر للاحتراف مكون من ${slideCount} مشاهد بالضبط حول الموضوع التالي:`;

  const formatGuidance = formatGuidanceMap[formatStyle] || formatGuidanceMap.trick;
  const gradeGuidance = gradeGuidanceMap[gradeLevel] || gradeGuidanceMap.general;
  const visualRule = includeVisualDiagrams
    ? "استخدم الرسوم الهندسية والبيانية المتحركة (animated_diagram للدوال والهندسة المتحركة والدوران والانزلاق، بالإضافة إلى fraction_circle, area_model, number_line, right_triangle, balance_scale) كلما ساعد تحريك الرسم على فهم الفكرة."
    : "لا تستخدم تخطيطات الرسوم الهندسية؛ اكتفِ بالتخطيطات النصية والمعادلات (hero_hook, step_equation, steps_list, radial_answer, number_strip).";
  const outroRule = includeChallengeOutro
    ? "اختم الفيديو بشريحة challenge_outro تحتوي تحدياً للمشاهدين."
    : "لا تضف شريحة تحدي نهائية في الختام؛ اختم بالإجابة النهائية مباشرة.";

  const imagePromptPart = hasImage
    ? `\nمهمة إضافية: اقرأ المسألة أو الرسم الرياضي الظاهر في الصورة المرفقة بدقة (OCR وفهم المعطيات)، ثم حلّها واشرحها خطوة بخطوة في مشاهد الفيديو.${topic ? `\nملاحظة إضافية من المستخدم: "${topic}"` : ""}`
    : `"${topic}"`;

  return `${slideCountInstruction}
${imagePromptPart}

${aspectGuidance}
${gradeGuidance}
${accuracyRule ? `${accuracyRule}\n` : ""}توجيه الأسلوب: ${formatGuidance}
${visualRule}
${outroRule}
${themeGuidance}
تذكر: عند حل المعادلات أو القوانين (مثل فيثاغورس أو الجبر)، استخدم شرائح "equation_morph" مع 3 إلى 5 مراحل في visualData.morphStages تنزل خطوة بخطوة داخل نفس الشريحة وتشرح سبب كل خطوة (مثل أخذ الجذر التربيعي للطرفين ثم الاختصار ثم الناتج) دون قفز مباشر للإجابة. اكتب المعادلات برموز قياسية (x, y, c, 0-9).`;
}

export function buildImproveSlidePrompt(
  slide: Record<string, unknown>,
  projectTitle: string,
  mode: string
): string {
  const modeInstruction =
    mode === "expand_steps"
      ? 'حوّل هذه الشريحة إلى تخطيط "equation_morph" (إن كان فيها حل معادلة) وافرد خطوات الحل بالتفصيل من الصفر سطراً تلو الآخر (3 إلى 5 مراحل في visualData.morphStages) مع سبب كل خطوة بالعربية وحركة الرموز، واكتب تعليقاً صوتياً واضحاً يشرح كل سطر بالترتيب.'
      : mode === "live_solve"
        ? 'حوّل هذه الشريحة إلى تخطيط "live_solve" (كتابة وحل مباشر بالقلم خطوة بخطوة): ضع السؤال في visualData.liveSolveQuestion ثم عبّئ visualData.liveSolveSteps بـ 3 إلى 6 خطوات متتالية فيها { expr, propertyLabel, accentPart, crossOutPart, isFinalAnswer } مع تعليق صوتي يشرح كل سطر أولاً بأول.'
        : mode === "animate_diagram"
          ? 'حوّل هذه الشريحة إلى تخطيط "animated_diagram" لتشرح المفهوم برسم هندسي أو بياني متحرك (منحنى دالة مع نقطة متحركة، أو تدوير مضلع/مثلث، أو زاوية وسهم متحرك، أو متجهات منزلقة) عبر تعبئة visualData.animatedDiagram بدقة مع تعليق صوتي يصف ما يتحرك في الرسم.'
          : mode === "simplify"
            ? "بسّط هذه الشريحة لتكون أسهل فهماً للمبتدئ مع الإبقاء على نفس التخطيط أو ما يناسبه، وتوضيح السبب في التعليق الصوتي."
            : "حسّن صياغة التعليق الصوتي (narration) والعنوان ليكونا أكثر جاذبية ووضوحاً وسلاسة عند النطق بالعربية الفصحى، مع الحفاظ على المعادلات كما هي.";

  return `سياق الدرس: "${projectTitle || "درس رياضيات"}"
المطلوب: ${modeInstruction}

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
