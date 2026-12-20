export type JobStatus =
  | "QUEUED"
  | "RUNNING"
  | "PAUSED"
  | "WAITING_NETWORK"
  | "RETRYING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type JobType =
  | "lesson_production"
  | "tts_generation"
  | "video_export"
  | "cloud_sync"
  | "app_update";

export type NotificationChannelId =
  | "video_production"
  | "video_export"
  | "completed_jobs"
  | "errors_and_retries"
  | "cloud_sync"
  | "app_updates"
  | "system_alerts";

export type NotificationEventType =
  | "job_started"
  | "job_progress"
  | "script_done"
  | "scenes_done"
  | "tts_done"
  | "export_started"
  | "export_progress"
  | "video_completed"
  | "stage_failed"
  | "job_retrying"
  | "offline"
  | "back_online"
  | "quota_exhausted"
  | "sync_completed"
  | "update_available"
  | "update_downloaded";

export type NotificationActionType =
  | "open"
  | "pause"
  | "resume"
  | "cancel"
  | "retry"
  | "preview"
  | "share";

export interface PipelineStageDefinition {
  stage: number;
  key: string;
  arLabel: string;
  enLabel: string;
  weight: number;
  channelId: NotificationChannelId;
  executionMode: "server_or_local" | "webview_required" | "native_or_local";
  timeoutMs: number;
}

/**
 * 14-stage production pipeline with explicit execution honesty:
 * - Stages 1..10 & 13..14 can execute reliably in backend Node worker / headless context.
 * - Stages 11..12 (Canvas2D / MediaRecorder / Web Audio frame render) require an active WebView
 *   unless a native renderer is introduced.
 */
export const PRODUCTION_STAGES: PipelineStageDefinition[] = [
  { stage: 1, key: "analyze_request", arLabel: "تحليل الطلب الرياضي", enLabel: "Analyze request", weight: 4, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 25_000 },
  { stage: 2, key: "lesson_plan", arLabel: "إعداد خطة الدرس", enLabel: "Build lesson plan", weight: 8, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 60_000 },
  { stage: 3, key: "math_verification", arLabel: "التحقق الرياضي", enLabel: "Verify math", weight: 6, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 30_000 },
  { stage: 4, key: "create_scenes", arLabel: "توليد المشاهد والسيناريو", enLabel: "Create scenes", weight: 12, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 90_000 },
  { stage: 5, key: "geometry_diagrams", arLabel: "بناء الرسومات الهندسية", enLabel: "Build geometry diagrams", weight: 7, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 45_000 },
  { stage: 6, key: "equations", arLabel: "تنسيق المعادلات والخطوات", enLabel: "Format equations", weight: 5, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 30_000 },
  { stage: 7, key: "motion_transitions", arLabel: "ضبط الحركات والانتقالات", enLabel: "Configure motion", weight: 4, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 25_000 },
  { stage: 8, key: "tts_audio", arLabel: "توليد التعليق الصوتي", enLabel: "Generate TTS audio", weight: 16, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 180_000 },
  { stage: 9, key: "audio_scene_sync", arLabel: "مزامنة الصوت مع المشاهد", enLabel: "Sync audio & scenes", weight: 4, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 30_000 },
  { stage: 10, key: "qa_check", arLabel: "فحص الجودة النهائي", enLabel: "Quality assurance check", weight: 4, channelId: "video_production", executionMode: "server_or_local", timeoutMs: 30_000 },
  { stage: 11, key: "video_build", arLabel: "تصيير وبناء الفيديو", enLabel: "Render video frames", weight: 20, channelId: "video_export", executionMode: "webview_required", timeoutMs: 600_000 },
  { stage: 12, key: "export_file", arLabel: "تصدير ملف الفيديو", enLabel: "Export video file", weight: 5, channelId: "video_export", executionMode: "webview_required", timeoutMs: 120_000 },
  { stage: 13, key: "integrity_check", arLabel: "التحقق من سلامة الملف", enLabel: "Verify file integrity", weight: 3, channelId: "video_export", executionMode: "native_or_local", timeoutMs: 30_000 },
  { stage: 14, key: "save_and_notify", arLabel: "الحفظ وإشعار المستخدم", enLabel: "Save & notify", weight: 2, channelId: "completed_jobs", executionMode: "native_or_local", timeoutMs: 30_000 },
];

