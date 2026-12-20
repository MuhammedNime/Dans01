import {
  DEFAULT_JOB_SETTINGS,
  calculateStageProgress,
  classifyJobError,
  computeBackoffDelayMs,
  estimateEtaSeconds,
  getStageDef,
  isActiveStatus,
  isTerminalStatus,
  type JobAndNotificationSettings,
  type JobCheckpoint,
  type JobErrorDetails,
  type JobStatus,
  type JobType,
  type NotificationRecord,
  type ProductionJob,
} from "./jobTypes.ts";

const DB_NAME = "math_shorts_studio_jobs_db";
const DB_VERSION = 1;
const STORE_JOBS = "jobs";
const STORE_NOTIFICATIONS = "notifications";
const STORE_SETTINGS = "settings";
const SETTINGS_KEY = "job_notification_settings";

export interface JobStorageAdapter {
  loadJobs(): Promise<ProductionJob[]>;
  saveJob(job: ProductionJob): Promise<void>;
  deleteJob(jobId: string): Promise<void>;
  loadNotifications(): Promise<NotificationRecord[]>;
  saveNotification(rec: NotificationRecord): Promise<void>;
  deleteNotification(id: string): Promise<void>;
  loadSettings(): Promise<JobAndNotificationSettings | null>;
  saveSettings(settings: JobAndNotificationSettings): Promise<void>;
}

/**
 * In-memory fallback used in Node tests / restricted contexts without IndexedDB.
 */
export class InMemoryJobStorage implements JobStorageAdapter {
  private jobs = new Map<string, ProductionJob>();
  private notifications = new Map<string, NotificationRecord>();
  private settings: JobAndNotificationSettings | null = null;

  async loadJobs(): Promise<ProductionJob[]> {
    return Array.from(this.jobs.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async saveJob(job: ProductionJob): Promise<void> {
    this.jobs.set(job.jobId, structuredClone(job));
  }
  async deleteJob(jobId: string): Promise<void> {
    this.jobs.delete(jobId);
  }
  async loadNotifications(): Promise<NotificationRecord[]> {
    return Array.from(this.notifications.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async saveNotification(rec: NotificationRecord): Promise<void> {
    this.notifications.set(rec.id, structuredClone(rec));
  }
  async deleteNotification(id: string): Promise<void> {
    this.notifications.delete(id);
  }
  async loadSettings(): Promise<JobAndNotificationSettings | null> {
    return this.settings ? { ...this.settings } : null;
  }
  async saveSettings(settings: JobAndNotificationSettings): Promise<void> {
    this.settings = { ...settings };
  }
}

class IndexedDbJobStorage implements JobStorageAdapter {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_JOBS)) {
          db.createObjectStore(STORE_JOBS, { keyPath: "jobId" });
        }
        if (!db.objectStoreNames.contains(STORE_NOTIFICATIONS)) {
          db.createObjectStore(STORE_NOTIFICATIONS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  private async getAll<T>(storeName: string): Promise<T[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  }

  private async put(storeName: string, value: unknown): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private async del(storeName: string, key: string): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async loadJobs(): Promise<ProductionJob[]> {
    const list = await this.getAll<ProductionJob>(STORE_JOBS);
    return list.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }
  async saveJob(job: ProductionJob): Promise<void> {
    await this.put(STORE_JOBS, job);
  }
  async deleteJob(jobId: string): Promise<void> {
    await this.del(STORE_JOBS, jobId);
  }
  async loadNotifications(): Promise<NotificationRecord[]> {
    const list = await this.getAll<NotificationRecord>(STORE_NOTIFICATIONS);
    return list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  }
  async saveNotification(rec: NotificationRecord): Promise<void> {
    await this.put(STORE_NOTIFICATIONS, rec);
  }
  async deleteNotification(id: string): Promise<void> {
    await this.del(STORE_NOTIFICATIONS, id);
  }
  async loadSettings(): Promise<JobAndNotificationSettings | null> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, "readonly");
      const req = tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY);
      req.onsuccess = () => resolve(req.result?.value ?? null);
      req.onerror = () => reject(req.error);
    });
  }
  async saveSettings(settings: JobAndNotificationSettings): Promise<void> {
    await this.put(STORE_SETTINGS, { key: SETTINGS_KEY, value: settings });
  }
}

