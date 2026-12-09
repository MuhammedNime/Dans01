import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import {
  ALLOWED_VOICES,
  buildImproveSlidePrompt,
  buildLessonPrompt,
  buildPlanChatPrompt,
  type ImproveSlideLessonContext,
  isRotatableKeyErrorText,
  isTransientErrorText,
  LESSON_SYSTEM_INSTRUCTION,
  lessonResponseSchema,
  normalizeNarrationForTts,
  normalizeSlidePayload,
  normalizeVisualDirection,
  parseApiKeyList,
  PLAN_CHAT_SYSTEM_INSTRUCTION,
  planChatResponseSchema,
  slideItemSchema,
  splitTextForTtsChunks,
} from "./src/engine/lessonSchema.ts";
import { autoFixAllSlides, autoFixSlide } from "./src/engine/mathValidator.ts";
import { enforceLessonDomainGuardrails, resolveMathDomain } from "./src/engine/mathDomains.ts";
import type { MathSlide, QuotaCategoryId, QuotaRole } from "./src/types.ts";
import { quotaTracker } from "./serverQuota.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

type KeyRole = QuotaRole;

const roleRoundRobin: Record<KeyRole, number> = { ai: 0, vision: 0, tts: 0 };

function getServerKeys(role: KeyRole): string[] {
  return quotaTracker.getPoolCandidates(role).map((c) => c.apiKey);
}

function createServerAiClient(apiKey: string, apiVersion?: string) {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

class QuotaExhaustedError extends Error {
  retryAfterSec: number;
  isDaily: boolean;
  constructor(message: string, retryAfterSec: number, isDaily: boolean) {
    super(message);
    this.retryAfterSec = retryAfterSec;
    this.isDaily = isDaily;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithServerKeyRotation<T>(
  role: KeyRole,
  category: QuotaCategoryId,
  fn: (apiKey: string, slotId: string) => Promise<T>
): Promise<T> {
  const ordered = quotaTracker.getOrderedCandidates(role, roleRoundRobin[role]);
  roleRoundRobin[role] = ordered.nextRoundRobinIdx;

  if (ordered.candidates.length === 0) {
    throw new Error("MISSING_GEMINI_API_KEY");
  }

  // If every key is in short RPM cooldown (<= 14s), wait once for the earliest key to recover
  if (ordered.minCooldownRemainingMs > 0 && ordered.minCooldownRemainingMs <= 14_000) {
    await sleep(ordered.minCooldownRemainingMs + 250);
  }

  const snapshot = quotaTracker.getSnapshot();
  const keyStatusBySlot = new Map(snapshot.pools[role].keys.map((k) => [k.slotId, k]));

  const usableCandidates = ordered.candidates.filter((c) => {
    const info = keyStatusBySlot.get(c.slotId);
    if (!info) return true;
    // Skip keys known to be invalid or daily-exhausted unless ALL keys are exhausted
    return info.status !== "invalid" && info.status !== "daily_exhausted";
  });

  const targetCandidates = usableCandidates.length > 0 ? usableCandidates : ordered.candidates;

  let lastErr: unknown = null;
  let lastRetrySec = 0;
  let sawDailyExhausted = false;

  for (const cand of targetCandidates) {
    quotaTracker.recordAttempt(category, cand.slotId);
    try {
      return await fn(cand.apiKey, cand.slotId);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const failure = quotaTracker.recordFailure({
        category,
        role,
        slotId: cand.slotId,
        errText: msg,
      });
      if (failure.kind === "rpd") sawDailyExhausted = true;
      if (failure.cooldownMs > 0) {
        const sec = Math.ceil(failure.cooldownMs / 1000);
        if (lastRetrySec === 0 || sec < lastRetrySec) lastRetrySec = sec;
      }
      // Do not burn multiple full-timeout cycles rotating keys on DEADLINE_EXCEEDED;
      // bubble immediately so model fallback can run right away.
      if (msg.includes("DEADLINE_EXCEEDED") || !isRotatableKeyErrorText(msg)) {
        throw err;
      }
    }
  }

  const lastMsg = lastErr instanceof Error ? lastErr.message : String(lastErr || "");
  if (
    lastMsg.includes("429") ||
    lastMsg.includes("RESOURCE_EXHAUSTED") ||
    lastMsg.toLowerCase().includes("quota")
  ) {
    throw new QuotaExhaustedError(
      lastMsg,
      Math.max(5, Math.min(lastRetrySec || 60, 120)),
      sawDailyExhausted
    );
  }
  throw lastErr;
}

async function callWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2, baseDelayMs = 700): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!isTransientErrorText(msg) || attempt >= maxAttempts) {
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

function getErrorInfo(err: unknown): { status: number; message: string; retryAfterSec?: number } {
  if (err instanceof QuotaExhaustedError) {
    return {
      status: 429,
      retryAfterSec: err.retryAfterSec,
      message: err.isDaily
        ? "انتهت الحصة اليومية للمفاتيح المستخدمة في هذا القسم. راجع عداد الحصص أو استخدم مفاتيح من مشاريع مستقلة."
        : `تم بلوغ حد الطلبات في الدقيقة (RPM) عبر المفاتيح المتاحة. انتظر ~${Math.min(err.retryAfterSec, 65)} ثانية وسيتم التبريد تلقائياً.`,
    };
  }
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("MISSING_GEMINI_API_KEY")) {
    return {
      status: 500,
      message: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
    };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("403") || raw.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message: "تعذّر التحقق من مفتاح Gemini API. يرجى التأكد من إعداده في لوحة Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      retryAfterSec: 20,
      message: "تم تجاوز حد الطلبات المؤقت لواجهة Gemini. انتظر لحظات وحاول مجدداً.",
    };
  }
  if (isTransientErrorText(raw)) {
    return {
      status: 503,
      message: "خوادم الذكاء الاصطناعي تشهد ضغطاً مؤقتاً الآن رغم التبديل التلقائي. اضغط إعادة المحاولة بعد ثوانٍ.",
    };
  }
  return { status: 500, message: extractReadableErrorMessage(raw) || "حدث خطأ غير متوقع في الخادم." };
}

