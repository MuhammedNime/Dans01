import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export const APP_PACKAGE_ID = "io.mathcraft.studio";
export const GITHUB_REPO_OWNER = "MuhammedNime";
export const GITHUB_REPO_NAME = "Dans01";
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_RELEASES_PAGE = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;

const ALLOWED_APK_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

export interface AppVersionInfo {
  packageName: string;
  versionName: string;
  versionCode: number;
}

export interface DownloadProgressEvent {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

interface AppUpdaterNativePlugin {
  getAppVersion(): Promise<AppVersionInfo>;
  canInstallPackages(): Promise<{ granted: boolean }>;
  openInstallPermissionSettings(): Promise<void>;
  downloadAndInstallApk(options: { url: string; versionName?: string }): Promise<{
    status: "installer_launched" | "permission_required";
    bytes?: number;
  }>;
  addListener(
    eventName: "downloadProgress",
    listenerFunc: (event: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

const AppUpdaterNative = registerPlugin<AppUpdaterNativePlugin>("AppUpdater");

export interface AvailableUpdateInfo {
  tagName: string;
  versionName: string;
  releaseName: string;
  body: string;
  publishedAt: string;
  htmlUrl: string;
  apkUrl: string;
  apkSizeBytes: number;
  apkFileName: string;
}

export interface UpdateCheckResult {
  isNative: boolean;
  current: AppVersionInfo;
  latest: AvailableUpdateInfo | null;
  updateAvailable: boolean;
  canInstallPackages: boolean;
  message?: string;
}

function isAllowedApkUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && ALLOWED_APK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function normalizeVersionTuple(raw: string): [number, number, number] {
  const cleaned = (raw || "").trim().replace(/^v/i, "");
  const m = cleaned.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return [0, 0, 0];
  return [Number(m[1]) || 0, Number(m[2]) || 0, Number(m[3]) || 0];
}

export function compareVersions(a: string, b: string): number {
  const va = normalizeVersionTuple(a);
  const vb = normalizeVersionTuple(b);
  for (let i = 0; i < 3; i++) {
    if (va[i] > vb[i]) return 1;
    if (va[i] < vb[i]) return -1;
  }
  return 0;
}

export function parseVersionCodeFromBody(body: string): number | null {
  const m = (body || "").match(/versionCode\s*[=:]\s*`?(\d+)`?/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function getCurrentAppVersion(): Promise<AppVersionInfo> {
  if (!Capacitor.isNativePlatform()) {
    return {
      packageName: APP_PACKAGE_ID,
      versionName: "4.0.0",
      versionCode: 400,
    };
  }
  return AppUpdaterNative.getAppVersion();
}

export async function checkInstallPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const res = await AppUpdaterNative.canInstallPackages();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export async function openInstallPermissionSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await AppUpdaterNative.openInstallPermissionSettings();
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const isNative = Capacitor.isNativePlatform();
  const current = await getCurrentAppVersion();
  const canInstall = isNative ? await checkInstallPermission() : false;

  const res = await fetch(GITHUB_LATEST_RELEASE_API, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!res.ok) {
    throw new Error(`GITHUB_API_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    tag_name?: string;
    name?: string;
    body?: string;
    published_at?: string;
    html_url?: string;
    assets?: {
      name?: string;
      size?: number;
      browser_download_url?: string;
      content_type?: string;
    }[];
  };

  const assets = Array.isArray(data.assets) ? data.assets : [];
  const apkAsset = assets.find(
    (a) =>
      typeof a.name === "string" &&
      a.name.toLowerCase().endsWith(".apk") &&
      typeof a.browser_download_url === "string" &&
      isAllowedApkUrl(a.browser_download_url)
  );

  if (!apkAsset || !apkAsset.browser_download_url) {
    return {
      isNative,
      current,
      latest: null,
      updateAvailable: false,
      canInstallPackages: canInstall,
      message: "لا يوجد ملف APK في أحدث إصدار على GitHub Releases.",
    };
  }

  const tagName = String(data.tag_name || "").trim();
  const versionName = tagName.replace(/^v/i, "") || "0.0.0";
  const body = String(data.body || "");
  const remoteCode = parseVersionCodeFromBody(body);

  const isNewer =
    remoteCode !== null && current.versionCode > 0
      ? remoteCode > current.versionCode
      : compareVersions(versionName, current.versionName) > 0;

  return {
    isNative,
    current,
    latest: {
      tagName,
      versionName,
      releaseName: String(data.name || tagName),
      body,
      publishedAt: String(data.published_at || ""),
      htmlUrl:
        typeof data.html_url === "string" && data.html_url.startsWith("https://github.com/")
          ? data.html_url
          : GITHUB_RELEASES_PAGE,
      apkUrl: apkAsset.browser_download_url,
      apkSizeBytes: Number(apkAsset.size || 0),
      apkFileName: String(apkAsset.name || "MathCraft-update.apk"),
    },
    updateAvailable: isNewer,
    canInstallPackages: canInstall,
  };
}

export async function downloadAndInstallAppUpdate(
  latest: AvailableUpdateInfo,
  onProgress?: (percent: number) => void
): Promise<"installer_launched" | "permission_required"> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("NATIVE_ANDROID_ONLY");
  }
  if (!isAllowedApkUrl(latest.apkUrl)) {
    throw new Error("INVALID_UPDATE_URL");
  }

  let handle: PluginListenerHandle | null = null;
  try {
    if (onProgress) {
      handle = await AppUpdaterNative.addListener("downloadProgress", (ev) => {
        onProgress(Math.max(0, Math.min(100, Number(ev.percent) || 0)));
      });
    }
    const result = await AppUpdaterNative.downloadAndInstallApk({
      url: latest.apkUrl,
      versionName: latest.versionName,
    });
    return result.status;
  } finally {
    if (handle) {
      await handle.remove().catch(() => {});
    }
  }
}