export interface JobManagerHooks {
  onJobChanged?: (job: ProductionJob, previousStatus?: JobStatus) => void;
  onJobDeleted?: (jobId: string) => void;
  onNotificationAdded?: (rec: NotificationRecord) => void;
  onSettingsChanged?: (settings: JobAndNotificationSettings) => void;
}

export interface CreateJobInput {
  jobId?: string;
  projectId: string;
  projectTitle: string;
  userId: string | null;
  jobType: JobType;
  totalScenes?: number;
  initialStage?: number;
  maxRetries?: number;
  idempotencyKey?: string;
  source?: "local" | "server";
  serverJobId?: string;
}

function generateJobId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `job_${Date.now()}_${rand}`;
}

export class ProductionJobManager {
  private storage: JobStorageAdapter;
  private jobs = new Map<string, ProductionJob>();
  private notifications: NotificationRecord[] = [];
  private settings: JobAndNotificationSettings = { ...DEFAULT_JOB_SETTINGS };
  private listeners = new Set<() => void>();
  private hooks: JobManagerHooks = {};
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private executionLocks = new Set<string>();
  private recentDedupKeys = new Map<string, number>();

  constructor(storage?: JobStorageAdapter) {
    if (storage) {
      this.storage = storage;
    } else if (typeof indexedDB !== "undefined") {
      this.storage = new IndexedDbJobStorage();
    } else {
      this.storage = new InMemoryJobStorage();
    }
  }