export const TOTAL_STAGE_WEIGHT = PRODUCTION_STAGES.reduce((sum, s) => sum + s.weight, 0);

export interface JobCheckpoint {
  lastCompletedStage: number;
  completedStageKeys: string[];
  completedSceneIndices?: number[];
  stageArtifacts?: Record<string, unknown>;
  /** Saved timestamp of last durable checkpoint */
  savedAt: string;
  /** Whether a WebView-bound stage is waiting for foreground app open */
  awaitingWebView?: boolean;
  /** Fingerprint of request inputs to enforce idempotency */
  idempotencyKey?: string;
}

export interface JobErrorDetails {
  code: string;
  message: string;
  stage: number;
  retryable: boolean;
  httpStatus?: number;
  isQuotaExhausted?: boolean;
  timestamp: string;
}

export interface ProductionJob {
  jobId: string;
  projectId: string;
  projectTitle: string;
  userId: string | null;
  jobType: JobType;
  currentStage: number; // 1..14
  stageLabel: string;
  status: JobStatus;
  progress: number; // 0..100 strictly derived from real stage/scene weights
  completedScenes: number;
  totalScenes: number;
  createdAt: string;
  startedAt?: string;
  updatedAt: string;
  completedAt?: string;
  retryCount: number;
  maxRetries: number;
  nextRetryAt?: string;
  checkpoint: JobCheckpoint;
  errorDetails?: JobErrorDetails;
  outputPath?: string;
  outputBytes?: number;
  etaSec?: number;
  source: "local" | "server";
  serverJobId?: string;
}

export interface NotificationRecord {
  id: string;
  eventType: NotificationEventType;
  channelId: NotificationChannelId;
  title: string;
  body: string;
  projectId?: string;
  jobId?: string;
  actionUrl?: string;
  read: boolean;
  createdAt: string;
  dedupKey?: string;
}

export interface NotificationChannelSpec {
  id: NotificationChannelId;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  importance: 2 | 3 | 4 | 5;
  sound: boolean;
  vibration: boolean;
}

export const NOTIFICATION_CHANNELS: NotificationChannelSpec[] = [
  {
    id: "video_production",
    nameAr: "إنتاج الفيديوهات",
    nameEn: "Video Production",
    descriptionAr: "تقدم مراحل إعداد الدرس والسيناريو والصوت",
    descriptionEn: "Progress updates for lesson plan, scenes, and TTS audio",
    importance: 2,
    sound: false,
    vibration: false,
  },
  {
    id: "video_export",
    nameAr: "تصدير الفيديو",
    nameEn: "Video Export",
    descriptionAr: "حالة تصيير وتصدير ملف الفيديو",
    descriptionEn: "Video rendering and export progress",
    importance: 2,
    sound: false,
    vibration: false,
  },
  {
    id: "completed_jobs",
    nameAr: "اكتمال المهام",
    nameEn: "Completed Jobs",
    descriptionAr: "إشعار فوري عند جاهزية الفيديو وتأكيد سلامة الملف",
    descriptionEn: "Alerts when videos are ready and verified",
    importance: 4,
    sound: true,
    vibration: true,
  },
  {
    id: "errors_and_retries",
    nameAr: "الأخطاء وإعادة المحاولة",
    nameEn: "Errors & Retries",
    descriptionAr: "تنبيهات تعثر مرحلة أو استنفاد الحصة أو إعادة المحاولة",
    descriptionEn: "Alerts on stage failure, quota limits, or retries",
    importance: 4,
    sound: true,
    vibration: true,
  },
  {
    id: "cloud_sync",
    nameAr: "المزامنة السحابية",
    nameEn: "Cloud Sync",
    descriptionAr: "إشعارات حفظ ومزامنة المشاريع مع حسابك",
    descriptionEn: "Notifications for cloud project sync",
    importance: 2,
    sound: false,
    vibration: false,
  },
  {
    id: "app_updates",
    nameAr: "تحديثات التطبيق",
    nameEn: "App Updates",
    descriptionAr: "تنبيه عند توفر إصدار جديد أو اكتمال تحميله",
    descriptionEn: "Alerts when a new app version is available or downloaded",
    importance: 3,
    sound: true,
    vibration: false,
  },
  {
    id: "system_alerts",
    nameAr: "تنبيهات النظام",
    nameEn: "System Alerts",
    descriptionAr: "انقطاع وعودة الإنترنت وإدارة البطارية والموارد",
    descriptionEn: "Connectivity, battery, and resource alerts",
    importance: 3,
    sound: false,
    vibration: false,
  },
];

