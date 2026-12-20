package io.mathcraft.studio;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * WorkManager Worker for deferrable, resumable, and network-constrained background tasks.
 * Survives app restarts and respects Android Doze & Wi-Fi-only preferences.
 */
public class ProductionJobWorker extends Worker {
    public static final String INPUT_JOB_ID = "input_job_id";
    public static final String INPUT_PROJECT_ID = "input_project_id";

    public ProductionJobWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        String jobId = getInputData().getString(INPUT_JOB_ID);
        String projectId = getInputData().getString(INPUT_PROJECT_ID);
        if (jobId == null || jobId.isEmpty()) {
            return Result.failure();
        }

        Context ctx = getApplicationContext();
        JSONObject job = JobStoreNative.getJob(ctx, jobId);
        if (job == null) {
            return Result.success();
        }

        String status = job.optString("status", "");
        if ("COMPLETED".equals(status) || "CANCELLED".equals(status)) {
            return Result.success();
        }

        if ("WAITING_NETWORK".equals(status)) {
            JobStoreNative.updateJobStatus(ctx, jobId, "QUEUED", "عاد الاتصال — جاهز للاستئناف");
            JSONObject updated = JobStoreNative.getJob(ctx, jobId);
            if (updated != null) {
                BackgroundProductionService.postJobNotificationStatic(ctx, updated);
            }
        }

        try {
            JSONObject payload = new JSONObject();
            payload.put("action", "resume");
            payload.put("jobId", jobId);
            if (projectId != null && !projectId.isEmpty()) payload.put("projectId", projectId);
            payload.put("route", "jobs");
            payload.put("timestamp", System.currentTimeMillis());

            boolean delivered = BackgroundJobsPlugin.emitActionIfAlive(payload);
            if (!delivered) {
                JobStoreNative.savePendingAction(ctx, payload);
            }
        } catch (JSONException ignored) {
            return Result.retry();
        }

        return Result.success();
    }

    public static void enqueue(Context context, String jobId, boolean wifiOnly, String projectId) {
        if (jobId == null || jobId.isEmpty()) return;
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(wifiOnly ? NetworkType.UNMETERED : NetworkType.CONNECTED)
                .build();

        Data input = new Data.Builder()
                .putString(INPUT_JOB_ID, jobId)
                .putString(INPUT_PROJECT_ID, projectId == null ? "" : projectId)
                .build();

        OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(ProductionJobWorker.class)
                .setConstraints(constraints)
                .setInputData(input)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
                .addTag("mathcraft_job_" + jobId)
                .build();

        WorkManager.getInstance(context)
                .enqueueUniqueWork("mathcraft_sync_" + jobId, ExistingWorkPolicy.REPLACE, req);
    }

    public static void cancel(Context context, String jobId) {
        if (jobId == null || jobId.isEmpty()) return;
        WorkManager.getInstance(context).cancelUniqueWork("mathcraft_sync_" + jobId);
    }
}