function extractWavPcmAndHeader(buf: Buffer): { pcm: Buffer; sampleRate: number; channels: number; bitsPerSample: number } {
  if (buf.length > 44 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WAVE") {
    let sampleRate = 24000;
    let channels = 1;
    let bitsPerSample = 16;
    let offset = 12;
    while (offset + 8 <= buf.length) {
      const chunkId = buf.toString("ascii", offset, offset + 4);
      const chunkSize = buf.readUInt32LE(offset + 4);
      const dataStart = offset + 8;
      if (chunkId === "fmt " && chunkSize >= 16 && dataStart + 16 <= buf.length) {
        channels = buf.readUInt16LE(dataStart + 2);
        sampleRate = buf.readUInt32LE(dataStart + 4);
        bitsPerSample = buf.readUInt16LE(dataStart + 14);
      } else if (chunkId === "data") {
        const end = Math.min(buf.length, dataStart + chunkSize);
        return { pcm: buf.subarray(dataStart, end), sampleRate, channels, bitsPerSample };
      }
      offset = dataStart + chunkSize + (chunkSize % 2);
    }
    return { pcm: buf.subarray(44), sampleRate, channels, bitsPerSample };
  }
  return { pcm: buf, sampleRate: 24000, channels: 1, bitsPerSample: 16 };
}

