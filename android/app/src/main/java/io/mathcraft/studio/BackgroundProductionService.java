package io.mathcraft.studio;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Android Foreground Service (dataSync) for persistent, resumable server-job monitoring
 * and honest native progress notifications.
 *
 * IMPORTANT: Does NOT pretend to execute WebView Canvas2D/MediaRecorder frame rendering in the
 * background. WebView-dependent export stages pause cleanly with a saved checkpoint until the
 * user opens the app.
 */
public class BackgroundProductionService extends Service {
    public static final String ACTION_START_JOB = "io.mathcraft.studio.SERVICE_START_JOB";
    public static final String ACTION_UPDATE_JOB = "io.mathcraft.studio.SERVICE_UPDATE_JOB";
    public static final String ACTION_STOP_JOB = "io.mathcraft.studio.SERVICE_STOP_JOB";
    public static final String EXTRA_JOB_ID = "extra_job_id";
    public static final String EXTRA_SERVER_BASE_URL = "extra_server_base_url";
    public static final String EXTRA_AUTH_TOKEN = "extra_auth_token";

    private static final long POLL_INTERVAL_MS = 5000L;
    private static final int MAX_TRANSIENT_POLL_FAILURES = 6;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private volatile String activeJobId = null;
    private volatile String serverBaseUrl = null;
    private volatile String authToken = null;
    private volatile boolean polling = false;
    private int transientFailures = 0;

    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            final String jId = activeJobId;
            if (!polling || jId == null) return;
            JSONObject localJob = JobStoreNative.getJob(BackgroundProductionService.this, jId);
            if (localJob == null) {
                stopSelfCleanly();
                return;
            }
            String status = localJob.optString("status", "");
            if ("COMPLETED".equals(status) || "CANCELLED".equals(status) || "FAILED".equals(status)) {
                postJobNotificationStatic(BackgroundProductionService.this, localJob);
                stopSelfCleanly();
                return;
            }
            if ("PAUSED".equals(status)) {
                postJobNotificationStatic(BackgroundProductionService.this, localJob);
                stopSelfCleanly();
                return;
            }

            if (serverBaseUrl != null && !serverBaseUrl.isEmpty()) {
                final String base = serverBaseUrl;
                final String token = authToken;
                executor.execute(() -> pollServerJob(jId, base, token));
            }
            mainHandler.postDelayed(this, POLL_INTERVAL_MS);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationChannels.ensureAll(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelfCleanly();
            return START_NOT_STICKY;
        }
        String action = intent.getAction();
        String jobId = intent.getStringExtra(EXTRA_JOB_ID);

        if (ACTION_STOP_JOB.equals(action)) {
            if (jobId == null || jobId.equals(activeJobId)) {
                stopSelfCleanly();
            }
            return START_NOT_STICKY;
        }

        if (jobId == null || jobId.isEmpty()) {
            stopSelfCleanly();
            return START_NOT_STICKY;
        }

        JSONObject job = JobStoreNative.getJob(this, jobId);
        if (job == null) {
            stopSelfCleanly();
            return START_NOT_STICKY;
        }

        if (ACTION_UPDATE_JOB.equals(action)) {
            postJobNotificationStatic(this, job);
            String st = job.optString("status", "");
            if (("COMPLETED".equals(st) || "CANCELLED".equals(st) || "FAILED".equals(st) || "PAUSED".equals(st))
                    && jobId.equals(activeJobId)) {
                stopSelfCleanly();
            }
            return START_NOT_STICKY;
        }

        // ACTION_START_JOB
        this.activeJobId = jobId;
        this.serverBaseUrl = intent.getStringExtra(EXTRA_SERVER_BASE_URL);
        this.authToken = intent.getStringExtra(EXTRA_AUTH_TOKEN);
        this.transientFailures = 0;

