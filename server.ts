import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ALLOWED_LAYOUTS = new Set([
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
]);

const LESSON_SYSTEM_INSTRUCTION = `أنت أستاذ ومخرج رياضيات محترف تصمم فيديوهات تعليمية عمودية (9:16) بأسلوب الشرح العميق «من الصفر إلى الاحتراف» على السبورة المتحركة.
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
   - "challenge_outro": تحدٍ مع عداد 3-2-1 للمشاهدين.`;

const slideItemSchema = {
        type: Type.OBJECT,
        properties: {
          layout: {
            type: Type.STRING,
            description:
              "One of: hero_hook, equation_morph, step_equation, steps_list, radial_answer, number_strip, fraction_circle, area_model, number_line, right_triangle, balance_scale, find_mistake, split_compare, challenge_outro",
          },
          theme: {
            type: Type.STRING,
            description: "One of: light, dark, navy",
          },
          kicker: { type: Type.STRING },
          title: { type: Type.STRING },
          mainExpression: { type: Type.STRING },
          secondaryExpression: { type: Type.STRING },
          accentPart: { type: Type.STRING },
          crossOutPart: { type: Type.STRING },
          badgeText: { type: Type.STRING },
          narration: { type: Type.STRING },
          steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                expr: { type: Type.STRING },
                note: { type: Type.STRING },
              },
              required: ["expr", "note"],
            },
          },
          stripItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                sub: { type: Type.STRING },
                active: { type: Type.BOOLEAN },
              },
              required: ["label", "sub"],
            },
          },
          visualData: {
            type: Type.OBJECT,
            properties: {
              numerator: { type: Type.NUMBER },
              denominator: { type: Type.NUMBER },
              topLabelA: { type: Type.STRING },
              topLabelB: { type: Type.STRING },
              sideLabelA: { type: Type.STRING },
              sideLabelB: { type: Type.STRING },
              topLeft: { type: Type.STRING },
              topRight: { type: Type.STRING },
              bottomLeft: { type: Type.STRING },
              bottomRight: { type: Type.STRING },
              lineMin: { type: Type.NUMBER },
              lineMax: { type: Type.NUMBER },
              markerValue: { type: Type.NUMBER },
              markerLabel: { type: Type.STRING },
              sideA: { type: Type.STRING },
              sideB: { type: Type.STRING },
              sideC: { type: Type.STRING },
              leftPan: { type: Type.STRING },
              rightPan: { type: Type.STRING },
              mistakeLineIndex: { type: Type.INTEGER },
              correctionText: { type: Type.STRING },
              traditionalLabel: { type: Type.STRING },
              traditionalLines: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              shortcutLabel: { type: Type.STRING },
              shortcutLine: { type: Type.STRING },
              morphStages: {
                type: Type.ARRAY,
                description:
                  "Required when layout is equation_morph: 3 to 5 sequential solving lines shown top-to-bottom in the same slide.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    expr: { type: Type.STRING },
                    movingToken: {
                      type: Type.STRING,
                      description: "Token moving/changing to the next line (use empty string on final stage)",
                    },
                    toToken: {
                      type: Type.STRING,
                      description: "Target token form in next line (use empty string on final stage)",
                    },
                    motionType: {
                      type: Type.STRING,
                      description: "One of: to_exponent, cross_equals, flip_sign, arc_up, cancel_merge",
                    },
                    note: {
                      type: Type.STRING,
                      description: "Short Arabic reason shown on the downward arrow to the next line",
                    },
                  },
                  required: ["expr", "movingToken", "toToken", "motionType", "note"],
                },
              },
            },
          },
        },
        required: ["layout", "theme", "kicker", "title", "mainExpression", "narration"],
};

const lessonResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "عنوان الفيديو الجذاب ليوتيوب شورتس" },
    hashtags: { type: Type.STRING, description: "وسوم مناسبة مفصولة بمسافات" },
    description: { type: Type.STRING, description: "وصف قصير للفيديو" },
    slides: {
      type: Type.ARRAY,
      items: slideItemSchema,
    },
  },
  required: ["title", "hashtags", "description", "slides"],
};

