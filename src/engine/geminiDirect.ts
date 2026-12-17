import type {
  AbHookVariant,
  MathSlide,
  PlanChatStage,
  QuestionAnalysisSummary,
  QuotaCategoryId,
  QuotaStatusSnapshot,
  VideoPlanProposal,
  ViralIdeaArchetype,
  ViralIdeaCard,
} from "../types";
import { clientQuotaTracker } from "./clientQuota";
import {
  ALLOWED_VOICES,
  ARCHITECT_AUDIT_SYSTEM_INSTRUCTION,
  abHooksResponseSchema,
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
  type CrossSlideFactCheckResult,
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
} from "./lessonSchema";
import type { VisualDirectionHint } from "./visualDirector";
import { autoFixAllSlides, autoFixSlide, getSlideErrorMessages } from "./mathValidator";
import {
  diversifyConsecutiveLayouts,
  enforceLessonDomainGuardrails,
  inferMathDomainFromTopic,
  resolveMathDomain,
} from "./mathDomains";

export type ApiKeyRole = "ai" | "vision" | "tts";

const GEMINI_REST_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const roleRoundRobin: Record<ApiKeyRole, number> = {
  ai: 0,
  vision: 0,
  tts: 0,
};

function getEnvKeys(role: ApiKeyRole): string[] {
  return clientQuotaTracker.getPoolCandidates(role).map((c) => c.apiKey);
}

export function getClientQuotaSnapshot(): QuotaStatusSnapshot {
  return clientQuotaTracker.getSnapshot();
}

export function resetClientQuotaCooldowns(resetCounts = false): QuotaStatusSnapshot {
  clientQuotaTracker.resetCooldowns(resetCounts);
  return clientQuotaTracker.getSnapshot();
}

export function hasClientGeminiKeys(role?: ApiKeyRole): boolean {
  if (role) return getEnvKeys(role).length > 0;
  return (
    getEnvKeys("ai").length > 0 ||
    getEnvKeys("vision").length > 0 ||
    getEnvKeys("tts").length > 0
  );
}

export function isStandaloneClientAiMode(): boolean {
  const env = import.meta.env as Record<string, string | undefined>;
  if (env.VITE_STANDALONE_APK === "true") return true;
  if (typeof window !== "undefined") {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) return true;
  }
  return hasClientGeminiKeys();
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) return Promise.reject(new Error("REQUEST_ABORTED"));
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new Error("REQUEST_ABORTED"));
    };
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

class ClientQuotaError extends Error {
  retryAfterSec: number;
  isDaily: boolean;
  constructor(message: string, retryAfterSec: number, isDaily: boolean) {
    super(message);
    this.retryAfterSec = retryAfterSec;
    this.isDaily = isDaily;
  }
}