        int notifId = NotificationChannels.computeJobNotificationId(jobId);
        Notification notif = buildJobNotification(this, job);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(notifId, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(notifId, notif);
            }
        } catch (Exception e) {
            stopSelfCleanly();
            return START_NOT_STICKY;
        }

        if (!isNetworkReadyForJob()) {
            JobStoreNative.updateJobStatus(this, jobId, "WAITING_NETWORK", "بانتظار الشبكة المناسبة");
            JSONObject waiting = JobStoreNative.getJob(this, jobId);
            if (waiting != null) postJobNotificationStatic(this, waiting);
            ProductionJobWorker.enqueue(this, jobId, JobStoreNative.isWifiOnly(this), job.optString("projectId", ""));
            stopSelfCleanly();
            return START_NOT_STICKY;
        }

        polling = true;
        mainHandler.removeCallbacks(pollRunnable);
        if (serverBaseUrl != null && !serverBaseUrl.isEmpty()) {
            mainHandler.post(pollRunnable);
        }
        return START_REDELIVER_INTENT;
    }

    // Android 15 (API 35+) enforces a 6-hour limit on dataSync foreground services
    @Override
    public void onTimeout(int startId, int fgsType) {
        String jId = activeJobId;
        if (jId != null) {
            JobStoreNative.updateJobStatus(this, jId, "PAUSED", "توقف مؤقت عند حد النظام (جاهز للاستئناف)");
            JSONObject job = JobStoreNative.getJob(this, jId);
            if (job != null) postJobNotificationStatic(this, job);
            ProductionJobWorker.enqueue(this, jId, JobStoreNative.isWifiOnly(this), job != null ? job.optString("projectId", "") : "");
        }
        stopSelfCleanly();
    }

    private void pollServerJob(String jobId, String baseUrl, String token) {
        if (!baseUrl.startsWith("https://")) return;
        HttpURLConnection conn = null;
        try {
            String serverJobId = jobId;
            JSONObject local = JobStoreNative.getJob(this, jobId);
            if (local != null && local.has("serverJobId") && !local.optString("serverJobId").isEmpty()) {
                serverJobId = local.optString("serverJobId");
            }
            URL url = new URL(baseUrl.replaceAll("/+$", "") + "/api/jobs/" + java.net.URLEncoder.encode(serverJobId, "UTF-8"));
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(10000);
            if (token != null && !token.isEmpty()) {
                conn.setRequestProperty("Authorization", "Bearer " + token);
            }
            int code = conn.getResponseCode();
            if (code == 200) {
                transientFailures = 0;
                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) sb.append(line);
                reader.close();
                JSONObject response = new JSONObject(sb.toString());
                JSONObject remoteJob = response.optJSONObject("job");
                if (remoteJob != null) {
                    remoteJob.put("jobId", jobId);
                    JobStoreNative.upsertJob(this, remoteJob);
                    postJobNotificationStatic(this, remoteJob);
                    String status = remoteJob.optString("status", "");
                    if ("COMPLETED".equals(status) || "CANCELLED".equals(status) || "FAILED".equals(status) || "PAUSED".equals(status)) {
                        mainHandler.post(this::stopSelfCleanly);
                    }
                }
            } else if (code == 429 || code == 503 || code == 504) {
                transientFailures++;
                if (transientFailures >= MAX_TRANSIENT_POLL_FAILURES) {
                    ProductionJobWorker.enqueue(this, jobId, JobStoreNative.isWifiOnly(this), "");
                    mainHandler.post(this::stopSelfCleanly);
                }
            }
        } catch (Exception e) {
            transientFailures++;
            if (transientFailures >= MAX_TRANSIENT_POLL_FAILURES) {
                JobStoreNative.updateJobStatus(this, jobId, "WAITING_NETWORK", "بانتظار عودة الاتصال");
                JSONObject updated = JobStoreNative.getJob(this, jobId);
                if (updated != null) postJobNotificationStatic(this, updated);
                ProductionJobWorker.enqueue(this, jobId, JobStoreNative.isWifiOnly(this), "");
                mainHandler.post(this::stopSelfCleanly);
            }
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private boolean isNetworkReadyForJob() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return false;
        android.net.Network active = cm.getActiveNetwork();
        if (active == null) return false;
        NetworkCapabilities caps = cm.getNetworkCapabilities(active);
        if (caps == null || !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) return false;
        if (JobStoreNative.isWifiOnly(this)) {
            return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
        }
        return true;
    }

    private void stopSelfCleanly() {
        polling = false;
        mainHandler.removeCallbacks(pollRunnable);
        activeJobId = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_DETACH);
            } else {
                stopForeground(false);
            }
        } catch (Exception ignored) {}
        stopSelf();
    }

    @Override
    public void onDestroy() {
        polling = false;
        mainHandler.removeCallbacks(pollRunnable);
        executor.shutdownNow();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    public static void postJobNotificationStatic(Context context, JSONObject job) {
        NotificationChannels.ensureAll(context);
        String jobId = job.optString("jobId", "");
        if (jobId.isEmpty()) return;
        int notifId = NotificationChannels.computeJobNotificationId(jobId);
        Notification n = buildJobNotification(context, job);
        try {
            NotificationManagerCompat.from(context).notify(notifId, n);
        } catch (SecurityException ignored) {
            // Respect POST_NOTIFICATIONS denial on Android 13+
        }
    }

    public static Notification buildJobNotification(Context context, JSONObject job) {
        String jobId = job.optString("jobId", "job");
        String projectId = job.optString("projectId", "");
        String title = job.optString("projectTitle", "استوديو ماث كرافت");
        String stageLabel = job.optString("stageLabel", "جارٍ المعالجة...");
        String status = job.optString("status", "RUNNING");
        int progress = Math.max(0, Math.min(100, job.optInt("progress", 0)));
        int completedScenes = job.optInt("completedScenes", 0);
        int totalScenes = job.optInt("totalScenes", 0);
        int currentStage = job.optInt("currentStage", 1);

        String channelId = NotificationChannels.VIDEO_PRODUCTION;
        if ("COMPLETED".equals(status)) channelId = NotificationChannels.COMPLETED_JOBS;
        else if ("FAILED".equals(status)) channelId = NotificationChannels.ERRORS_AND_RETRIES;
        else if (currentStage >= 11) channelId = NotificationChannels.VIDEO_EXPORT;

        StringBuilder body = new StringBuilder(stageLabel);
        if (!"COMPLETED".equals(status) && !"FAILED".equals(status)) {
            body.append(" • ").append(progress).append("%");
        }
        if (totalScenes > 0) {
            body.append(" • ").append(completedScenes).append("/").append(totalScenes).append(" مشهد");
        }

        boolean ongoing = "RUNNING".equals(status);
        int baseReq = Math.abs(NotificationChannels.computeJobNotificationId(jobId)) % 100000 * 10;

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra(JobActionReceiver.EXTRA_ACTION, "open");
        openIntent.putExtra(JobActionReceiver.EXTRA_JOB_ID, jobId);
        openIntent.putExtra(JobActionReceiver.EXTRA_PROJECT_ID, projectId);
        openIntent.putExtra(JobActionReceiver.EXTRA_ROUTE, projectId.isEmpty() ? "jobs" : "project");
        PendingIntent contentPi = PendingIntent.getActivity(
                context, baseReq, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channelId)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle(title)
                .setContentText(body.toString())
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body.toString()))
                .setContentIntent(contentPi)
                .setOngoing(ongoing)
                .setAutoCancel(!ongoing)
                .setOnlyAlertOnce(ongoing)
                .setPriority(ongoing ? NotificationCompat.PRIORITY_LOW : NotificationCompat.PRIORITY_HIGH);

        if ("COMPLETED".equals(status)) {
            builder.setSmallIcon(android.R.drawable.stat_sys_download_done);
            builder.addAction(0, "معاينة", createActionPendingIntent(context, baseReq + 1, "preview", jobId, projectId, "project"));
            builder.addAction(0, "مشاركة", createActionPendingIntent(context, baseReq + 2, "share", jobId, projectId, "project"));
        } else if ("FAILED".equals(status)) {
            builder.setSmallIcon(android.R.drawable.stat_notify_error);
            builder.addAction(0, "إعادة المحاولة", createActionPendingIntent(context, baseReq + 3, "retry", jobId, projectId, "jobs"));
        } else if ("PAUSED".equals(status)) {
            builder.setProgress(100, progress, false);
            builder.addAction(0, "استئناف", createActionPendingIntent(context, baseReq + 4, "resume", jobId, projectId, "project"));
            builder.addAction(0, "إلغاء", createActionPendingIntent(context, baseReq + 5, "cancel", jobId, projectId, "jobs"));
        } else {
            builder.setProgress(100, progress, progress == 0 && "QUEUED".equals(status));
            builder.addAction(0, "إيقاف مؤقت", createActionPendingIntent(context, baseReq + 6, "pause", jobId, projectId, "project"));
            builder.addAction(0, "إلغاء", createActionPendingIntent(context, baseReq + 7, "cancel", jobId, projectId, "jobs"));
        }

        return builder.build();
    }

    private static PendingIntent createActionPendingIntent(
            Context context, int requestCode, String action, String jobId, String projectId, String route
    ) {
        Intent i = new Intent(context, JobActionReceiver.class);
        i.setAction(JobActionReceiver.ACTION_JOB_CONTROL);
        i.putExtra(JobActionReceiver.EXTRA_ACTION, action);
        i.putExtra(JobActionReceiver.EXTRA_JOB_ID, jobId);
        i.putExtra(JobActionReceiver.EXTRA_PROJECT_ID, projectId);
        i.putExtra(JobActionReceiver.EXTRA_ROUTE, route);
        return PendingIntent.getBroadcast(context, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
