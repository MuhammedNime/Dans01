import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type {
  DeepLinkPayload,
  JobAndNotificationSettings,
  ProductionJob,
} from "./jobTypes.ts";

export interface NativePendingAction {
  action: string;
  jobId?: string;
  projectId?: string;
  route?: string;
  timestamp?: number;
}

export interface BackgroundJobsNativePlugin {
  startForegroundJob(options: { job: ProductionJob; serverBaseUrl?: string; authToken?: string }): Promise<{ started: boolean; mode: "foreground_service" | "work_manager" | "unsupported" }>;
  updateForegroundJob(options: { job: ProductionJob }): Promise<{ updated: boolean }>;
  pauseJob(options: { jobId: string }): Promise<{ ok: boolean }>;
  resumeJob(options: { jobId: string }): Promise<{ ok: boolean }>;
  cancelJob(options: { jobId: string }): Promise<{ ok: boolean }>;
  scheduleSyncWork(options: { jobId: string; wifiOnly: boolean; projectId?: string }): Promise<{ scheduled: boolean }>;
  getNativeJobs(): Promise<{ jobs: ProductionJob[] }>;
  consumePendingAction(): Promise<{ action: NativePendingAction | null }>;
  syncPreferences(options: { settings: JobAndNotificationSettings }): Promise<{ ok: boolean }>;
  ensureChannels(): Promise<{ ok: boolean; count: number }>;
  requestNotificationPermission(): Promise<{ granted: boolean; status: string }>;
  getNotificationPermissionStatus(): Promise<{ granted: boolean; status: string }>;
  getLastFcmToken(): Promise<{ token: string | null }>;
  openBatteryOptimizationSettings(): Promise<{ opened: boolean }>;
  openNotificationSettings(): Promise<{ opened: boolean }>;
  shareVideoFile?(options: { path: string; title?: string }): Promise<{ shared: boolean }>;
  addListener(
    eventName: "jobAction",
    listenerFunc: (event: NativePendingAction) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "fcmToken",
    listenerFunc: (event: { token: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "deepLink",
    listenerFunc: (event: DeepLinkPayload) => void
  ): Promise<PluginListenerHandle>;
}

const BackgroundJobsNative = registerPlugin<BackgroundJobsNativePlugin>("BackgroundJobs");

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

export const backgroundBridge = {
  async ensureChannels(): Promise<void> {
    if (!isNativeAndroid()) return;
    await BackgroundJobsNative.ensureChannels().catch(() => {});
  },

  async requestNotificationPermission(): Promise<{ granted: boolean; status: string }> {
    if (!isNativeAndroid()) {
      if (typeof Notification === "undefined") return { granted: false, status: "unsupported" };
      if (Notification.permission === "granted") return { granted: true, status: "granted" };
      if (Notification.permission === "denied") return { granted: false, status: "denied" };
      const res = await Notification.requestPermission().catch(() => "denied" as NotificationPermission);
      return { granted: res === "granted", status: res };
    }
    try {
      return await BackgroundJobsNative.requestNotificationPermission();
    } catch {
      return { granted: false, status: "unavailable" };
    }
  },

  async getPermissionStatus(): Promise<{ granted: boolean; status: string }> {
    if (!isNativeAndroid()) {
      if (typeof Notification === "undefined") return { granted: false, status: "unsupported" };
      return { granted: Notification.permission === "granted", status: Notification.permission };
    }
    try {
      return await BackgroundJobsNative.getNotificationPermissionStatus();
    } catch {
      return { granted: false, status: "unavailable" };
    }
  },

  async startForegroundJob(
    job: ProductionJob,
    opts?: { serverBaseUrl?: string; authToken?: string }
  ): Promise<{ started: boolean; mode: "foreground_service" | "work_manager" | "web_only" | "unsupported" }> {
    if (!isNativeAndroid()) return { started: false, mode: "web_only" };
    try {
      return await BackgroundJobsNative.startForegroundJob({
        job,
        serverBaseUrl: opts?.serverBaseUrl,
        authToken: opts?.authToken,
      });
    } catch {
      return { started: false, mode: "unsupported" };
    }
  },

  async updateForegroundJob(job: ProductionJob): Promise<void> {
    if (!isNativeAndroid()) return;
    await BackgroundJobsNative.updateForegroundJob({ job }).catch(() => {});
  },

  async pauseJob(jobId: string): Promise<void> {
    if (!isNativeAndroid()) return;
    await BackgroundJobsNative.pauseJob({ jobId }).catch(() => {});
  },

  async resumeJob(jobId: string): Promise<void> {
    if (!isNativeAndroid()) return;
    await BackgroundJobsNative.resumeJob({ jobId }).catch(() => {});
  },

  async cancelJob(jobId: string): Promise<void> {
    if (!isNativeAndroid()) return;
    await BackgroundJobsNative.cancelJob({ jobId }).catch(() => {});
  },

  async scheduleSyncWork(jobId: string, wifiOnly: boolean, projectId?: string): Promise<boolean> {
    if (!isNativeAndroid()) return false;
    try {
      const res = await BackgroundJobsNative.scheduleSyncWork({ jobId, wifiOnly, projectId });
      return Boolean(res.scheduled);
    } catch {
      return false;
    }
  },

  async getNativeJobs(): Promise<ProductionJob[]> {
    if (!isNativeAndroid()) return [];
    try {
      const res = await BackgroundJobsNative.getNativeJobs();
      return Array.isArray(res.jobs) ? res.jobs : [];
    } catch {
      return [];
    }
  },

  async consumePendingAction(): Promise<NativePendingAction | null> {
    if (!isNativeAndroid()) return null;
    try {
      const res = await BackgroundJobsNative.consumePendingAction();
      return res?.action ?? null;
    } catch {
      return null;
    }
  },

  async syncPreferences(settings: JobAndNotificationSettings): Promise<void> {
    if (!isNativeAndroid()) return;
    await BackgroundJobsNative.syncPreferences({ settings }).catch(() => {});
  },

  async getLastFcmToken(): Promise<string | null> {
    if (!isNativeAndroid()) return null;
    try {
      const res = await BackgroundJobsNative.getLastFcmToken();
      return res?.token ?? null;
    } catch {
      return null;
    }
  },

  async openBatteryOptimizationSettings(): Promise<boolean> {
    if (!isNativeAndroid()) return false;
    try {
      const res = await BackgroundJobsNative.openBatteryOptimizationSettings();
      return Boolean(res.opened);
    } catch {
      return false;
    }
  },

  async openNotificationSettings(): Promise<boolean> {
    if (!isNativeAndroid()) return false;
    try {
      const res = await BackgroundJobsNative.openNotificationSettings();
      return Boolean(res.opened);
    } catch {
      return false;
    }
  },

  async listen(handlers: {
    onJobAction?: (ev: NativePendingAction) => void;
    onFcmToken?: (token: string) => void;
    onDeepLink?: (payload: DeepLinkPayload) => void;
  }): Promise<() => void> {
    if (!isNativeAndroid()) return () => {};
    const handles: PluginListenerHandle[] = [];
    if (handlers.onJobAction) {
      const h = await BackgroundJobsNative.addListener("jobAction", handlers.onJobAction).catch(() => null);
      if (h) handles.push(h);
    }
    if (handlers.onFcmToken) {
      const h = await BackgroundJobsNative.addListener("fcmToken", (ev) => {
        if (ev?.token) handlers.onFcmToken?.(ev.token);
      }).catch(() => null);
      if (h) handles.push(h);
    }
    if (handlers.onDeepLink) {
      const h = await BackgroundJobsNative.addListener("deepLink", handlers.onDeepLink).catch(() => null);
      if (h) handles.push(h);
    }
    return () => {
      for (const h of handles) {
        h.remove().catch(() => {});
      }
    };
  },
};