function normalizeSlidePayload(s: Record<string, unknown>, idx: number, existingId?: string) {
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

  const morphCount = Array.isArray(rawVisual?.morphStages) ? rawVisual.morphStages.length : 0;
  const wordCount = String(s.narration || "").split(/\s+/).filter(Boolean).length;
  const baseDur = Math.max(2.8, Math.min(11, wordCount * 0.45 + 1.0));
  const durationSec =
    layout === "equation_morph" && morphCount >= 2
      ? Math.min(15, Math.max(baseDur, morphCount * 2.25))
      : baseDur;

  return {
    id: existingId || `slide-${Date.now()}-${idx}`,
    layout,
    theme: ["light", "dark", "navy"].includes(String(s.theme)) ? s.theme : "light",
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientUpstreamError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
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
    raw.includes("fetch failed")
  );
}

async function callWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2, baseDelayMs = 700): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientUpstreamError(err) || attempt >= maxAttempts) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 250);
      await sleep(baseDelayMs * Math.pow(2, attempt - 1) + jitter);
    }
  }
  throw lastErr;
}

function extractReadableErrorMessage(raw: string): string {
  const trimmed = raw.trim();
  const jsonStart = trimmed.indexOf("{");
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart));
      const innerMsg = parsed?.error?.message || parsed?.message;
      if (typeof innerMsg === "string" && innerMsg.trim()) {
        return innerMsg.trim();
      }
    } catch {
      // ignore non-JSON tail
    }
  }
  return trimmed;
}

