package io.mathcraft.studio;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.lang.ref.WeakReference;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(
        name = "BackgroundJobs",
        permissions = {
                @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
        }
)
public class BackgroundJobsPlugin extends Plugin {
    private static volatile WeakReference<BackgroundJobsPlugin> activeInstance = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
        NotificationChannels.ensureAll(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        BackgroundJobsPlugin cur = activeInstance.get();
        if (cur == this) {
            activeInstance.clear();
        }
        super.handleOnDestroy();
    }

    public static boolean emitActionIfAlive(JSONObject payload) {
        BackgroundJobsPlugin plugin = activeInstance.get();
        if (plugin == null || payload == null) return false;
        try {
            plugin.notifyListeners("jobAction", JSObject.fromJSONObject(payload));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static void emitDeepLinkIfAlive(JSONObject payload) {
        BackgroundJobsPlugin plugin = activeInstance.get();
        if (plugin == null || payload == null) return;
        try {
            plugin.notifyListeners("deepLink", JSObject.fromJSONObject(payload));
        } catch (Exception ignored) {}
    }

    public static void emitFcmTokenIfAlive(String token) {
        BackgroundJobsPlugin plugin = activeInstance.get();
        if (plugin == null || token == null || token.isEmpty()) return;
        JSObject obj = new JSObject();
        obj.put("token", token);
        plugin.notifyListeners("fcmToken", obj);
    }

    @PluginMethod
    public void ensureChannels(PluginCall call) {
        int count = NotificationChannels.ensureAll(getContext());
        JSObject res = new JSObject();
        res.put("ok", true);
        res.put("count", count);
        call.resolve(res);
    }

    @PluginMethod
    public void getNotificationPermissionStatus(PluginCall call) {
        JSObject res = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            res.put("granted", true);
            res.put("status", "granted");
            call.resolve(res);
            return;
        }
        boolean granted = ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        res.put("granted", granted);
        res.put("status", granted ? "granted" : "prompt_or_denied");
        call.resolve(res);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject res = new JSObject();
            res.put("granted", true);
            res.put("status", "granted");
            call.resolve(res);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject res = new JSObject();
            res.put("granted", true);
            res.put("status", "granted");
            call.resolve(res);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        boolean granted = getPermissionState("notifications") == PermissionState.GRANTED;
        JSObject res = new JSObject();
        res.put("granted", granted);
        res.put("status", granted ? "granted" : "denied");
        call.resolve(res);
    }

    @PluginMethod
    public void startForegroundJob(PluginCall call) {
        JSObject jobObj = call.getObject("job");
        if (jobObj == null) {
            call.reject("MISSING_JOB");
            return;
        }
        try {
            JSONObject json = new JSONObject(jobObj.toString());
            String jobId = json.optString("jobId", "");
            if (jobId.isEmpty()) {
                call.reject("MISSING_JOB_ID");
                return;
            }
            JobStoreNative.upsertJob(getContext(), json);
            Intent serviceIntent = new Intent(getContext(), BackgroundProductionService.class);
            serviceIntent.setAction(BackgroundProductionService.ACTION_START_JOB);
            serviceIntent.putExtra(BackgroundProductionService.EXTRA_JOB_ID, jobId);
            String serverBaseUrl = call.getString("serverBaseUrl");
            String authToken = call.getString("authToken");
            if (serverBaseUrl != null && !serverBaseUrl.isEmpty()) {
                serviceIntent.putExtra(BackgroundProductionService.EXTRA_SERVER_BASE_URL, serverBaseUrl);
            }
            if (authToken != null && !authToken.isEmpty()) {
                serviceIntent.putExtra(BackgroundProductionService.EXTRA_AUTH_TOKEN, authToken);
            }
            ContextCompat.startForegroundService(getContext(), serviceIntent);

            JSObject res = new JSObject();
            res.put("started", true);
            res.put("mode", "foreground_service");
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("mode", "unsupported");
            call.resolve(res);
        }
    }

    @PluginMethod
    public void updateForegroundJob(PluginCall call) {
        JSObject jobObj = call.getObject("job");
        if (jobObj == null) {
            JSObject res = new JSObject();
            res.put("updated", false);
            call.resolve(res);
            return;
        }
        try {
            JSONObject json = new JSONObject(jobObj.toString());
            JobStoreNative.upsertJob(getContext(), json);
            BackgroundProductionService.postJobNotificationStatic(getContext(), json);
            JSObject res = new JSObject();
            res.put("updated", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("updated", false);
            call.resolve(res);
        }
    }

    @PluginMethod
    public void pauseJob(PluginCall call) {
        String jobId = call.getString("jobId", "");
        if (!jobId.isEmpty()) {
            JobStoreNative.updateJobStatus(getContext(), jobId, "PAUSED", "متوقف مؤقتاً");
            JSONObject job = JobStoreNative.getJob(getContext(), jobId);
            if (job != null) BackgroundProductionService.postJobNotificationStatic(getContext(), job);
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void resumeJob(PluginCall call) {
        String jobId = call.getString("jobId", "");
        if (!jobId.isEmpty()) {
            JobStoreNative.updateJobStatus(getContext(), jobId, "QUEUED", "بانتظار الاستئناف");
            JSONObject job = JobStoreNative.getJob(getContext(), jobId);
            if (job != null) BackgroundProductionService.postJobNotificationStatic(getContext(), job);
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelJob(PluginCall call) {
        String jobId = call.getString("jobId", "");
        if (!jobId.isEmpty()) {
            JobStoreNative.updateJobStatus(getContext(), jobId, "CANCELLED", "تم الإلغاء");
            ProductionJobWorker.cancel(getContext(), jobId);
            Intent stopIntent = new Intent(getContext(), BackgroundProductionService.class);
            stopIntent.setAction(BackgroundProductionService.ACTION_STOP_JOB);
            stopIntent.putExtra(BackgroundProductionService.EXTRA_JOB_ID, jobId);
            getContext().startService(stopIntent);
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void scheduleSyncWork(PluginCall call) {
        String jobId = call.getString("jobId", "");
        boolean wifiOnly = Boolean.TRUE.equals(call.getBoolean("wifiOnly", false));
        String projectId = call.getString("projectId", "");
        if (jobId.isEmpty()) {
            JSObject res = new JSObject();
            res.put("scheduled", false);
            call.resolve(res);
            return;
        }
        ProductionJobWorker.enqueue(getContext(), jobId, wifiOnly, projectId);
        JSObject res = new JSObject();
        res.put("scheduled", true);
        call.resolve(res);
    }

    @PluginMethod
    public void getNativeJobs(PluginCall call) {
        JSONArray arr = JobStoreNative.listJobs(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject obj = arr.optJSONObject(i);
            if (obj != null) {
                try {
                    out.put(JSObject.fromJSONObject(obj));
                } catch (JSONException ignored) {}
            }
        }
        JSObject res = new JSObject();
        res.put("jobs", out);
        call.resolve(res);
    }

    @PluginMethod
    public void consumePendingAction(PluginCall call) {
        JSONObject pending = JobStoreNative.consumePendingAction(getContext());
        JSObject res = new JSObject();
        if (pending != null) {
            try {
                res.put("action", JSObject.fromJSONObject(pending));
            } catch (JSONException e) {
                res.put("action", JSObject.NULL);
            }
        } else {
            res.put("action", JSObject.NULL);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void syncPreferences(PluginCall call) {
        JSObject settings = call.getObject("settings");
        if (settings != null) {
            try {
                JobStoreNative.saveSettings(getContext(), new JSONObject(settings.toString()));
            } catch (JSONException ignored) {}
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void getLastFcmToken(PluginCall call) {
        String token = JobStoreNative.getFcmToken(getContext());
        JSObject res = new JSObject();
        res.put("token", token == null ? JSObject.NULL : token);
        call.resolve(res);
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        boolean opened = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Context ctx = getContext();
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                Intent intent;
                if (pm != null && !pm.isIgnoringBatteryOptimizations(ctx.getPackageName())) {
                    intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                } else {
                    intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    intent.setData(Uri.parse("package:" + ctx.getPackageName()));
                }
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
                opened = true;
            }
        } catch (Exception ignored) {}
        JSObject res = new JSObject();
        res.put("opened", opened);
        call.resolve(res);
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        boolean opened = false;
        try {
            Intent intent = new Intent();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            } else {
                intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            opened = true;
        } catch (Exception ignored) {}
        JSObject res = new JSObject();
        res.put("opened", opened);
        call.resolve(res);
    }
}
