export interface StageMetric {
  stage: string;
  durationMs: number;
  apiCalls: number;
  cacheHits: number;
  retries: number;
  ok: boolean;
  note?: string;
}

export interface ProductionTelemetryReport {
  runId: string;
  startedAt: string;
  completedAt: string;
  totalDurationMs: number;
  totalApiCalls: number;
  totalCacheHits: number;
  totalRetries: number;
  renderMs: number;
  exportMs: number;
  stages: StageMetric[];
}

/**
 * Deterministic fast hash (FNV-1a 32-bit hex) safe across both Node and browser environments.
 */
export function stableContentHash(input: unknown): string {
  const str = typeof input === "string" ? input : JSON.stringify(input ?? "");
  let h1 = 2166136261;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 2246822507);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

/**
 * Bounded TTL cache for successful stage outputs so retries and re-runs NEVER re-request
 * identical lesson outlines, math verifications, geometry solves, or TTS audio clips.
 */
export class StageResultCache<T = unknown> {
  private map = new Map<string, { value: T; expiresAtMs: number; hits: number }>();
  private maxEntries: number;
  private defaultTtlMs: number;
  public hits = 0;
  public misses = 0;

  constructor(options?: { maxEntries?: number; defaultTtlMs?: number }) {
    this.maxEntries = options?.maxEntries ?? 250;
    this.defaultTtlMs = options?.defaultTtlMs ?? 6 * 60 * 60 * 1000; // 6 hours
  }

  makeKey(namespace: string, payload: unknown): string {
    return `${namespace}:${stableContentHash(payload)}`;
  }

  get(key: string): T | undefined {
    const entry = this.map.get(key);
    if (!entry) {
      this.misses++;
      return undefined;
    }
    if (Date.now() > entry.expiresAtMs) {
      this.map.delete(key);
      this.misses++;
      return undefined;
    }
    entry.hits++;
    this.hits++;
    return entry.value;
  }

  set(key: string, value: T, ttlMs?: number): void {
    if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(key, {
      value,
      expiresAtMs: Date.now() + (ttlMs ?? this.defaultTtlMs),
      hits: 0,
    });
  }

  async getOrCompute(key: string, compute: () => Promise<T>, ttlMs?: number): Promise<{ value: T; cached: boolean }> {
    const existing = this.get(key);
    if (existing !== undefined) {
      return { value: existing, cached: true };
    }
    const fresh = await compute();
    this.set(key, fresh, ttlMs);
    return { value: fresh, cached: false };
  }

  clear(): void {
    this.map.clear();
    this.hits = 0;
    this.misses = 0;
  }

  size(): number {
    return this.map.size;
  }
}

/**
 * Tracks real timing, API calls, cache hits, retries, render time, and export time per production run.
 */
export class ProductionTelemetryTracker {
  private runId: string;
  private startMs: number;
  private startedAt: string;
  private stages: StageMetric[] = [];
  private renderMs = 0;
  private exportMs = 0;

  constructor(runId?: string) {
    this.startMs = Date.now();
    this.startedAt = new Date(this.startMs).toISOString();
    this.runId = runId || `run_${this.startMs}`;
  }

  recordStage(metric: StageMetric): void {
    this.stages.push(metric);
  }

  recordRenderMs(ms: number): void {
    this.renderMs = Math.max(0, Math.round(ms));
  }

  recordExportMs(ms: number): void {
    this.exportMs = Math.max(0, Math.round(ms));
  }

  async measureStage<T>(
    stage: string,
    fn: (ctx: { addApiCall: (n?: number) => void; addCacheHit: (n?: number) => void; addRetry: (n?: number) => void }) => Promise<T>
  ): Promise<T> {
    const t0 = Date.now();
    let apiCalls = 0;
    let cacheHits = 0;
    let retries = 0;
    try {
      const result = await fn({
        addApiCall: (n = 1) => {
          apiCalls += n;
        },
        addCacheHit: (n = 1) => {
          cacheHits += n;
        },
        addRetry: (n = 1) => {
          retries += n;
        },
      });
      this.stages.push({
        stage,
        durationMs: Math.max(0, Date.now() - t0),
        apiCalls,
        cacheHits,
        retries,
        ok: true,
      });
      return result;
    } catch (err) {
      this.stages.push({
        stage,
        durationMs: Math.max(0, Date.now() - t0),
        apiCalls,
        cacheHits,
        retries,
        ok: false,
        note: err instanceof Error ? err.message.slice(0, 160) : String(err).slice(0, 160),
      });
      throw err;
    }
  }

  buildReport(): ProductionTelemetryReport {
    const nowMs = Date.now();
    return {
      runId: this.runId,
      startedAt: this.startedAt,
      completedAt: new Date(nowMs).toISOString(),
      totalDurationMs: Math.max(0, nowMs - this.startMs),
      totalApiCalls: this.stages.reduce((s, m) => s + m.apiCalls, 0),
      totalCacheHits: this.stages.reduce((s, m) => s + m.cacheHits, 0),
      totalRetries: this.stages.reduce((s, m) => s + m.retries, 0),
      renderMs: this.renderMs,
      exportMs: this.exportMs,
      stages: [...this.stages],
    };
  }
}

/**
 * Safely runs independent tasks in parallel with bounded concurrency, preserving output order
 * and honoring AbortSignal.
 */
export async function runBoundedParallel<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  options?: { signal?: AbortSignal; staggerMs?: number }
): Promise<Array<{ ok: true; value: R } | { ok: false; error: unknown }>> {
  if (items.length === 0) return [];
  const cap = Math.max(1, Math.min(8, Math.floor(concurrency), items.length));
  const results: Array<{ ok: true; value: R } | { ok: false; error: unknown }> = new Array(items.length);
  let cursor = 0;

  const runners = Array.from({ length: cap }, async (_, slot) => {
    if (options?.staggerMs && slot > 0) {
      await new Promise((r) => setTimeout(r, slot * options.staggerMs!));
    }
    while (!options?.signal?.aborted) {
      const idx = cursor++;
      if (idx >= items.length) break;
      try {
        const value = await worker(items[idx], idx);
        results[idx] = { ok: true, value };
      } catch (error) {
        results[idx] = { ok: false, error };
      }
    }
  });

  await Promise.all(runners);
  return results;
}

export const lessonStageCache = new StageResultCache({ maxEntries: 200 });
export const ttsResultCache = new StageResultCache<{ audioBase64: string; mimeType: string; durationSec: number }>({
  maxEntries: 150,
  defaultTtlMs: 12 * 60 * 60 * 1000,
});
