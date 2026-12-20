import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BatteryCharging,
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  Clock,
  FolderOpen,
  Layers,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Square,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { backgroundBridge, isNativeAndroid } from "../engine/backgroundBridge";
import { jobManager } from "../engine/jobManager";
import {
  formatDurationCompact,
  getStatusLabel,
  type DeepLinkPayload,
  type JobAndNotificationSettings,
  type JobStatus,
  type NotificationRecord,
  type ProductionJob,
} from "../engine/jobTypes";
import { notificationService } from "../engine/notificationService";

interface JobsCenterModalProps {
  open: boolean;
  initialTab?: "jobs" | "notifications" | "settings";
  userId: string | null;
  onClose: () => void;
  onOpenProject: (projectId: string, jobId?: string) => void;
  onPreviewVideo?: (job: ProductionJob) => void;
  onRetryJob?: (job: ProductionJob) => void;
  onCancelJob?: (job: ProductionJob) => void;
  onPauseJob?: (job: ProductionJob) => void;
  onResumeJob?: (job: ProductionJob) => void;
}

type JobFilter = "all" | "active" | "paused" | "completed" | "failed";

function statusBadgeClass(status: JobStatus): string {
  switch (status) {
    case "RUNNING":
      return "bg-sky-50 text-sky-800 border-sky-200";
    case "QUEUED":
    case "RETRYING":
      return "bg-indigo-50 text-indigo-800 border-indigo-200";
    case "WAITING_NETWORK":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "PAUSED":
      return "bg-slate-100 text-slate-700 border-slate-300";
    case "COMPLETED":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "FAILED":
      return "bg-rose-50 text-rose-800 border-rose-200";
    case "CANCELLED":
      return "bg-slate-100 text-slate-500 border-slate-200";
  }
}