async function runWithKeyRotation<T>(
  role: ApiKeyRole,
  category: QuotaCategoryId,
  fn: (apiKey: string, slotId: string) => Promise<T>,
  options?: {
    signal?: AbortSignal;
    onWait?: (msg: string) => void;
    allowShortWait?: boolean;
  }
): Promise<T> {
  let ordered = clientQuotaTracker.getOrderedCandidates(role, roleRoundRobin[role]);
  roleRoundRobin[role] = ordered.nextRoundRobinIdx;

  if (ordered.candidates.length === 0) {
    throw new Error(
      "لم يتم تضمين مفاتيح Gemini API داخل التطبيق. أضف المفاتيح في GitHub Secrets قبل بناء APK."
    );
  }

  // If all usable keys are in short RPM cooldown (<= 22s), wait cleanly instead of failing immediately
  if (
    ordered.minCooldownRemainingMs > 0 &&
    ordered.minCooldownRemainingMs <= 22_000 &&
    options?.allowShortWait !== false
  ) {
    const waitSec = Math.max(2, Math.ceil(ordered.minCooldownRemainingMs / 1000));
    options?.onWait?.(`انتظار تبريد حصة الدقيقة (~${waitSec} ثانية) ثم الاستكمال...`);
    await sleepAbortable(ordered.minCooldownRemainingMs + 350, options?.signal);
    ordered = clientQuotaTracker.getOrderedCandidates(role, roleRoundRobin[role]);
  }

  const snapshot = clientQuotaTracker.getSnapshot();
  const statusBySlot = new Map(snapshot.pools[role].keys.map((k) => [k.slotId, k]));

  const usable = ordered.candidates.filter((c) => {
    const info = statusBySlot.get(c.slotId);
    if (!info) return true;
    return info.status !== "invalid" && info.status !== "daily_exhausted";
  });

  const targetCandidates = usable.length > 0 ? usable : ordered.candidates;

  let lastErr: unknown = null;
  let minRetrySec = 0;
  let sawDaily = false;

  for (const cand of targetCandidates) {
    if (options?.signal?.aborted) {
      throw new Error("REQUEST_ABORTED");
    }
    clientQuotaTracker.recordAttempt(category, cand.slotId);
    try {
      return await fn(cand.apiKey, cand.slotId);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("REQUEST_ABORTED")) {
        throw err;
      }
      const failure = clientQuotaTracker.recordFailure({
        category,
        role,
        slotId: cand.slotId,
        errText: msg,
      });
      if (failure.kind === "rpd") sawDaily = true;
      if (failure.cooldownMs > 0) {
        const sec = Math.ceil(failure.cooldownMs / 1000);
        if (minRetrySec === 0 || sec < minRetrySec) minRetrySec = sec;
      }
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
    throw new ClientQuotaError(
      lastMsg,
      Math.max(5, Math.min(minRetrySec || 30, 90)),
      sawDaily
    );
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error("تعذّر الاتصال بخدمة الذكاء الاصطناعي عبر المفاتيح المتاحة.");
}

async function callGeminiRest(
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
  timeoutMs: number,
  outerSignal?: AbortSignal
): Promise<Record<string, unknown>> {
  if (outerSignal?.aborted) {
    throw new Error("REQUEST_ABORTED");
  }
  const controller = new AbortController();
  const onOuterAbort = () => controller.abort();
  outerSignal?.addEventListener("abort", onOuterAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${GEMINI_REST_BASE}/${model}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      if (!res.ok) throw new Error(`${res.status}: ${text.slice(0, 200)}`);
      throw new Error("EMPTY_MODEL_RESPONSE");
    }
    if (!res.ok) {
      const errObj = parsed.error as { status?: string; message?: string; code?: number } | undefined;
      const errMsg = `${res.status} ${errObj?.status || ""} ${errObj?.message || text}`.trim();
      throw new Error(errMsg);
    }
    return parsed;
  } catch (err) {
    if (outerSignal?.aborted) {
      throw new Error("REQUEST_ABORTED");
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("DEADLINE_EXCEEDED: Model request timed out");
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    outerSignal?.removeEventListener("abort", onOuterAbort);
  }
}

function extractRestText(data: Record<string, unknown>): string {
  const candidates = Array.isArray(data.candidates) ? data.candidates : [];
  const parts = Array.isArray((candidates[0] as Record<string, unknown> | undefined)?.content &&
    ((candidates[0] as Record<string, unknown>).content as Record<string, unknown>).parts)
    ? (((candidates[0] as Record<string, unknown>).content as Record<string, unknown>).parts as Record<string, unknown>[])
    : [];
  const raw = parts.map((p) => (typeof p.text === "string" ? p.text : "")).join("").trim();
  return raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

function extractRestUsage(data: Record<string, unknown>): {
  promptTokens?: number;
  outputTokens?: number;
} {
  const usage = data.usageMetadata as
    | { promptTokenCount?: number; candidatesTokenCount?: number }
    | undefined;
  return {
    promptTokens: typeof usage?.promptTokenCount === "number" ? usage.promptTokenCount : undefined,
    outputTokens:
      typeof usage?.candidatesTokenCount === "number" ? usage.candidatesTokenCount : undefined,
  };
}

function pcm16ToWavBase64(pcmBase64: string, sampleRate = 24000): string {
  const binary = atob(pcmBase64);
  const pcmLen = binary.length;
  const wav = new Uint8Array(44 + pcmLen);
  const view = new DataView(wav.buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) wav[offset + i] = str.charCodeAt(i);
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmLen, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcmLen, true);
  for (let i = 0; i < pcmLen; i++) wav[44 + i] = binary.charCodeAt(i);

  let out = "";
  const chunk = 0x8000;
  for (let i = 0; i < wav.length; i += chunk) {
    out += String.fromCharCode(...wav.subarray(i, i + chunk));
  }
  return btoa(out);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let out = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(out);
}

function extractClientWavPcm(wavBytes: Uint8Array): {
  pcm: Uint8Array;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
} {
  if (
    wavBytes.length > 44 &&
    wavBytes[0] === 0x52 &&
    wavBytes[1] === 0x49 &&
    wavBytes[2] === 0x46 &&
    wavBytes[3] === 0x46
  ) {
    const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
    let sampleRate = 24000;
    let channels = 1;
    let bitsPerSample = 16;
    let offset = 12;
    while (offset + 8 <= wavBytes.length) {
      const id = String.fromCharCode(
        wavBytes[offset],
        wavBytes[offset + 1],
        wavBytes[offset + 2],
        wavBytes[offset + 3]
      );
      const size = view.getUint32(offset + 4, true);
      const dataStart = offset + 8;
      if (id === "fmt " && size >= 16 && dataStart + 16 <= wavBytes.length) {
        channels = view.getUint16(dataStart + 2, true);
        sampleRate = view.getUint32(dataStart + 4, true);
        bitsPerSample = view.getUint16(dataStart + 14, true);
      } else if (id === "data") {
        return {
          pcm: wavBytes.subarray(dataStart, Math.min(wavBytes.length, dataStart + size)),
          sampleRate,
          channels,
          bitsPerSample,
        };
      }
      offset = dataStart + size + (size % 2);
    }
    return { pcm: wavBytes.subarray(44), sampleRate, channels, bitsPerSample };
  }
  return { pcm: wavBytes, sampleRate: 24000, channels: 1, bitsPerSample: 16 };
}

function mergeClientWavPcmChunks(
  pcmChunks: Uint8Array[],
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): string {
  const totalPcm = pcmChunks.reduce((s, c) => s + c.length, 0);
  const wav = new Uint8Array(44 + totalPcm);
  const view = new DataView(wav.buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) wav[offset + i] = str.charCodeAt(i);
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalPcm, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * (bitsPerSample / 8), true);
  view.setUint16(32, channels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, totalPcm, true);
  let cursor = 44;
  for (const c of pcmChunks) {
    wav.set(c, cursor);
    cursor += c.length;
  }
  return uint8ToBase64(wav);
}

function formatUserError(err: unknown): Error {
  if (err instanceof ClientQuotaError) {
    return new Error(
      err.isDaily
        ? "انتهت الحصة اليومية للمفاتيح المضافة في هذا القسم. راجع عداد الحصص أو تأكد من استخدام مفاتيح من مشاريع مستقلة."
        : `تم بلوغ حد الدقيقة المؤقت (RPM) — انتظر ~${err.retryAfterSec} ثانية وحاول مجدداً، أو افتح عداد الحصص لمعرفة التفاصيل.`
    );
  }
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("403") || raw.includes("PERMISSION_DENIED")) {
    return new Error("مفتاح الذكاء الاصطناعي غير صالح أو مرفوض. تأكد من مفاتيح GitHub Secrets.");
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return new Error("تم بلوغ الحد المجاني المؤقت لجميع المفاتيح المضافة. انتظر 30 ثانية وحاول مجدداً أو افتح عداد الحصص.");
  }
  if (isTransientErrorText(raw)) {
    return new Error("ضغط مؤقت على الشبكة أو خوادم Gemini رغم تبديل المفاتيح. أعد المحاولة بعد ثوانٍ.");
  }
  return new Error(raw || "حدث خطأ غير متوقع.");
}