function buildWavFromPcmBuffers(
  pcmBuffers: Buffer[],
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): Buffer {
  const pcmTotal = pcmBuffers.reduce((sum, b) => sum + b.length, 0);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + pcmTotal, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * (bitsPerSample / 8), 28);
  header.writeUInt16LE(channels * (bitsPerSample / 8), 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcmTotal, 40);
  return Buffer.concat([header, ...pcmBuffers], 44 + pcmTotal);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/quota-status", (_req, res) => {
    res.json(quotaTracker.getSnapshot());
  });

  app.post("/api/quota-reset", (req, res) => {
    const resetCounts = Boolean(req.body?.resetCounts);
    quotaTracker.resetCooldowns(resetCounts);
    res.json(quotaTracker.getSnapshot());
  });

  app.post("/api/generate-lesson", async (req, res) => {
    try {
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
      const rawImageBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64.trim() : "";
      const rawImageMime = typeof req.body?.imageMimeType === "string" ? req.body.imageMimeType.trim() : "";
      const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
      const hasImage = Boolean(rawImageBase64 && ALLOWED_IMAGE_MIMES.has(rawImageMime));
      if (rawImageBase64 && !ALLOWED_IMAGE_MIMES.has(rawImageMime)) {
        return res.status(400).json({ error: "صيغة الصورة غير مدعومة. يرجى استخدام PNG أو JPG أو WebP." });
      }
      if (rawImageBase64.length > 9_000_000) {
        return res.status(400).json({ error: "حجم الصورة كبير جداً. يرجى اختيار صورة أقل من 6 ميجابايت." });
      }

      const rawSlideCountParam = req.body?.slideCount;
      const isAutoSlideCount =
        rawSlideCountParam === "auto" ||
        rawSlideCountParam === 0 ||
        rawSlideCountParam === "unlimited";
      const slideCountRaw = Number(rawSlideCountParam) || 10;
      const slideCount = isAutoSlideCount ? 0 : Math.min(120, Math.max(3, slideCountRaw));
      const aspectRatio = ["9:16", "16:9", "1:1"].includes(String(req.body?.aspectRatio))
        ? String(req.body.aspectRatio)
        : "9:16";
      const styleMode = typeof req.body?.styleMode === "string" ? req.body.styleMode : "alternating";
      const formatStyle = typeof req.body?.formatStyle === "string" ? req.body.formatStyle : "live_solve";
      const mathDomain = resolveMathDomain(typeof req.body?.mathDomain === "string" ? req.body.mathDomain : "auto");
      const gradeLevel = typeof req.body?.gradeLevel === "string" ? req.body.gradeLevel : "general";
      const accuracyMode = req.body?.accuracyMode === "deep" ? "deep" : "standard";
      const includeVisualDiagrams = req.body?.includeVisualDiagrams !== false;
      const includeChallengeOutro = req.body?.includeChallengeOutro !== false;
      const approvedPlan =
        typeof req.body?.approvedPlan === "string"
          ? req.body.approvedPlan.trim().slice(0, 3500)
          : "";

      if ((!topic && !hasImage) || topic.length > 1500) {
        return res.status(400).json({ error: "يرجى إدخال مسألة أو رفع صورة مسألة رياضيات صالحة." });
      }

      const role: KeyRole = hasImage ? "vision" : "ai";
      if (getServerKeys(role).length === 0) {
        return res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
        });
      }

      const prompt = buildLessonPrompt({
        topic,
        hasImage,
        isAutoSlideCount,
        slideCount,
        aspectRatio,
        styleMode,
        formatStyle,
        includeVisualDiagrams,
        includeChallengeOutro,
        gradeLevel,
        accuracyMode,
        approvedPlan,
        mathDomain,
      });

      const contentsPayload = hasImage
        ? {
            parts: [
              { inlineData: { mimeType: rawImageMime, data: rawImageBase64 } },
              { text: prompt },
            ],
          }
        : prompt;

      const isLargeLesson = isAutoSlideCount || slideCount > 15;
      const isDeep = accuracyMode === "deep";
      const primaryTimeoutMs = isLargeLesson ? 85000 : isDeep ? 68000 : hasImage ? 50000 : 45000;
      const fallbackTimeoutMs = isLargeLesson ? 75000 : 48000;

      const lessonCategory: QuotaCategoryId = hasImage ? "visionLesson" : "videoLesson";
      const invokeLessonModel = async (
        model: string,
        thinkingLevel: ThinkingLevel | null,
        timeoutMs: number,
        useSchema = true
      ) =>
        runWithServerKeyRotation(role, lessonCategory, async (apiKey, slotId) => {
          const startedAt = Date.now();
          const ai = createServerAiClient(apiKey);
          const executeCall = async (withSchema: boolean) => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), timeoutMs);
            try {
              const callPromise = ai.models.generateContent({
                model,
                contents: contentsPayload,
                config: {
                  abortSignal: controller.signal,
                  systemInstruction: LESSON_SYSTEM_INSTRUCTION,
                  responseMimeType: "application/json",
                  ...(withSchema ? { responseSchema: lessonResponseSchema as Record<string, unknown> } : {}),
                  ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
                },
              });
              const timeoutPromise = new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error("DEADLINE_EXCEEDED: Model request timed out")), timeoutMs)
              );
              return await Promise.race([callPromise, timeoutPromise]);
            } catch (err) {
              if (controller.signal.aborted) {
                throw new Error("DEADLINE_EXCEEDED: Model request timed out");
              }
              throw err;
            } finally {
              clearTimeout(timer);
            }
          };

          try {
            let response;
            try {
              response = await executeCall(useSchema);
            } catch (schemaErr) {
              const sm = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
              if (useSchema && (sm.includes("400") || sm.includes("INVALID_ARGUMENT"))) {
                response = await executeCall(false);
              } else {
                throw schemaErr;
              }
            }
            const rawText = (response.text ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
            if (!rawText) throw new Error("EMPTY_MODEL_RESPONSE");
            const parsed = JSON.parse(rawText);
            const rawSlides = Array.isArray(parsed)
              ? parsed
              : Array.isArray(parsed?.slides)
                ? parsed.slides
                : [];
            if (rawSlides.length === 0) throw new Error("EMPTY_SLIDES_ARRAY");
            quotaTracker.recordSuccess({
              category: lessonCategory,
              role,
              slotId,
              model,
              promptTokens: response.usageMetadata?.promptTokenCount,
              outputTokens: response.usageMetadata?.candidatesTokenCount,
              itemsGenerated: rawSlides.length,
            });
            console.log(`[generate-lesson] ${model} succeeded in ${Date.now() - startedAt}ms (${rawSlides.length} slides)`);
            return { parsed, rawSlides };
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            console.error(`[generate-lesson] ${model} failed in ${Date.now() - startedAt}ms:`, errMsg);
            throw err;
          }
        });

      let generated: { parsed: Record<string, unknown>; rawSlides: Record<string, unknown>[] };
      try {
        generated = await invokeLessonModel(
          "gemini-4-hydrogen",
          isDeep ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
          primaryTimeoutMs,
          true
        );
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const canFallback =
          isTransientErrorText(msg) ||
          msg.includes("EMPTY_MODEL_RESPONSE") ||
          msg.includes("EMPTY_SLIDES_ARRAY");
        if (!canFallback) {
          throw primaryErr;
        }
        generated = await invokeLessonModel("gemini-3.1-flash-lite", null, fallbackTimeoutMs, true);
      }

      const { parsed, rawSlides } = generated;
      const normalizedSlides = rawSlides
        .map((s: Record<string, unknown>, idx: number) => normalizeSlidePayload(s, idx))
        .filter((s) => Boolean(s.title || s.mainExpression || s.narration || s.steps.length > 0));
      const fixedSlides = autoFixAllSlides(normalizedSlides as unknown as MathSlide[]);
      const slides = enforceLessonDomainGuardrails(fixedSlides, mathDomain);

      if (slides.length === 0) {
        return res.status(502).json({ error: "لم يُرجع النموذج أي مشاهد صالحة. يرجى المحاولة مجدداً." });
      }

      return res.json({
        title: String(parsed.title || topic || "حل المسألة"),
        hashtags: String(parsed.hashtags || "#رياضيات #تعليم #maths #shorts"),
        description: String(parsed.description || ""),
        slides,
        visualDirection: normalizeVisualDirection(parsed.visualDirection),
      });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message, ...(info.retryAfterSec ? { retryAfterSec: info.retryAfterSec } : {}) });
    }
  });

  app.post("/api/improve-slide", async (req, res) => {
    try {
      const slide = req.body?.slide && typeof req.body.slide === "object" ? (req.body.slide as Record<string, unknown>) : null;
      const projectTitle = typeof req.body?.projectTitle === "string" ? req.body.projectTitle.trim().slice(0, 200) : "";
      const mode = typeof req.body?.mode === "string" ? req.body.mode : "expand_steps";
      const rawCtx = req.body?.lessonContext && typeof req.body.lessonContext === "object"
        ? (req.body.lessonContext as Record<string, unknown>)
        : undefined;
      const lessonContext: ImproveSlideLessonContext | undefined = rawCtx
        ? {
            slideIndex: typeof rawCtx.slideIndex === "number" ? rawCtx.slideIndex : undefined,
            totalSlides: typeof rawCtx.totalSlides === "number" ? rawCtx.totalSlides : undefined,
            projectDescription:
              typeof rawCtx.projectDescription === "string"
                ? rawCtx.projectDescription.trim().slice(0, 400)
                : undefined,
            neighborOutline: Array.isArray(rawCtx.neighborOutline)
              ? rawCtx.neighborOutline.slice(0, 25).map((x) => String(x || "").slice(0, 180))
              : undefined,
            mathDomain:
              typeof rawCtx.mathDomain === "string"
                ? resolveMathDomain(rawCtx.mathDomain)
                : undefined,
          }
        : undefined;

      if (!slide) {
        return res.status(400).json({ error: "بيانات المشهد مطلوبة للتحسين." });
      }
      if (getServerKeys("ai").length === 0) {
        return res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
        });
      }

      const prompt = buildImproveSlidePrompt(slide, projectTitle, mode, lessonContext);

      const invokeImprove = async (model: string, thinkingLevel: ThinkingLevel | null, timeoutMs: number) =>
        runWithServerKeyRotation("ai", "slideImprove", async (apiKey, slotId) => {
          const ai = createServerAiClient(apiKey);
          const executeImprove = async (withSchema: boolean) => {
            const callPromise = ai.models.generateContent({
              model,
              contents: prompt,
              config: {
                systemInstruction: `${LESSON_SYSTEM_INSTRUCTION}\nأعد كائن JSON لشريحة واحدة فقط (slide object) وليس مصفوفة.`,
                responseMimeType: "application/json",
                ...(withSchema ? { responseSchema: slideItemSchema as Record<string, unknown> } : {}),
                ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              },
            });
            const timeoutPromise = new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("DEADLINE_EXCEEDED: Model request timed out")), timeoutMs)
            );
            return Promise.race([callPromise, timeoutPromise]);
          };

          let response;
          try {
            response = await executeImprove(true);
          } catch (schemaErr) {
            const sm = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
            if (sm.includes("400") || sm.includes("INVALID_ARGUMENT")) {
              response = await executeImprove(false);
            } else {
              throw schemaErr;
            }
          }
          const rawText = (response.text ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
          if (!rawText) throw new Error("EMPTY_MODEL_RESPONSE");
          const parsedObj = JSON.parse(rawText) as Record<string, unknown>;
          quotaTracker.recordSuccess({
            category: "slideImprove",
            role: "ai",
            slotId,
            model,
            promptTokens: response.usageMetadata?.promptTokenCount,
            outputTokens: response.usageMetadata?.candidatesTokenCount,
            itemsGenerated: 1,
          });
          return parsedObj;
        });

      let improvedRaw: Record<string, unknown>;
      try {
        improvedRaw = await invokeImprove("gemini-4-hydrogen", ThinkingLevel.MEDIUM, 28000);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const canFallback = isTransientErrorText(msg) || msg.includes("EMPTY_MODEL_RESPONSE");
        if (!canFallback) throw primaryErr;
        improvedRaw = await invokeImprove("gemini-3.1-flash-lite", null, 30000);
      }

      const normalized = normalizeSlidePayload(
        improvedRaw,
        typeof lessonContext?.slideIndex === "number" ? lessonContext.slideIndex : 0,
        typeof slide.id === "string" ? slide.id : undefined
      );
      const verified = autoFixSlide(normalized as unknown as MathSlide);
      return res.json({ slide: verified });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message, ...(info.retryAfterSec ? { retryAfterSec: info.retryAfterSec } : {}) });
    }
  });

  app.post("/api/plan-chat", async (req, res) => {
    try {
      const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
      const cleanMessages = rawMessages
        .filter(
          (m: unknown): m is { role?: unknown; text?: unknown } =>
            Boolean(m && typeof m === "object")
        )
        .map((m: { role?: unknown; text?: unknown }) => ({
          role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
          text: String(m.text || "").trim().slice(0, 1500),
        }))
        .filter((m: { role: "user" | "assistant"; text: string }) => m.text.length > 0);

      const rawImageBase64 =
        typeof req.body?.imageBase64 === "string" ? req.body.imageBase64.trim() : "";
      const rawImageMime =
        typeof req.body?.imageMimeType === "string" ? req.body.imageMimeType.trim() : "";
      const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
      const hasImage = Boolean(rawImageBase64 && ALLOWED_IMAGE_MIMES.has(rawImageMime));
      if (rawImageBase64 && !ALLOWED_IMAGE_MIMES.has(rawImageMime)) {
        return res.status(400).json({ error: "صيغة الصورة غير مدعومة. يرجى استخدام PNG أو JPG أو WebP." });
      }
      if (rawImageBase64.length > 9_000_000) {
        return res.status(400).json({ error: "حجم الصورة كبير جداً. يرجى اختيار صورة أقل من 6 ميجابايت." });
      }

      if (cleanMessages.length === 0 && !hasImage) {
        return res.status(400).json({ error: "يرجى كتابة فكرة أو سؤال لمناقشته." });
      }

      const formatStyle =
        typeof req.body?.formatStyle === "string" ? req.body.formatStyle : "live_solve";
      const mathDomain = resolveMathDomain(
        typeof req.body?.mathDomain === "string" ? req.body.mathDomain : "auto"
      );
      const gradeLevel =
        typeof req.body?.gradeLevel === "string" ? req.body.gradeLevel : "general";
      const role: KeyRole = hasImage ? "vision" : "ai";

      if (getServerKeys(role).length === 0) {
        return res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
        });
      }

      const prompt = buildPlanChatPrompt({
        messages: cleanMessages,
        selectedFormatStyle: formatStyle,
        gradeLevel,
        hasImage,
        mathDomain,
      });

      const contentsPayload = hasImage
        ? {
            parts: [
              { inlineData: { mimeType: rawImageMime, data: rawImageBase64 } },
              { text: prompt },
            ],
          }
        : prompt;

      const chatCategory: QuotaCategoryId = hasImage ? "visionLesson" : "planChat";
      const invokePlanChat = async (
        model: string,
        thinkingLevel: ThinkingLevel | null,
        timeoutMs: number
      ) =>
        runWithServerKeyRotation(role, chatCategory, async (apiKey, slotId) => {
          const ai = createServerAiClient(apiKey);
          const executeCall = async (withSchema: boolean) => {
            const callPromise = ai.models.generateContent({
              model,
              contents: contentsPayload,
              config: {
                systemInstruction: PLAN_CHAT_SYSTEM_INSTRUCTION,
                responseMimeType: "application/json",
                ...(withSchema ? { responseSchema: planChatResponseSchema as Record<string, unknown> } : {}),
                ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              },
            });
            const timeoutPromise = new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("DEADLINE_EXCEEDED: Model request timed out")), timeoutMs)
            );
            return Promise.race([callPromise, timeoutPromise]);
          };

          let response;
          try {
            response = await executeCall(true);
          } catch (schemaErr) {
            const sm = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
            if (sm.includes("400") || sm.includes("INVALID_ARGUMENT")) {
              response = await executeCall(false);
            } else {
              throw schemaErr;
            }
          }
          const rawText = (response.text ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
          if (!rawText) throw new Error("EMPTY_MODEL_RESPONSE");
          const parsedObj = JSON.parse(rawText) as Record<string, unknown>;
          quotaTracker.recordSuccess({
            category: chatCategory,
            role,
            slotId,
            model,
            promptTokens: response.usageMetadata?.promptTokenCount,
            outputTokens: response.usageMetadata?.candidatesTokenCount,
            itemsGenerated: 1,
          });
          return parsedObj;
        });

      let parsed: Record<string, unknown>;
      try {
        parsed = await invokePlanChat("gemini-4-hydrogen", ThinkingLevel.MEDIUM, 30000);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const canFallback = isTransientErrorText(msg) || msg.includes("EMPTY_MODEL_RESPONSE");
        if (!canFallback) throw primaryErr;
        parsed = await invokePlanChat("gemini-3.1-flash-lite", null, 30000);
      }

      return res.json({
        reply: String(parsed.reply || "إليك مقترح الخطة بناءً على نقاشنا:"),
        proposedPlan: parsed.proposedPlan || null,
      });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message, ...(info.retryAfterSec ? { retryAfterSec: info.retryAfterSec } : {}) });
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

      if (!text || text.length > 1800) {
        return res.status(400).json({ error: "النص الصوتي مطلوب ويجب ألا يتجاوز 1800 حرف." });
      }

      if (getServerKeys("tts").length === 0) {
        return res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
        });
      }

      const chunks = splitTextForTtsChunks(text, 420);
      const pcmBuffers: Buffer[] = [];
      let sampleRate = 24000;
      let channels = 1;
      let bitsPerSample = 16;

      for (const chunkText of chunks) {
        const spokenChunk = normalizeNarrationForTts(chunkText) || chunkText;
        const response = await callWithRetry(
          () =>
            runWithServerKeyRotation("tts", "ttsAudio", async (apiKey, slotId) => {
              const ttsAi = createServerAiClient(apiKey, "v1beta");
              const ttsResp = await ttsAi.models.generateContent({
                model: "gemini-3.8-flash-lite-tts",
                contents: [
                  {
                    role: "user",
                    parts: [
                      {
                        text: spokenChunk,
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
              });
              const hasAudio = Boolean(ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data);
              if (hasAudio) {
                quotaTracker.recordSuccess({
                  category: "ttsAudio",
                  role: "tts",
                  slotId,
                  model: "gemini-3.8-flash-lite-tts",
                  promptTokens: ttsResp.usageMetadata?.promptTokenCount,
                  outputTokens: ttsResp.usageMetadata?.candidatesTokenCount,
                  itemsGenerated: 1,
                });
              }
              return ttsResp;
            }),
          2,
          650
        );

        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          return res.status(502).json({ error: "لم يتم استلام بيانات صوتية من نموذج التحويل الصوتي." });
        }
        if (chunks.length === 1) {
          return res.json({
            audioBase64: base64Audio,
            mimeType: "audio/wav",
          });
        }
        const rawBuf = Buffer.from(base64Audio, "base64");
        const extracted = extractWavPcmAndHeader(rawBuf);
        sampleRate = extracted.sampleRate;
        channels = extracted.channels;
        bitsPerSample = extracted.bitsPerSample;
        pcmBuffers.push(extracted.pcm);
      }

      const mergedWav = buildWavFromPcmBuffers(pcmBuffers, sampleRate, channels, bitsPerSample);
      return res.json({
        audioBase64: mergedWav.toString("base64"),
        mimeType: "audio/wav",
      });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message, ...(info.retryAfterSec ? { retryAfterSec: info.retryAfterSec } : {}) });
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
