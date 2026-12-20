package io.mathcraft.studio;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String EXPECTED_PACKAGE = "io.mathcraft.studio";
    private static final long MAX_APK_BYTES = 250L * 1024L * 1024L;
    private static final int MAX_REDIRECTS = 5;
    private static final Set<String> ALLOWED_HOSTS = new HashSet<>(Arrays.asList(
        "github.com",
        "api.github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com"
    ));

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject out = new JSObject();
            out.put("packageName", info.packageName);
            out.put("versionName", info.versionName != null ? info.versionName : "4.0.0");
            out.put("versionCode", versionCode);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("VERSION_READ_FAILED: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        JSObject out = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            out.put("granted", getContext().getPackageManager().canRequestPackageInstalls());
        } else {
            out.put("granted", true);
        }
        call.resolve(out);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("OPEN_SETTINGS_FAILED: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        final String apkUrl = call.getString("url", "");
        if (!isAllowedHttpsUrl(apkUrl)) {
            call.reject("INVALID_UPDATE_URL: Only HTTPS GitHub Releases APK URLs are allowed.");
            return;
        }

        final Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            JSObject res = new JSObject();
            res.put("status", "permission_required");
            call.resolve(res);
            return;
        }

        executor.execute(() -> {
            HttpURLConnection conn = null;
            File outFile = null;
            try {
                File baseDir = ctx.getExternalCacheDir() != null ? ctx.getExternalCacheDir() : ctx.getCacheDir();
                File updatesDir = new File(baseDir, "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    call.reject("STORAGE_ERROR: Unable to create updates cache directory.");
                    return;
                }
                outFile = new File(updatesDir, "MathCraft-update.apk");
                if (outFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                }

                String currentUrl = apkUrl;
                int responseCode = -1;
                for (int i = 0; i <= MAX_REDIRECTS; i++) {
                    if (!isAllowedHttpsUrl(currentUrl)) {
                        call.reject("INVALID_REDIRECT_URL: Redirect left allowed GitHub HTTPS hosts.");
                        return;
                    }
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("Accept", "application/octet-stream");
                    conn.setRequestProperty("User-Agent", "MathCraftStudio-AndroidUpdater");
                    responseCode = conn.getResponseCode();

                    if (responseCode == HttpURLConnection.HTTP_MOVED_PERM
                        || responseCode == HttpURLConnection.HTTP_MOVED_TEMP
                        || responseCode == HttpURLConnection.HTTP_SEE_OTHER
                        || responseCode == 307
                        || responseCode == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (location == null || location.trim().isEmpty()) {
                            call.reject("REDIRECT_MISSING_LOCATION");
                            return;
                        }
                        currentUrl = new URL(url, location).toString();
                        continue;
                    }
                    break;
                }

                if (conn == null || responseCode < 200 || responseCode >= 300) {
                    call.reject("DOWNLOAD_HTTP_ERROR: HTTP " + responseCode);
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                if (totalBytes > MAX_APK_BYTES) {
                    call.reject("APK_TOO_LARGE: Exceeds maximum allowed size.");
                    return;
                }

                long downloaded = 0L;
                int lastPercent = -1;
                byte[] buffer = new byte[16 * 1024];
                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(outFile)) {
                    int n;
                    while ((n = in.read(buffer)) != -1) {
                        downloaded += n;
                        if (downloaded > MAX_APK_BYTES) {
                            throw new IllegalStateException("APK_TOO_LARGE");
                        }
                        out.write(buffer, 0, n);
                        if (totalBytes > 0) {
                            int pct = (int) Math.min(100, (downloaded * 100L) / totalBytes);
                            if (pct != lastPercent) {
                                lastPercent = pct;
                                JSObject prog = new JSObject();
                                prog.put("percent", pct);
                                prog.put("downloadedBytes", downloaded);
                                prog.put("totalBytes", totalBytes);
                                notifyListeners("downloadProgress", prog);
                            }
                        }
                    }
                    out.flush();
                }

                // Verify APK package ID, versionCode, and matching signing certificate before launching installer
                verifyDownloadedApkMatchesInstalled(ctx, outFile);

                Uri contentUri = FileProvider.getUriForFile(
                    ctx,
                    ctx.getPackageName() + ".fileprovider",
                    outFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(installIntent);

                JSObject res = new JSObject();
                res.put("status", "installer_launched");
                res.put("bytes", downloaded);
                call.resolve(res);
            } catch (Exception e) {
                if (outFile != null && outFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                }
                call.reject(e.getMessage() != null ? e.getMessage() : "UPDATE_FAILED", e);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    private boolean isAllowedHttpsUrl(String raw) {
        if (raw == null || raw.trim().isEmpty()) return false;
        try {
            URL url = new URL(raw.trim());
            if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
            String host = url.getHost() != null ? url.getHost().toLowerCase(Locale.ROOT) : "";
            return ALLOWED_HOSTS.contains(host);
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private void verifyDownloadedApkMatchesInstalled(Context ctx, File apkFile) throws Exception {
        PackageManager pm = ctx.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : PackageManager.GET_SIGNATURES;

        PackageInfo installed = pm.getPackageInfo(ctx.getPackageName(), flags);
        PackageInfo archive = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);
        if (archive == null) {
            throw new IllegalStateException("INVALID_APK_ARCHIVE: Downloaded file is not a valid Android package.");
        }
        if (!EXPECTED_PACKAGE.equals(archive.packageName) || !EXPECTED_PACKAGE.equals(installed.packageName)) {
            throw new IllegalStateException("PACKAGE_MISMATCH: Expected " + EXPECTED_PACKAGE + " but got " + archive.packageName);
        }

        long installedCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? installed.getLongVersionCode()
            : installed.versionCode;
        long archiveCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? archive.getLongVersionCode()
            : archive.versionCode;
        if (archiveCode < installedCode) {
            throw new IllegalStateException("DOWNGRADE_BLOCKED: Downloaded versionCode (" + archiveCode + ") < installed (" + installedCode + ").");
        }

        String installedSig = getPrimaryCertSha256(installed);
        String archiveSig = getPrimaryCertSha256(archive);
        if (installedSig == null || archiveSig == null || !installedSig.equalsIgnoreCase(archiveSig)) {
            throw new IllegalStateException("SIGNING_MISMATCH: Update APK signing certificate does not match installed app. Update refused to protect user data.");
        }
    }

    @SuppressWarnings("deprecation")
    private String getPrimaryCertSha256(PackageInfo pkgInfo) throws Exception {
        Signature[] sigs = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            SigningInfo signingInfo = pkgInfo.signingInfo;
            if (signingInfo != null) {
                sigs = signingInfo.hasMultipleSigners()
                    ? signingInfo.getApkContentsSigners()
                    : signingInfo.getSigningCertificateHistory();
            }
        } else {
            sigs = pkgInfo.signatures;
        }
        if (sigs == null || sigs.length == 0 || sigs[0] == null) {
            return null;
        }
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] digest = md.digest(sigs[0].toByteArray());
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < digest.length; i++) {
            if (i > 0) sb.append(':');
            sb.append(String.format(Locale.ROOT, "%02X", digest[i]));
        }
        return sb.toString();
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