export interface JobAndNotificationSettings {
  notificationsEnabled: boolean;
  notifyCompletion: boolean;
  notifyProgress: boolean;
  notifyFailures: boolean;
  notifyUpdates: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  wifiOnlyProduction: boolean;
  maxConcurrentJobs: number; // 1..4
  autoResumeIncomplete: boolean;
  keepScreenAwakeExport: boolean;
  language: "ar" | "en";
}

export const DEFAULT_JOB_SETTINGS: JobAndNotificationSettings = {
  notificationsEnabled: true,
  notifyCompletion: true,
  notifyProgress: true,
  notifyFailures: true,
  notifyUpdates: true,
  soundEnabled: true,
  vibrationEnabled: true,
  wifiOnlyProduction: false,
  maxConcurrentJobs: 1,
  autoResumeIncomplete: true,
  keepScreenAwakeExport: true,
  language: "ar",
};

export interface DeepLinkPayload {
  route: "project" | "jobs" | "updates" | "export";
  projectId?: string;
  jobId?: string;
  action?: NotificationActionType;
}

export function getStageDef(stageNum: number): PipelineStageDefinition {
  const idx = Math.max(0, Math.min(PRODUCTION_STAGES.length - 1, Math.floor(stageNum) - 1));
  return PRODUCTION_STAGES[idx];
}

/**
 * Deterministic positive 31-bit integer ID per job so Android updates one notification in-place.
 */
