import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { classifyKeyError, parseRetryDelayMs } from "./serverQuota.ts";
import {
  calculateStageProgress,
  computeBackoffDelayMs,
  getStageDef,
  isTerminalStatus,
  type JobType,
  type ProductionJob,
} from "./src/engine/jobTypes.ts";

const FIREBASE_PROJECT_ID = "gen-lang-client-0600220559";
const GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let cachedCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAtMs > now) {
    return cachedCerts.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) throw new Error("AUTH_CERTS_FETCH_FAILED");
  const cc = res.headers.get("cache-control") || "";
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.min(3600 * 6, Math.max(300, Number(maxAgeMatch[1]))) : 1800;
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAtMs: now + ttlSec * 1000 };
  return certs;
}

/**
 * Verifies a Firebase Auth Bearer ID token without requiring IAM/service account keys.
 */
export async function verifyFirebaseBearerToken(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const [headB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headB64, "base64url").toString("utf8")) as { alg?: string; kid?: string };
    if (header.alg !== "RS256" || !header.kid) return null;

    const certs = await fetchGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headB64}.${payloadB64}`);
    verifier.end();
    const sig = Buffer.from(sigB64, "base64url");
    if (!verifier.verify(cert, sig)) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      aud?: string;
      iss?: string;
      exp?: number;
      iat?: number;
      sub?: string;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || payload.sub.length > 128) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) return null;

    return payload.sub;
  } catch {
    return null;
  }
}

export interface ServerJobCreateInput {
  userId: string;
  projectId: string;
  projectTitle: string;
  jobType: JobType;
  totalScenes?: number;
  idempotencyKey?: string;
  checkpoint?: Partial<ProductionJob["checkpoint"]>;
}

/**
 * Persistent JSON file-backed server job store for cloud/background production jobs.
 * Uses atomic temp-file writes to avoid corruption and restores in-progress jobs as PAUSED
 * on server restart so no job is ever stuck claiming to be RUNNING.
 */
export class ServerJobStore {
  private filePath: string;
  private jobs = new Map<string, ProductionJob>();
  private loaded = false;

  constructor(customPath?: string) {
    this.filePath =
      customPath ||
      process.env.JOBS_STORE_PATH?.trim() ||
      path.join(os.tmpdir(), "mathcraft_server_jobs_v1.json");
  }

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, "utf8");
      const list = JSON.parse(raw) as ProductionJob[];
      if (!Array.isArray(list)) return;
      for (const item of list) {
        if (!item?.jobId) continue;
        // Restore crashed RUNNING jobs cleanly as PAUSED from their last checkpoint
        if (item.status === "RUNNING") {
          item.status = "PAUSED";
          item.stageLabel = `${getStageDef(item.currentStage).arLabel} (تمت الاستعادة بعد إعادة التشغيل)`;
          item.updatedAt = new Date().toISOString();
        }
        this.jobs.set(item.jobId, item);
      }
    } catch {
      // Start clean if file corrupted
    }
  }

  private persist(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      const data = JSON.stringify(Array.from(this.jobs.values()).slice(-500));
      fs.writeFileSync(tmp, data, "utf8");
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Keep in-memory state if read-only fs
    }
  }

  createJob(input: ServerJobCreateInput): { job: ProductionJob; deduplicated: boolean } {
    this.ensureLoaded();
    if (input.idempotencyKey) {
      for (const existing of this.jobs.values()) {
        if (
          existing.userId === input.userId &&
          existing.checkpoint?.idempotencyKey === input.idempotencyKey &&
          !isTerminalStatus(existing.status)
        ) {
          return { job: existing, deduplicated: true };
        }
      }
    }
    const nowIso = new Date().toISOString();
    const jobId = `sjob_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const lastCompleted = Math.max(0, Math.min(14, Number(input.checkpoint?.lastCompletedStage) || 0));
    const currentStage = Math.min(14, lastCompleted + 1);
    const job: ProductionJob = {
      jobId,
      projectId: String(input.projectId || "proj_unknown").slice(0, 128),
      projectTitle: String(input.projectTitle || "مشروع رياضيات").slice(0, 300),
      userId: input.userId,
      jobType: input.jobType,
      currentStage,
      stageLabel: getStageDef(currentStage).arLabel,
      status: "QUEUED",
      progress: calculateStageProgress(currentStage, 0, lastCompleted),
      completedScenes: 0,
      totalScenes: Math.max(0, Math.min(500, Number(input.totalScenes) || 0)),
      createdAt: nowIso,
      updatedAt: nowIso,
      retryCount: 0,
      maxRetries: 3,
      checkpoint: {
        lastCompletedStage: lastCompleted,
        completedStageKeys: Array.isArray(input.checkpoint?.completedStageKeys)
          ? input.checkpoint!.completedStageKeys.slice(0, 20)
          : [],
        savedAt: nowIso,
        idempotencyKey: input.idempotencyKey,
        awaitingWebView: Boolean(input.checkpoint?.awaitingWebView),
      },
      source: "server",
      serverJobId: jobId,
    };
    this.jobs.set(jobId, job);
    this.persist();
    return { job, deduplicated: false };
  }

  listForUser(userId: string): ProductionJob[] {
    this.ensureLoaded();
    return Array.from(this.jobs.values())
      .filter((j) => j.userId === userId)
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }

  getForUser(userId: string, jobId: string): ProductionJob | null {
    this.ensureLoaded();
    const job = this.jobs.get(jobId);
    if (!job || job.userId !== userId) return null;
    return job;
  }

  transitionForUser(
    userId: string,
    jobId: string,
    action: "pause" | "resume" | "cancel" | "retry"
  ): ProductionJob | null {
    this.ensureLoaded();
    const job = this.jobs.get(jobId);
    if (!job || job.userId !== userId) return null;
    if (job.status === "COMPLETED") return job;

    const nowIso = new Date().toISOString();
    if (action === "pause") {
      job.status = "PAUSED";
      job.stageLabel = "متوقف مؤقتاً";
    } else if (action === "cancel") {
      job.status = "CANCELLED";
      job.stageLabel = "تم الإلغاء";
    } else if (action === "resume" || action === "retry") {
      const nextStage = Math.min(14, Math.max(1, (job.checkpoint.lastCompletedStage || 0) + 1));
      job.status = "QUEUED";
      job.currentStage = nextStage;
      job.stageLabel = getStageDef(nextStage).arLabel;
      job.errorDetails = undefined;
      job.nextRetryAt = undefined;
    }
    job.updatedAt = nowIso;
    this.jobs.set(jobId, job);
    this.persist();
    return job;
  }

  recordServerError(userId: string, jobId: string, stage: number, errText: string): ProductionJob | null {
    this.ensureLoaded();
    const job = this.jobs.get(jobId);
    if (!job || job.userId !== userId) return null;

    // Reuse existing quota classification from serverQuota.ts — no duplicate logic!
    const cls = classifyKeyError(errText);
    const retryAfterMs = parseRetryDelayMs(errText);
    const isQuotaExhausted = cls.kind === "rpd";
    const isRetryable = cls.kind === "rpm" || cls.kind === "transient";

    if (isRetryable && job.retryCount < job.maxRetries) {
      job.retryCount += 1;
      const delay = computeBackoffDelayMs(job.retryCount, { retryAfterMs });
      job.status = "RETRYING";
      job.nextRetryAt = new Date(Date.now() + delay).toISOString();
      job.stageLabel = `إعادة محاولة (${job.retryCount}/${job.maxRetries})`;
    } else {
      job.status = "FAILED";
      job.stageLabel = isQuotaExhausted ? "استنفدت حصة API اليومية" : `فشل في المرحلة ${stage}`;
    }

    job.errorDetails = {
      code: isQuotaExhausted ? "QUOTA_EXHAUSTED" : cls.kind.toUpperCase(),
      message: errText.slice(0, 600),
      stage,
      retryable: isRetryable,
      isQuotaExhausted,
      timestamp: new Date().toISOString(),
    };
    job.updatedAt = new Date().toISOString();
    this.jobs.set(jobId, job);
    this.persist();
    return job;
  }
}

export const serverJobStore = new ServerJobStore();
