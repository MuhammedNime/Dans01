import type { MathSlide } from "../types";
import {
  ALLOWED_VOICES,
  buildImproveSlidePrompt,
  buildLessonPrompt,
  isRotatableKeyErrorText,
  isTransientErrorText,
  LESSON_SYSTEM_INSTRUCTION,
  lessonResponseSchema,
  normalizeSlidePayload,
  parseApiKeyList,
  slideItemSchema,
} from "./lessonSchema";

export type ApiKeyRole = "ai" | "vision" | "tts";

const GEMINI_REST_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const roleRoundRobin: Record<ApiKeyRole, number> = {
  ai: 0,
  vision: 0,
  tts: 0,
};

const keyCooldownUntil = new Map<string, number>();

function getEnvKeys(role: ApiKeyRole): string[] {
  const env = import.meta.env as Record<string, string | undefined>;
  const roleKeys =
    role === "vision"
      ? parseApiKeyList(env.VITE_GEMINI_VISION_KEYS)
      : role === "tts"
        ? parseApiKeyList(env.VITE_GEMINI_TTS_KEYS)
        : parseApiKeyList(env.VITE_GEMINI_AI_KEYS);
  const sharedKeys = parseApiKeyList(env.VITE_GEMINI_API_KEYS, env.VITE_GEMINI_API_KEY);
  return parseApiKeyList(...roleKeys, ...sharedKeys);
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

function getOrderedKeys(role: ApiKeyRole): string[] {
  const all = getEnvKeys(role);
  if (all.length === 0) return [];
  const now = Date.now();
  const startIdx = roleRoundRobin[role] % all.length;
  roleRoundRobin[role] = (startIdx + 1) % all.length;

  const rotated = [...all.slice(startIdx), ...all.slice(0, startIdx)];
  const ready = rotated.filter((k) => (keyCooldownUntil.get(k) || 0) <= now);
  const cooled = rotated.filter((k) => (keyCooldownUntil.get(k) || 0) > now);
  return [...ready, ...cooled];
}

function markKeyFailure(key: string, errText: string) {
  const now = Date.now();
  if (errText.includes("API_KEY_INVALID") || errText.includes("PERMISSION_DENIED") || errText.includes("403")) {
    keyCooldownUntil.set(key, now + 10 * 60_000);
  } else if (errText.includes("429") || errText.includes("RESOURCE_EXHAUSTED") || errText.includes("quota")) {
    keyCooldownUntil.set(key, now + 65_000);
  } else if (isTransientErrorText(errText)) {
    keyCooldownUntil.set(key, now + 8_000);
  }
}

async function runWithKeyRotation<T>(role: ApiKeyRole, fn: (apiKey: string) => Promise<T>): Promise<T> {
  const keys = getOrderedKeys(role);
  if (keys.length === 0) {
    throw new Error(
      "لم يتم تضمين مفاتيح Gemini API داخل التطبيق. أضف المفاتيح في GitHub Secrets قبل بناء APK."
    );
  }

  let lastErr: unknown = null;
  for (const key of keys) {
    try {
      return await fn(key);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      markKeyFailure(key, msg);
      if (!isRotatableKeyErrorText(msg)) {
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("تعذّر الاتصال بخدمة الذكاء الاصطناعي عبر المفاتيح المتاحة.");
}

async function callGeminiRest(
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
  timeoutMs: number
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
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
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("DEADLINE_EXCEEDED: Model request timed out");
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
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

function formatUserError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("403") || raw.includes("PERMISSION_DENIED")) {
    return new Error("مفتاح الذكاء الاصطناعي غير صالح أو مرفوض. تأكد من مفاتيح GitHub Secrets.");
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return new Error("تم بلوغ الحد المجاني المؤقت لجميع المفاتيح المضافة. انتظر لحظة وحاول مجدداً.");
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
}): Promise<{ title: string; hashtags: string; description: string; slides: MathSlide[] }> {
  const hasImage = Boolean(params.imageBase64 && params.imageMimeType);
  const role: ApiKeyRole = hasImage ? "vision" : "ai";
  const isAutoSlideCount = params.slideCount === "auto" || params.slideCount === 0;
  const numericCount = isAutoSlideCount ? 0 : Math.min(80, Math.max(3, Number(params.slideCount) || 10));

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
  });

  const parts = hasImage
    ? [
        { inlineData: { mimeType: params.imageMimeType!, data: params.imageBase64! } },
        { text: prompt },
      ]
    : [{ text: prompt }];

  const isLarge = isAutoSlideCount || numericCount > 15;
  const primaryTimeoutMs = isLarge ? 45000 : hasImage ? 26000 : 20000;
  const fallbackTimeoutMs = isLarge ? 75000 : 45000;

  const invoke = async (model: string, useLowThinking: boolean, timeoutMs: number) =>
    runWithKeyRotation(role, async (apiKey) => {
      const resp = await callGeminiRest(
        apiKey,
        model,
        {
          systemInstruction: { parts: [{ text: LESSON_SYSTEM_INSTRUCTION }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: lessonResponseSchema,
            ...(useLowThinking ? { thinkingConfig: { thinkingLevel: "LOW" } } : {}),
          },
        },
        timeoutMs
      );
      const rawText = extractRestText(resp);
      if (!rawText) throw new Error("EMPTY_MODEL_RESPONSE");
      const parsed = JSON.parse(rawText);
      const rawSlides = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.slides)
          ? parsed.slides
          : [];
      if (rawSlides.length === 0) throw new Error("EMPTY_SLIDES_ARRAY");
      return { parsed, rawSlides };
    });

  try {
    let generated: { parsed: Record<string, unknown>; rawSlides: Record<string, unknown>[] };
    try {
      generated = await invoke("gemini-4-hydrogen", true, primaryTimeoutMs);
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (
        !isTransientErrorText(msg) &&
        !msg.includes("EMPTY_MODEL_RESPONSE") &&
        !msg.includes("EMPTY_SLIDES_ARRAY") &&
        !msg.includes("429")
      ) {
        throw primaryErr;
      }
      generated = await invoke("gemini-3.1-flash-lite", false, fallbackTimeoutMs);
    }

    const slides = generated.rawSlides.map((s, idx) =>
      normalizeSlidePayload(s, idx)
    ) as unknown as MathSlide[];

    return {
      title: String(generated.parsed.title || params.topic || "درس رياضيات"),
      hashtags: String(generated.parsed.hashtags || "#رياضيات #تعليم #maths #shorts"),
      description: String(generated.parsed.description || ""),
      slides,
    };
  } catch (err) {
    throw formatUserError(err);
  }
}

export async function improveSlideDirect(params: {
  slide: MathSlide;
  projectTitle: string;
  mode: string;
}): Promise<MathSlide> {
  const prompt = buildImproveSlidePrompt(
    params.slide as unknown as Record<string, unknown>,
    params.projectTitle,
    params.mode
  );

  const invoke = async (model: string, useLowThinking: boolean, timeoutMs: number) =>
    runWithKeyRotation("ai", async (apiKey) => {
      const resp = await callGeminiRest(
        apiKey,
        model,
        {
          systemInstruction: { parts: [{ text: LESSON_SYSTEM_INSTRUCTION }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: slideItemSchema,
            ...(useLowThinking ? { thinkingConfig: { thinkingLevel: "LOW" } } : {}),
          },
        },
        timeoutMs
      );
      const rawText = extractRestText(resp);
      if (!rawText) throw new Error("EMPTY_MODEL_RESPONSE");
      return JSON.parse(rawText) as Record<string, unknown>;
    });

  try {
    let improvedRaw: Record<string, unknown>;
    try {
      improvedRaw = await invoke("gemini-4-hydrogen", true, 16000);
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (!isTransientErrorText(msg) && !msg.includes("EMPTY_MODEL_RESPONSE") && !msg.includes("429")) {
        throw primaryErr;
      }
      improvedRaw = await invoke("gemini-3.1-flash-lite", false, 35000);
    }
    return normalizeSlidePayload(improvedRaw, 0, params.slide.id) as unknown as MathSlide;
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

  try {
    return await runWithKeyRotation("tts", async (apiKey) => {
      const resp = await callGeminiRest(
        apiKey,
        "gemini-3.8-flash-lite-tts",
        {
          contents: [
            {
              role: "user",
              parts: [{ text: params.text, speechMetadata: { style } }],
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
        24000
      );

      const candidates = Array.isArray(resp.candidates) ? resp.candidates : [];
      const firstPart = ((candidates[0] as Record<string, unknown> | undefined)?.content as Record<string, unknown> | undefined)
        ?.parts as Record<string, unknown>[] | undefined;
      const inlineData = firstPart?.[0]?.inlineData as { data?: string; mimeType?: string } | undefined;
      const rawData = inlineData?.data;
      if (!rawData) {
        throw new Error("EMPTY_MODEL_RESPONSE");
      }

      const mime = String(inlineData?.mimeType || "audio/wav").toLowerCase();
      const wavBase64 = mime.includes("l16") || mime.includes("pcm") ? pcm16ToWavBase64(rawData) : rawData;
      return {
        audioBase64: wavBase64,
        mimeType: "audio/wav",
      };
    });
  } catch (err) {
    throw formatUserError(err);
  }
}
