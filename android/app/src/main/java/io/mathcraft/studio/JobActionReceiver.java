package io.mathcraft.studio;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONException;
import org.json.JSONObject;

public class JobActionReceiver extends BroadcastReceiver {
    public static final String ACTION_JOB_CONTROL = "io.mathcraft.studio.ACTION_JOB_CONTROL";
    public static final String EXTRA_ACTION = "extra_action";
    public static final String EXTRA_JOB_ID = "extra_job_id";
    public static final String EXTRA_PROJECT_ID = "extra_project_id";
    public static final String EXTRA_ROUTE = "extra_route";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_JOB_CONTROL.equals(intent.getAction())) return;

        String action = intent.getStringExtra(EXTRA_ACTION);
        String jobId = intent.getStringExtra(EXTRA_JOB_ID);
        String projectId = intent.getStringExtra(EXTRA_PROJECT_ID);
        String route = intent.getStringExtra(EXTRA_ROUTE);
        if (action == null || action.isEmpty()) return;

        if ("pause".equals(action) && jobId != null && !jobId.isEmpty()) {
            JobStoreNative.updateJobStatus(context, jobId, "PAUSED", "متوقف مؤقتاً");
            JSONObject updated = JobStoreNative.getJob(context, jobId);
            if (updated != null) {
                BackgroundProductionService.postJobNotificationStatic(context, updated);
            }
        } else if ("cancel".equals(action) && jobId != null && !jobId.isEmpty()) {
            JobStoreNative.updateJobStatus(context, jobId, "CANCELLED", "تم الإلغاء");
            NotificationManagerCompat.from(context).cancel(NotificationChannels.computeJobNotificationId(jobId));
            Intent stopIntent = new Intent(context, BackgroundProductionService.class);
            stopIntent.setAction(BackgroundProductionService.ACTION_STOP_JOB);
            stopIntent.putExtra(BackgroundProductionService.EXTRA_JOB_ID, jobId);
            context.startService(stopIntent);
        } else if ("resume".equals(action) && jobId != null && !jobId.isEmpty()) {
            JobStoreNative.updateJobStatus(context, jobId, "QUEUED", "بانتظار الاستئناف");
            JSONObject updated = JobStoreNative.getJob(context, jobId);
            if (updated != null) {
                BackgroundProductionService.postJobNotificationStatic(context, updated);
            }
        } else if ("retry".equals(action) && jobId != null && !jobId.isEmpty()) {
            JobStoreNative.updateJobStatus(context, jobId, "QUEUED", "إعادة المحاولة");
        }

        // Persist pending action & notify Capacitor bridge if active
        try {
            JSONObject payload = new JSONObject();
            payload.put("action", action);
            if (jobId != null) payload.put("jobId", jobId);
            if (projectId != null) payload.put("projectId", projectId);
            if (route != null) payload.put("route", route);
            payload.put("timestamp", System.currentTimeMillis());

            boolean delivered = BackgroundJobsPlugin.emitActionIfAlive(payload);
            if (!delivered || "open".equals(action) || "preview".equals(action) || "share".equals(action)) {
                JobStoreNative.savePendingAction(context, payload);
            }
        } catch (JSONException ignored) {}

        if ("open".equals(action) || "preview".equals(action) || "share".equals(action)) {
            Intent launch = new Intent(context, MainActivity.class);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            launch.putExtra(EXTRA_ACTION, action);
            if (jobId != null) launch.putExtra(EXTRA_JOB_ID, jobId);
            if (projectId != null) launch.putExtra(EXTRA_PROJECT_ID, projectId);
            launch.putExtra(EXTRA_ROUTE, route != null ? route : (projectId != null ? "project" : "jobs"));
            context.startActivity(launch);
        }
    }
}
