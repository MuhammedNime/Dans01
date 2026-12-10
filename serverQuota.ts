import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { parseApiKeyList } from "./src/engine/lessonSchema.ts";
import type {
  QuotaCategoryId,
  QuotaCategoryStats,
  QuotaKeyHealth,
  QuotaKeySlotStatus,
  QuotaPoolSummary,
  QuotaRole,
  QuotaStatusSnapshot,
} from "./src/types.ts";

interface KeyRecord {
  slotId: string;
  status: QuotaKeyHealth;
  cooldownUntilMs: number;
  consecutive429s: number;
  requestsToday: number;
  successesToday: number;
  rateLimitsToday: number;
  tokensToday: number;
  lastErrorCode: string | null;
  lastErrorText: string | null;
  lastErrorAtMs: number;
  lastUsedAt: string | null;
}

interface PersistedQuotaState {
  pacificDay: string;
  keys: Record<string, KeyRecord>;
  categories: Record<QuotaCategoryId, QuotaCategoryStats>;
  recentEvents: QuotaStatusSnapshot["recentEvents"];
}

export interface KeyCandidate {
  apiKey: string;
  slotId: string;
  source: "dedicated" | "shared" | "both";
}

const STATE_FILE_PATH = path.join(os.tmpdir(), "mathreels-gemini-quota-v1.json");

const ESTIMATED_RPD_PER_PROJECT: Record<QuotaRole, number> = {
  ai: 250,
  vision: 250,
  tts: 100,
};

const POOL_LABELS: Record<QuotaRole, string> = {
  ai: "توليد الفيديو والدروس والشرائح",
  tts: "الصوت والتعليق الصوتي (TTS)",
  vision: "قراءة صور المسائل (Vision)",
};

const CATEGORY_META: Record<QuotaCategoryId, { label: string; role: QuotaRole }> = {
  videoLesson: { label: "توليد دروس وفيديوهات كاملة", role: "ai" },
  ttsAudio: { label: "توليد التعليق الصوتي للمشاهد", role: "tts" },
  visionLesson: { label: "تحليل صور المسائل", role: "vision" },
  slideImprove: { label: "تحسين الشرائح بالذكاء", role: "ai" },
  planChat: { label: "مناقشة وتخطيط الدرس", role: "ai" },
};