export async function generateLessonDirect(params: {
  topic: string;
  imageBase64?: string;
  imageMimeType?: string;
  slideCount: number | "auto";
  aspectRatio: string;
  styleMode: string;
  formatStyle: string;
  includeVisualDiagrams: boolean;
  includeChallengeOutro: boolean;
  gradeLevel?: string;
  accuracyMode?: string;
  approvedPlan?: string;
  mathDomain?: string;
  startFromZero?: boolean;
  onProgress?: (percent: number, stage: string) => void;
  signal?: AbortSignal;
}): Promise<{
  title: string;
  hashtags: string;
  description: string;
  slides: MathSlide[];
  visualDirection?: VisualDirectionHint;
  questionAnalysis?: QuestionAnalysisSummary;
}> {
  const hasImage = Boolean(params.imageBase64 && params.imageMimeType);
  const role: ApiKeyRole = hasImage ? "vision" : "ai";
  const isAutoSlideCount = params.slideCount === "auto" || params.slideCount === 0;
  const numericCount = isAutoSlideCount ? 0 : Math.min(120, Math.max(3, Number(params.slideCount) || 10));
  const isDeep = params.accuracyMode === "deep";
  const startFromZero = params.startFromZero !== false;
  const mathDomain = resolveMathDomain(params.mathDomain);
  const effectiveDomain =
    mathDomain === "auto" && params.topic ? inferMathDomainFromTopic(params.topic) : mathDomain;
  const emitProgress = (percent: number, stage: string) => {
    params.onProgress?.(Math.round(percent), stage);
  };

  const lessonCategory: QuotaCategoryId = hasImage ? "visionLesson" : "videoLesson";
  const isComprehensiveTopic =
    /من\s*(?:ال)?تعريف|من\s*الصفر|كل\s*(?:ال)?دوال|جميع\s*(?:ال)?قواعد|شامل|متكامل|حتى\s*الاحتراف|للاحتراف/i.test(
      params.topic || ""
    );
  const useTwoStage =
    isAutoSlideCount ||
    numericCount >= 8 ||
    isDeep ||
    (isComprehensiveTopic && numericCount >= 6);

  let lastProgressPct = 10;
  const setStageProgress = (pct: number, msg: string) => {
    lastProgressPct = pct;
    emitProgress(pct, msg);
  };

  const runDirectJson = async (callParams: {
    promptText: string;
    schema: Record<string, unknown>;
    withImage: boolean;
    model: string;
    thinkingLevel: "LOW" | "MEDIUM" | "HIGH" | null;
    timeoutMs: number;
    callRole: ApiKeyRole;
    callCategory?: QuotaCategoryId;
    itemCountHint?: number;
    allowShortWait?: boolean;
    systemInstruction?: string;
  }): Promise<Record<string, unknown>> => {
    const callCategory = callParams.callCategory ?? lessonCategory;
    return runWithKeyRotation(
      callParams.callRole,
      callCategory,
      async (apiKey, slotId) => {
        const parts =
          callParams.withImage && hasImage
            ? [
                { inlineData: { mimeType: params.imageMimeType!, data: params.imageBase64! } },
                { text: callParams.promptText },
              ]
            : [{ text: callParams.promptText }];
        const execute = async (withSchema: boolean) =>
          callGeminiRest(
            apiKey,
            callParams.model,
            {
              systemInstruction: { parts: [{ text: callParams.systemInstruction || LESSON_SYSTEM_INSTRUCTION }] },
              contents: [{ role: "user", parts }],
              generationConfig: {
                responseMimeType: "application/json",
                ...(withSchema ? { responseSchema: callParams.schema } : {}),
                ...(callParams.thinkingLevel
                  ? { thinkingConfig: { thinkingLevel: callParams.thinkingLevel } }
                  : {}),
              },
            },
            callParams.timeoutMs,
            params.signal
          );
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
        const parsedObj = parseModelJsonObject(extractRestText(resp));
        const usage = extractRestUsage(resp);
        clientQuotaTracker.recordSuccess({
          category: callCategory,
          role: callParams.callRole,
          slotId,
          model: callParams.model,
          promptTokens: usage.promptTokens,
          outputTokens: usage.outputTokens,
          itemsGenerated: callParams.itemCountHint ?? 1,
        });
        return parsedObj;
      },
      {
        signal: params.signal,
        allowShortWait: callParams.allowShortWait,
        onWait: (msg) => setStageProgress(lastProgressPct, msg),
      }
    );
  };

  const runWithDirectLadder = async (callParams: {
    promptText: string;
    schema: Record<string, unknown>;
    withImage: boolean;
    primaryTimeoutMs: number;
    callRole?: ApiKeyRole;
    callCategory?: QuotaCategoryId;
    itemCountHint?: number;
    preferMedium?: boolean;
    systemInstruction?: string;
  }): Promise<Record<string, unknown>> => {
    const callRole = callParams.callRole ?? role;
    const callCategory = callParams.callCategory ?? lessonCategory;
    const useMedForSmallCall = isDeep && (callParams.itemCountHint ?? 1) <= 5;
    const firstThinking: "LOW" | "MEDIUM" =
      callParams.preferMedium || useMedForSmallCall ? "MEDIUM" : "LOW";
    try {
      return await runDirectJson({
        ...callParams,
        callRole,
        callCategory,
        model: "gemini-4-hydrogen",
        thinkingLevel: firstThinking,
        timeoutMs: callParams.primaryTimeoutMs,
      });
    } catch (err1) {
      const msg1 = err1 instanceof Error ? err1.message : String(err1);
      if (params.signal?.aborted || msg1.includes("REQUEST_ABORTED")) throw err1;
      const isQuotaErr1 =
        err1 instanceof ClientQuotaError ||
        msg1.includes("429") ||
        msg1.includes("RESOURCE_EXHAUSTED");
      const canFallback =
        isQuotaErr1 || isTransientErrorText(msg1) || msg1.includes("EMPTY_MODEL_RESPONSE");
      if (!canFallback) throw err1;

      // Only retry same flagship model at LOW thinking for transient/timeout/empty errors (never slam same bucket on 429)
      if (!isQuotaErr1 && firstThinking === "MEDIUM") {
        try {
          return await runDirectJson({
            ...callParams,
            callRole,
            callCategory,
            model: "gemini-4-hydrogen",
            thinkingLevel: "LOW",
            timeoutMs: Math.min(callParams.primaryTimeoutMs, 42000),
          });
        } catch (err2) {
          const msg2 = err2 instanceof Error ? err2.message : String(err2);
          if (params.signal?.aborted || msg2.includes("REQUEST_ABORTED")) throw err2;
          if (!isTransientErrorText(msg2) && !msg2.includes("EMPTY_MODEL_RESPONSE") && !msg2.includes("429")) {
            throw err2;
          }
        }
      }

      // Fallback to separate lightweight model bucket (skip short wait here only if daily-exhausted)
      return await runDirectJson({
        ...callParams,
        callRole,
        callCategory,
        model: "gemini-3.5-flash-lite",
        thinkingLevel: null,
        timeoutMs: Math.min(55000, callParams.primaryTimeoutMs),
        allowShortWait: !(err1 instanceof ClientQuotaError && err1.isDaily),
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

  try {
    let parsedMeta: Record<string, unknown> = {};
    let rawSlides: Record<string, unknown>[] = [];
    let rawQuestionAnalysis: Record<string, unknown> | undefined;

    if (useTwoStage) {
      emitProgress(10, "تحليل المسألة وتخطيط المنهج البيداغوجي...");
      lastProgressPct = 10;
      try {
        const architectPrompt = buildLessonArchitectPrompt({
          topic: params.topic,
          hasImage,
          isAutoSlideCount,
          slideCount: numericCount,
          aspectRatio: params.aspectRatio,
          styleMode: params.styleMode,
          formatStyle: params.formatStyle,
          includeVisualDiagrams: params.includeVisualDiagrams,
          includeChallengeOutro: params.includeChallengeOutro,
          gradeLevel: params.gradeLevel,
          accuracyMode: params.accuracyMode,
          approvedPlan: params.approvedPlan,
          mathDomain: effectiveDomain,
          startFromZero,
        });
        const arch = await runWithDirectLadder({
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
              : { coreQuestion: params.topic };

          // Stage 1.5: Audit architect outline (deep mode or deterministic flags)
          const deterministicFlags = runDeterministicOutlineChecks(
            planned,
            startFromZero,
            params.topic || String(rawQuestionAnalysis.coreQuestion || "")
          );
          if ((isDeep || deterministicFlags.length > 0) && !params.signal?.aborted) {
            setStageProgress(20, "تدقيق الخطة الرياضية والتأكد من البدء من الصفر والأمثلة...");
            try {
              const outlineAuditPrompt = buildArchitectAuditPrompt({
                topic: params.topic || String(rawQuestionAnalysis.coreQuestion || "حل المسألة"),
                questionAnalysis: rawQuestionAnalysis,
                plannedSlides: planned,
                deterministicFlags,
                startFromZero,
                mathDomain: effectiveDomain,
              });
              const auditedArch = await runWithDirectLadder({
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
            } catch {
              // skip non-fatal stage 1.5 outline audit
            }
          }

          const batchSize = isDeep ? 4 : 5;
          const totalBatches = Math.ceil(planned.length / batchSize);
          const previousSummary: string[] = [];

          for (let bIdx = 0; bIdx < totalBatches; bIdx++) {
            const startIdx = bIdx * batchSize;
            const endIdx = Math.min(planned.length - 1, startIdx + batchSize - 1);
            const pct = 28 + ((bIdx + 0.5) / totalBatches) * 48;
            setStageProgress(pct, `توليد المشاهد ${startIdx + 1} إلى ${endIdx + 1} من ${planned.length}...`);
            const batchPrompt = buildBatchSlidesPrompt({
              topic: params.topic || String(rawQuestionAnalysis.coreQuestion || "حل المسألة"),
              questionAnalysis: rawQuestionAnalysis,
              plannedSlides: planned,
              batchStartIndex: startIdx,
              batchEndIndex: endIdx,
              previousSlidesSummary: previousSummary.slice(-3),
              aspectRatio: params.aspectRatio,
              styleMode: params.styleMode,
              formatStyle: params.formatStyle,
              gradeLevel: params.gradeLevel,
              accuracyMode: params.accuracyMode,
              mathDomain: effectiveDomain,
              startFromZero,
            });
            const batchRes = await runWithDirectLadder({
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
              previousSummary.push(
                `[${String(bs.layout || "step_equation")}] ${String(bs.title || "")} (${String(bs.mainExpression || "")})`
              );
            }
          }
        }
      } catch (twoStageErr) {
        const msg = twoStageErr instanceof Error ? twoStageErr.message : String(twoStageErr);
        if (params.signal?.aborted || msg.includes("REQUEST_ABORTED")) throw twoStageErr;
        if (
          twoStageErr instanceof ClientQuotaError ||
          msg.includes("429") ||
          msg.includes("RESOURCE_EXHAUSTED")
        ) {
          // Do not immediately double-spend quota on a giant single-shot right after a rate limit
          throw twoStageErr;
        }
        rawSlides = [];
      }
    }

    if (rawSlides.length === 0) {
      setStageProgress(26, "توليد مشاهد الدرس وحل المسألة بدقة...");
      const prompt = buildLessonPrompt({
        topic: params.topic,
        hasImage,
        isAutoSlideCount,
        slideCount: numericCount,
        aspectRatio: params.aspectRatio,
        styleMode: params.styleMode,
        formatStyle: params.formatStyle,
        includeVisualDiagrams: params.includeVisualDiagrams,
        includeChallengeOutro: params.includeChallengeOutro,
        gradeLevel: params.gradeLevel,
        accuracyMode: params.accuracyMode,
        approvedPlan: params.approvedPlan,
        mathDomain: effectiveDomain,
        startFromZero,
      });
      const isLarge = isAutoSlideCount || numericCount > 12;
      const primaryTimeoutMs = isLarge ? 105000 : isDeep ? 95000 : hasImage ? 75000 : 70000;
      const single = await runWithDirectLadder({
        promptText: prompt,
        schema: lessonResponseSchema as Record<string, unknown>,
        withImage: hasImage,
        primaryTimeoutMs,
        itemCountHint: numericCount || 10,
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

    if (rawSlides.length === 0) throw new Error("EMPTY_SLIDES_ARRAY");

    setStageProgress(82, "معايرة الرسوم البيانية والتحقق الرياضي...");
    const normalizedSlides = rawSlides
      .map((s, idx) => normalizeSlidePayload(s, idx))
      .filter((s) => Boolean(s.title || s.mainExpression || s.narration || s.steps.length > 0));
    const fixedSlides = autoFixAllSlides(normalizedSlides as unknown as MathSlide[]);
    const guardrailedSlides = enforceLessonDomainGuardrails(fixedSlides, mathDomain);
    const slides = diversifyConsecutiveLayouts(guardrailedSlides);

    // Stage 3.5: Cross-slide AI Fact-Checker + JS structural validation + targeted repair
    const aiIssuesBySlide = new Map<number, string[]>();
    if (isDeep && !params.signal?.aborted) {
      setStageProgress(86, "تدقيق المعلومات والأمثلة ومطابقة الصوت مع الشاشة...");
      try {
        const fcPrompt = buildCrossSlideFactCheckPrompt({
          topic: params.topic || String(parsedMeta.title || "درس رياضيات"),
          questionAnalysis: rawQuestionAnalysis,
          slides,
          startFromZero,
        });
        const fcRaw = await runWithDirectLadder({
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
              coreQuestion: params.topic || String(parsedMeta.title || "حل المسألة"),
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
        baseQa.verificationNotes = [fc.verifiedSummary, ...fc.verificationNotes].filter(Boolean).slice(0, 6);
        baseQa.verifiedAt = new Date().toISOString();
        rawQuestionAnalysis = baseQa;
      } catch {
        // non-fatal fact-check skip
      }
    }

    const flaggedIndicesSet = new Set<number>();
    slides.forEach((sl, idx) => {
      if (getSlideErrorMessages(sl).length > 0) flaggedIndicesSet.add(idx);
    });
    for (const idx of aiIssuesBySlide.keys()) {
      flaggedIndicesSet.add(idx);
    }
    const flaggedIndices = Array.from(flaggedIndicesSet);

    if (flaggedIndices.length > 0 && !params.signal?.aborted) {
      const repairTargets = flaggedIndices.slice(0, 4);
      setStageProgress(91, `إصلاح وتدقيق ${repairTargets.length} مشهد لضمان الدقة الرياضية 100%...`);
      for (const rIdx of repairTargets) {
        if (params.signal?.aborted) break;
        const targetSlide = slides[rIdx];
        const errMsgs = [
          ...getSlideErrorMessages(targetSlide),
          ...(aiIssuesBySlide.get(rIdx) || []),
        ];
        if (errMsgs.length === 0) continue;
        try {
          const repairPrompt = buildRepairSlidePrompt({
            topic: params.topic || String(parsedMeta.title || "حل المسألة"),
            questionAnalysis: rawQuestionAnalysis,
            slide: targetSlide as unknown as Record<string, unknown>,
            issues: errMsgs,
          });
          const repairedWrap = await runWithDirectLadder({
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
        } catch {
          // ignore non-fatal repair failure
        }
      }
      if (rawQuestionAnalysis && aiIssuesBySlide.size > 0 && rawQuestionAnalysis.verificationBadges) {
        const vb = rawQuestionAnalysis.verificationBadges as Record<string, boolean>;
        vb.mathVerified = slides.every((sl) => getSlideErrorMessages(sl).length === 0);
      }
    }

    emitProgress(98, "اللمسات النهائية للدرس...");
    return {
      title: String(parsedMeta.title || params.topic || "درس رياضيات"),
      hashtags: String(parsedMeta.hashtags || "#رياضيات #تعليم #maths #shorts"),
      description: String(parsedMeta.description || ""),
      slides,
      visualDirection: normalizeVisualDirection(parsedMeta.visualDirection),
      questionAnalysis: sanitizeQuestionAnalysis(rawQuestionAnalysis),
    };
  } catch (err) {
    if (params.signal?.aborted) {
      throw new Error("تم إلغاء التوليد.");
    }
    throw formatUserError(err);
  }
}

export async function improveSlideDirect(params: {
  slide: MathSlide;
  projectTitle: string;
  mode: string;
  lessonContext?: ImproveSlideLessonContext;
}): Promise<MathSlide> {
  const prompt = buildImproveSlidePrompt(
    params.slide as unknown as Record<string, unknown>,
    params.projectTitle,
    params.mode,
    params.lessonContext
  );

  const invoke = async (model: string, thinkingLevel: "LOW" | "MEDIUM" | "HIGH" | null, timeoutMs: number) =>
    runWithKeyRotation("ai", "slideImprove", async (apiKey, slotId) => {
      const execute = async (withSchema: boolean) =>
        callGeminiRest(
          apiKey,
          model,
          {
            systemInstruction: {
              parts: [
                {
                  text: `${LESSON_SYSTEM_INSTRUCTION}\nأعد كائن JSON لشريحة واحدة فقط (slide object) وليس مصفوفة.`,
                },
              ],
            },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              ...(withSchema ? { responseSchema: slideItemSchema } : {}),
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          },
          timeoutMs
        );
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
      const rawText = extractRestText(resp);
      if (!rawText) throw new Error("EMPTY_MODEL_RESPONSE");
      const parsedObj = JSON.parse(rawText) as Record<string, unknown>;
      const usage = extractRestUsage(resp);
      clientQuotaTracker.recordSuccess({
        category: "slideImprove",
        role: "ai",
        slotId,
        model,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        itemsGenerated: 1,
      });
      return parsedObj;
    });

  try {
    let improvedRaw: Record<string, unknown>;
    try {
      improvedRaw = await invoke("gemini-4-hydrogen", "LOW", 20000);
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (!isTransientErrorText(msg) && !msg.includes("EMPTY_MODEL_RESPONSE") && !msg.includes("429")) {
        throw primaryErr;
      }
      improvedRaw = await invoke("gemini-3.5-flash-lite", null, 22000);
    }
    const normalized = normalizeSlidePayload(
      improvedRaw,
      typeof params.lessonContext?.slideIndex === "number" ? params.lessonContext.slideIndex : 0,
      params.slide.id
    );
    return autoFixSlide(normalized as unknown as MathSlide);
  } catch (err) {
    throw formatUserError(err);
  }
}

export async function planLessonChatDirect(params: {
  messages: { role: "user" | "assistant"; text: string }[];
  formatStyle: string;
  gradeLevel: string;
  mathDomain?: string;
  hasActivePlan?: boolean;
  activePlanTitle?: string;
  forceBuildPlan?: boolean;
  imageBase64?: string;
  imageMimeType?: string;
  startFromZero?: boolean;
}): Promise<{ chatStage: PlanChatStage; reply: string; proposedPlan: VideoPlanProposal | null }> {
  const hasImage = Boolean(params.imageBase64 && params.imageMimeType);
  const role: ApiKeyRole = hasImage ? "vision" : "ai";
  const cleanMessages = params.messages
    .map((m) => ({
      role: m.role,
      text: String(m.text || "").trim().slice(0, 1500),
    }))
    .filter((m) => m.text.length > 0);

  const prompt = buildPlanChatPrompt({
    messages: cleanMessages,
    selectedFormatStyle: params.formatStyle,
    gradeLevel: params.gradeLevel,
    hasImage,
    mathDomain: resolveMathDomain(params.mathDomain),
    hasActivePlan: params.hasActivePlan,
    activePlanTitle: params.activePlanTitle,
    forceBuildPlan: params.forceBuildPlan,
    startFromZero: params.startFromZero,
  });

  const parts = hasImage
    ? [
        { inlineData: { mimeType: params.imageMimeType!, data: params.imageBase64! } },
        { text: prompt },
      ]
    : [{ text: prompt }];

  const chatCategory: QuotaCategoryId = hasImage ? "visionLesson" : "planChat";
  const invoke = async (model: string, thinkingLevel: "LOW" | "MEDIUM" | "HIGH" | null, timeoutMs: number) =>
    runWithKeyRotation(role, chatCategory, async (apiKey, slotId) => {
      const execute = async (withSchema: boolean) =>
        callGeminiRest(
          apiKey,
          model,
          {
            systemInstruction: { parts: [{ text: PLAN_CHAT_SYSTEM_INSTRUCTION }] },
            contents: [{ role: "user", parts }],
            generationConfig: {
              responseMimeType: "application/json",
              ...(withSchema ? { responseSchema: planChatResponseSchema } : {}),
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          },
          timeoutMs
        );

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
      const parsedObj = parseModelJsonObject(extractRestText(resp));
      const usage = extractRestUsage(resp);
      clientQuotaTracker.recordSuccess({
        category: chatCategory,
        role,
        slotId,
        model,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        itemsGenerated: 1,
      });
      return parsedObj;
    });

  try {
    let parsed: Record<string, unknown>;
    try {
      parsed = await invoke("gemini-4-hydrogen", "MEDIUM", 22000);
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (
        !isTransientErrorText(msg) &&
        !msg.includes("EMPTY_MODEL_RESPONSE") &&
        !msg.includes("INVALID_MODEL_JSON") &&
        !msg.includes("429")
      ) {
        throw primaryErr;
      }
      parsed = await invoke("gemini-3.5-flash-lite", null, 20000);
    }
    const rawStage = String(parsed.chatStage || "").trim();
    const chatStage: PlanChatStage =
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
          .map((m) => `${m.role === "user" ? "المستخدم" : "الذكاء"}: ${m.text}`)
          .join("\n");
        finalProposedPlan = await auditPlanDirect({
          plan: finalProposedPlan,
          conversationSummary,
          gradeLevel: params.gradeLevel,
          mathDomain: resolveMathDomain(params.mathDomain),
          startFromZero: params.startFromZero,
        });
      } catch {
        // fallback cleanly to original plan if audit fails on transient quota error
      }
    }

    if (chatStage === "discussing" && !params.forceBuildPlan) {
      finalProposedPlan = null;
    }

    return {
      chatStage,
      reply: String(parsed.reply || "أهلاً بك! لنناقش فكرة الفيديو والقاعدة الأساسية أولاً:"),
      proposedPlan: finalProposedPlan,
    };
  } catch (err) {
    throw formatUserError(err);
  }
}

export async function generateTtsDirect(params: {
  text: string;
  voiceName: string;
  style?: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const voiceName = ALLOWED_VOICES.has(params.voiceName) ? params.voiceName : "Kore";
  const style =
    params.style?.trim().slice(0, 160) ||
    "Clear, energetic Arabic educator, crisp pronunciation, engaging YouTube Shorts pacing";

  const chunks = splitTextForTtsChunks(params.text, 420);
  if (chunks.length === 0) {
    throw new Error("النص الصوتي فارغ.");
  }

  try {
    const pcmChunks: Uint8Array[] = [];
    let sampleRate = 24000;
    let channels = 1;
    let bitsPerSample = 16;

    for (const chunkText of chunks) {
      const spokenChunk = normalizeNarrationForTts(chunkText) || chunkText;
      const singleWav = await runWithKeyRotation("tts", "ttsAudio", async (apiKey, slotId) => {
        const resp = await callGeminiRest(
          apiKey,
          "gemini-3.8-flash-lite-tts",
          {
            contents: [
              {
                role: "user",
                parts: [{ text: spokenChunk, speechMetadata: { style } }],
              },
            ],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          },
          26000
        );

        const candidates = Array.isArray(resp.candidates) ? resp.candidates : [];
        const firstPart = ((candidates[0] as Record<string, unknown> | undefined)?.content as Record<string, unknown> | undefined)
          ?.parts as Record<string, unknown>[] | undefined;
        const inlineData = firstPart?.[0]?.inlineData as { data?: string; mimeType?: string } | undefined;
        const rawData = inlineData?.data;
        if (!rawData) {
          throw new Error("EMPTY_MODEL_RESPONSE");
        }

        const usage = extractRestUsage(resp);
        clientQuotaTracker.recordSuccess({
          category: "ttsAudio",
          role: "tts",
          slotId,
          model: "gemini-3.8-flash-lite-tts",
          promptTokens: usage.promptTokens,
          outputTokens: usage.outputTokens,
          itemsGenerated: 1,
        });

        const mime = String(inlineData?.mimeType || "audio/wav").toLowerCase();
        return mime.includes("l16") || mime.includes("pcm") ? pcm16ToWavBase64(rawData) : rawData;
      });

      if (chunks.length === 1) {
        return { audioBase64: singleWav, mimeType: "audio/wav" };
      }
      const extracted = extractClientWavPcm(base64ToUint8(singleWav));
      sampleRate = extracted.sampleRate;
      channels = extracted.channels;
      bitsPerSample = extracted.bitsPerSample;
      pcmChunks.push(extracted.pcm);
    }

    return {
      audioBase64: mergeClientWavPcmChunks(pcmChunks, sampleRate, channels, bitsPerSample),
      mimeType: "audio/wav",
    };
  } catch (err) {
    throw formatUserError(err);
  }
}

export async function generateAbHooksDirect(params: {
  title: string;
  topic?: string;
  mainExpression: string;
  narration?: string;
}): Promise<AbHookVariant[]> {
  const prompt = buildAbHooksPrompt(params);
  const invoke = async (model: string, thinkingLevel: "LOW" | null, timeoutMs: number) =>
    runWithKeyRotation("ai", "slideImprove", async (apiKey, slotId) => {
      const execute = async (withSchema: boolean) =>
        callGeminiRest(
          apiKey,
          model,
          {
            systemInstruction: {
              parts: [{ text: "أنت خبير تسويق فيديوهات تعليمية قصيرة. أعد JSON صالحاً فقط يحتوي 3 خطافات عربية قوية." }],
            },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              ...(withSchema ? { responseSchema: abHooksResponseSchema } : {}),
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          },
          timeoutMs
        );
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
      const parsed = parseModelJsonObject(extractRestText(resp));
      const usage = extractRestUsage(resp);
      clientQuotaTracker.recordSuccess({
        category: "slideImprove",
        role: "ai",
        slotId,
        model,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        itemsGenerated: 3,
      });
      return parsed;
    });

  try {
    let parsed: Record<string, unknown>;
    try {
      parsed = await invoke("gemini-4-hydrogen", "LOW", 18000);
    } catch {
      parsed = await invoke("gemini-3.5-flash-lite", null, 18000);
    }
    const rawHooks = Array.isArray(parsed.hooks) ? parsed.hooks : [];
    if (rawHooks.length >= 2) {
      return rawHooks.slice(0, 3).map((h: Record<string, unknown>, i: number) => ({
        id: String(h.id || `hook-${i + 1}`),
        styleLabel: String(h.styleLabel || `خطاف ${i + 1}`),
        title: String(h.title || params.title),
        kicker: String(h.kicker || "تحدي سريع"),
        mainExpression: String(h.mainExpression || params.mainExpression),
        badgeText: String(h.badgeText || ""),
        narration: String(h.narration || h.title || ""),
      }));
    }
    return buildFallbackAbHooks({ title: params.title, mainExpression: params.mainExpression });
  } catch {
    return buildFallbackAbHooks({ title: params.title, mainExpression: params.mainExpression });
  }
}

export async function generateViralIdeasDirect(params: {
  archetype?: ViralIdeaArchetype;
  mathDomain?: string;
  gradeLevel?: string;
  aspectRatio?: string;
  seedTopic?: string;
  avoidTitles?: string[];
  startFromZero?: boolean;
}): Promise<{ ideas: ViralIdeaCard[]; source: "ai" | "curated" }> {
  const resolvedDomain = resolveMathDomain(params.mathDomain);
  const prompt = buildViralIdeasPrompt({
    archetype: params.archetype,
    mathDomain: resolvedDomain,
    gradeLevel: params.gradeLevel,
    aspectRatio: params.aspectRatio,
    seedTopic: params.seedTopic,
    avoidTitles: params.avoidTitles,
    startFromZero: params.startFromZero,
  });

  const invoke = async (
    model: string,
    thinkingLevel: "LOW" | "MEDIUM" | null,
    timeoutMs: number
  ) =>
    runWithKeyRotation("ai", "planChat", async (apiKey, slotId) => {
      const execute = async (withSchema: boolean) =>
        callGeminiRest(
          apiKey,
          model,
          {
            systemInstruction: {
              parts: [{ text: VIRAL_IDEAS_SYSTEM_INSTRUCTION }],
            },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              ...(withSchema ? { responseSchema: viralIdeasResponseSchema } : {}),
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          },
          timeoutMs
        );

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
      const parsed = parseModelJsonObject(extractRestText(resp));
      const usage = extractRestUsage(resp);
      clientQuotaTracker.recordSuccess({
        category: "planChat",
        role: "ai",
        slotId,
        model,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        itemsGenerated: 4,
      });
      return parsed;
    });

  try {
    let parsed: Record<string, unknown>;
    try {
      parsed = await invoke("gemini-4-hydrogen", "MEDIUM", 24000);
    } catch {
      parsed = await invoke("gemini-3.5-flash-lite", null, 22000);
    }
    const ideas = normalizeViralIdeaCards(parsed.ideas, resolvedDomain);
    if (ideas.length >= 2) {
      return { ideas, source: "ai" };
    }
    return {
      ideas: buildFallbackViralIdeas({
        archetype: params.archetype,
        mathDomain: resolvedDomain,
        seedTopic: params.seedTopic,
      }),
      source: "curated",
    };
  } catch {
    return {
      ideas: buildFallbackViralIdeas({
        archetype: params.archetype,
        mathDomain: resolvedDomain,
        seedTopic: params.seedTopic,
      }),
      source: "curated",
    };
  }
}

export async function auditPlanDirect(params: {
  plan: VideoPlanProposal;
  conversationSummary?: string;
  gradeLevel?: string;
  mathDomain?: string;
  startFromZero?: boolean;
}): Promise<VideoPlanProposal> {
  const prompt = buildPlanAuditPrompt({
    plan: params.plan,
    conversationSummary: params.conversationSummary,
    gradeLevel: params.gradeLevel,
    mathDomain: resolveMathDomain(params.mathDomain),
    startFromZero: params.startFromZero,
  });

  const invokeAudit = async (
    model: string,
    thinkingLevel: "LOW" | "MEDIUM" | null,
    timeoutMs: number
  ) =>
    runWithKeyRotation("ai", "planChat", async (apiKey, slotId) => {
      const execute = async (withSchema: boolean) =>
        callGeminiRest(
          apiKey,
          model,
          {
            systemInstruction: { parts: [{ text: PLAN_AUDITOR_SYSTEM_INSTRUCTION }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              ...(withSchema ? { responseSchema: planAuditResponseSchema } : {}),
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          },
          timeoutMs
        );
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
      const parsedObj = parseModelJsonObject(extractRestText(resp));
      const usage = extractRestUsage(resp);
      clientQuotaTracker.recordSuccess({
        category: "planChat",
        role: "ai",
        slotId,
        model,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        itemsGenerated: 1,
      });
      return parsedObj;
    });

  try {
    let auditRaw: Record<string, unknown>;
    try {
      auditRaw = await invokeAudit("gemini-4-hydrogen", "MEDIUM", 26000);
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (!isTransientErrorText(msg) && !msg.includes("429") && !msg.includes("RESOURCE_EXHAUSTED")) {
        throw primaryErr;
      }
      auditRaw = await invokeAudit("gemini-3.5-flash-lite", null, 22000);
    }
    return normalizePlanAuditPayload(auditRaw, params.plan);
  } catch (err) {
    throw formatUserError(err);
  }
}

export async function verifyLessonDirect(params: {
  title: string;
  slides: MathSlide[];
  questionAnalysis?: Record<string, unknown>;
  mathDomain?: string;
  startFromZero?: boolean;
}): Promise<{ slides: MathSlide[]; repairedCount: number; factCheck: CrossSlideFactCheckResult }> {
  const mathDomain = resolveMathDomain(params.mathDomain);
  let workingSlides = autoFixAllSlides(params.slides);
  const fcPrompt = buildCrossSlideFactCheckPrompt({
    topic: params.title,
    questionAnalysis: params.questionAnalysis,
    slides: workingSlides,
    startFromZero: params.startFromZero,
  });

  const invokeCall = async (
    model: string,
    thinkingLevel: "LOW" | "MEDIUM" | null,
    systemInstruction: string,
    promptText: string,
    schema: Record<string, unknown>,
    timeoutMs: number
  ) =>
    runWithKeyRotation("ai", "slideImprove", async (apiKey, slotId) => {
      const execute = async (withSchema: boolean) =>
        callGeminiRest(
          apiKey,
          model,
          {
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: "user", parts: [{ text: promptText }] }],
            generationConfig: {
              responseMimeType: "application/json",
              ...(withSchema ? { responseSchema: schema } : {}),
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          },
          timeoutMs
        );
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
      const parsedObj = parseModelJsonObject(extractRestText(resp));
      const usage = extractRestUsage(resp);
      clientQuotaTracker.recordSuccess({
        category: "slideImprove",
        role: "ai",
        slotId,
        model,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        itemsGenerated: 1,
      });
      return parsedObj;
    });

  try {
    let fcRaw: Record<string, unknown>;
    try {
      fcRaw = await invokeCall(
        "gemini-4-hydrogen",
        "MEDIUM",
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
      fcRaw = await invokeCall(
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
          topic: params.title,
          questionAnalysis: params.questionAnalysis,
          slide: targetSlide as unknown as Record<string, unknown>,
          issues: errMsgs,
        });
        const repairedWrap = await invokeCall(
          "gemini-4-hydrogen",
          "LOW",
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
      } catch {
        // skip non-fatal repair error
      }
    }

    return { slides: workingSlides, repairedCount, factCheck: fc };
  } catch (err) {
    throw formatUserError(err);
  }
}

export async function generateYoutubeGrowthDirect(params: {
  title: string;
  description?: string;
  hashtags?: string;
  slides: { index: number; title: string; mainExpression: string; narration: string }[];
}): Promise<import("../types").YoutubeGrowthPack> {
  const prompt = buildYoutubeGrowthPrompt(params);
  const invoke = async (
    model: string,
    thinkingLevel: "LOW" | "MEDIUM" | null,
    timeoutMs: number
  ) =>
    runWithKeyRotation("ai", "slideImprove", async (apiKey, slotId) => {
      const execute = async (withSchema: boolean) =>
        callGeminiRest(
          apiKey,
          model,
          {
            systemInstruction: { parts: [{ text: YOUTUBE_GROWTH_SYSTEM_INSTRUCTION }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              ...(withSchema ? { responseSchema: youtubeGrowthResponseSchema } : {}),
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          },
          timeoutMs
        );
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
      const parsedObj = parseModelJsonObject(extractRestText(resp));
      const usage = extractRestUsage(resp);
      clientQuotaTracker.recordSuccess({
        category: "slideImprove",
        role: "ai",
        slotId,
        model,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        itemsGenerated: 1,
      });
      return parsedObj;
    });

  try {
    let raw: Record<string, unknown>;
    try {
      raw = await invoke("gemini-4-hydrogen", "LOW", 24000);
    } catch {
      raw = await invoke("gemini-3.5-flash-lite", null, 22000);
    }
    return normalizeYoutubeGrowthPack(raw, {
      title: params.title,
      slides: params.slides,
    });
  } catch {
    return buildFallbackYoutubeGrowthPack({
      title: params.title,
      slides: params.slides,
    });
  }
}