export function JobsCenterModal({
  open,
  initialTab = "jobs",
  userId,
  onClose,
  onOpenProject,
  onPreviewVideo,
  onRetryJob,
  onCancelJob,
  onPauseJob,
  onResumeJob,
}: JobsCenterModalProps) {
  const [tab, setTab] = useState<"jobs" | "notifications" | "settings">(initialTab);
  const [filter, setFilter] = useState<JobFilter>("all");
  const [jobs, setJobs] = useState<ProductionJob[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [settings, setSettings] = useState<JobAndNotificationSettings>(jobManager.getSettings());
  const [permStatus, setPermStatus] = useState<{ granted: boolean; status: string }>({
    granted: notificationService.getPermissionGranted(),
    status: "unknown",
  });
  const [fcmServerInfo, setFcmServerInfo] = useState<{ configured: boolean; projectId?: string | null } | null>(null);
  const [networkState, setNetworkState] = useState(notificationService.getNetworkState());

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    const sync = () => {
      setJobs(jobManager.getJobs(userId));
      setNotifications(jobManager.getNotifications());
      setSettings(jobManager.getSettings());
      setNetworkState(notificationService.getNetworkState());
    };
    sync();
    const unsub = jobManager.subscribe(sync);
    return unsub;
  }, [userId, open]);

  useEffect(() => {
    if (!open) return;
    backgroundBridge.getPermissionStatus().then(setPermStatus).catch(() => {});
    fetch("/api/fcm/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.configured === "boolean") setFcmServerInfo(d);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const lang = settings.language;
  const isEn = lang === "en";
  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredJobs = jobs.filter((j) => {
    if (filter === "active") {
      return j.status === "RUNNING" || j.status === "QUEUED" || j.status === "RETRYING" || j.status === "WAITING_NETWORK";
    }
    if (filter === "paused") return j.status === "PAUSED";
    if (filter === "completed") return j.status === "COMPLETED";
    if (filter === "failed") return j.status === "FAILED" || j.status === "CANCELLED";
    return true;
  });

  const handleToggle = async (key: keyof JobAndNotificationSettings, val: boolean) => {
    const next = await jobManager.updateSettings({ [key]: val });
    setSettings(next);
    await backgroundBridge.syncPreferences(next);
  };

  const handleRequestPerm = async () => {
    const res = await notificationService.requestPermission();
    setPermStatus(res);
  };

  const handleOpenNotif = async (rec: NotificationRecord) => {
    await jobManager.markNotificationRead(rec.id);
    if (rec.projectId) {
      onOpenProject(rec.projectId, rec.jobId);
      onClose();
    } else if (rec.jobId) {
      setTab("jobs");
    }
  };

  const handleDeepAction = async (action: DeepLinkPayload["action"], job: ProductionJob) => {
    if (action === "pause") {
      if (onPauseJob) onPauseJob(job);
      else await jobManager.pauseJob(job.jobId);
    } else if (action === "resume") {
      if (onResumeJob) onResumeJob(job);
      else await jobManager.resumeJob(job.jobId);
    } else if (action === "cancel") {
      if (onCancelJob) onCancelJob(job);
      else await jobManager.cancelJob(job.jobId);
    } else if (action === "retry") {
      if (onRetryJob) onRetryJob(job);
      else await jobManager.resumeJob(job.jobId);
    } else if (action === "open") {
      onOpenProject(job.projectId, job.jobId);
      onClose();
    }
  };

  const activeCount = jobs.filter((j) =>
    ["RUNNING", "QUEUED", "RETRYING", "WAITING_NETWORK"].includes(j.status)
  ).length;

  return (
    <div
      dir={isEn ? "ltr" : "rtl"}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-2 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="h-5 w-5 shrink-0 text-sky-600" />
            <h2 className="truncate text-base font-extrabold text-slate-900">
              {isEn ? "Production Jobs & Notifications" : "مركز المهام والإشعارات"}
            </h2>
            <span
              className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                networkState.online
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {networkState.online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {networkState.online ? (networkState.isWifi ? "Wi-Fi" : isEn ? "Online" : "متصل") : isEn ? "Offline" : "غير متصل"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close" : "إغلاق"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-slate-100 bg-slate-50 p-1.5">
          <button
            type="button"
            onClick={() => setTab("jobs")}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
              tab === "jobs" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:bg-white/60"
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? "Jobs" : "المهام"}</span>
            {activeCount > 0 && (
              <span className="rounded-md bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {activeCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("notifications")}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
              tab === "notifications" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:bg-white/60"
            }`}
          >
            <Bell className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? "Alerts" : "الإشعارات"}</span>
            {unreadCount > 0 && (
              <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("settings")}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
              tab === "settings" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:bg-white/60"
            }`}
          >
            <Settings className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? "Settings" : "الإعدادات"}</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {tab === "jobs" && (
            <div className="space-y-3">
              {/* Filter chips */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["all", isEn ? "All" : "الكل"],
                    ["active", isEn ? "Active" : "النشطة"],
                    ["paused", isEn ? "Paused" : "المتوقفة"],
                    ["completed", isEn ? "Done" : "المكتملة"],
                    ["failed", isEn ? "Failed" : "المتعثرة"],
                  ] as Array<[JobFilter, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilter(id)}
                    className={`min-h-[34px] rounded-xl border px-3 text-xs font-bold transition ${
                      filter === id
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {filteredJobs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs font-semibold text-slate-500">
                  {isEn
                    ? "No production jobs in this view yet."
                    : "لا توجد مهام إنتاج في هذه القائمة حالياً."}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredJobs.map((job) => {
                    const elapsedSec = job.startedAt
                      ? Math.max(0, Math.round((Date.now() - Date.parse(job.startedAt)) / 1000))
                      : undefined;
                    return (
                      <div
                        key={job.jobId}
                        className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-extrabold text-slate-900">
                              {job.projectTitle}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500">
                              <span>
                                {isEn ? `Stage ${job.currentStage}/14` : `المرحلة ${job.currentStage}/14`}
                              </span>
                              <span>•</span>
                              <span>{job.stageLabel}</span>
                              {job.totalScenes > 0 && (
                                <>
                                  <span>•</span>
                                  <span>
                                    {job.completedScenes}/{job.totalScenes}{" "}
                                    {isEn ? "scenes" : "مشهد"}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${statusBadgeClass(
                              job.status
                            )}`}
                          >
                            {getStatusLabel(job.status, lang)}
                          </span>
                        </div>

                        {/* Progress bar */}
                        <div className="mt-2.5">
                          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                            <span className="font-mono-num">{job.progress}%</span>
                            <div className="flex items-center gap-2 text-slate-500">
                              {elapsedSec !== undefined && job.status === "RUNNING" && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock className="h-3 w-3" />
                                  {formatDurationCompact(elapsedSec, lang)}
                                </span>
                              )}
                              {job.etaSec !== undefined && job.status === "RUNNING" && (
                                <span>
                                  {isEn
                                    ? `ETA ${formatDurationCompact(job.etaSec, "en")}`
                                    : `المتبقي ~${formatDurationCompact(job.etaSec, "ar")}`}
                                </span>
                              )}
                              {job.retryCount > 0 && (
                                <span>
                                  {isEn
                                    ? `Retries ${job.retryCount}/${job.maxRetries}`
                                    : `محاولة ${job.retryCount}/${job.maxRetries}`}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all ${
                                job.status === "FAILED"
                                  ? "bg-rose-500"
                                  : job.status === "COMPLETED"
                                    ? "bg-emerald-500"
                                    : job.status === "PAUSED"
                                      ? "bg-slate-400"
                                      : "bg-sky-600"
                              }`}
                              style={{ width: `${Math.max(0, Math.min(100, job.progress))}%` }}
                            />
                          </div>
                        </div>

                        {job.errorDetails && (
                          <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] font-semibold text-rose-800 break-words">
                            <div className="flex items-center gap-1 font-extrabold">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>{job.errorDetails.code}</span>
                            </div>
                            <p className="mt-0.5 opacity-90">{job.errorDetails.message}</p>
                          </div>
                        )}

                        {job.checkpoint?.awaitingWebView && job.status === "PAUSED" && (
                          <div className="mt-2 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900">
                            {isEn
                              ? "Checkpoint saved. Video frame rendering needs the app open on screen."
                              : "تم حفظ نقطة الاستئناف. تصيير إطارات الفيديو يتطلب إبقاء التطبيق مفتوحاً."}
                          </div>
                        )}

                        {/* Controls */}
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeepAction("open", job)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            <span>{isEn ? "Open" : "فتح المشروع"}</span>
                          </button>

                          {job.status === "RUNNING" && (
                            <button
                              type="button"
                              onClick={() => handleDeepAction("pause", job)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                            >
                              <Pause className="h-3.5 w-3.5" />
                              <span>{isEn ? "Pause" : "إيقاف مؤقت"}</span>
                            </button>
                          )}

                          {(job.status === "PAUSED" || job.status === "WAITING_NETWORK") && (
                            <button
                              type="button"
                              onClick={() => handleDeepAction("resume", job)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>{isEn ? "Resume" : "استئناف"}</span>
                            </button>
                          )}

                          {(job.status === "FAILED" || job.status === "CANCELLED") && (
                            <button
                              type="button"
                              onClick={() => handleDeepAction("retry", job)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>{isEn ? "Retry" : "إعادة المحاولة"}</span>
                            </button>
                          )}

                          {job.status === "COMPLETED" && onPreviewVideo && (
                            <button
                              type="button"
                              onClick={() => {
                                onPreviewVideo(job);
                                onClose();
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{isEn ? "Preview" : "معاينة"}</span>
                            </button>
                          )}

                          {(job.status === "RUNNING" ||
                            job.status === "QUEUED" ||
                            job.status === "RETRYING" ||
                            job.status === "WAITING_NETWORK" ||
                            job.status === "PAUSED") && (
                            <button
                              type="button"
                              onClick={() => handleDeepAction("cancel", job)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
                            >
                              <Square className="h-3 w-3" />
                              <span>{isEn ? "Cancel" : "إلغاء"}</span>
                            </button>
                          )}

                          {(job.status === "COMPLETED" || job.status === "FAILED" || job.status === "CANCELLED") && (
                            <button
                              type="button"
                              onClick={() => void jobManager.deleteJob(job.jobId)}
                              aria-label={isEn ? "Delete" : "حذف"}
                              className="inline-flex min-h-[34px] items-center justify-center rounded-xl border border-slate-200 bg-white px-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === "notifications" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-600">
                  {unreadCount > 0
                    ? isEn
                      ? `${unreadCount} unread notifications`
                      : `${unreadCount} إشعار غير مقروء`
                    : isEn
                      ? "All caught up"
                      : "لا توجد إشعارات غير مقروءة"}
                </div>
                <div className="flex items-center gap-1.5">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void jobManager.markAllNotificationsRead()}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>{isEn ? "Mark read" : "تحديد الكل كمقروء"}</span>
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void jobManager.clearNotifications()}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isEn ? "Clear" : "مسح"}</span>
                    </button>
                  )}
                </div>
              </div>

              {notifications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs font-semibold text-slate-500">
                  {isEn ? "No notification history yet." : "سجل الإشعارات فارغ حالياً."}
                </div>
              ) : (
                <div className="space-y-2">
                  {notifications.map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => void handleOpenNotif(rec)}
                      className={`w-full rounded-2xl border p-3 text-start transition ${
                        rec.read
                          ? "border-slate-200 bg-white hover:bg-slate-50"
                          : "border-sky-200 bg-sky-50/70 hover:bg-sky-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900">{rec.title}</div>
                          <div className="mt-0.5 text-[11px] font-medium text-slate-600 break-words">
                            {rec.body}
                          </div>
                        </div>
                        {!rec.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-sky-600" />}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold text-slate-400">
                        <span>{rec.channelId}</span>
                        <span>{new Date(rec.createdAt).toLocaleString(isEn ? "en-US" : "ar")}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "settings" && (
            <div className="space-y-3">
              {/* OS Permission Banner */}
              <div
                className={`rounded-2xl border p-3 ${
                  permStatus.granted
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    {permStatus.granted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                    <span>
                      {permStatus.granted
                        ? isEn
                          ? "System notifications enabled"
                          : "إذن الإشعارات مفعّل"
                        : isEn
                          ? "System notifications disabled or awaiting approval"
                          : "إذن الإشعارات غير مفعّل بعد"}
                    </span>
                  </div>
                  {!permStatus.granted && (
                    <button
                      type="button"
                      onClick={() => void handleRequestPerm()}
                      className="min-h-[34px] rounded-xl bg-amber-600 px-3 text-xs font-bold text-white hover:bg-amber-700"
                    >
                      {isEn ? "Allow" : "تفعيل الإذن"}
                    </button>
                  )}
                </div>
              </div>

              {/* Language */}
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 p-3">
                <span className="text-xs font-bold text-slate-800">
                  {isEn ? "Notification language" : "لغة الإشعارات"}
                </span>
                <div className="flex gap-1">
                  {(["ar", "en"] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() =>
                        void jobManager.updateSettings({ language: code }).then((s) => {
                          setSettings(s);
                          void backgroundBridge.syncPreferences(s);
                        })
                      }
                      className={`min-h-[32px] rounded-lg px-3 text-xs font-bold ${
                        settings.language === code
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {code === "ar" ? "العربية" : "English"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles */}
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                {(
                  [
                    ["notificationsEnabled", isEn ? "Master notifications" : "تفعيل الإشعارات", isEn ? "Turn all alerts on or off" : "التحكم العام بجميع الإشعارات"],
                    ["notifyCompletion", isEn ? "Completion alerts" : "إشعارات اكتمال الفيديو", isEn ? "Notify when export is verified" : "تنبيه فوري بعد التحقق من سلامة الملف"],
                    ["notifyProgress", isEn ? "Progress notifications" : "إشعارات التقدم المستمرة", isEn ? "Show live stage & scene progress" : "عرض المرحلة والنسبة وعدد المشاهد"],
                    ["notifyFailures", isEn ? "Failure & retry alerts" : "إشعارات الأخطاء وإعادة المحاولة", isEn ? "Alert on failures or quota limits" : "تنبيه عند فشل مرحلة أو استنفاد الحصة"],
                    ["notifyUpdates", isEn ? "App update alerts" : "إشعارات تحديثات التطبيق", isEn ? "Notify on new GitHub releases" : "تنبيه عند توفر إصدار جديد على GitHub"],
                    ["soundEnabled", isEn ? "Notification sound" : "صوت الإشعارات", isEn ? "Play sound for high-priority alerts" : "تشغيل الصوت للتنبيهات المهمة"],
                    ["vibrationEnabled", isEn ? "Vibration" : "الاهتزاز", isEn ? "Vibrate on completed/failed alerts" : "اهتزاز عند الاكتمال أو الفشل"],
                    ["wifiOnlyProduction", isEn ? "Wi-Fi only production" : "الإنتاج عبر Wi-Fi فقط", isEn ? "Pause cloud tasks on cellular data" : "تعليق المهام السحابية عند استخدام البيانات"],
                    ["autoResumeIncomplete", isEn ? "Auto-resume incomplete jobs" : "استئناف المهام تلقائياً", isEn ? "Resume from last checkpoint on launch" : "متابعة آخر نقطة حفظ عند فتح التطبيق"],
                    ["keepScreenAwakeExport", isEn ? "Keep screen awake during export" : "منع إطفاء الشاشة أثناء التصدير", isEn ? "Helps prevent WebView render stalls" : "يحمي تصيير الفيديو من توقف WebView"],
                  ] as Array<[keyof JobAndNotificationSettings, string, string]>
                ).map(([key, title, desc]) => {
                  const checked = Boolean(settings[key]);
                  return (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900">{title}</div>
                        <div className="text-[11px] text-slate-500">{desc}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => void handleToggle(key, e.target.checked)}
                        className="h-4 w-4 shrink-0 accent-sky-600"
                      />
                    </label>
                  );
                })}
              </div>

              {/* Max concurrent jobs */}
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 p-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {isEn ? "Max concurrent jobs" : "الحد الأقصى للمهام المتزامنة"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isEn ? "Lower values save battery & memory" : "القيم الأقل تحافظ على البطارية والذاكرة"}
                  </div>
                </div>
                <select
                  value={settings.maxConcurrentJobs}
                  onChange={(e) =>
                    void jobManager
                      .updateSettings({ maxConcurrentJobs: Number(e.target.value) || 1 })
                      .then((s) => {
                        setSettings(s);
                        void backgroundBridge.syncPreferences(s);
                      })
                  }
                  className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800"
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              {/* Android Battery / Notification settings shortcuts */}
              {isNativeAndroid() && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void backgroundBridge.openBatteryOptimizationSettings()}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <BatteryCharging className="h-4 w-4 text-emerald-600" />
                    <span>{isEn ? "Battery optimization" : "إعدادات البطارية"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void backgroundBridge.openNotificationSettings()}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <RefreshCw className="h-4 w-4 text-sky-600" />
                    <span>{isEn ? "Channel settings" : "إعدادات القنوات بالنظام"}</span>
                  </button>
                </div>
              )}

              {/* Honest FCM Server Status */}
              {fcmServerInfo && (
                <div
                  className={`rounded-2xl border px-3 py-2 text-[11px] font-semibold ${
                    fcmServerInfo.configured
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-slate-50 text-slate-600"
                  }`}
                >
                  {fcmServerInfo.configured
                    ? isEn
                      ? `Remote FCM push configured (${fcmServerInfo.projectId || "server"}).`
                      : `الإشعارات السحابية البعيدة (FCM) مفعّلة على الخادم.`
                    : isEn
                      ? "Local Android notifications work fully. Remote FCM server push requires setting FCM_SERVICE_ACCOUNT_JSON on the backend."
                      : "الإشعارات المحلية داخل أندرويد تعمل بالكامل. إشعارات الدفع البعيدة (FCM) تتطلب ضبط مفتاح الخادم FCM_SERVICE_ACCOUNT_JSON."}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
