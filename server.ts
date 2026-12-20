import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { getFcmServerStatus, sendFcmHttpV1 } from "./serverFcm.ts";
import { serverJobStore, verifyFirebaseBearerToken } from "./serverJobs.ts";
import type { JobType, NotificationChannelId } from "./src/engine/jobTypes.ts";
import {
  ALLOWED_VOICES,
  abHooksResponseSchema,
  ARCHITECT_AUDIT_SYSTEM_INSTRUCTION,
  architectAuditResponseSchema,
  batchSlidesSchema,
  buildAbHooksPrompt,
  buildArchitectAuditPrompt,
  buildBatchSlidesPrompt,
  buildCrossSlideFactCheckPrompt,
  buildFallbackAbHooks,
  buildFallbackViralIdeas,
  buildFallbackYoutubeGrowthPack,
  buildImproveSlidePrompt,
  buildLessonArchitectPrompt,
  buildLessonPrompt,
  buildPlanAuditPrompt,
  buildPlanChatPrompt,
  buildRepairSlidePrompt,
  buildViralIdeasPrompt,
  buildYoutubeGrowthPrompt,
  CROSS_SLIDE_FACT_CHECK_SYSTEM_INSTRUCTION,
  crossSlideFactCheckResponseSchema,
  type ImproveSlideLessonContext,
  isRotatableKeyErrorText,
  isTransientErrorText,
  LESSON_SYSTEM_INSTRUCTION,
  lessonArchitectSchema,
  lessonResponseSchema,
  normalizeCrossSlideFactCheck,
  normalizeNarrationForTts,
  normalizePlanAuditPayload,
  normalizeSlidePayload,
  normalizeViralIdeaCards,
  normalizeVisualDirection,
  normalizeYoutubeGrowthPack,
  parseApiKeyList,
  parseModelJsonObject,
  PLAN_AUDITOR_SYSTEM_INSTRUCTION,
  PLAN_CHAT_SYSTEM_INSTRUCTION,
  planAuditResponseSchema,
  planChatResponseSchema,
  type PlannedSlideOutline,
  repairSlideSchema,
  runDeterministicOutlineChecks,
  slideItemSchema,
  splitTextForTtsChunks,
  VIRAL_IDEAS_SYSTEM_INSTRUCTION,
  viralIdeasResponseSchema,
  YOUTUBE_GROWTH_SYSTEM_INSTRUCTION,
  youtubeGrowthResponseSchema,
} from "./src/engine/lessonSchema.ts";
import { autoFixAllSlides, autoFixSlide, getSlideErrorMessages } from "./src/engine/mathValidator.ts";
import { orchestrateGeneratedSlides } from "./src/engine/mathOrchestrator.ts";
import { lessonStageCache } from "./src/engine/productionTelemetry.ts";
import {
  diversifyConsecutiveLayouts,
  enforceLessonDomainGuardrails,
  inferMathDomainFromTopic,
  resolveMathDomain,
} from "./src/engine/mathDomains.ts";
import type {
  MathSlide,
  PlanChatStage,
  QuestionAnalysisSummary,
  QuotaCategoryId,
  QuotaRole,
  VideoPlanProposal,
  ViralIdeaArchetype,
} from "./src/types.ts";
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
    const streamProgress = Boolean(req.body?.streamProgress);
    const reqAbortController = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) {
        reqAbortController.abort();
      }
    });

    const emitStream = (payload: Record<string, unknown>) => {
      if (!streamProgress || res.writableEnded || reqAbortController.signal.aborted) return;
      try {
        res.write(`${JSON.stringify(payload)}\n`);
      } catch {
        // ignore write after close
      }
    };
    const emitProgress = (percent: number, stage: string) => {
      emitStream({ type: "progress", percent: Math.round(percent), stage });
    };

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
      const aspectRatio = ["9:16", "4:5", "16:9", "1:1"].includes(String(req.body?.aspectRatio))
        ? String(req.body.aspectRatio)
        : "9:16";
      const styleMode = typeof req.body?.styleMode === "string" ? req.body.styleMode : "alternating";
      const formatStyle = typeof req.body?.formatStyle === "string" ? req.body.formatStyle : "live_solve";
      const mathDomain = resolveMathDomain(typeof req.body?.mathDomain === "string" ? req.body.mathDomain : "auto");
      const effectiveDomain =
        mathDomain === "auto" && topic ? inferMathDomainFromTopic(topic) : mathDomain;
      const gradeLevel = typeof req.body?.gradeLevel === "string" ? req.body.gradeLevel : "general";
      const accuracyMode = req.body?.accuracyMode === "deep" ? "deep" : "standard";
      const includeVisualDiagrams = req.body?.includeVisualDiagrams !== false;
      const includeChallengeOutro = req.body?.includeChallengeOutro !== false;
      const startFromZero = req.body?.startFromZero !== false;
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

      if (streamProgress) {
        res.status(200);
        res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders?.();
      }

      const isComprehensiveTopic =
        /من\s*(?:ال)?تعريف|من\s*الصفر|كل\s*(?:ال)?دوال|جميع\s*(?:ال)?قواعد|شامل|متكامل|حتى\s*الاحتراف|للاحتراف/i.test(
          topic
        );
      const isDeep = accuracyMode === "deep";
      const useTwoStage =
        isAutoSlideCount ||
        slideCount >= 8 ||
        isDeep ||
        (isComprehensiveTopic && slideCount >= 6);

      const lessonCategory: QuotaCategoryId = hasImage ? "visionLesson" : "videoLesson";

      const runStructuredJsonCall = async (callParams: {
        promptText: string;
        schema: Record<string, unknown>;
        withImage: boolean;
        model: string;
        thinkingLevel: ThinkingLevel | null;
        timeoutMs: number;
        callRole: KeyRole;
        callCategory: QuotaCategoryId;
        itemCountHint?: number;
        systemInstruction?: string;
      }): Promise<Record<string, unknown>> =>
        runWithServerKeyRotation(callParams.callRole, callParams.callCategory, async (apiKey, slotId) => {
          if (reqAbortController.signal.aborted) {
            throw new Error("REQUEST_ABORTED");
          }
          const startedAt = Date.now();
          const ai = createServerAiClient(apiKey);
          const contentsPayload =
            callParams.withImage && hasImage
              ? {
                  parts: [
                    { inlineData: { mimeType: rawImageMime, data: rawImageBase64 } },
                    { text: callParams.promptText },
                  ],
                }
              : callParams.promptText;

          const executeCall = async (withSchema: boolean) => {
            const controller = new AbortController();
            const onOuterAbort = () => controller.abort();
            reqAbortController.signal.addEventListener("abort", onOuterAbort, { once: true });
            let timer: ReturnType<typeof setTimeout> | null = null;
            try {
              const callPromise = ai.models.generateContent({
                model: callParams.model,
                contents: contentsPayload,
                config: {
                  abortSignal: controller.signal,
                  systemInstruction: callParams.systemInstruction || LESSON_SYSTEM_INSTRUCTION,
                  responseMimeType: "application/json",
                  ...(withSchema ? { responseSchema: callParams.schema } : {}),
                  ...(callParams.thinkingLevel ? { thinkingConfig: { thinkingLevel: callParams.thinkingLevel } } : {}),
                },
              });
              const timeoutPromise = new Promise<never>((_, reject) => {
                timer = setTimeout(() => {
                  controller.abort();
                  reject(new Error("DEADLINE_EXCEEDED: Model request timed out"));
                }, callParams.timeoutMs);
              });
              return await Promise.race([callPromise, timeoutPromise]);
            } catch (err) {
              if (reqAbortController.signal.aborted) {
                throw new Error("REQUEST_ABORTED");
              }
              if (controller.signal.aborted) {
                throw new Error("DEADLINE_EXCEEDED: Model request timed out");
              }
              throw err;
            } finally {
              if (timer) clearTimeout(timer);
              reqAbortController.signal.removeEventListener("abort", onOuterAbort);
            }
          };

          try {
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
            const rawText = response.text ?? "";
            const parsed = parseModelJsonObject(rawText);
            quotaTracker.recordSuccess({
              category: callParams.callCategory,
              role: callParams.callRole,
              slotId,
              model: callParams.model,
              promptTokens: response.usageMetadata?.promptTokenCount,
              outputTokens: response.usageMetadata?.candidatesTokenCount,
              itemsGenerated: callParams.itemCountHint ?? 1,
            });
            console.log(`[generate-lesson] ${callParams.model} succeeded in ${Date.now() - startedAt}ms`);
            return parsed;
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            console.warn(`[generate-lesson] ${callParams.model} attempt ended in ${Date.now() - startedAt}ms:`, errMsg);
            throw err;
          }
        });

      const runWithModelLadder = async (callParams: {
        promptText: string;
        schema: Record<string, unknown>;
        withImage: boolean;
        primaryTimeoutMs: number;
        callRole?: KeyRole;
        callCategory?: QuotaCategoryId;
        itemCountHint?: number;
        preferMedium?: boolean;
        systemInstruction?: string;
      }): Promise<Record<string, unknown>> => {
        const callRole = callParams.callRole ?? role;
        const callCategory = callParams.callCategory ?? lessonCategory;
        const useMedForSmallCall = isDeep && (callParams.itemCountHint ?? 1) <= 5;
        const firstThinking =
          callParams.preferMedium || useMedForSmallCall ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW;
        try {
          return await runStructuredJsonCall({
            ...callParams,
            callRole,
            callCategory,
            model: "gemini-4-hydrogen",
            thinkingLevel: firstThinking,
            timeoutMs: callParams.primaryTimeoutMs,
          });
        } catch (err1) {
          const msg1 = err1 instanceof Error ? err1.message : String(err1);
          if (reqAbortController.signal.aborted || msg1.includes("REQUEST_ABORTED")) throw err1;
          const isQuotaErr1 =
            err1 instanceof QuotaExhaustedError ||
            msg1.includes("429") ||
            msg1.includes("RESOURCE_EXHAUSTED");
          const shouldRetryLow =
            !isQuotaErr1 && (isTransientErrorText(msg1) || msg1.includes("EMPTY_MODEL_RESPONSE"));
          if (!isQuotaErr1 && !shouldRetryLow) throw err1;

          // Step 2: retry flagship at LOW thinking only for transient/timeout/empty (never re-hit same bucket on 429)
          if (!isQuotaErr1 && firstThinking === ThinkingLevel.MEDIUM) {
            try {
              return await runStructuredJsonCall({
                ...callParams,
                callRole,
                callCategory,
                model: "gemini-4-hydrogen",
                thinkingLevel: ThinkingLevel.LOW,
                timeoutMs: Math.min(callParams.primaryTimeoutMs, 42000),
              });
            } catch (err2) {
              const msg2 = err2 instanceof Error ? err2.message : String(err2);
              if (reqAbortController.signal.aborted || msg2.includes("REQUEST_ABORTED")) throw err2;
              if (
                !isTransientErrorText(msg2) &&
                !msg2.includes("EMPTY_MODEL_RESPONSE") &&
                !msg2.includes("429")
              ) {
                throw err2;
              }
            }
          }

          return await runStructuredJsonCall({
            ...callParams,
            callRole,
            callCategory,
            model: "gemini-3.5-flash-lite",
            thinkingLevel: null,
            timeoutMs: Math.min(55000, callParams.primaryTimeoutMs),
          });
        }
      };

      const sanitizeQuestionAnalysis = (raw: unknown): QuestionAnalysisSummary | undefined => {
        if (!raw || typeof raw !== "object") return undefined;
        const r = raw as Record<string, unknown>;
        const coreQuestion = String(r.coreQuestion || "").trim();
        const exactFinalAnswer = String(r.exactFinalAnswer || "").trim();
        if (!coreQuestion && !exactFinalAnswer) return undefined;
        const workedExamples = Array.isArray(r.workedExamples)
          ? r.workedExamples.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8)
          : undefined;
        const verificationBadges =
          r.verificationBadges && typeof r.verificationBadges === "object"
            ? (r.verificationBadges as QuestionAnalysisSummary["verificationBadges"])
            : undefined;
        const verificationNotes = Array.isArray(r.verificationNotes)
          ? r.verificationNotes.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8)
          : undefined;
        return {
          coreQuestion,
          mathDomain: String(r.mathDomain || "").trim(),
          ...(typeof r.foundationalRule === "string" && r.foundationalRule.trim()
            ? { foundationalRule: r.foundationalRule.trim() }
            : {}),
          solvedStepsCheck: String(r.solvedStepsCheck || "").trim(),
          exactFinalAnswer,
          ...(typeof r.strictScopeRule === "string" && r.strictScopeRule.trim()
            ? { strictScopeRule: r.strictScopeRule.trim() }
            : {}),
          ...(workedExamples && workedExamples.length > 0 ? { workedExamples } : {}),
          ...(verificationBadges ? { verificationBadges } : {}),
          ...(verificationNotes && verificationNotes.length > 0 ? { verificationNotes } : {}),
          ...(typeof r.verifiedAt === "string" && r.verifiedAt ? { verifiedAt: r.verifiedAt } : {}),
        };
      };

      const lessonCacheKey = !hasImage
        ? lessonStageCache.makeKey("generate_lesson", {
            topic,
            slideCount,
            isAutoSlideCount,
            aspectRatio,
            styleMode,
            formatStyle,
            mathDomain: effectiveDomain,
            gradeLevel,
            accuracyMode,
            includeVisualDiagrams,
            includeChallengeOutro,
            startFromZero,
            approvedPlan,
          })
        : null;
      if (lessonCacheKey) {
        const cachedPayload = lessonStageCache.get(lessonCacheKey) as Record<string, unknown> | undefined;
        if (cachedPayload) {
          emitProgress(100, "تم استرجاع الدرس الموثّق من الذاكرة المؤقتة.");
          console.info("[telemetry] generate-lesson cache HIT", { topic: topic.slice(0, 80) });
          if (streamProgress) {
            emitStream({ type: "result", data: cachedPayload });
            return res.end();
          }
          return res.json(cachedPayload);
        }
      }

      let parsedMeta: Record<string, unknown> = {};
      let rawSlides: Record<string, unknown>[] = [];
      let rawQuestionAnalysis: Record<string, unknown> | undefined;

      if (useTwoStage) {
        emitProgress(10, "تحليل المسألة وتخطيط المنهج البيداغوجي...");
        try {
          const architectPrompt = buildLessonArchitectPrompt({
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
            mathDomain: effectiveDomain,
            startFromZero,
          });
          const arch = await runWithModelLadder({
            promptText: architectPrompt,
            schema: lessonArchitectSchema as Record<string, unknown>,
            withImage: hasImage,
            primaryTimeoutMs: hasImage ? 62000 : 55000,
            itemCountHint: 1,
            preferMedium: true,
          });

          let planned = Array.isArray(arch.plannedSlides)
            ? (arch.plannedSlides as PlannedSlideOutline[]).filter(
                (p) => Boolean(p && typeof p === "object" && (p.title || p.mathTarget))
              )
            : [];

          if (planned.length >= 3) {
            parsedMeta = arch;
            rawQuestionAnalysis =
              arch.questionAnalysis && typeof arch.questionAnalysis === "object"
                ? (arch.questionAnalysis as Record<string, unknown>)
                : { coreQuestion: topic };

            // Stage 1.5: Audit the architect outline (deep mode or deterministic flags)
            const deterministicFlags = runDeterministicOutlineChecks(
              planned,
              startFromZero,
              topic || String(rawQuestionAnalysis.coreQuestion || "")
            );
            if ((isDeep || deterministicFlags.length > 0) && !reqAbortController.signal.aborted) {
              emitProgress(20, "تدقيق الخطة الرياضية والتأكد من البدء من الصفر والأمثلة...");
              try {
                const outlineAuditPrompt = buildArchitectAuditPrompt({
                  topic: topic || String(rawQuestionAnalysis.coreQuestion || "حل المسألة"),
                  questionAnalysis: rawQuestionAnalysis,
                  plannedSlides: planned,
                  deterministicFlags,
                  startFromZero,
                  mathDomain: effectiveDomain,
                });
                const auditedArch = await runWithModelLadder({
                  promptText: outlineAuditPrompt,
                  schema: architectAuditResponseSchema as Record<string, unknown>,
                  withImage: false,
                  primaryTimeoutMs: 26000,
                  callRole: "ai",
                  callCategory: "videoLesson",
                  itemCountHint: 1,
                  preferMedium: true,
                  systemInstruction: ARCHITECT_AUDIT_SYSTEM_INSTRUCTION,
                });
                const auditedSlides = Array.isArray(auditedArch.plannedSlides)
                  ? (auditedArch.plannedSlides as PlannedSlideOutline[]).filter(
                      (p) => Boolean(p && typeof p === "object" && (p.title || p.mathTarget))
                    )
                  : [];
                if (auditedSlides.length >= 3) {
                  planned = auditedSlides;
                }
                if (auditedArch.questionAnalysis && typeof auditedArch.questionAnalysis === "object") {
                  rawQuestionAnalysis = auditedArch.questionAnalysis as Record<string, unknown>;
                }
              } catch (auditErr) {
                console.warn("[generate-lesson] stage 1.5 outline audit skipped:", auditErr);
              }
            }

            const batchSize = isDeep ? 4 : 5;
            const totalBatches = Math.ceil(planned.length / batchSize);
            const previousSummary: string[] = [];

            for (let bIdx = 0; bIdx < totalBatches; bIdx++) {
              const startIdx = bIdx * batchSize;
              const endIdx = Math.min(planned.length - 1, startIdx + batchSize - 1);
              const pct = 28 + ((bIdx + 0.5) / totalBatches) * 48;
              emitProgress(pct, `توليد المشاهد ${startIdx + 1} إلى ${endIdx + 1} من ${planned.length}...`);

              const batchPrompt = buildBatchSlidesPrompt({
                topic: topic || String(rawQuestionAnalysis.coreQuestion || "حل المسألة"),
                questionAnalysis: rawQuestionAnalysis,
                plannedSlides: planned,
                batchStartIndex: startIdx,
                batchEndIndex: endIdx,
                previousSlidesSummary: previousSummary.slice(-3),
                aspectRatio,
                styleMode,
                formatStyle,
                gradeLevel,
                accuracyMode,
                mathDomain: effectiveDomain,
                startFromZero,
              });

              const batchRes = await runWithModelLadder({
                promptText: batchPrompt,
                schema: batchSlidesSchema as Record<string, unknown>,
                withImage: hasImage && bIdx === 0,
                primaryTimeoutMs: 70000,
                callRole: bIdx === 0 ? role : "ai",
                callCategory: bIdx === 0 ? lessonCategory : "videoLesson",
                itemCountHint: endIdx - startIdx + 1,
              });

              const batchArr = Array.isArray(batchRes.slides)
                ? (batchRes.slides as Record<string, unknown>[])
                : [];
              rawSlides.push(...batchArr);

              for (const bs of batchArr) {
                const line = `[${String(bs.layout || "step_equation")}] ${String(bs.title || "")} (${String(bs.mainExpression || "")})`;
                previousSummary.push(line);
              }
            }
          }
        } catch (twoStageErr) {
          const msg = twoStageErr instanceof Error ? twoStageErr.message : String(twoStageErr);
          if (reqAbortController.signal.aborted || msg.includes("REQUEST_ABORTED")) {
            throw twoStageErr;
          }
          console.warn("[generate-lesson] Two-stage batching fell back to single-shot:", msg);
          rawSlides = [];
        }
      }

      // Single-shot path (used for concise 3..7 lessons or as safe fallback if 2-stage returned 0 slides)
      if (rawSlides.length === 0) {
        emitProgress(26, "توليد مشاهد الدرس وحل المسألة بدقة...");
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
          mathDomain: effectiveDomain,
          startFromZero,
        });
        const isLargeLesson = isAutoSlideCount || slideCount > 12;
        const primaryTimeoutMs = isLargeLesson ? 105000 : isDeep ? 95000 : hasImage ? 75000 : 70000;
        const single = await runWithModelLadder({
          promptText: prompt,
          schema: lessonResponseSchema as Record<string, unknown>,
          withImage: hasImage,
          primaryTimeoutMs,
          itemCountHint: slideCount || 10,
        });
        parsedMeta = single;
        rawQuestionAnalysis =
          single.questionAnalysis && typeof single.questionAnalysis === "object"
            ? (single.questionAnalysis as Record<string, unknown>)
            : undefined;
        rawSlides = Array.isArray(single.slides)
          ? (single.slides as Record<string, unknown>[])
          : [];
      }

      if (rawSlides.length === 0) {
        if (streamProgress) {
          emitStream({ type: "error", error: "لم يُرجع النموذج أي مشاهد صالحة. يرجى المحاولة مجدداً." });
          return res.end();
        }
        return res.status(502).json({ error: "لم يُرجع النموذج أي مشاهد صالحة. يرجى المحاولة مجدداً." });
      }

      emitProgress(82, "توحيد المحركات ومعايرة الرسوم والتحقق الرياضي...");
      const orchestrated = orchestrateGeneratedSlides({
        rawSlides,
        topic: topic || String(parsedMeta.title || "درس رياضيات"),
        mathDomain,
      });
      let slides = orchestrated.slides;

      // Stage 3.5: Cross-slide AI Fact-Checker + JS structural validation + targeted repair
      const aiIssuesBySlide = new Map<number, string[]>();
      if (isDeep && !reqAbortController.signal.aborted) {
        emitProgress(86, "تدقيق المعلومات والأمثلة ومطابقة الصوت مع الشاشة...");
        try {
          const fcPrompt = buildCrossSlideFactCheckPrompt({
            topic: topic || String(parsedMeta.title || "درس رياضيات"),
            questionAnalysis: rawQuestionAnalysis,
            slides,
            startFromZero,
          });
          const fcRaw = await runWithModelLadder({
            promptText: fcPrompt,
            schema: crossSlideFactCheckResponseSchema as Record<string, unknown>,
            withImage: false,
            primaryTimeoutMs: 28000,
            callRole: "ai",
            callCategory: "videoLesson",
            itemCountHint: 1,
            preferMedium: true,
            systemInstruction: CROSS_SLIDE_FACT_CHECK_SYSTEM_INSTRUCTION,
          });
          const fc = normalizeCrossSlideFactCheck(fcRaw, slides.length);
          for (const f of fc.findings) {
            if (f.severity === "error" || !fc.mathVerified) {
              const cur = aiIssuesBySlide.get(f.slideIndex) || [];
              cur.push(f.fixInstruction ? `${f.issue} — التصحيح المطلوب: ${f.fixInstruction}` : f.issue);
              aiIssuesBySlide.set(f.slideIndex, cur);
            }
          }
          const baseQa: Record<string, unknown> = rawQuestionAnalysis
            ? { ...rawQuestionAnalysis }
            : {
                coreQuestion: topic || String(parsedMeta.title || "حل المسألة"),
                mathDomain: String(effectiveDomain),
                solvedStepsCheck: fc.verifiedSummary,
                exactFinalAnswer: "",
              };
          if (fc.workedExamples.length > 0 && !Array.isArray(baseQa.workedExamples)) {
            baseQa.workedExamples = fc.workedExamples;
          }
          baseQa.verificationBadges = {
            mathVerified: fc.mathVerified && aiIssuesBySlide.size === 0,
            fromZeroVerified: fc.fromZeroVerified,
            examplesVerified: fc.examplesVerified,
          };
          baseQa.verificationNotes = [
            fc.verifiedSummary,
            ...fc.verificationNotes,
          ].filter(Boolean).slice(0, 6);
          baseQa.verifiedAt = new Date().toISOString();
          rawQuestionAnalysis = baseQa;
        } catch (fcErr) {
          console.warn("[generate-lesson] cross-slide fact-check skipped:", fcErr);
        }
      }

      const flaggedIndicesSet = new Set<number>();
      slides.forEach((sl, idx) => {
        if (getSlideErrorMessages(sl).length > 0) {
          flaggedIndicesSet.add(idx);
        }
      });
      for (const idx of aiIssuesBySlide.keys()) {
        flaggedIndicesSet.add(idx);
      }
      const flaggedIndices = Array.from(flaggedIndicesSet);

      if (flaggedIndices.length > 0 && !reqAbortController.signal.aborted) {
        const repairTargets = flaggedIndices.slice(0, 4);
        emitProgress(91, `إصلاح وتدقيق ${repairTargets.length} مشهد لضمان الدقة الرياضية 100%...`);
        for (const rIdx of repairTargets) {
          if (reqAbortController.signal.aborted) break;
          const targetSlide = slides[rIdx];
          const errMsgs = [
            ...getSlideErrorMessages(targetSlide),
            ...(aiIssuesBySlide.get(rIdx) || []),
          ];
          if (errMsgs.length === 0) continue;
          try {
            const repairPrompt = buildRepairSlidePrompt({
              topic: topic || String(parsedMeta.title || "حل المسألة"),
              questionAnalysis: rawQuestionAnalysis,
              slide: targetSlide as unknown as Record<string, unknown>,
              issues: errMsgs,
            });
            const repairedWrap = await runWithModelLadder({
              promptText: repairPrompt,
              schema: repairSlideSchema as Record<string, unknown>,
              withImage: false,
              primaryTimeoutMs: 28000,
              callRole: "ai",
              callCategory: "videoLesson",
              itemCountHint: 1,
            });
            const repairedObj =
              repairedWrap.slide && typeof repairedWrap.slide === "object"
                ? (repairedWrap.slide as Record<string, unknown>)
                : repairedWrap;
            const normRepaired = normalizeSlidePayload(repairedObj, rIdx, targetSlide.id);
            const autoRepaired = autoFixSlide(normRepaired as unknown as MathSlide);
            const checked = enforceLessonDomainGuardrails([autoRepaired], mathDomain)[0];
            if (checked && getSlideErrorMessages(checked).length <= getSlideErrorMessages(targetSlide).length) {
              slides[rIdx] = checked;
            }
          } catch (repairErr) {
            console.warn(`[generate-lesson] auto-repair skipped slide ${rIdx}:`, repairErr);
          }
        }
        if (rawQuestionAnalysis && aiIssuesBySlide.size > 0 && rawQuestionAnalysis.verificationBadges) {
          const vb = rawQuestionAnalysis.verificationBadges as Record<string, boolean>;
          vb.mathVerified = slides.every((sl) => getSlideErrorMessages(sl).length === 0);
        }
      }

      emitProgress(98, "اللمسات النهائية للدرس...");
      const finalPayload = {
        title: String(parsedMeta.title || topic || "حل المسألة"),
        hashtags: String(parsedMeta.hashtags || "#رياضيات #تعليم #maths #shorts"),
        description: String(parsedMeta.description || ""),
        slides,
        visualDirection: normalizeVisualDirection(parsedMeta.visualDirection),
        questionAnalysis: sanitizeQuestionAnalysis(rawQuestionAnalysis),
      };

      if (lessonCacheKey && orchestrated.errorCount === 0 && slides.length > 0) {
        lessonStageCache.set(lessonCacheKey, finalPayload);
      }
      if (orchestrated.telemetry) {
        console.info("[telemetry] generate-lesson", {
          topic: topic.slice(0, 60),
          slides: slides.length,
          errorCount: orchestrated.errorCount,
          needsAiImageGeneration: orchestrated.strategy.needsAiImageGeneration,
          orchestratorMs: orchestrated.telemetry.totalDurationMs,
        });
      }

      if (streamProgress) {
        emitStream({ type: "result", data: finalPayload });
        return res.end();
      }
      return res.json(finalPayload);
    } catch (err) {
      if (reqAbortController.signal.aborted) {
        if (streamProgress && !res.writableEnded) {
          emitStream({ type: "error", error: "تم إلغاء التوليد." });
          return res.end();
        }
        return res.status(499).json({ error: "تم إلغاء التوليد." });
      }
      const info = getErrorInfo(err);
      if (streamProgress && res.headersSent) {
        emitStream({
          type: "error",
          error: info.message,
          ...(info.retryAfterSec ? { retryAfterSec: info.retryAfterSec } : {}),
        });
        return res.end();
      }
      return res
        .status(info.status)
        .json({ error: info.message, ...(info.retryAfterSec ? { retryAfterSec: info.retryAfterSec } : {}) });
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
            const controller = new AbortController();
            let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
            try {
              const callPromise = ai.models.generateContent({
                model,
                contents: prompt,
                config: {
                  abortSignal: controller.signal,
                  systemInstruction: `${LESSON_SYSTEM_INSTRUCTION}\nأعد كائن JSON لشريحة واحدة فقط (slide object) وليس مصفوفة.`,
                  responseMimeType: "application/json",
                  ...(withSchema ? { responseSchema: slideItemSchema as Record<string, unknown> } : {}),
                  ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
                },
              });
              const timeoutPromise = new Promise<never>((_, reject) => {
                timeoutTimer = setTimeout(() => {
                  controller.abort();
                  reject(new Error("DEADLINE_EXCEEDED: Model request timed out"));
                }, timeoutMs);
              });
              return await Promise.race([callPromise, timeoutPromise]);
            } finally {
              if (timeoutTimer) clearTimeout(timeoutTimer);
            }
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
        improvedRaw = await invokeImprove("gemini-4-hydrogen", ThinkingLevel.LOW, 20000);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const canFallback = isTransientErrorText(msg) || msg.includes("EMPTY_MODEL_RESPONSE");
        if (!canFallback) throw primaryErr;
        improvedRaw = await callWithRetry(
          () => invokeImprove("gemini-3.5-flash-lite", null, 22000),
          2,
          750
        );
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
      const hasActivePlan = Boolean(req.body?.hasActivePlan);
      const activePlanTitle =
        typeof req.body?.activePlanTitle === "string" ? req.body.activePlanTitle.trim() : "";
      const forceBuildPlan = Boolean(req.body?.forceBuildPlan);
      const startFromZero = req.body?.startFromZero !== false;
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
        hasActivePlan,
        activePlanTitle,
        forceBuildPlan,
        startFromZero,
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
            const controller = new AbortController();
            let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
            try {
              const callPromise = ai.models.generateContent({
                model,
                contents: contentsPayload,
                config: {
                  abortSignal: controller.signal,
                  systemInstruction: PLAN_CHAT_SYSTEM_INSTRUCTION,
                  responseMimeType: "application/json",
                  ...(withSchema ? { responseSchema: planChatResponseSchema as Record<string, unknown> } : {}),
                  ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
                },
              });
              const timeoutPromise = new Promise<never>((_, reject) => {
                timeoutTimer = setTimeout(() => {
                  controller.abort();
                  reject(new Error("DEADLINE_EXCEEDED: Model request timed out"));
                }, timeoutMs);
              });
              return await Promise.race([callPromise, timeoutPromise]);
            } finally {
              if (timeoutTimer) clearTimeout(timeoutTimer);
            }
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
          const parsedObj = parseModelJsonObject(response.text ?? "");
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
        parsed = await invokePlanChat("gemini-4-hydrogen", ThinkingLevel.MEDIUM, 22000);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const canFallback =
          isTransientErrorText(msg) ||
          msg.includes("EMPTY_MODEL_RESPONSE") ||
          msg.includes("INVALID_MODEL_JSON");
        if (!canFallback) throw primaryErr;
        parsed = await callWithRetry(
          () => invokePlanChat("gemini-3.5-flash-lite", null, 20000),
          2,
          750
        );
      }

      const rawStage = String(parsed.chatStage || "").trim();
      let chatStage: PlanChatStage =
        rawStage === "execute_now"
          ? "execute_now"
          : rawStage === "plan_ready" || parsed.proposedPlan
            ? "plan_ready"
            : "discussing";

      let finalProposedPlan =
        parsed.proposedPlan && typeof parsed.proposedPlan === "object"
          ? (parsed.proposedPlan as VideoPlanProposal)
          : null;

      // Mandatory AI Critic / Auditor pass whenever the model produces a plan
      if (finalProposedPlan && (chatStage === "plan_ready" || chatStage === "execute_now")) {
        try {
          const conversationSummary = cleanMessages
            .slice(-6)
            .map((m: { role: "user" | "assistant"; text: string }) => `${m.role === "user" ? "المستخدم" : "الذكاء"}: ${m.text}`)
            .join("\n");
          const auditPrompt = buildPlanAuditPrompt({
            plan: finalProposedPlan,
            conversationSummary,
            gradeLevel,
            mathDomain,
            startFromZero,
          });
          const invokeAudit = async (model: string, thinkingLevel: ThinkingLevel | null, timeoutMs: number) =>
            runWithServerKeyRotation("ai", "planChat", async (apiKey, slotId) => {
              const ai = createServerAiClient(apiKey);
              const exec = async (withSchema: boolean) => {
                const controller = new AbortController();
                let t: ReturnType<typeof setTimeout> | null = null;
                try {
                  const p = ai.models.generateContent({
                    model,
                    contents: auditPrompt,
                    config: {
                      abortSignal: controller.signal,
                      systemInstruction: PLAN_AUDITOR_SYSTEM_INSTRUCTION,
                      responseMimeType: "application/json",
                      ...(withSchema ? { responseSchema: planAuditResponseSchema as Record<string, unknown> } : {}),
                      ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
                    },
                  });
                  const tp = new Promise<never>((_, rej) => {
                    t = setTimeout(() => {
                      controller.abort();
                      rej(new Error("DEADLINE_EXCEEDED"));
                    }, timeoutMs);
                  });
                  return await Promise.race([p, tp]);
                } finally {
                  if (t) clearTimeout(t);
                }
              };
              let resp;
              try {
                resp = await exec(true);
              } catch (schemaErr) {
                const sm = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
                if (sm.includes("400") || sm.includes("INVALID_ARGUMENT")) {
                  resp = await exec(false);
                } else {
                  throw schemaErr;
                }
              }
              const obj = parseModelJsonObject(resp.text ?? "");
              quotaTracker.recordSuccess({
                category: "planChat",
                role: "ai",
                slotId,
                model,
                promptTokens: resp.usageMetadata?.promptTokenCount,
                outputTokens: resp.usageMetadata?.candidatesTokenCount,
                itemsGenerated: 1,
              });
              return obj;
            });

          let auditRaw: Record<string, unknown>;
          try {
            auditRaw = await invokeAudit("gemini-4-hydrogen", ThinkingLevel.MEDIUM, 24000);
          } catch {
            auditRaw = await invokeAudit("gemini-3.5-flash-lite", null, 20000);
          }
          finalProposedPlan = normalizePlanAuditPayload(auditRaw, finalProposedPlan);
        } catch (auditErr) {
          console.warn("[plan-chat] automatic plan audit skipped:", auditErr);
        }
      }

      if (chatStage === "discussing" && !forceBuildPlan) {
        finalProposedPlan = null;
      }

      return res.json({
        chatStage,
        reply: String(parsed.reply || "أهلاً بك! لنناقش فكرة الفيديو والقاعدة الأساسية أولاً:"),
        proposedPlan: finalProposedPlan,
      });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message, ...(info.retryAfterSec ? { retryAfterSec: info.retryAfterSec } : {}) });
    }
  });

  app.post("/api/audit-plan", async (req, res) => {
    try {
      const rawPlan = req.body?.plan && typeof req.body.plan === "object"
        ? (req.body.plan as VideoPlanProposal)
        : null;
      if (!rawPlan || !Array.isArray(rawPlan.slides)) {
        return res.status(400).json({ error: "بيانات الخطة مطلوبة للتدقيق." });
      }
      if (getServerKeys("ai").length === 0) {
        return res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
        });
      }
      const gradeLevel = typeof req.body?.gradeLevel === "string" ? req.body.gradeLevel : "general";
      const mathDomain = resolveMathDomain(typeof req.body?.mathDomain === "string" ? req.body.mathDomain : "auto");
      const startFromZero = req.body?.startFromZero !== false;
      const conversationSummary =
        typeof req.body?.conversationSummary === "string" ? req.body.conversationSummary.slice(0, 1200) : "";

      const auditPrompt = buildPlanAuditPrompt({
        plan: rawPlan,
        conversationSummary,
        gradeLevel,
        mathDomain,
        startFromZero,
      });

      const invokeAudit = async (model: string, thinkingLevel: ThinkingLevel | null, timeoutMs: number) =>
        runWithServerKeyRotation("ai", "planChat", async (apiKey, slotId) => {
          const ai = createServerAiClient(apiKey);
          const exec = async (withSchema: boolean) => {
            const controller = new AbortController();
            let t: ReturnType<typeof setTimeout> | null = null;
            try {
              const p = ai.models.generateContent({
                model,
                contents: auditPrompt,
                config: {
                  abortSignal: controller.signal,
                  systemInstruction: PLAN_AUDITOR_SYSTEM_INSTRUCTION,
                  responseMimeType: "application/json",
                  ...(withSchema ? { responseSchema: planAuditResponseSchema as Record<string, unknown> } : {}),
                  ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
                },
              });
              const tp = new Promise<never>((_, rej) => {
                t = setTimeout(() => {
                  controller.abort();
                  rej(new Error("DEADLINE_EXCEEDED"));
                }, timeoutMs);
              });
              return await Promise.race([p, tp]);
            } finally {
              if (t) clearTimeout(t);
            }
          };
          let resp;
          try {
            resp = await exec(true);
          } catch (schemaErr) {
            const sm = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
            if (sm.includes("400") || sm.includes("INVALID_ARGUMENT")) {
              resp = await exec(false);
            } else {
              throw schemaErr;
            }
          }
          const obj = parseModelJsonObject(resp.text ?? "");
          quotaTracker.recordSuccess({
            category: "planChat",
            role: "ai",
            slotId,
            model,
            promptTokens: resp.usageMetadata?.promptTokenCount,
            outputTokens: resp.usageMetadata?.candidatesTokenCount,
            itemsGenerated: 1,
          });
          return obj;
        });

      let auditRaw: Record<string, unknown>;
      try {
        auditRaw = await invokeAudit("gemini-4-hydrogen", ThinkingLevel.MEDIUM, 26000);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (!isTransientErrorText(msg) && !msg.includes("429") && !msg.includes("RESOURCE_EXHAUSTED")) {
          throw primaryErr;
        }
        auditRaw = await invokeAudit("gemini-3.5-flash-lite", null, 22000);
      }
      const improvedPlan = normalizePlanAuditPayload(auditRaw, rawPlan);
      return res.json({ plan: improvedPlan });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message, ...(info.retryAfterSec ? { retryAfterSec: info.retryAfterSec } : {}) });
    }
  });

  app.post("/api/verify-lesson", async (req, res) => {
    try {
      const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 240) : "درس رياضيات";
      const rawSlides = Array.isArray(req.body?.slides) ? (req.body.slides as MathSlide[]) : [];
      if (rawSlides.length === 0) {
        return res.status(400).json({ error: "لا توجد شرائح للتحقق منها." });
      }
      if (getServerKeys("ai").length === 0) {
        return res.status(500).json({
          error: "مفتاح GEMINI_API_KEY غير متوفر على الخادم. يرجى ضبطه في Settings > Secrets.",
        });
      }
      const mathDomain = resolveMathDomain(typeof req.body?.mathDomain === "string" ? req.body.mathDomain : "auto");
      const startFromZero = req.body?.startFromZero !== false;
      const qaInput =
        req.body?.questionAnalysis && typeof req.body.questionAnalysis === "object"
          ? (req.body.questionAnalysis as Record<string, unknown>)
          : undefined;

      let workingSlides = autoFixAllSlides(rawSlides);
      const fcPrompt = buildCrossSlideFactCheckPrompt({
        topic: title,
        questionAnalysis: qaInput,
        slides: workingSlides,
        startFromZero,
      });

      const runJsonCall = async (
        model: string,
        thinkingLevel: ThinkingLevel | null,
        systemInstruction: string,
        contents: string,
        schema: Record<string, unknown>,
        timeoutMs: number
      ) =>
        runWithServerKeyRotation("ai", "slideImprove", async (apiKey, slotId) => {
          const ai = createServerAiClient(apiKey);
          const exec = async (withSchema: boolean) => {
            const controller = new AbortController();
            let t: ReturnType<typeof setTimeout> | null = null;
            try {
              const p = ai.models.generateContent({
                model,
                contents,
                config: {
                  abortSignal: controller.signal,
                  systemInstruction,
                  responseMimeType: "application/json",
                  ...(withSchema ? { responseSchema: schema } : {}),
                  ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
                },
              });
              const tp = new Promise<never>((_, rej) => {
                t = setTimeout(() => {
                  controller.abort();
                  rej(new Error("DEADLINE_EXCEEDED"));
                }, timeoutMs);
              });
              return await Promise.race([p, tp]);
            } finally {
              if (t) clearTimeout(t);
            }
          };
          let resp;
          try {
            resp = await exec(true);
          } catch (schemaErr) {
            const sm = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
            if (sm.includes("400") || sm.includes("INVALID_ARGUMENT")) {
              resp = await exec(false);
            } else {
              throw schemaErr;
            }
          }
          const obj = parseModelJsonObject(resp.text ?? "");
          quotaTracker.recordSuccess({
            category: "slideImprove",
            role: "ai",
            slotId,
            model,
            promptTokens: resp.usageMetadata?.promptTokenCount,
            outputTokens: resp.usageMetadata?.candidatesTokenCount,
            itemsGenerated: 1,
          });
          return obj;
        });

      let fcRaw: Record<string, unknown>;
      try {
        fcRaw = await runJsonCall(
          "gemini-4-hydrogen",
          ThinkingLevel.MEDIUM,
          CROSS_SLIDE_FACT_CHECK_SYSTEM_INSTRUCTION,
          fcPrompt,
          crossSlideFactCheckResponseSchema as Record<string, unknown>,
          28000
        );
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (!isTransientErrorText(msg) && !msg.includes("429") && !msg.includes("RESOURCE_EXHAUSTED")) {
          throw primaryErr;
        }
        fcRaw = await runJsonCall(
          "gemini-3.5-flash-lite",
          null,
          CROSS_SLIDE_FACT_CHECK_SYSTEM_INSTRUCTION,
          fcPrompt,
          crossSlideFactCheckResponseSchema as Record<string, unknown>,
          24000
        );
      }

      const fc = normalizeCrossSlideFactCheck(fcRaw, workingSlides.length);
      const issuesByIdx = new Map<number, string[]>();
      workingSlides.forEach((sl, idx) => {
        const jsErrs = getSlideErrorMessages(sl);
        if (jsErrs.length > 0) issuesByIdx.set(idx, jsErrs);
      });
      for (const f of fc.findings) {
        if (f.severity === "error" || !fc.mathVerified) {
          const cur = issuesByIdx.get(f.slideIndex) || [];
          cur.push(f.fixInstruction ? `${f.issue} — التصحيح المطلوب: ${f.fixInstruction}` : f.issue);
          issuesByIdx.set(f.slideIndex, cur);
        }
      }

      let repairedCount = 0;
      const targets = Array.from(issuesByIdx.keys()).slice(0, 4);
      for (const rIdx of targets) {
        const targetSlide = workingSlides[rIdx];
        const errMsgs = issuesByIdx.get(rIdx) || [];
        if (!targetSlide || errMsgs.length === 0) continue;
        try {
          const repairPrompt = buildRepairSlidePrompt({
            topic: title,
            questionAnalysis: qaInput,
            slide: targetSlide as unknown as Record<string, unknown>,
            issues: errMsgs,
          });
          const repairedWrap = await runJsonCall(
            "gemini-4-hydrogen",
            ThinkingLevel.LOW,
            LESSON_SYSTEM_INSTRUCTION,
            repairPrompt,
            repairSlideSchema as Record<string, unknown>,
            26000
          );
          const repairedObj =
            repairedWrap.slide && typeof repairedWrap.slide === "object"
              ? (repairedWrap.slide as Record<string, unknown>)
              : repairedWrap;
          const normRepaired = normalizeSlidePayload(repairedObj, rIdx, targetSlide.id);
          const autoRepaired = autoFixSlide(normRepaired as unknown as MathSlide);
          const checked = enforceLessonDomainGuardrails([autoRepaired], mathDomain)[0];
          if (checked) {
            workingSlides[rIdx] = {
              ...checked,
              id: targetSlide.id,
              audioBase64: undefined,
              audioDurationSec: undefined,
            };
            repairedCount++;
          }
        } catch (repErr) {
          console.warn(`[verify-lesson] repair skipped slide ${rIdx}:`, repErr);
        }
      }

      return res.json({
        slides: workingSlides,
        repairedCount,
        factCheck: fc,
      });
    } catch (err) {
      const info = getErrorInfo(err);
      return res.status(info.status).json({ error: info.message, ...(info.retryAfterSec ? { retryAfterSec: info.retryAfterSec } : {}) });
    }
  });

  app.post("/api/generate-hooks", async (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 200) : "";
    const topic = typeof req.body?.topic === "string" ? req.body.topic.trim().slice(0, 500) : "";
    const mainExpression = typeof req.body?.mainExpression === "string" ? req.body.mainExpression.trim().slice(0, 200) : "";
    const narration = typeof req.body?.narration === "string" ? req.body.narration.trim().slice(0, 400) : "";

    if (!title && !mainExpression) {
      return res.status(400).json({ error: "عنوان الدرس أو المعادلة مطلوب لتوليد الخطافات." });
    }

    if (getServerKeys("ai").length === 0) {
      return res.json({ hooks: buildFallbackAbHooks({ title, mainExpression }) });
    }

    const prompt = buildAbHooksPrompt({ title, topic, mainExpression, narration });
    const invokeHooks = async (model: string, thinkingLevel: ThinkingLevel | null, timeoutMs: number) =>
      runWithServerKeyRotation("ai", "slideImprove", async (apiKey, slotId) => {
        const ai = createServerAiClient(apiKey);
        const execute = async (withSchema: boolean) => {
          const controller = new AbortController();
          let timer: ReturnType<typeof setTimeout> | null = null;
          try {
            const p = ai.models.generateContent({
              model,
              contents: prompt,
              config: {
                abortSignal: controller.signal,
                systemInstruction: "أنت خبير تسويق فيديوهات تعليمية قصيرة. أعد JSON صالحاً فقط يحتوي 3 خطافات عربية قوية.",
                responseMimeType: "application/json",
                ...(withSchema ? { responseSchema: abHooksResponseSchema as Record<string, unknown> } : {}),
                ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              },
            });
            const tp = new Promise<never>((_, reject) => {
              timer = setTimeout(() => {
                controller.abort();
                reject(new Error("DEADLINE_EXCEEDED"));
              }, timeoutMs);
            });
            return await Promise.race([p, tp]);
          } finally {
            if (timer) clearTimeout(timer);
          }
        };

        let resp;
        try {
          resp = await execute(true);
        } catch (schemaErr) {
          const sm = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
          if (sm.includes("400") || sm.includes("INVALID_ARGUMENT")) {
            resp = await execute(false);
          } else {
            throw schemaErr;
          }
        }
        const parsed = parseModelJsonObject(resp.text ?? "");
        quotaTracker.recordSuccess({
          category: "slideImprove",
          role: "ai",
          slotId,
          model,
          promptTokens: resp.usageMetadata?.promptTokenCount,
          outputTokens: resp.usageMetadata?.candidatesTokenCount,
          itemsGenerated: 3,
        });
        return parsed;
      });

    try {
      let result: Record<string, unknown>;
      try {
        result = await invokeHooks("gemini-4-hydrogen", ThinkingLevel.LOW, 18000);
      } catch {
        result = await invokeHooks("gemini-3.5-flash-lite", null, 18000);
      }
      const rawHooks = Array.isArray(result.hooks) ? result.hooks : [];
      if (rawHooks.length >= 2) {
        return res.json({
          hooks: rawHooks.slice(0, 3).map((h: Record<string, unknown>, i: number) => ({
            id: String(h.id || `hook-${i + 1}`),
            styleLabel: String(h.styleLabel || `خطاف ${i + 1}`),
            title: String(h.title || title),
            kicker: String(h.kicker || "تحدي سريع"),
            mainExpression: String(h.mainExpression || mainExpression),
            badgeText: String(h.badgeText || ""),
            narration: normalizeNarrationForTts(String(h.narration || "")) ? String(h.narration || "") : String(h.title || ""),
          })),
        });
      }
      return res.json({ hooks: buildFallbackAbHooks({ title, mainExpression }) });
    } catch {
      return res.json({ hooks: buildFallbackAbHooks({ title, mainExpression }) });
    }
  });

  app.post("/api/youtube-growth", async (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 240) : "درس رياضيات";
    const description = typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 600) : "";
    const hashtags = typeof req.body?.hashtags === "string" ? req.body.hashtags.trim().slice(0, 300) : "";
    const rawSlides = Array.isArray(req.body?.slides) ? req.body.slides : [];
    const slides = rawSlides.slice(0, 24).map((s: Record<string, unknown>, i: number) => ({
      index: typeof s?.index === "number" ? s.index : i,
      title: String(s?.title || `مشهد ${i + 1}`).slice(0, 140),
      mainExpression: String(s?.mainExpression || "").slice(0, 140),
      narration: String(s?.narration || "").slice(0, 360),
    }));

    if (slides.length === 0) {
      return res.status(400).json({ error: "لا توجد مشاهد لتحليلها." });
    }

    if (getServerKeys("ai").length === 0) {
      return res.json({ pack: buildFallbackYoutubeGrowthPack({ title, slides }) });
    }

    const prompt = buildYoutubeGrowthPrompt({ title, description, hashtags, slides });
    const invokeGrowth = async (
      model: string,
      thinkingLevel: ThinkingLevel | null,
      timeoutMs: number
    ) =>
      runWithServerKeyRotation("ai", "slideImprove", async (apiKey, slotId) => {
        const ai = createServerAiClient(apiKey);
        const execute = async (withSchema: boolean) => {
          const controller = new AbortController();
          let timer: ReturnType<typeof setTimeout> | null = null;
          try {
            const p = ai.models.generateContent({
              model,
              contents: prompt,
              config: {
                abortSignal: controller.signal,
                systemInstruction: YOUTUBE_GROWTH_SYSTEM_INSTRUCTION,
                responseMimeType: "application/json",
                ...(withSchema
                  ? { responseSchema: youtubeGrowthResponseSchema as Record<string, unknown> }
                  : {}),
                ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              },
            });
            const tp = new Promise<never>((_, reject) => {
              timer = setTimeout(() => {
                controller.abort();
                reject(new Error("DEADLINE_EXCEEDED"));
              }, timeoutMs);
            });
            return await Promise.race([p, tp]);
          } finally {
            if (timer) clearTimeout(timer);
          }
        };

        let resp;
        try {
          resp = await execute(true);
        } catch (schemaErr) {
          const sm = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
          if (sm.includes("400") || sm.includes("INVALID_ARGUMENT")) {
            resp = await execute(false);
          } else {
            throw schemaErr;
          }
        }
        const parsed = parseModelJsonObject(resp.text ?? "");
        quotaTracker.recordSuccess({
          category: "slideImprove",
          role: "ai",
          slotId,
          model,
          promptTokens: resp.usageMetadata?.promptTokenCount,
          outputTokens: resp.usageMetadata?.candidatesTokenCount,
          itemsGenerated: 1,
        });
        return parsed;
      });

    try {
      let raw: Record<string, unknown>;
      try {
        raw = await invokeGrowth("gemini-4-hydrogen", ThinkingLevel.LOW, 24000);
      } catch {
        raw = await invokeGrowth("gemini-3.5-flash-lite", null, 22000);
      }
      return res.json({ pack: normalizeYoutubeGrowthPack(raw, { title, slides }) });
    } catch {
      return res.json({ pack: buildFallbackYoutubeGrowthPack({ title, slides }) });
    }
  });

  app.post("/api/generate-ideas", async (req, res) => {
    const archetype = (typeof req.body?.archetype === "string"
      ? req.body.archetype.trim()
      : "mix") as ViralIdeaArchetype;
    const mathDomain = resolveMathDomain(
      typeof req.body?.mathDomain === "string" ? req.body.mathDomain : "auto"
    );
    const gradeLevel =
      typeof req.body?.gradeLevel === "string" ? req.body.gradeLevel : "general";
    const aspectRatio =
      typeof req.body?.aspectRatio === "string" ? req.body.aspectRatio : "9:16";
    const seedTopic =
      typeof req.body?.seedTopic === "string" ? req.body.seedTopic.trim().slice(0, 260) : "";
    const avoidTitles = Array.isArray(req.body?.avoidTitles)
      ? req.body.avoidTitles.map((t: unknown) => String(t || "").trim()).filter(Boolean).slice(0, 12)
      : [];
    const startFromZero = req.body?.startFromZero !== false;

    if (getServerKeys("ai").length === 0) {
      return res.json({
        ideas: buildFallbackViralIdeas({ archetype, mathDomain, seedTopic }),
        source: "curated",
      });
    }

    const prompt = buildViralIdeasPrompt({
      archetype,
      mathDomain,
      gradeLevel,
      aspectRatio,
      seedTopic,
      avoidTitles,
      startFromZero,
    });

    const invokeIdeas = async (
      model: string,
      thinkingLevel: ThinkingLevel | null,
      timeoutMs: number
    ) =>
      runWithServerKeyRotation("ai", "planChat", async (apiKey, slotId) => {
        const ai = createServerAiClient(apiKey);
        const execute = async (withSchema: boolean) => {
          const controller = new AbortController();
          let timer: ReturnType<typeof setTimeout> | null = null;
          try {
            const p = ai.models.generateContent({
              model,
              contents: prompt,
              config: {
                abortSignal: controller.signal,
                systemInstruction: VIRAL_IDEAS_SYSTEM_INSTRUCTION,
                responseMimeType: "application/json",
                ...(withSchema
                  ? { responseSchema: viralIdeasResponseSchema as Record<string, unknown> }
                  : {}),
                ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              },
            });
            const tp = new Promise<never>((_, reject) => {
              timer = setTimeout(() => {
                controller.abort();
                reject(new Error("DEADLINE_EXCEEDED"));
              }, timeoutMs);
            });
            return await Promise.race([p, tp]);
          } finally {
            if (timer) clearTimeout(timer);
          }
        };

        let resp;
        try {
          resp = await execute(true);
        } catch (schemaErr) {
          const sm = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
          if (sm.includes("400") || sm.includes("INVALID_ARGUMENT")) {
            resp = await execute(false);
          } else {
            throw schemaErr;
          }
        }
        const parsed = parseModelJsonObject(resp.text ?? "");
        quotaTracker.recordSuccess({
          category: "planChat",
          role: "ai",
          slotId,
          model,
          promptTokens: resp.usageMetadata?.promptTokenCount,
          outputTokens: resp.usageMetadata?.candidatesTokenCount,
          itemsGenerated: 4,
        });
        return parsed;
      });

    try {
      let result: Record<string, unknown>;
      try {
        result = await invokeIdeas("gemini-4-hydrogen", ThinkingLevel.MEDIUM, 24000);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (
          !isTransientErrorText(msg) &&
          !msg.includes("EMPTY_MODEL_RESPONSE") &&
          !msg.includes("INVALID_MODEL_JSON") &&
          !msg.includes("429") &&
          !msg.includes("RESOURCE_EXHAUSTED")
        ) {
          throw primaryErr;
        }
        result = await invokeIdeas("gemini-3.5-flash-lite", null, 22000);
      }

      const ideas = normalizeViralIdeaCards(result.ideas, mathDomain);
      if (ideas.length >= 2) {
        return res.json({ ideas, source: "ai" });
      }
      return res.json({
        ideas: buildFallbackViralIdeas({ archetype, mathDomain, seedTopic }),
        source: "curated",
      });
    } catch {
      return res.json({
        ideas: buildFallbackViralIdeas({ archetype, mathDomain, seedTopic }),
        source: "curated",
      });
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

  // --- Persistent Background Job Queue & Server-Only FCM HTTP v1 ---
  app.get("/api/fcm/status", (_req, res) => {
    res.json(getFcmServerStatus());
  });

  app.post("/api/fcm/send-test", async (req, res) => {
    const uid = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!uid) {
      return res.status(401).json({ error: "AUTH_REQUIRED" });
    }
    const token = String(req.body?.token || "").trim();
    const title = String(req.body?.title || "استوديو ماث كرافت").slice(0, 120);
    const body = String(req.body?.body || "اختبار إشعارات FCM").slice(0, 300);
    const channelRaw = String(req.body?.channelId || "system_alerts");
    const allowedChannels: NotificationChannelId[] = [
      "video_production",
      "video_export",
      "completed_jobs",
      "errors_and_retries",
      "cloud_sync",
      "app_updates",
      "system_alerts",
    ];
    const channelId: NotificationChannelId = allowedChannels.includes(channelRaw as NotificationChannelId)
      ? (channelRaw as NotificationChannelId)
      : "system_alerts";
    const result = await sendFcmHttpV1({
      token,
      title,
      body,
      channelId,
      data: { route: "jobs", userId: uid },
    });
    return res.status(result.configured ? (result.sent ? 200 : 502) : 503).json(result);
  });

  app.get("/api/jobs", async (req, res) => {
    const uid = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!uid) return res.status(401).json({ error: "AUTH_REQUIRED" });
    return res.json({ jobs: serverJobStore.listForUser(uid) });
  });

  app.post("/api/jobs", async (req, res) => {
    const uid = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!uid) return res.status(401).json({ error: "AUTH_REQUIRED" });
    const allowedTypes: JobType[] = ["lesson_production", "tts_generation", "video_export", "cloud_sync", "app_update"];
    const rawType = String(req.body?.jobType || "lesson_production");
    const jobType: JobType = allowedTypes.includes(rawType as JobType) ? (rawType as JobType) : "lesson_production";
    const created = serverJobStore.createJob({
      userId: uid,
      projectId: String(req.body?.projectId || "proj_unknown"),
      projectTitle: String(req.body?.projectTitle || "مشروع رياضيات"),
      jobType,
      totalScenes: Number(req.body?.totalScenes) || 0,
      idempotencyKey: typeof req.body?.idempotencyKey === "string" ? req.body.idempotencyKey : undefined,
      checkpoint: req.body?.checkpoint && typeof req.body.checkpoint === "object" ? req.body.checkpoint : undefined,
    });
    return res.status(created.deduplicated ? 200 : 201).json(created);
  });

  app.get("/api/jobs/:jobId", async (req, res) => {
    const uid = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!uid) return res.status(401).json({ error: "AUTH_REQUIRED" });
    const job = serverJobStore.getForUser(uid, String(req.params.jobId || ""));
    if (!job) return res.status(404).json({ error: "JOB_NOT_FOUND" });
    return res.json({ job });
  });

  for (const action of ["pause", "resume", "cancel", "retry"] as const) {
    app.post(`/api/jobs/:jobId/${action}`, async (req, res) => {
      const uid = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!uid) return res.status(401).json({ error: "AUTH_REQUIRED" });
      const job = serverJobStore.transitionForUser(uid, String(req.params.jobId || ""), action);
      if (!job) return res.status(404).json({ error: "JOB_NOT_FOUND" });
      return res.json({ job });
    });
  }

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