export function getPacificDayString(now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value || "2026";
    const m = parts.find((p) => p.type === "month")?.value || "01";
    const d = parts.find((p) => p.type === "day")?.value || "01";
    return `${y}-${m}-${d}`;
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function getNextMidnightPacificMs(now = new Date()): number {
  const todayPt = getPacificDayString(now);
  let probe = now.getTime() + 60_000;
  // Advance in 15-minute increments up to 26 hours to find PT day rollover accurately across DST
  for (let i = 0; i < 104; i++) {
    if (getPacificDayString(new Date(probe)) !== todayPt) {
      // Refine to the minute
      let lo = probe - 15 * 60_000;
      let hi = probe;
      while (hi - lo > 60_000) {
        const mid = Math.floor((lo + hi) / 2);
        if (getPacificDayString(new Date(mid)) === todayPt) lo = mid;
        else hi = mid;
      }
      return hi;
    }
    probe += 15 * 60_000;
  }
  return now.getTime() + 24 * 3600_000;
}

function createEmptyCategories(): Record<QuotaCategoryId, QuotaCategoryStats> {
  return {
    videoLesson: {
      id: "videoLesson",
      label: CATEGORY_META.videoLesson.label,
      role: "ai",
      requests: 0,
      successes: 0,
      failures: 0,
      rateLimited: 0,
      promptTokens: 0,
      outputTokens: 0,
      itemsGenerated: 0,
      lastUsedAt: null,
      lastModel: null,
    },
    ttsAudio: {
      id: "ttsAudio",
      label: CATEGORY_META.ttsAudio.label,
      role: "tts",
      requests: 0,
      successes: 0,
      failures: 0,
      rateLimited: 0,
      promptTokens: 0,
      outputTokens: 0,
      itemsGenerated: 0,
      lastUsedAt: null,
      lastModel: null,
    },
    visionLesson: {
      id: "visionLesson",
      label: CATEGORY_META.visionLesson.label,
      role: "vision",
      requests: 0,
      successes: 0,
      failures: 0,
      rateLimited: 0,
      promptTokens: 0,
      outputTokens: 0,
      itemsGenerated: 0,
      lastUsedAt: null,
      lastModel: null,
    },
    slideImprove: {
      id: "slideImprove",
      label: CATEGORY_META.slideImprove.label,
      role: "ai",
      requests: 0,
      successes: 0,
      failures: 0,
      rateLimited: 0,
      promptTokens: 0,
      outputTokens: 0,
      itemsGenerated: 0,
      lastUsedAt: null,
      lastModel: null,
    },
    planChat: {
      id: "planChat",
      label: CATEGORY_META.planChat.label,
      role: "ai",
      requests: 0,
      successes: 0,
      failures: 0,
      rateLimited: 0,
      promptTokens: 0,
      outputTokens: 0,
      itemsGenerated: 0,
      lastUsedAt: null,
      lastModel: null,
    },
  };
}

function makeSlotId(apiKey: string): string {
  const digest = crypto.createHash("sha256").update(apiKey).digest("hex").slice(0, 6);
  return `k_${digest}`;
}

function sanitizeErrorSnippet(raw: string): string {
  const cleaned = raw
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[KEY]")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 140);
}

export function parseRetryDelayMs(errText: string): number {
  const m1 = errText.match(/retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i);
  if (m1) {
    const sec = Number(m1[1]);
    if (Number.isFinite(sec) && sec > 0) return Math.min(95_000, Math.max(4_000, Math.ceil(sec * 1000) + 1500));
  }
  const m2 = errText.match(/retry in\s+(\d+(?:\.\d+)?)\s*s/i);
  if (m2) {
    const sec = Number(m2[1]);
    if (Number.isFinite(sec) && sec > 0) return Math.min(95_000, Math.max(4_000, Math.ceil(sec * 1000) + 1500));
  }
  return 62_000;
}

export function classifyKeyError(errText: string): {
  kind: "invalid" | "rpd" | "rpm" | "transient" | "other";
  code: string;
  cooldownMs: number;
} {
  const lower = errText.toLowerCase();
  if (
    errText.includes("API_KEY_INVALID") ||
    errText.includes("API key not valid") ||
    errText.includes("PERMISSION_DENIED") ||
    errText.includes("403")
  ) {
    return { kind: "invalid", code: "403", cooldownMs: 15 * 60_000 };
  }
  if (
    errText.includes("429") ||
    errText.includes("RESOURCE_EXHAUSTED") ||
    lower.includes("quota")
  ) {
    const isDaily =
      lower.includes("perday") ||
      lower.includes("per_day") ||
      lower.includes("requestsperday") ||
      lower.includes("rpd") ||
      lower.includes("daily limit");
    if (isDaily) {
      const msUntilReset = Math.max(60_000, getNextMidnightPacificMs() - Date.now());
      return { kind: "rpd", code: "429_RPD", cooldownMs: msUntilReset };
    }
    return { kind: "rpm", code: "429_RPM", cooldownMs: parseRetryDelayMs(errText) };
  }
  if (
    errText.includes("503") ||
    errText.includes("UNAVAILABLE") ||
    errText.includes("502") ||
    errText.includes("504") ||
    errText.includes("DEADLINE_EXCEEDED")
  ) {
    return { kind: "transient", code: "503", cooldownMs: 6_000 };
  }
  return { kind: "other", code: "ERR", cooldownMs: 0 };
}

class ServerQuotaTracker {
  private state: PersistedQuotaState;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.state = this.loadState();
    this.rolloverDayIfNeeded();
  }

  private loadState(): PersistedQuotaState {
    const today = getPacificDayString();
    try {
      if (fs.existsSync(STATE_FILE_PATH)) {
        const raw = fs.readFileSync(STATE_FILE_PATH, "utf-8");
        const parsed = JSON.parse(raw) as PersistedQuotaState;
        if (parsed && parsed.pacificDay === today && parsed.keys && parsed.categories) {
          return {
            pacificDay: parsed.pacificDay,
            keys: parsed.keys,
            categories: { ...createEmptyCategories(), ...parsed.categories },
            recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents.slice(0, 30) : [],
          };
        }
      }
    } catch {
      // ignore corrupt cache
    }
    return {
      pacificDay: today,
      keys: {},
      categories: createEmptyCategories(),
      recentEvents: [],
    };
  }

  private schedulePersist() {
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      try {
        fs.writeFileSync(STATE_FILE_PATH, JSON.stringify(this.state), "utf-8");
      } catch {
        // ignore fs write failure on ephemeral containers
      }
    }, 350);
  }

  private rolloverDayIfNeeded() {
    const today = getPacificDayString();
    if (this.state.pacificDay === today) return;
    this.state = {
      pacificDay: today,
      keys: {},
      categories: createEmptyCategories(),
      recentEvents: [],
    };
    this.schedulePersist();
  }

  private ensureKeyRecord(slotId: string): KeyRecord {
    this.rolloverDayIfNeeded();
    let rec = this.state.keys[slotId];
    if (!rec) {
      rec = {
        slotId,
        status: "ready",
        cooldownUntilMs: 0,
        consecutive429s: 0,
        requestsToday: 0,
        successesToday: 0,
        rateLimitsToday: 0,
        tokensToday: 0,
        lastErrorCode: null,
        lastErrorText: null,
        lastErrorAtMs: 0,
        lastUsedAt: null,
      };
      this.state.keys[slotId] = rec;
    }
    const now = Date.now();
    if (rec.status !== "ready" && rec.cooldownUntilMs > 0 && rec.cooldownUntilMs <= now) {
      rec.status = "ready";
      rec.cooldownUntilMs = 0;
    }
    return rec;
  }

  getPoolCandidates(role: QuotaRole): KeyCandidate[] {
    const dedicated = parseApiKeyList(
      role === "vision"
        ? process.env.GEMINI_VISION_KEYS
        : role === "tts"
          ? process.env.GEMINI_TTS_KEYS
          : process.env.GEMINI_AI_KEYS
    );
    const shared = parseApiKeyList(process.env.GEMINI_API_KEYS, process.env.GEMINI_API_KEY);
    const dedicatedSet = new Set(dedicated);
    const sharedSet = new Set(shared);
    const orderedKeys = parseApiKeyList(...dedicated, ...shared);

    return orderedKeys.map((apiKey) => ({
      apiKey,
      slotId: makeSlotId(apiKey),
      source:
        dedicatedSet.has(apiKey) && sharedSet.has(apiKey)
          ? "both"
          : dedicatedSet.has(apiKey)
            ? "dedicated"
            : "shared",
    }));
  }

  getOrderedCandidates(role: QuotaRole, roundRobinIdx: number): {
    candidates: KeyCandidate[];
    nextRoundRobinIdx: number;
    minCooldownRemainingMs: number;
  } {
    const all = this.getPoolCandidates(role);
    if (all.length === 0) {
      return { candidates: [], nextRoundRobinIdx: 0, minCooldownRemainingMs: 0 };
    }
    const now = Date.now();
    const startIdx = roundRobinIdx % all.length;
    const rotated = [...all.slice(startIdx), ...all.slice(0, startIdx)];

    const ready: KeyCandidate[] = [];
    const rpmCooling: Array<{ item: KeyCandidate; until: number }> = [];
    const exhaustedOrInvalid: Array<{ item: KeyCandidate; until: number }> = [];

    for (const item of rotated) {
      const rec = this.ensureKeyRecord(item.slotId);
      if (rec.status === "ready" || rec.cooldownUntilMs <= now) {
        ready.push(item);
      } else if (rec.status === "rpm_cooldown") {
        rpmCooling.push({ item, until: rec.cooldownUntilMs });
      } else {
        exhaustedOrInvalid.push({ item, until: rec.cooldownUntilMs });
      }
    }

    rpmCooling.sort((a, b) => a.until - b.until);
    exhaustedOrInvalid.sort((a, b) => a.until - b.until);

    const minCooldownRemainingMs =
      ready.length > 0
        ? 0
        : rpmCooling.length > 0
          ? Math.max(0, rpmCooling[0].until - now)
          : exhaustedOrInvalid.length > 0
            ? Math.max(0, exhaustedOrInvalid[0].until - now)
            : 0;

    return {
      candidates: [
        ...ready,
        ...rpmCooling.map((x) => x.item),
        ...exhaustedOrInvalid.map((x) => x.item),
      ],
      nextRoundRobinIdx: (startIdx + 1) % all.length,
      minCooldownRemainingMs,
    };
  }

  recordAttempt(category: QuotaCategoryId, slotId: string) {
    this.rolloverDayIfNeeded();
    const rec = this.ensureKeyRecord(slotId);
    rec.requestsToday += 1;
    rec.lastUsedAt = new Date().toISOString();
    const cat = this.state.categories[category];
    cat.requests += 1;
    cat.lastUsedAt = rec.lastUsedAt;
    this.schedulePersist();
  }

  recordSuccess(params: {
    category: QuotaCategoryId;
    role: QuotaRole;
    slotId: string;
    model: string;
    promptTokens?: number;
    outputTokens?: number;
    itemsGenerated?: number;
  }) {
    this.rolloverDayIfNeeded();
    const nowIso = new Date().toISOString();
    const rec = this.ensureKeyRecord(params.slotId);
    rec.status = "ready";
    rec.cooldownUntilMs = 0;
    rec.consecutive429s = 0;
    rec.successesToday += 1;
    rec.lastErrorCode = null;
    rec.lastErrorText = null;
    rec.lastUsedAt = nowIso;

    const pTok = Math.max(0, Number(params.promptTokens) || 0);
    const oTok = Math.max(0, Number(params.outputTokens) || 0);
    rec.tokensToday += pTok + oTok;

    const cat = this.state.categories[params.category];
    cat.successes += 1;
    cat.promptTokens += pTok;
    cat.outputTokens += oTok;
    cat.itemsGenerated += Math.max(0, Number(params.itemsGenerated) || 0);
    cat.lastUsedAt = nowIso;
    cat.lastModel = params.model;

    this.pushEvent({
      at: nowIso,
      category: params.category,
      role: params.role,
      slotId: params.slotId,
      outcome: "ok",
      detail: `${params.model} (+${params.itemsGenerated || 1})`,
    });
    this.schedulePersist();
  }

  recordFailure(params: {
    category: QuotaCategoryId;
    role: QuotaRole;
    slotId: string;
    errText: string;
  }): { kind: "invalid" | "rpd" | "rpm" | "transient" | "other"; cooldownMs: number } {
    this.rolloverDayIfNeeded();
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const rec = this.ensureKeyRecord(params.slotId);
    const classified = classifyKeyError(params.errText);
    const cat = this.state.categories[params.category];

    rec.lastErrorCode = classified.code;
    rec.lastErrorText = sanitizeErrorSnippet(params.errText);
    rec.lastErrorAtMs = now;
    rec.lastUsedAt = nowIso;

    if (classified.kind === "invalid") {
      rec.status = "invalid";
      rec.cooldownUntilMs = now + classified.cooldownMs;
      cat.failures += 1;
      this.pushEvent({
        at: nowIso,
        category: params.category,
        role: params.role,
        slotId: params.slotId,
        outcome: "invalid",
        detail: "مفتاح غير صالح أو مرفوض (403)",
      });
    } else if (classified.kind === "rpd") {
      rec.status = "daily_exhausted";
      rec.cooldownUntilMs = now + classified.cooldownMs;
      rec.rateLimitsToday += 1;
      rec.consecutive429s += 1;
      cat.rateLimited += 1;
      cat.failures += 1;
      this.pushEvent({
        at: nowIso,
        category: params.category,
        role: params.role,
        slotId: params.slotId,
        outcome: "rpd",
        detail: "انتهت الحصة اليومية للمفتاح (RPD)",
      });
    } else if (classified.kind === "rpm") {
      rec.rateLimitsToday += 1;
      rec.consecutive429s += 1;
      cat.rateLimited += 1;
      if (rec.consecutive429s >= 4) {
        rec.status = "daily_exhausted";
        rec.cooldownUntilMs = getNextMidnightPacificMs(new Date(now));
        this.pushEvent({
          at: nowIso,
          category: params.category,
          role: params.role,
          slotId: params.slotId,
          outcome: "rpd",
          detail: "تكرار 429 — يُرجّح نفاد الحصة اليومية حتى التجديد",
        });
      } else {
        rec.status = "rpm_cooldown";
        rec.cooldownUntilMs = now + classified.cooldownMs;
        this.pushEvent({
          at: nowIso,
          category: params.category,
          role: params.role,
          slotId: params.slotId,
          outcome: "rpm",
          detail: `ضغط دقيقة (RPM) — تبريد ${Math.ceil(classified.cooldownMs / 1000)}ث`,
        });
      }
      cat.failures += 1;
    } else if (classified.kind === "transient") {
      // Upstream 503/504/deadline spikes reflect temporary model load, NOT key quota exhaustion.
      // Keep the key ready so fallback models can execute immediately without a false 0/N badge.
      cat.failures += 1;
      this.pushEvent({
        at: nowIso,
        category: params.category,
        role: params.role,
        slotId: params.slotId,
        outcome: "error",
        detail: `ضغط مؤقت على الخادم (${classified.code})`,
      });
    } else {
      cat.failures += 1;
      this.pushEvent({
        at: nowIso,
        category: params.category,
        role: params.role,
        slotId: params.slotId,
        outcome: "error",
        detail: rec.lastErrorText || "خطأ غير متوقع",
      });
    }

    this.schedulePersist();
    return { kind: classified.kind, cooldownMs: classified.cooldownMs };
  }

  private pushEvent(ev: QuotaStatusSnapshot["recentEvents"][number]) {
    this.state.recentEvents.unshift(ev);
    if (this.state.recentEvents.length > 25) {
      this.state.recentEvents = this.state.recentEvents.slice(0, 25);
    }
  }

  resetCooldowns(resetCounts = false) {
    this.rolloverDayIfNeeded();
    if (resetCounts) {
      this.state = {
        pacificDay: getPacificDayString(),
        keys: {},
        categories: createEmptyCategories(),
        recentEvents: [],
      };
    } else {
      for (const rec of Object.values(this.state.keys)) {
        rec.status = "ready";
        rec.cooldownUntilMs = 0;
        rec.consecutive429s = 0;
        rec.lastErrorCode = null;
        rec.lastErrorText = null;
      }
    }
    this.schedulePersist();
  }

  getSnapshot(): QuotaStatusSnapshot {
    this.rolloverDayIfNeeded();
    const now = Date.now();
    const nextResetMs = getNextMidnightPacificMs(new Date(now));
    const uniqueSlotIds = new Set<string>();
    const roles: QuotaRole[] = ["ai", "tts", "vision"];
    const pools = {} as Record<QuotaRole, QuotaPoolSummary>;

    for (const role of roles) {
      const candidates = this.getPoolCandidates(role);
      const keys: QuotaKeySlotStatus[] = [];
      let dedicatedKeys = 0;
      let sharedKeys = 0;
      let readyKeys = 0;
      let cooldownKeys = 0;
      let dailyExhaustedKeys = 0;
      let invalidKeys = 0;
      let minCooldownRemainingSec = 0;
      let requestsToday = 0;
      let successesToday = 0;
      let tokensToday = 0;
      let recent429KeysCount = 0;

      candidates.forEach((cand, idx) => {
        uniqueSlotIds.add(cand.slotId);
        if (cand.source === "dedicated" || cand.source === "both") dedicatedKeys++;
        if (cand.source === "shared" || cand.source === "both") sharedKeys++;

        const rec = this.ensureKeyRecord(cand.slotId);
        const cooldownRemainingSec =
          rec.status !== "ready" && rec.cooldownUntilMs > now
            ? Math.ceil((rec.cooldownUntilMs - now) / 1000)
            : 0;

        if (rec.status === "ready") readyKeys++;
        else if (rec.status === "rpm_cooldown") {
          cooldownKeys++;
          if (minCooldownRemainingSec === 0 || cooldownRemainingSec < minCooldownRemainingSec) {
            minCooldownRemainingSec = cooldownRemainingSec;
          }
        } else if (rec.status === "daily_exhausted") {
          dailyExhaustedKeys++;
        } else if (rec.status === "invalid") {
          invalidKeys++;
        }

        if (rec.rateLimitsToday > 0 && now - rec.lastErrorAtMs < 120_000) {
          recent429KeysCount++;
        }

        requestsToday += rec.requestsToday;
        successesToday += rec.successesToday;
        tokensToday += rec.tokensToday;

        keys.push({
          slotId: cand.slotId,
          index: idx + 1,
          source: cand.source,
          status: rec.status,
          cooldownRemainingSec,
          requestsToday: rec.requestsToday,
          successesToday: rec.successesToday,
          rateLimitsToday: rec.rateLimitsToday,
          tokensToday: rec.tokensToday,
          lastErrorCode: rec.lastErrorCode,
          lastErrorText: rec.lastErrorText,
          lastUsedAt: rec.lastUsedAt,
        });
      });

      const rpdPerProject = ESTIMATED_RPD_PER_PROJECT[role];
      const activePoolKeys = Math.max(0, candidates.length - invalidKeys);
      const suspectedSharedProject = recent429KeysCount >= 2;
      // If keys appear to share one project, effective RPD is closer to 1 project; otherwise sum across usable keys
      const effectiveUnits = suspectedSharedProject
        ? Math.min(1, activePoolKeys)
        : Math.max(0, activePoolKeys - dailyExhaustedKeys);
      const estimatedTotalRpd = suspectedSharedProject
        ? activePoolKeys > 0
          ? rpdPerProject
          : 0
        : activePoolKeys * rpdPerProject;
      const roleCatUsed = Object.values(this.state.categories)
        .filter((c) => c.role === role)
        .reduce((sum, c) => sum + c.requests, 0);
      const estimatedRemainingRpd =
        dailyExhaustedKeys >= activePoolKeys && activePoolKeys > 0
          ? 0
          : Math.max(0, effectiveUnits * rpdPerProject - roleCatUsed);

      pools[role] = {
        role,
        label: POOL_LABELS[role],
        totalKeys: candidates.length,
        dedicatedKeys,
        sharedKeys,
        readyKeys,
        cooldownKeys,
        dailyExhaustedKeys,
        invalidKeys,
        minCooldownRemainingSec,
        requestsToday,
        successesToday,
        tokensToday,
        estimatedRpdPerProject: rpdPerProject,
        estimatedTotalRpd,
        estimatedRemainingRpd,
        suspectedSharedProject,
        keys,
      };
    }

    const totalConfiguredSlots =
      pools.ai.totalKeys + pools.tts.totalKeys + pools.vision.totalKeys;

    return {
      pacificDay: this.state.pacificDay,
      nextDailyResetIso: new Date(nextResetMs).toISOString(),
      msUntilDailyReset: Math.max(0, nextResetMs - now),
      uniqueKeysCount: uniqueSlotIds.size,
      totalConfiguredSlots,
      pools,
      categories: this.state.categories,
      recentEvents: this.state.recentEvents,
    };
  }
}

export const quotaTracker = new ServerQuotaTracker();
