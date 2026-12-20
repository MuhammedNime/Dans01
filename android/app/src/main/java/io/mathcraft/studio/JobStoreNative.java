package io.mathcraft.studio;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class JobStoreNative {
    private static final String PREFS_NAME = "mathcraft_native_jobs_v1";
    private static final String KEY_JOBS = "jobs_map";
    private static final String KEY_PENDING_ACTION = "pending_action";
    private static final String KEY_SETTINGS = "settings_json";
    private static final String KEY_FCM_TOKEN = "last_fcm_token";

    private JobStoreNative() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static synchronized void upsertJob(Context ctx, JSONObject job) {
        if (job == null) return;
        String jobId = job.optString("jobId", "");
        if (jobId.isEmpty()) return;
        try {
            JSONObject map = loadJobsMap(ctx);
            map.put(jobId, job);
            prefs(ctx).edit().putString(KEY_JOBS, map.toString()).apply();
        } catch (JSONException ignored) {}
    }

    public static synchronized JSONObject getJob(Context ctx, String jobId) {
        if (jobId == null || jobId.isEmpty()) return null;
        JSONObject map = loadJobsMap(ctx);
        return map.optJSONObject(jobId);
    }

    public static synchronized void updateJobStatus(Context ctx, String jobId, String status, String stageLabel) {
        JSONObject job = getJob(ctx, jobId);
        if (job == null) return;
        try {
            job.put("status", status);
            if (stageLabel != null && !stageLabel.isEmpty()) {
                job.put("stageLabel", stageLabel);
            }
            job.put("updatedAt", java.time.Instant.now().toString());
            upsertJob(ctx, job);
        } catch (JSONException ignored) {}
    }

    public static synchronized JSONArray listJobs(Context ctx) {
        JSONObject map = loadJobsMap(ctx);
        JSONArray arr = new JSONArray();
        java.util.Iterator<String> keys = map.keys();
        while (keys.hasNext()) {
            String k = keys.next();
            JSONObject obj = map.optJSONObject(k);
            if (obj != null) arr.put(obj);
        }
        return arr;
    }

    public static synchronized void removeJob(Context ctx, String jobId) {
        if (jobId == null || jobId.isEmpty()) return;
        JSONObject map = loadJobsMap(ctx);
        map.remove(jobId);
        prefs(ctx).edit().putString(KEY_JOBS, map.toString()).apply();
    }

    private static JSONObject loadJobsMap(Context ctx) {
        String raw = prefs(ctx).getString(KEY_JOBS, "{}");
        try {
            return new JSONObject(raw == null || raw.isEmpty() ? "{}" : raw);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    public static synchronized void savePendingAction(Context ctx, JSONObject action) {
        if (action == null) return;
        prefs(ctx).edit().putString(KEY_PENDING_ACTION, action.toString()).apply();
    }

    public static synchronized JSONObject consumePendingAction(Context ctx) {
        SharedPreferences p = prefs(ctx);
        String raw = p.getString(KEY_PENDING_ACTION, null);
        if (raw == null || raw.isEmpty()) return null;
        p.edit().remove(KEY_PENDING_ACTION).apply();
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }

    public static synchronized void saveSettings(Context ctx, JSONObject settings) {
        if (settings == null) return;
        prefs(ctx).edit().putString(KEY_SETTINGS, settings.toString()).apply();
    }

    public static synchronized JSONObject getSettings(Context ctx) {
        String raw = prefs(ctx).getString(KEY_SETTINGS, "{}");
        try {
            return new JSONObject(raw == null || raw.isEmpty() ? "{}" : raw);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    public static synchronized boolean isWifiOnly(Context ctx) {
        return getSettings(ctx).optBoolean("wifiOnlyProduction", false);
    }

    public static synchronized void saveFcmToken(Context ctx, String token) {
        if (token == null || token.isEmpty()) return;
        prefs(ctx).edit().putString(KEY_FCM_TOKEN, token).apply();
    }

    public static synchronized String getFcmToken(Context ctx) {
        return prefs(ctx).getString(KEY_FCM_TOKEN, null);
    }
}
