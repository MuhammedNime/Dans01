import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { PushNotifications } from "@capacitor/push-notifications";
import { Network } from "@capacitor/network";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { sanitizeId, stripUndefinedDeep } from "./cloudSync";
import { backgroundBridge, isNativeAndroid } from "./backgroundBridge";
import { jobManager } from "./jobManager";
import {
  NOTIFICATION_CHANNELS,
  buildDeepLinkPayload,
  formatDurationCompact,
  getAllowedActionsForJob,
  getJobNotificationId,
  parseDeepLinkPayload,
  type DeepLinkPayload,
  type NotificationActionType,
  type NotificationChannelId,
  type NotificationEventType,
  type ProductionJob,
} from "./jobTypes";

export interface NotificationActionCallback {
  onAction: (action: NotificationActionType, payload: DeepLinkPayload) => void;
  onNetworkChange?: (online: boolean, isWifi: boolean) => void;
}

const ACTION_TYPE_IDS = {
  RUNNING: "MC_JOB_RUNNING",
  PAUSED: "MC_JOB_PAUSED",
  FAILED: "MC_JOB_FAILED",
  COMPLETED: "MC_JOB_COMPLETED",
} as const;

const DEVICE_STORAGE_KEY = "mathcraft_device_id_v1";

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,100}$/.test(existing)) return existing;
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export class CentralNotificationService {
  private initialized = false;
  private callback: NotificationActionCallback | null = null;
  private currentUserUid: string | null = null;
  private currentFcmToken: string | null = null;
  private lastNotifyTimes = new Map<string, number>();
  private cleanupFns: Array<() => void> = [];
  private networkOnline = true;
  private networkIsWifi = true;
  private permissionGranted = false;

  getNetworkState(): { online: boolean; isWifi: boolean } {
    return { online: this.networkOnline, isWifi: this.networkIsWifi };
  }

  getPermissionGranted(): boolean {
    return this.permissionGranted;
  }

  getFcmToken(): string | null {
    return this.currentFcmToken;
  }

  async init(callback: NotificationActionCallback): Promise<void> {
    this.callback = callback;
    if (this.initialized) return;
    this.initialized = true;

    await jobManager.init();
    const settings = jobManager.getSettings();
    await backgroundBridge.syncPreferences(settings);

    // 1. Setup network monitoring
    try {
      const status = await Network.getStatus();
      this.networkOnline = Boolean(status.connected);
      this.networkIsWifi = status.connectionType === "wifi";
      const netHandle = await Network.addListener("networkStatusChange", (st) => {
        const wasOnline = this.networkOnline;
        this.networkOnline = Boolean(st.connected);
        this.networkIsWifi = st.connectionType === "wifi";
        this.callback?.onNetworkChange?.(this.networkOnline, this.networkIsWifi);
        if (wasOnline && !this.networkOnline) {
          void this.emitEvent("offline", {
            titleAr: "انقطع الاتصال بالإنترنت",
            titleEn: "Connection lost",
            bodyAr: "ستتوقف المهام السحابية مؤقتاً وتستأنف فور عودة الشبكة.",
            bodyEn: "Cloud tasks paused and will resume once connectivity returns.",
            channelId: "system_alerts",
          });
        } else if (!wasOnline && this.networkOnline) {
          void this.emitEvent("back_online", {
            titleAr: "عاد الاتصال بالإنترنت",
            titleEn: "Back online",
            bodyAr: "يمكنك استكمال المهام المعلقة من آخر نقطة حفظ.",
            bodyEn: "Paused tasks can now resume from the last checkpoint.",
            channelId: "system_alerts",
          });
        }
      });
      this.cleanupFns.push(() => {
        netHandle.remove().catch(() => {});
      });
    } catch {
      this.networkOnline = typeof navigator === "undefined" ? true : navigator.onLine !== false;
    }

    // 2. Native Android channels, actions & deep-link bridge
    if (isNativeAndroid()) {
      await backgroundBridge.ensureChannels();
      const perm = await backgroundBridge.getPermissionStatus();
      this.permissionGranted = perm.granted;

      await this.setupLocalNotificationChannelsAndActions();
      await this.setupPushNotificationListeners();

      const nativeUnsub = await backgroundBridge.listen({
        onJobAction: (ev) => {
          const parsed = parseDeepLinkPayload({
            route: ev.route || (ev.projectId ? "project" : "jobs"),
            projectId: ev.projectId,
            jobId: ev.jobId,
            action: ev.action,
          });
          if (parsed && parsed.action) {
            this.callback?.onAction(parsed.action, parsed);
          }
        },
        onFcmToken: (token) => {
          void this.handleFcmToken(token);
        },
        onDeepLink: (payload) => {
          const parsed = parseDeepLinkPayload(payload);
          if (parsed) {
            this.callback?.onAction(parsed.action || "open", parsed);
          }
        },
      });
      this.cleanupFns.push(nativeUnsub);

      // Consume any cold-start notification action that opened the app
      const pending = await backgroundBridge.consumePendingAction();
      if (pending) {
        const parsed = parseDeepLinkPayload({
          route: pending.route || (pending.projectId ? "project" : "jobs"),
          projectId: pending.projectId,
          jobId: pending.jobId,
          action: pending.action,
        });
        if (parsed) {
          this.callback?.onAction(parsed.action || "open", parsed);
        }
      }

      const cachedToken = await backgroundBridge.getLastFcmToken();
      if (cachedToken) {
        await this.handleFcmToken(cachedToken);
      }
    } else if (typeof Notification !== "undefined") {
      this.permissionGranted = Notification.permission === "granted";
    }
  }

  private async setupLocalNotificationChannelsAndActions(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      for (const ch of NOTIFICATION_CHANNELS) {
        await LocalNotifications.createChannel({
          id: ch.id,
          name: ch.nameAr,
          description: ch.descriptionAr,
          importance: ch.importance,
          visibility: 1,
          vibration: ch.vibration,
          lights: ch.importance >= 4,
        }).catch(() => {});
      }

      await LocalNotifications.registerActionTypes({
        types: [
          {
            id: ACTION_TYPE_IDS.RUNNING,
            actions: [
              { id: "open", title: "فتح" },
              { id: "pause", title: "إيقاف مؤقت" },
              { id: "cancel", title: "إلغاء", destructive: true },
            ],
          },
          {
            id: ACTION_TYPE_IDS.PAUSED,
            actions: [
              { id: "open", title: "فتح" },
              { id: "resume", title: "استئناف" },
              { id: "cancel", title: "إلغاء", destructive: true },
            ],
          },
          {
            id: ACTION_TYPE_IDS.FAILED,
            actions: [
              { id: "open", title: "فتح" },
              { id: "retry", title: "إعادة المحاولة" },
            ],
          },
          {
            id: ACTION_TYPE_IDS.COMPLETED,
            actions: [
              { id: "preview", title: "معاينة" },
              { id: "share", title: "مشاركة" },
            ],
          },
        ],
      }).catch(() => {});

      const actionHandle = await LocalNotifications.addListener("localNotificationActionPerformed", (ev) => {
        const extra = (ev.notification?.extra || {}) as Record<string, unknown>;
        const parsed = parseDeepLinkPayload(extra);
        const actionId = ev.actionId === "tap" ? "open" : ev.actionId;
        const valid: NotificationActionType[] = ["open", "pause", "resume", "cancel", "retry", "preview", "share"];
        const action: NotificationActionType = valid.includes(actionId as NotificationActionType)
          ? (actionId as NotificationActionType)
          : "open";
        if (parsed) {
          this.callback?.onAction(action, { ...parsed, action });
        }
      });
      this.cleanupFns.push(() => {
        actionHandle.remove().catch(() => {});
      });
    } catch {
      // Safe fallback when plugin isn't registered on web
    }
  }

  private async setupPushNotificationListeners(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const regHandle = await PushNotifications.addListener("registration", (token) => {
        if (token?.value) {
          void this.handleFcmToken(token.value);
        }
      });
      const errHandle = await PushNotifications.addListener("registrationError", () => {
        // Silently avoid crashing when google-services.json isn't present in a dev build
      });
      const recvHandle = await PushNotifications.addListener("pushNotificationReceived", (notif) => {
        const data = (notif.data || {}) as Record<string, unknown>;
        const channelId = this.normalizeChannelId(data.channelId);
        void jobManager.addNotification({
          eventType: this.normalizeEventType(data.eventType),
          channelId,
          title: String(notif.title || "إشعار استوديو ماث كرافت"),
          body: String(notif.body || ""),
          projectId: typeof data.projectId === "string" ? data.projectId : undefined,
          jobId: typeof data.jobId === "string" ? data.jobId : undefined,
        });
      });
      const tapHandle = await PushNotifications.addListener("pushNotificationActionPerformed", (ev) => {
        const data = (ev.notification?.data || {}) as Record<string, unknown>;
        const parsed = parseDeepLinkPayload(data);
        if (parsed) {
          this.callback?.onAction(parsed.action || "open", parsed);
        }
      });
      this.cleanupFns.push(() => {
        regHandle.remove().catch(() => {});
        errHandle.remove().catch(() => {});
        recvHandle.remove().catch(() => {});
        tapHandle.remove().catch(() => {});
      });
    } catch {
      // Ignore if push plugin unavailable
    }
  }

  private normalizeChannelId(raw: unknown): NotificationChannelId {
    const val = String(raw || "");
    const allowed: NotificationChannelId[] = [
      "video_production",
      "video_export",
      "completed_jobs",
      "errors_and_retries",
      "cloud_sync",
      "app_updates",
      "system_alerts",
    ];
    return allowed.includes(val as NotificationChannelId) ? (val as NotificationChannelId) : "system_alerts";
  }

  private normalizeEventType(raw: unknown): NotificationEventType {
    const val = String(raw || "job_progress");
    const allowed: NotificationEventType[] = [
      "job_started",
      "job_progress",
      "script_done",
      "scenes_done",
      "tts_done",
      "export_started",
      "export_progress",
      "video_completed",
      "stage_failed",
      "job_retrying",
      "offline",
      "back_online",
      "quota_exhausted",
      "sync_completed",
      "update_available",
      "update_downloaded",
    ];
    return allowed.includes(val as NotificationEventType) ? (val as NotificationEventType) : "system_alerts" as NotificationEventType;
  }

  async requestPermission(): Promise<{ granted: boolean; status: string }> {
    const res = await backgroundBridge.requestNotificationPermission();
    this.permissionGranted = res.granted;
    if (res.granted && isNativeAndroid()) {
      await LocalNotifications.requestPermissions().catch(() => {});
      await PushNotifications.requestPermissions()
        .then((p) => {
          if (p.receive === "granted") {
            return PushNotifications.register().catch(() => {});
          }
        })
        .catch(() => {});
    }
    return res;
  }

  /**
   * Binds FCM device registration to the currently signed-in verified user.
   */
  async bindUser(uid: string | null, emailVerified = false): Promise<void> {
    const prevUid = this.currentUserUid;
    this.currentUserUid = uid && emailVerified ? uid : null;

    if (prevUid && prevUid !== this.currentUserUid) {
      await this.unbindDeviceFromUser(prevUid);
    }

    if (this.currentUserUid && this.currentFcmToken) {
      await this.persistDeviceToken(this.currentUserUid, this.currentFcmToken, true);
    }
  }

  async unbindCurrentUser(): Promise<void> {
    const uid = this.currentUserUid;
    this.currentUserUid = null;
    if (uid) {
      await this.unbindDeviceFromUser(uid);
    }
  }

  private async handleFcmToken(token: string): Promise<void> {
    if (!token || token.length < 16) return;
    this.currentFcmToken = token;
    if (this.currentUserUid) {
      await this.persistDeviceToken(this.currentUserUid, token, true);
    }
  }

  private async persistDeviceToken(uid: string, token: string, enabled: boolean): Promise<void> {
    try {
      const safeUid = sanitizeId(uid, "user");
      const deviceId = sanitizeId(getOrCreateDeviceId(), "dev");
      const ref = doc(db, "users", safeUid, "devices", deviceId);
      const existing = await getDoc(ref);
      const platform = isNativeAndroid() ? "android" : Capacitor.getPlatform() === "ios" ? "ios" : "web";
      const base = stripUndefinedDeep({
        id: deviceId,
        ownerId: safeUid,
        fcmToken: token.slice(0, 512),
        platform,
        appVersion: "4.0.0",
        enabled,
      });
      if (!existing.exists()) {
        await setDoc(ref, {
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const { id: _i, ownerId: _o, ...updatable } = base;
        await updateDoc(ref, {
          ...updatable,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Safe when Firestore rules aren't deployed yet or user offline
    }
  }

  private async unbindDeviceFromUser(uid: string): Promise<void> {
    try {
      const safeUid = sanitizeId(uid, "user");
      const deviceId = sanitizeId(getOrCreateDeviceId(), "dev");
      await deleteDoc(doc(db, "users", safeUid, "devices", deviceId));
    } catch {
      // Safe best-effort cleanup
    }
  }

  private shouldNotifyEvent(eventType: NotificationEventType): boolean {
    const s = jobManager.getSettings();
    if (!s.notificationsEnabled) return false;
    if (eventType === "video_completed") return s.notifyCompletion;
    if (eventType === "job_progress" || eventType === "export_progress" || eventType === "job_started" || eventType === "export_started") {
      return s.notifyProgress;
    }
    if (eventType === "stage_failed" || eventType === "quota_exhausted" || eventType === "job_retrying") {
      return s.notifyFailures;
    }
    if (eventType === "update_available" || eventType === "update_downloaded") {
      return s.notifyUpdates;
    }
    return true;
  }

  async emitEvent(
    eventType: NotificationEventType,
    opts: {
      titleAr: string;
      titleEn: string;
      bodyAr: string;
      bodyEn: string;
      channelId: NotificationChannelId;
      projectId?: string;
      jobId?: string;
      ongoing?: boolean;
      progressPct?: number;
      dedupKey?: string;
      actionTypeId?: string;
      route?: DeepLinkPayload["route"];
    }
  ): Promise<void> {
    const s = jobManager.getSettings();
    const lang = s.language;
    const title = lang === "en" ? opts.titleEn : opts.titleAr;
    const body = lang === "en" ? opts.bodyEn : opts.bodyAr;

    // Always store non-spammy events in persistent in-app history (even if OS permission denied)
    if (eventType !== "job_progress" && eventType !== "export_progress") {
      await jobManager.addNotification({
        eventType,
        channelId: opts.channelId,
        title,
        body,
        projectId: opts.projectId,
        jobId: opts.jobId,
        dedupKey: opts.dedupKey,
      });
    }

    if (!this.shouldNotifyEvent(eventType)) return;
    if (!this.permissionGranted) return;

    const dedupKey = opts.dedupKey || `${eventType}:${opts.jobId || ""}:${opts.projectId || ""}`;
    const now = Date.now();
    const last = this.lastNotifyTimes.get(dedupKey);
    const minInterval = eventType === "job_progress" || eventType === "export_progress" ? 1500 : 4000;
    if (last && now - last < minInterval) return;
    this.lastNotifyTimes.set(dedupKey, now);

    const notifId = opts.jobId
      ? getJobNotificationId(opts.jobId)
      : getJobNotificationId(`${eventType}_${opts.projectId || "sys"}`);
    const extra = buildDeepLinkPayload({
      jobId: opts.jobId,
      projectId: opts.projectId,
      route: opts.route,
    });

    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: notifId,
            title,
            body,
            channelId: opts.channelId,
            ongoing: Boolean(opts.ongoing),
            autoCancel: !opts.ongoing,
            extra,
            ...(opts.actionTypeId ? { actionTypeId: opts.actionTypeId } : {}),
          },
        ],
      }).catch(() => {});
    } else if (typeof Notification !== "undefined" && Notification.permission === "granted" && !opts.ongoing) {
      // Avoid spamming browser notification popups for progress ticks
      try {
        const n = new Notification(title, { body, tag: String(notifId) });
        n.onclick = () => {
          window.focus?.();
          this.callback?.onAction("open", extra);
          n.close();
        };
      } catch {
        // Ignore browser notification restrictions
      }
    }
  }

  /**
   * Renders/updates the single persistent interactive notification for a ProductionJob in-place.
   */
  async syncJobNotification(job: ProductionJob, eventType?: NotificationEventType): Promise<void> {
    const lang = jobManager.getSettings().language;
    const isExport = job.currentStage >= 11 || job.jobType === "video_export";
    const scenePart =
      job.totalScenes > 0
        ? lang === "en"
          ? ` • ${job.completedScenes}/${job.totalScenes} scenes`
          : ` • ${job.completedScenes}/${job.totalScenes} مشهد`
        : "";
    const etaPart =
      job.status === "RUNNING" && job.etaSec
        ? lang === "en"
          ? ` • ~${formatDurationCompact(job.etaSec, "en")} left`
          : ` • المتبقي ~${formatDurationCompact(job.etaSec, "ar")}`
        : "";
    const detailLine = `${job.stageLabel} • ${job.progress}%${scenePart}${etaPart}`;

    const allowed = getAllowedActionsForJob(job.status);
    let actionTypeId: string | undefined;
    if (allowed.includes("pause")) actionTypeId = ACTION_TYPE_IDS.RUNNING;
    else if (allowed.includes("resume")) actionTypeId = ACTION_TYPE_IDS.PAUSED;
    else if (allowed.includes("preview")) actionTypeId = ACTION_TYPE_IDS.COMPLETED;
    else if (allowed.includes("retry")) actionTypeId = ACTION_TYPE_IDS.FAILED;

    if (job.status === "RUNNING" || job.status === "QUEUED" || job.status === "RETRYING" || job.status === "WAITING_NETWORK") {
      await backgroundBridge.updateForegroundJob(job);
      await this.emitEvent(eventType || (isExport ? "export_progress" : "job_progress"), {
        titleAr: job.projectTitle,
        titleEn: job.projectTitle,
        bodyAr: detailLine,
        bodyEn: detailLine,
        channelId: isExport ? "video_export" : "video_production",
        projectId: job.projectId,
        jobId: job.jobId,
        ongoing: job.status === "RUNNING",
        progressPct: job.progress,
        actionTypeId,
        route: "project",
        dedupKey: `job_prog:${job.jobId}:${job.status}:${Math.floor(job.progress / 5)}`,
      });
    } else if (job.status === "COMPLETED") {
      await this.emitEvent("video_completed", {
        titleAr: `اكتمل: ${job.projectTitle}`,
        titleEn: `Completed: ${job.projectTitle}`,
        bodyAr: job.outputPath ? "تم التحقق من سلامة الملف وهو جاهز للمعاينة والمشاركة." : "تم إتمام المهمة بنجاح.",
        bodyEn: job.outputPath ? "File verified and ready to preview or share." : "Task completed successfully.",
        channelId: "completed_jobs",
        projectId: job.projectId,
        jobId: job.jobId,
        ongoing: false,
        actionTypeId: ACTION_TYPE_IDS.COMPLETED,
        route: "project",
        dedupKey: `job_done:${job.jobId}`,
      });
    } else if (job.status === "FAILED") {
      const errMsg = job.errorDetails?.message || "";
      await this.emitEvent(job.errorDetails?.isQuotaExhausted ? "quota_exhausted" : "stage_failed", {
        titleAr: job.errorDetails?.isQuotaExhausted
          ? "استنفدت حصة API المؤقتة"
          : `توقفت مهمة: ${job.projectTitle}`,
        titleEn: job.errorDetails?.isQuotaExhausted
          ? "API quota reached"
          : `Job failed: ${job.projectTitle}`,
        bodyAr: errMsg ? `${job.stageLabel}: ${errMsg.slice(0, 120)}` : job.stageLabel,
        bodyEn: errMsg ? `${job.stageLabel}: ${errMsg.slice(0, 120)}` : job.stageLabel,
        channelId: "errors_and_retries",
        projectId: job.projectId,
        jobId: job.jobId,
        ongoing: false,
        actionTypeId: ACTION_TYPE_IDS.FAILED,
        route: "jobs",
        dedupKey: `job_fail:${job.jobId}:${job.currentStage}`,
      });
    } else if (job.status === "PAUSED") {
      await backgroundBridge.updateForegroundJob(job);
    } else if (job.status === "CANCELLED") {
      if (Capacitor.isNativePlatform()) {
        await LocalNotifications.cancel({ notifications: [{ id: getJobNotificationId(job.jobId) }] }).catch(() => {});
      }
      await backgroundBridge.cancelJob(job.jobId);
    }
  }

  async syncJobToCloud(job: ProductionJob): Promise<void> {
    if (!this.currentUserUid) return;
    try {
      const safeUid = sanitizeId(this.currentUserUid, "user");
      const safeJobId = sanitizeId(job.jobId, "job");
      const safeProjectId = sanitizeId(job.projectId, "proj");
      const ref = doc(db, "users", safeUid, "jobs", safeJobId);
      const snap = await getDoc(ref);
      const base = stripUndefinedDeep({
        id: safeJobId,
        ownerId: safeUid,
        projectId: safeProjectId,
        projectTitle: (job.projectTitle || "مشروع").slice(0, 300),
        jobType: job.jobType,
        currentStage: Math.max(1, Math.min(14, Math.round(job.currentStage))),
        stageLabel: (job.stageLabel || "").slice(0, 120),
        status: job.status,
        progress: Math.max(0, Math.min(100, Math.round(job.progress))),
        completedScenes: Math.max(0, Math.min(500, Math.round(job.completedScenes))),
        totalScenes: Math.max(0, Math.min(500, Math.round(job.totalScenes))),
        retryCount: Math.max(0, Math.min(50, Math.round(job.retryCount))),
        checkpoint: {
          lastCompletedStage: job.checkpoint.lastCompletedStage,
          completedStageKeys: (job.checkpoint.completedStageKeys || []).slice(0, 20),
          savedAt: job.checkpoint.savedAt,
          awaitingWebView: Boolean(job.checkpoint.awaitingWebView),
        },
        ...(job.errorDetails ? { errorDetails: `${job.errorDetails.code}: ${job.errorDetails.message}`.slice(0, 1900) } : {}),
        ...(job.outputPath ? { outputPath: job.outputPath.slice(0, 512) } : {}),
        ...(job.etaSec !== undefined ? { etaSec: Math.max(0, Math.min(86400, Math.round(job.etaSec))) } : {}),
        ...(job.startedAt ? { startedAt: job.startedAt } : {}),
        ...(job.completedAt ? { completedAt: job.completedAt } : {}),
      });
      if (!snap.exists()) {
        await setDoc(ref, {
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingData = snap.data() as Record<string, unknown>;
        if (existingData?.status === "COMPLETED") return;
        const { id: _i, ownerId: _o, projectId: _p, jobType: _t, ...updatable } = base;
        await updateDoc(ref, {
          ...updatable,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Safe when offline or rules pending deployment
    }
  }

  destroy(): void {
    for (const fn of this.cleanupFns) {
      fn();
    }
    this.cleanupFns = [];
    this.initialized = false;
  }
}

export const notificationService = new CentralNotificationService();
