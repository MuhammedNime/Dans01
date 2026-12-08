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
   - "hero_hook": مدخل مشوّق يطرح السؤال أو الفكرة الأساسية.
   - "equation_morph": **مهم جداً عند حل أي معادلة أو اشتقاق!** يعرض 3 إلى 5 سطور متتالية تنزل لأسفل السبورة داخل نفس الشريحة! يجب تعبئة visualData.morphStages بمصفوفة من 3 إلى 5 عناصر متسلسلة:
     كل مرحلة تحتوي { expr, movingToken, toToken, motionType, note } حيث:
     * expr: المعادلة في هذا السطر (مثل "c^2 = 25" ثم "√(c^2) = √25" ثم "c = 5")
     * movingToken: الرمز أو العدد الذي يتحرك من هذا السطر للسطر التالي (مثل "^2" أو "- 4" أو "2")
     * toToken: شكله في السطر التالي (مثل "√" أو "+ 4" أو "^2")
     * motionType: أحد ("to_exponent" | "cross_equals" | "flip_sign" | "arc_up" | "cancel_merge")
     * note: سبب الخطوة بالعربية باختصار (مثل "بأخذ الجذر التربيعي للطرفين"، "نختصر الجذر مع التربيع").
     لا تضع عنصراً واحداً فقط في morphStages أبداً؛ ضع 3 إلى 5 مراحل متكاملة حتى يصل للحل النهائي!
   - "step_equation": تحويل بسيط من خطوتين (أعلى ثم أسفل) مع إمكانية crossOutPart.
   - "steps_list": قائمة من 2 إلى 4 خطوات { expr, note }.
   - "radial_answer": إبراز الناتج النهائي داخل حلقة إشعاعية.
   - "number_strip": شريط أرقام متسلسل (stripItems: [{ label, sub, active }]).
   - "fraction_circle": دائرة كسور/نسب مئوية متحركة (visualData.numerator و visualData.denominator).
   - "area_model": نموذج مساحة 2×2 (topLabelA, topLabelB, sideLabelA, sideLabelB, topLeft, topRight, bottomLeft, bottomRight).
   - "number_line": خط أعداد مع مؤشر متحرك (lineMin, lineMax, markerValue, markerLabel).
   - "right_triangle": مثلث فيثاغورس قائم الزاوية (sideA, sideB, sideC).
   - "balance_scale": ميزان المعادلات بكفتين (leftPan, rightPan).
   - "find_mistake": عرض 3 خطوات فيها خطأ شائع (steps + visualData.mistakeLineIndex + visualData.correctionText).
   - "split_compare": مقارنة الطريقة التقليدية بالذكية (traditionalLabel, traditionalLines, shortcutLabel, shortcutLine).
   - "challenge_outro": تحدٍ مع عداد 3-2-1 للمشاهدين.
   - "animated_diagram": **لوحة رسم بياني وهندسي متحرك في الزمن الحقيقي!** استخدمه كلما احتاج الشرح إلى تحريك رسم توضيحي أثناء الكلام (مثل رسم منحنى دالة \`x^2\` أو \`sin(x)\` أو خط مستقيم مع نقطة متحركة تتبع المنحنى، أو دوران زاوية \`arc\` وسهم \`arrow\` في دائرة الوحدة، أو تحريك وتدوير مضلع \`polygon\`/مثلث/مستطيل لإثبات مساحة، أو انزلاق متجهات). عبّئ \`visualData.animatedDiagram\`:
     * الإحداثيات: \`xMin, xMax, yMin, yMax, showGrid, showAxes\`.
     * \`functions\`: مصفوفة دوال \`{ expr, label, color, drawStart, drawEnd, trackDot, trackFromX, trackToX, trackStart, trackEnd }\` حيث \`expr\` بصيغة قياسية بالإنجليزية مثل \`"x^2"\` أو \`"2*x + 1"\` أو \`"sin(x)"\`.
     * \`elements\`: مصفوفة عناصر هندسية متحركة \`{ kind, x, y, toX, toY, x2, y2, toX2, toY2, radius, toRadius, startAngleDeg, endAngleDeg, toEndAngleDeg, width, height, points, rotationDeg, toRotationDeg, color, fill, fillOpacity, dashed, drawProgress, loopOscillate, appearAt, animStart, animEnd, label }\` حيث \`kind\` أحد (\`point\`, \`line\`, \`arrow\`, \`circle\`, \`arc\`, \`rect\`, \`polygon\`) والأوقات \`appearAt/animStart/animEnd\` نسب بين 0 و 1.`;

export const slideItemSchema = {
  type: "OBJECT",
  properties: {
    layout: {
      type: "STRING",
      description:
        "One of: hero_hook, equation_morph, step_equation, steps_list, radial_answer, number_strip, fraction_circle, area_model, number_line, right_triangle, balance_scale, find_mistake, split_compare, challenge_outro, animated_diagram",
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
                    description: "One of: point, line, arrow, circle, arc, rect, polygon",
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

export function normalizeSlidePayload(s: Record<string, unknown>, idx: number, existingId?: string) {
  const layout = ALLOWED_LAYOUTS.has(String(s.layout)) ? String(s.layout) : "step_equation";
  const mainExpr = String(s.mainExpression || "");
  const secExpr = String(s.secondaryExpression || "");
  let rawVisual =
    s.visualData && typeof s.visualData === "object"
      ? ({ ...(s.visualData as Record<string, unknown>) })
      : undefined;

  if (layout === "equation_morph") {
    const existingStages = Array.isArray(rawVisual?.morphStages)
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
      rawVisual = {
        ...(rawVisual || {}),
        morphStages: [
          first,
          {
            expr: fallbackSecondExpr,
            note: String(s.badgeText || "النتيجة"),
          },
        ],
      };
    } else {
      rawVisual = {
        ...(rawVisual || {}),
        morphStages: existingStages.slice(0, 5),
      };
    }
  }

  if (layout === "animated_diagram") {
    const rawDiag =
      rawVisual?.animatedDiagram && typeof rawVisual.animatedDiagram === "object"
        ? (rawVisual.animatedDiagram as Record<string, unknown>)
        : {};
    const xMin = Number.isFinite(Number(rawDiag.xMin)) ? Number(rawDiag.xMin) : -5;
    const xMaxRaw = Number(rawDiag.xMax);
    const xMax = Number.isFinite(xMaxRaw) && xMaxRaw > xMin ? xMaxRaw : xMin + 10;
    const yMin = Number.isFinite(Number(rawDiag.yMin)) ? Number(rawDiag.yMin) : -4;
    const yMaxRaw = Number(rawDiag.yMax);
    const yMax = Number.isFinite(yMaxRaw) && yMaxRaw > yMin ? yMaxRaw : yMin + 8;

    const rawFns = Array.isArray(rawDiag.functions)
      ? rawDiag.functions.filter(
          (f): f is Record<string, unknown> =>
            Boolean(f && typeof f === "object" && String((f as Record<string, unknown>).expr || "").trim())
        )
      : [];
    const rawEls = Array.isArray(rawDiag.elements)
      ? rawDiag.elements.filter(
          (el): el is Record<string, unknown> => Boolean(el && typeof el === "object" && el.kind)
        )
      : [];

    const hasContent = rawFns.length > 0 || rawEls.length > 0;
    rawVisual = {
      ...(rawVisual || {}),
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
                expr: "x^2",
                label: "y = x²",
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

  const morphCount = Array.isArray(rawVisual?.morphStages) ? rawVisual.morphStages.length : 0;
  const wordCount = String(s.narration || "").split(/\s+/).filter(Boolean).length;
  const baseDur = Math.max(2.8, Math.min(11, wordCount * 0.45 + 1.0));
  const durationSec =
    layout === "equation_morph" && morphCount >= 2
      ? Math.min(15, Math.max(baseDur, morphCount * 2.25))
      : layout === "animated_diagram"
        ? Math.max(baseDur, 4.8)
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
    steps: Array.isArray(s.steps)
      ? s.steps.slice(0, 4).map((st: Record<string, unknown>) => ({
          expr: String(st?.expr || ""),
          note: String(st?.note || ""),
        }))
      : [],
    stripItems: Array.isArray(s.stripItems)
      ? s.stripItems.slice(0, 8).map((it: Record<string, unknown>) => ({
          label: String(it?.label || ""),
          sub: String(it?.sub || ""),
          active: Boolean(it?.active),
        }))
      : [],
    visualData: rawVisual,
    durationSec,
  };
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
    find_mistake: "ابدأ بفخ مشهور في الشريحة الأولى، ثم استخدم تخطيط find_mistake لإبراز السطر الخاطئ وتصحيحه، وأتبعها بإثبات بصري.",
    compare: "استخدم تخطيط split_compare للمقارنة بين الطريقة التقليدية الطويلة والطريقة الذكية السريعة.",
    visual_proof: "ركّز على الرسوم البصرية الهندسية المناسبة للمسألة لتوضيح السبب وليس الحفظ فقط.",
    challenge: "قدّم لغزاً رياضياً مشوقاً مع خطوات التفكير ثم الحل.",
  };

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
توجيه الأسلوب: ${formatGuidance}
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