export function getJobNotificationId(jobId: string): number {
  let hash = 2166136261;
  const src = String(jobId || "default_job");
  for (let i = 0; i < src.length; i++) {
    hash ^= src.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Keep in [10000, 2147480000] to avoid reserved system/service IDs (e.g. 1..999)
  return 10000 + ((hash >>> 0) % 2147470000);
}

export function isTerminalStatus(status: JobStatus): boolean {
  return status === "COMPLETED" || status === "CANCELLED" || status === "FAILED";
}

export function isActiveStatus(status: JobStatus): boolean {
  return status === "RUNNING" || status === "QUEUED" || status === "RETRYING" || status === "WAITING_NETWORK";
}

/**
 * Computes real weighted progress percentage from completed stages + current stage fraction (0..1).
 * Never returns fake increments above what completed work justifies.
 */
export function calculateStageProgress(
  currentStage: number,
  stageFraction = 0,
  lastCompletedStage = 0
): number {
  const clampedFraction = Math.max(0, Math.min(1, Number.isFinite(stageFraction) ? stageFraction : 0));
  let completedWeight = 0;
  for (const s of PRODUCTION_STAGES) {
    if (s.stage <= lastCompletedStage) {
      completedWeight += s.weight;
    } else if (s.stage === currentStage && s.stage > lastCompletedStage) {
      completedWeight += s.weight * clampedFraction;
    }
  }
  return Math.max(0, Math.min(100, Math.round((completedWeight / TOTAL_STAGE_WEIGHT) * 100)));
}

/**
 * Estimates ETA in seconds only when real progress >= 5% and elapsed >= 3s.
 * Returns undefined when unreliable.
 */
export function estimateEtaSeconds(startedAtIso: string | undefined, progressPct: number, nowMs = Date.now()): number | undefined {
  if (!startedAtIso || !Number.isFinite(progressPct) || progressPct < 5 || progressPct >= 100) {
    return undefined;
  }
  const startedMs = Date.parse(startedAtIso);
  if (!Number.isFinite(startedMs) || startedMs >= nowMs) return undefined;
  const elapsedSec = (nowMs - startedMs) / 1000;
  if (elapsedSec < 3) return undefined;
  const remaining = Math.round((elapsedSec * (100 - progressPct)) / progressPct);
  return Math.max(1, Math.min(86400, remaining));
}

export function formatDurationCompact(sec: number | undefined, lang: "ar" | "en" = "ar"): string {
  if (sec === undefined || !Number.isFinite(sec) || sec <= 0) return lang === "en" ? "—" : "—";
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return lang === "en" ? `${h}h ${m}m` : `${h}س ${m}د`;
  if (m > 0) return lang === "en" ? `${m}m ${s}s` : `${m}د ${s}ث`;
  return lang === "en" ? `${s}s` : `${s}ث`;
}

/**
 * Exponential backoff with deterministic cap. Honors server Retry-After hint when provided.
 */
export function computeBackoffDelayMs(
  retryCount: number,
  options?: { baseMs?: number; maxMs?: number; retryAfterMs?: number; jitterRatio?: number; randomVal?: number }
): number {
  const baseMs = options?.baseMs ?? 2000;
  const maxMs = options?.maxMs ?? 120_000;
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, retryCount - 1)));
  const hinted = options?.retryAfterMs && options.retryAfterMs > 0 ? Math.min(maxMs, options.retryAfterMs) : 0;
  const raw = Math.max(exp, hinted);
  const jitterRatio = options?.jitterRatio ?? 0.15;
  const r = options?.randomVal ?? Math.random();
  const jitter = (r * 2 - 1) * jitterRatio * raw;
  return Math.max(500, Math.min(maxMs, Math.round(raw + jitter)));
}

/**
 * Classifies errors into transient/retryable vs permanent without falsely flagging transient 429/503 as key exhaustion.
 */
export function classifyJobError(
  err: unknown,
  stage: number
): JobErrorDetails {
  const nowIso = new Date().toISOString();
  const rawMsg = err instanceof Error ? err.message : String(err || "UNKNOWN_ERROR");
  const lower = rawMsg.toLowerCase();

  let httpStatus: number | undefined;
  const statusMatch = rawMsg.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  if (statusMatch) httpStatus = Number(statusMatch[1]);

  if (lower.includes("export_cancelled") || lower.includes("job_cancelled") || lower.includes("aborted")) {
    return { code: "CANCELLED", message: rawMsg, stage, retryable: false, httpStatus, timestamp: nowIso };
  }
  if (lower.includes("all_keys_exhausted") || lower.includes("daily quota") || lower.includes("429_rpd") || lower.includes("quota_exhausted")) {
    return {
      code: "QUOTA_EXHAUSTED",
      message: rawMsg,
      stage,
      retryable: false,
      httpStatus: 429,
      isQuotaExhausted: true,
      timestamp: nowIso,
    };
  }
  if (httpStatus === 429 || lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("429_rpm")) {
    return { code: "RATE_LIMIT_TRANSIENT", message: rawMsg, stage, retryable: true, httpStatus: 429, timestamp: nowIso };
  }
  if (httpStatus === 503 || httpStatus === 504 || httpStatus === 502 || httpStatus === 408 || lower.includes("unavailable") || lower.includes("overloaded") || lower.includes("timeout")) {
    return { code: "SERVER_TRANSIENT", message: rawMsg, stage, retryable: true, httpStatus: httpStatus ?? 503, timestamp: nowIso };
  }
  if (lower.includes("network") || lower.includes("failed to fetch") || lower.includes("offline") || lower.includes("econnreset") || lower.includes("enotfound")) {
    return { code: "NETWORK_OFFLINE", message: rawMsg, stage, retryable: true, timestamp: nowIso };
  }
  if (httpStatus === 401 || httpStatus === 403 || lower.includes("api key not valid") || lower.includes("permission_denied")) {
    return { code: "AUTH_OR_KEY_ERROR", message: rawMsg, stage, retryable: false, httpStatus: httpStatus ?? 403, timestamp: nowIso };
  }
  return { code: "STAGE_FAILED", message: rawMsg, stage, retryable: false, httpStatus, timestamp: nowIso };
}