function getErrorInfo(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("403") || raw.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message: "تعذّر التحقق من مفتاح Gemini API. يرجى التأكد من إعداده في لوحة Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "تم تجاوز حد الطلبات المؤقت لواجهة Gemini. انتظر لحظات وحاول مجدداً.",
    };
  }
  if (isTransientUpstreamError(err)) {
    return {
      status: 503,
      message: "خوادم الذكاء الاصطناعي تشهد ضغطاً مؤقتاً الآن رغم إعادة المحاولة والتبديل التلقائي. اضغط إعادة المحاولة بعد ثوانٍ.",
    };
  }
  return { status: 500, message: extractReadableErrorMessage(raw) || "حدث خطأ غير متوقع في الخادم." };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/generate-lesson", async (req, res) => {
    try {
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
      const slideCountRaw = Number(req.body?.slideCount) || 10;
      const slideCount = Math.min(25, Math.max(3, slideCountRaw));
      const styleMode = typeof req.body?.styleMode === "string" ? req.body.styleMode : "alternating";
      const formatStyle = typeof req.body?.formatStyle === "string" ? req.body.formatStyle : "trick";
      const includeVisualDiagrams = req.body?.includeVisualDiagrams !== false;
      const includeChallengeOutro = req.body?.includeChallengeOutro !== false;

      if (!topic || topic.length > 400) {
        return res.status(400).json({ error: "يرجى إدخال موضوع أو مسألة رياضيات صالحة (بحد أقصى 400 حرف)." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
        });
      }

      const themeGuidance =
        styleMode === "light"
          ? 'استخدم theme: "light" لجميع الشرائح.'
          : styleMode === "dark"
            ? 'استخدم theme: "dark" لجميع الشرائح.'
            : styleMode === "navy"
              ? 'استخدم theme: "navy" لجميع الشرائح.'
              : 'نوّع theme بين "light" و "dark" بالتناوب لعمل تباين بصري قوي (واستخدم "navy" أو "dark" للتحدي الأخير).';

      const formatGuidanceMap: Record<string, string> = {
        trick: "ركّز على الحيلة الذهنية السريعة مع بداية خطافية (hero_hook) وخطوات واضحة وإجابة إشعاعية (radial_answer).",
        find_mistake: "ابدأ بفخ مشهور في الشريحة الأولى، ثم استخدم تخطيط find_mistake لإبراز السطر الخاطئ وتصحيحه، وأتبعها بإثبات بصري.",
        compare: "استخدم تخطيط split_compare للمقارنة بين الطريقة التقليدية الطويلة والطريقة الذهنية السريعة.",
        visual_proof: "ركّز على الرسوم البصرية الهندسية المناسبة للمسألة لتوضيح السبب وليس الحفظ فقط.",
        challenge: "قدّم لغزاً رياضياً مشوقاً مع خطوات التفكير ثم الحل.",
      };

      const formatGuidance = formatGuidanceMap[formatStyle] || formatGuidanceMap.trick;
      const visualRule = includeVisualDiagrams
        ? "استخدم الرسوم الهندسية والبيانية المناسبة (fraction_circle, area_model, number_line, right_triangle, balance_scale) كلما كان ذلك مفيداً."
        : "لا تستخدم تخطيطات الرسوم الهندسية؛ اكتفِ بالتخطيطات النصية والمعادلات (hero_hook, step_equation, steps_list, radial_answer, number_strip).";
      const outroRule = includeChallengeOutro
        ? "اختم الفيديو بشريحة challenge_outro تحتوي تحدياً للمشاهدين."
        : "لا تضف شريحة تحدي نهائية في الختام؛ اختم بالإجابة النهائية مباشرة.";

      const prompt = `أنشئ سيناريو درس رياضيات متكامل من الصفر للاحتراف مكون من ${slideCount} مشاهد بالضبط حول الموضوع التالي:
"${topic}"

توجيه الأسلوب: ${formatGuidance}
${visualRule}
${outroRule}
${themeGuidance}
تذكر: عند حل المعادلات أو القوانين (مثل فيثاغورس أو الجبر)، استخدم شرائح "equation_morph" مع 3 إلى 5 مراحل في visualData.morphStages تنزل خطوة بخطوة داخل نفس الشريحة وتشرح سبب كل خطوة (مثل أخذ الجذر التربيعي للطرفين ثم الاختصار ثم الناتج) دون قفز مباشر للإجابة. اكتب المعادلات برموز قياسية (x, y, c, 0-9).`;

      const invokeLessonModel = async (model: string, useLowThinking: boolean, timeoutMs: number) => {
        const callPromise = ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: LESSON_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: lessonResponseSchema,
            ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        });
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("DEADLINE_EXCEEDED: Model request timed out")), timeoutMs)
        );
        const response = await Promise.race([callPromise, timeoutPromise]);
        const rawText = (response.text ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
        if (!rawText) {
          throw new Error("EMPTY_MODEL_RESPONSE");
        }
        const parsed = JSON.parse(rawText);
        const rawSlides = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.slides) ? parsed.slides : [];
        if (rawSlides.length === 0) {
          throw new Error("EMPTY_SLIDES_ARRAY");
        }
        return { parsed, rawSlides };
      };

      let generated: { parsed: Record<string, unknown>; rawSlides: Record<string, unknown>[] };
      try {
        generated = await invokeLessonModel("gemini-4-hydrogen", true, 14000);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const canFallback =
          isTransientUpstreamError(primaryErr) ||
          msg.includes("EMPTY_MODEL_RESPONSE") ||
          msg.includes("EMPTY_SLIDES_ARRAY");
        if (!canFallback) {
          throw primaryErr;
        }
        generated = await callWithRetry(() => invokeLessonModel("gemini-3.1-flash-lite", false, 45000), 2, 700);
      }

      const { parsed, rawSlides } = generated;
      const slides = rawSlides.map((s: Record<string, unknown>, idx: number) => normalizeSlidePayload(s, idx));

      if (slides.length === 0) {
        return res.status(502).json({ error: "لم يُرجع النموذج أي مشاهد صالحة. يرجى المحاولة مجدداً." });
      }

      return res.json({
        title: String(parsed.title || topic),
        hashtags: String(parsed.hashtags || "#رياضيات #تعليم #maths #shorts"),
        description: String(parsed.description || ""),
        slides,
      });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message });
    }
  });

  app.post("/api/improve-slide", async (req, res) => {
    try {
      const slide = req.body?.slide && typeof req.body.slide === "object" ? (req.body.slide as Record<string, unknown>) : null;
      const projectTitle = typeof req.body?.projectTitle === "string" ? req.body.projectTitle.trim().slice(0, 200) : "";
      const mode = typeof req.body?.mode === "string" ? req.body.mode : "expand_steps";

      if (!slide) {
        return res.status(400).json({ error: "بيانات المشهد مطلوبة للتحسين." });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
        });
      }

      const modeInstruction =
        mode === "expand_steps"
          ? "حوّل هذه الشريحة إلى تخطيط \"equation_morph\" (إن كان فيها حل معادلة) وافرد خطوات الحل بالتفصيل من الصفر سطراً تلو الآخر (3 إلى 5 مراحل في visualData.morphStages) مع سبب كل خطوة بالعربية وحركة الرموز، واكتب تعليقاً صوتياً واضحاً يشرح كل سطر بالترتيب."
          : mode === "simplify"
            ? "بسّط هذه الشريحة لتكون أسهل فهماً للمبتدئ مع الإبقاء على نفس التخطيط أو ما يناسبه، وتوضيح السبب في التعليق الصوتي."
            : "حسّن صياغة التعليق الصوتي (narration) والعنوان ليكونا أكثر جاذبية ووضوحاً وسلاسة عند النطق بالعربية الفصحى، مع الحفاظ على المعادلات كما هي.";

      const prompt = `سياق الدرس: "${projectTitle || "درس رياضيات"}"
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

      const invokeImprove = async (model: string, useLowThinking: boolean, timeoutMs: number) => {
        const callPromise = ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: LESSON_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: slideItemSchema,
            ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        });
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("DEADLINE_EXCEEDED: Model request timed out")), timeoutMs)
        );
        const response = await Promise.race([callPromise, timeoutPromise]);
        const rawText = (response.text ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
        if (!rawText) throw new Error("EMPTY_MODEL_RESPONSE");
        return JSON.parse(rawText) as Record<string, unknown>;
      };

      let improvedRaw: Record<string, unknown>;
      try {
        improvedRaw = await invokeImprove("gemini-4-hydrogen", true, 14000);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const canFallback = isTransientUpstreamError(primaryErr) || msg.includes("EMPTY_MODEL_RESPONSE");
        if (!canFallback) throw primaryErr;
        improvedRaw = await callWithRetry(() => invokeImprove("gemini-3.1-flash-lite", false, 35000), 2, 700);
      }

      const normalized = normalizeSlidePayload(
        improvedRaw,
        0,
        typeof slide.id === "string" ? slide.id : undefined
      );
      return res.json({ slide: normalized });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message });
    }
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const voiceName = typeof req.body?.voiceName === "string" && ALLOWED_VOICES.has(req.body.voiceName)
        ? req.body.voiceName
        : "Kore";
      const style = typeof req.body?.style === "string" && req.body.style.trim()
        ? req.body.style.trim().slice(0, 160)
        : "Clear, energetic Arabic educator, crisp pronunciation, engaging YouTube Shorts pacing";

      if (!text || text.length > 600) {
        return res.status(400).json({ error: "النص الصوتي مطلوب ويجب ألا يتجاوز 600 حرف." });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
        });
      }

      const response = await callWithRetry(
        () =>
          ttsAi.models.generateContent({
            model: "gemini-3.8-flash-lite-tts",
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text,
                    speechMetadata: {
                      style,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        3,
        650
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: "لم يتم استلام بيانات صوتية من نموذج التحويل الصوتي." });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: "audio/wav",
      });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MathShorts Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