  setHooks(hooks: JobManagerHooks): void {
    this.hooks = { ...this.hooks, ...hooks };
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const fn of this.listeners) {
      try {
        fn();
      } catch {
        // Keep other listeners running
      }
    }
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      try {
        const [loadedJobs, loadedNotifs, loadedSettings] = await Promise.all([
          this.storage.loadJobs().catch(() => []),
          this.storage.loadNotifications().catch(() => []),
          this.storage.loadSettings().catch(() => null),
        ]);
        for (const job of loadedJobs) {
          // On cold restart, any job left marked RUNNING without an active executor
          // becomes PAUSED (resumable from checkpoint) so UI never shows fake live progress.
          const restored: ProductionJob =
            job.status === "RUNNING"
              ? {
                  ...job,
                  status: "PAUSED",
                  stageLabel: `${getStageDef(job.currentStage).arLabel} (جاهز للاستئناف)`,
                  updatedAt: new Date().toISOString(),
                }
              : job;
          this.jobs.set(restored.jobId, restored);
          if (restored !== job) {
            await this.storage.saveJob(restored).catch(() => {});
          }
        }
        this.notifications = loadedNotifs.slice(0, 200);
        if (loadedSettings) {
          this.settings = { ...DEFAULT_JOB_SETTINGS, ...loadedSettings };
        }
      } finally {
        this.initialized = true;
        this.emit();
      }
    })();
    return this.initPromise;
  }

  getJobs(userId?: string | null): ProductionJob[] {
    const all = Array.from(this.jobs.values());
    const filtered =
      userId === undefined
        ? all
        : all.filter((j) => j.userId === null || j.userId === userId);
    return filtered.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }

  getJob(jobId: string): ProductionJob | undefined {
    return this.jobs.get(jobId);
  }

  getActiveJobsCount(userId?: string | null): number {
    return this.getJobs(userId).filter((j) => j.status === "RUNNING").length;
  }

  canStartAnotherJob(userId?: string | null): boolean {
    return this.getActiveJobsCount(userId) < Math.max(1, Math.min(4, this.settings.maxConcurrentJobs));
  }

  getNotifications(): NotificationRecord[] {
    return this.notifications.slice();
  }

  getUnreadCount(): number {
    return this.notifications.filter((n) => !n.read).length;
  }

  getSettings(): JobAndNotificationSettings {
    return { ...this.settings };
  }

  async updateSettings(patch: Partial<JobAndNotificationSettings>): Promise<JobAndNotificationSettings> {
    await this.init();
    const maxConcurrent =
      patch.maxConcurrentJobs !== undefined
        ? Math.max(1, Math.min(4, Math.floor(patch.maxConcurrentJobs)))
        : this.settings.maxConcurrentJobs;
    this.settings = {
      ...this.settings,
      ...patch,
      maxConcurrentJobs: maxConcurrent,
    };
    await this.storage.saveSettings(this.settings).catch(() => {});
    this.hooks.onSettingsChanged?.(this.getSettings());
    this.emit();
    return this.getSettings();
  }

  /**
   * Creates a job idempotently: if an active/queued job with the same idempotencyKey
   * already exists, returns that job instead of creating a duplicate & risking double billing.
   */
  async createJob(input: CreateJobInput): Promise<{ job: ProductionJob; deduplicated: boolean }> {
    await this.init();
    if (input.idempotencyKey) {
      for (const existing of this.jobs.values()) {
        if (
          existing.checkpoint?.idempotencyKey === input.idempotencyKey &&
          existing.userId === input.userId &&
          !isTerminalStatus(existing.status)
        ) {
          return { job: existing, deduplicated: true };
        }
      }
    }

    const nowIso = new Date().toISOString();
    const initialStage = Math.max(1, Math.min(14, input.initialStage ?? 1));
    const stageDef = getStageDef(initialStage);
    const job: ProductionJob = {
      jobId: input.jobId || generateJobId(),
      projectId: input.projectId,
      projectTitle: input.projectTitle.trim() || "مشروع رياضيات",
      userId: input.userId ?? null,
      jobType: input.jobType,
      currentStage: initialStage,
      stageLabel: this.settings.language === "en" ? stageDef.enLabel : stageDef.arLabel,
      status: "QUEUED",
      progress: calculateStageProgress(initialStage, 0, Math.max(0, initialStage - 1)),
      completedScenes: 0,
      totalScenes: Math.max(0, input.totalScenes ?? 0),
      createdAt: nowIso,
      updatedAt: nowIso,
      retryCount: 0,
      maxRetries: Math.max(0, Math.min(10, input.maxRetries ?? 3)),
      checkpoint: {
        lastCompletedStage: Math.max(0, initialStage - 1),
        completedStageKeys: [],
        completedSceneIndices: [],
        stageArtifacts: {},
        savedAt: nowIso,
        idempotencyKey: input.idempotencyKey,
      },
      source: input.source ?? "local",
      serverJobId: input.serverJobId,
    };

    this.jobs.set(job.jobId, job);
    await this.storage.saveJob(job).catch(() => {});
    this.hooks.onJobChanged?.(job);
    this.emit();
    return { job, deduplicated: false };
  }

  /**
   * Acquires an exclusive in-process lock for executing a job so duplicate runners never double-bill.
   */
  acquireLock(jobId: string): boolean {
    if (this.executionLocks.has(jobId)) return false;
    this.executionLocks.add(jobId);
    return true;
  }

  releaseLock(jobId: string): void {
    this.executionLocks.delete(jobId);
  }

  async updateJob(
    jobId: string,
    patch: Partial<Omit<ProductionJob, "jobId" | "createdAt">>
  ): Promise<ProductionJob | undefined> {
    await this.init();
    const prev = this.jobs.get(jobId);
    if (!prev) return undefined;

    const nowIso = new Date().toISOString();
    const nextStage = patch.currentStage !== undefined ? Math.max(1, Math.min(14, patch.currentStage)) : prev.currentStage;
    const nextStatus: JobStatus = patch.status ?? prev.status;
    const startedAt =
      patch.startedAt ??
      prev.startedAt ??
      (nextStatus === "RUNNING" ? nowIso : undefined);
    const nextProgress =
      patch.progress !== undefined
        ? Math.max(0, Math.min(100, Math.round(patch.progress)))
        : prev.progress;
    const nextEta =
      patch.etaSec !== undefined
        ? patch.etaSec
        : nextStatus === "RUNNING"
          ? estimateEtaSeconds(startedAt, nextProgress)
          : undefined;

    const updated: ProductionJob = {
      ...prev,
      ...patch,
      currentStage: nextStage,
      status: nextStatus,
      startedAt,
      progress: nextStatus === "COMPLETED" ? 100 : nextProgress,
      etaSec: nextStatus === "COMPLETED" || isTerminalStatus(nextStatus) ? undefined : nextEta,
      completedAt: nextStatus === "COMPLETED" ? patch.completedAt ?? nowIso : prev.completedAt,
      updatedAt: nowIso,
      checkpoint: patch.checkpoint
        ? { ...prev.checkpoint, ...patch.checkpoint, savedAt: patch.checkpoint.savedAt || nowIso }
        : prev.checkpoint,
    };

    this.jobs.set(jobId, updated);
    await this.storage.saveJob(updated).catch(() => {});
    this.hooks.onJobChanged?.(updated, prev.status);
    this.emit();
    return updated;
  }

  async saveCheckpoint(
    jobId: string,
    stageNum: number,
    stageKey: string,
    artifact?: unknown,
    completedSceneIndices?: number[]
  ): Promise<ProductionJob | undefined> {
    const prev = this.jobs.get(jobId);
    if (!prev) return undefined;
    const prevKeys = new Set(prev.checkpoint.completedStageKeys || []);
    prevKeys.add(stageKey);
    const nextLast = Math.max(prev.checkpoint.lastCompletedStage || 0, stageNum);
    const nextArtifacts = {
      ...(prev.checkpoint.stageArtifacts || {}),
      ...(artifact !== undefined ? { [stageKey]: artifact } : {}),
    };
    const nextCheckpoint: JobCheckpoint = {
      ...prev.checkpoint,
      lastCompletedStage: nextLast,
      completedStageKeys: Array.from(prevKeys),
      completedSceneIndices: completedSceneIndices ?? prev.checkpoint.completedSceneIndices,
      stageArtifacts: nextArtifacts,
      savedAt: new Date().toISOString(),
    };
    const nextStage = Math.min(14, nextLast + 1);
    return this.updateJob(jobId, {
      currentStage: stageNum >= 14 ? 14 : nextStage,
      stageLabel:
        this.settings.language === "en"
          ? getStageDef(stageNum).enLabel
          : getStageDef(stageNum).arLabel,
      progress: calculateStageProgress(stageNum, 1, nextLast),
      checkpoint: nextCheckpoint,
      errorDetails: undefined,
    });
  }

  async markWaitingNetwork(jobId: string): Promise<ProductionJob | undefined> {
    return this.updateJob(jobId, {
      status: "WAITING_NETWORK",
      stageLabel:
        this.settings.language === "en"
          ? "Waiting for network connection"
          : "بانتظار توفر اتصال بالإنترنت",
    });
  }

  async pauseJob(jobId: string): Promise<ProductionJob | undefined> {
    const prev = this.jobs.get(jobId);
    if (!prev || isTerminalStatus(prev.status)) return prev;
    return this.updateJob(jobId, {
      status: "PAUSED",
      stageLabel: this.settings.language === "en" ? "Paused" : "متوقف مؤقتاً",
    });
  }

  async resumeJob(jobId: string): Promise<ProductionJob | undefined> {
    const prev = this.jobs.get(jobId);
    if (!prev) return undefined;
    if (prev.status === "COMPLETED") return prev;
    const resumeStage = Math.min(14, Math.max(1, (prev.checkpoint.lastCompletedStage || 0) + 1));
    return this.updateJob(jobId, {
      status: "QUEUED",
      currentStage: resumeStage,
      stageLabel:
        this.settings.language === "en"
          ? getStageDef(resumeStage).enLabel
          : getStageDef(resumeStage).arLabel,
      errorDetails: undefined,
      nextRetryAt: undefined,
    });
  }

  async cancelJob(jobId: string): Promise<ProductionJob | undefined> {
    const prev = this.jobs.get(jobId);
    if (!prev || prev.status === "COMPLETED") return prev;
    return this.updateJob(jobId, {
      status: "CANCELLED",
      stageLabel: this.settings.language === "en" ? "Cancelled" : "تم الإلغاء",
    });
  }

  /**
   * Handles stage errors with exponential backoff for transient errors (429/503/504/network).
   * Enforces maxRetries so infinite retry loops never happen.
   */
  async recordStageFailure(
    jobId: string,
    stage: number,
    err: unknown,
    retryAfterMs?: number
  ): Promise<{ job?: ProductionJob; willRetry: boolean; delayMs?: number; error: JobErrorDetails }> {
    const prev = this.jobs.get(jobId);
    const error = classifyJobError(err, stage);
    if (!prev) return { willRetry: false, error };

    if (error.code === "CANCELLED") {
      const cancelled = await this.cancelJob(jobId);
      return { job: cancelled, willRetry: false, error };
    }

    const canRetry = error.retryable && prev.retryCount < prev.maxRetries;
    if (canRetry) {
      const nextRetryCount = prev.retryCount + 1;
      const delayMs = computeBackoffDelayMs(nextRetryCount, { retryAfterMs });
      const nextRetryAt = new Date(Date.now() + delayMs).toISOString();
      const job = await this.updateJob(jobId, {
        status: error.code === "NETWORK_OFFLINE" ? "WAITING_NETWORK" : "RETRYING",
        retryCount: nextRetryCount,
        nextRetryAt,
        errorDetails: error,
        stageLabel:
          this.settings.language === "en"
            ? `Retrying (${nextRetryCount}/${prev.maxRetries})`
            : `إعادة محاولة (${nextRetryCount}/${prev.maxRetries})`,
      });
      return { job, willRetry: true, delayMs, error };
    }

    const job = await this.updateJob(jobId, {
      status: "FAILED",
      errorDetails: error,
      nextRetryAt: undefined,
      stageLabel:
        this.settings.language === "en"
          ? `Failed at stage ${stage}`
          : `فشل في المرحلة ${stage}`,
    });
    return { job, willRetry: false, error };
  }

  async deleteJob(jobId: string): Promise<void> {
    await this.init();
    this.jobs.delete(jobId);
    await this.storage.deleteJob(jobId).catch(() => {});
    this.hooks.onJobDeleted?.(jobId);
    this.emit();
  }

  async mergeServerJobs(serverJobs: ProductionJob[]): Promise<void> {
    await this.init();
    let changed = false;
    for (const sJob of serverJobs) {
      const existing = this.jobs.get(sJob.jobId);
      if (!existing || sJob.updatedAt > existing.updatedAt) {
        this.jobs.set(sJob.jobId, sJob);
        await this.storage.saveJob(sJob).catch(() => {});
        changed = true;
      }
    }
    if (changed) this.emit();
  }

  /**
   * Adds a notification to persistent history with time-window deduplication.
   */
  async addNotification(rec: Omit<NotificationRecord, "id" | "createdAt" | "read">): Promise<NotificationRecord | null> {
    await this.init();
    const dedupKey = rec.dedupKey || `${rec.eventType}:${rec.jobId || ""}:${rec.projectId || ""}`;
    const nowMs = Date.now();
    const lastMs = this.recentDedupKeys.get(dedupKey);
    // Deduplicate identical non-progress events within 8 seconds; progress updates within 1.5s
    const minWindowMs = rec.eventType === "job_progress" || rec.eventType === "export_progress" ? 1500 : 8000;
    if (lastMs && nowMs - lastMs < minWindowMs) {
      return null;
    }
    this.recentDedupKeys.set(dedupKey, nowMs);
    if (this.recentDedupKeys.size > 500) {
      const cutoff = nowMs - 60_000;
      for (const [k, t] of this.recentDedupKeys.entries()) {
        if (t < cutoff) this.recentDedupKeys.delete(k);
      }
    }

    const full: NotificationRecord = {
      ...rec,
      id: `notif_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      read: false,
      createdAt: new Date(nowMs).toISOString(),
      dedupKey,
    };

    // Keep persistent inbox bounded (max 150 entries)
    this.notifications.unshift(full);
    if (this.notifications.length > 150) {
      const removed = this.notifications.splice(150);
      for (const old of removed) {
        await this.storage.deleteNotification(old.id).catch(() => {});
      }
    }
    await this.storage.saveNotification(full).catch(() => {});
    this.hooks.onNotificationAdded?.(full);
    this.emit();
    return full;
  }

  async markNotificationRead(id: string): Promise<void> {
    await this.init();
    const target = this.notifications.find((n) => n.id === id);
    if (!target || target.read) return;
    target.read = true;
    await this.storage.saveNotification(target).catch(() => {});
    this.emit();
  }

  async markAllNotificationsRead(): Promise<void> {
    await this.init();
    let changed = false;
    for (const n of this.notifications) {
      if (!n.read) {
        n.read = true;
        changed = true;
        await this.storage.saveNotification(n).catch(() => {});
      }
    }
    if (changed) this.emit();
  }

  async clearNotifications(): Promise<void> {
    await this.init();
    const old = this.notifications.splice(0, this.notifications.length);
    for (const n of old) {
      await this.storage.deleteNotification(n.id).catch(() => {});
    }
    this.emit();
  }

  getResumableJobs(userId?: string | null): ProductionJob[] {
    return this.getJobs(userId).filter(
      (j) =>
        (j.status === "PAUSED" || j.status === "WAITING_NETWORK" || j.status === "QUEUED") &&
        isActiveStatus(j.status) || j.status === "PAUSED"
    );
  }
}

export const jobManager = new ProductionJobManager();