export function getAllowedActionsForJob(status: JobStatus): NotificationActionType[] {
  switch (status) {
    case "RUNNING":
      return ["open", "pause", "cancel"];
    case "QUEUED":
    case "WAITING_NETWORK":
    case "RETRYING":
      return ["open", "pause", "cancel"];
    case "PAUSED":
      return ["open", "resume", "cancel"];
    case "FAILED":
      return ["open", "retry", "cancel"];
    case "COMPLETED":
      return ["open", "preview", "share"];
    case "CANCELLED":
      return ["open", "retry"];
  }
}

export function buildDeepLinkPayload(params: {
  jobId?: string;
  projectId?: string;
  action?: NotificationActionType;
  route?: DeepLinkPayload["route"];
}): DeepLinkPayload {
  const route = params.route ?? (params.projectId ? "project" : "jobs");
  return {
    route,
    ...(params.projectId ? { projectId: String(params.projectId) } : {}),
    ...(params.jobId ? { jobId: String(params.jobId) } : {}),
    ...(params.action ? { action: params.action } : {}),
  };
}

export function parseDeepLinkPayload(raw: unknown): DeepLinkPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const routeRaw = String(obj.route || "");
  const route: DeepLinkPayload["route"] =
    routeRaw === "project" || routeRaw === "jobs" || routeRaw === "updates" || routeRaw === "export"
      ? routeRaw
      : obj.projectId
        ? "project"
        : "jobs";
  const actionRaw = typeof obj.action === "string" ? obj.action : "";
  const validActions: NotificationActionType[] = ["open", "pause", "resume", "cancel", "retry", "preview", "share"];
  const action = validActions.includes(actionRaw as NotificationActionType)
    ? (actionRaw as NotificationActionType)
    : undefined;
  return {
    route,
    ...(typeof obj.projectId === "string" && obj.projectId.trim() ? { projectId: obj.projectId.trim() } : {}),
    ...(typeof obj.jobId === "string" && obj.jobId.trim() ? { jobId: obj.jobId.trim() } : {}),
    ...(action ? { action } : {}),
  };
}

export function getStatusLabel(status: JobStatus, lang: "ar" | "en" = "ar"): string {
  const map: Record<JobStatus, { ar: string; en: string }> = {
    QUEUED: { ar: "في قائمة الانتظار", en: "Queued" },
    RUNNING: { ar: "قيد التنفيذ", en: "Running" },
    PAUSED: { ar: "متوقف مؤقتاً", en: "Paused" },
    WAITING_NETWORK: { ar: "بانتظار الشبكة", en: "Waiting for network" },
    RETRYING: { ar: "إعادة المحاولة", en: "Retrying" },
    COMPLETED: { ar: "مكتمل", en: "Completed" },
    FAILED: { ar: "فشل", en: "Failed" },
    CANCELLED: { ar: "ملغي", en: "Cancelled" },
  };
  return map[status][lang];
}
