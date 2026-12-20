package io.mathcraft.studio;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;

public final class NotificationChannels {
    public static final String VIDEO_PRODUCTION = "video_production";
    public static final String VIDEO_EXPORT = "video_export";
    public static final String COMPLETED_JOBS = "completed_jobs";
    public static final String ERRORS_AND_RETRIES = "errors_and_retries";
    public static final String CLOUD_SYNC = "cloud_sync";
    public static final String APP_UPDATES = "app_updates";
    public static final String SYSTEM_ALERTS = "system_alerts";

    private NotificationChannels() {}

    public static int ensureAll(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return 0;
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return 0;
        }

        createChannel(nm, VIDEO_PRODUCTION, "إنتاج الفيديوهات", "تقدم مراحل إعداد الدرس والسيناريو والصوت",
                NotificationManager.IMPORTANCE_LOW, false, false);
        createChannel(nm, VIDEO_EXPORT, "تصدير الفيديو", "حالة تصيير وتصدير ملف الفيديو",
                NotificationManager.IMPORTANCE_LOW, false, false);
        createChannel(nm, COMPLETED_JOBS, "اكتمال المهام", "إشعار فوري عند جاهزية الفيديو وتأكيد سلامة الملف",
                NotificationManager.IMPORTANCE_HIGH, true, true);
        createChannel(nm, ERRORS_AND_RETRIES, "الأخطاء وإعادة المحاولة", "تنبيهات تعثر مرحلة أو استنفاد الحصة أو إعادة المحاولة",
                NotificationManager.IMPORTANCE_HIGH, true, true);
        createChannel(nm, CLOUD_SYNC, "المزامنة السحابية", "إشعارات حفظ ومزامنة المشاريع مع حسابك",
                NotificationManager.IMPORTANCE_LOW, false, false);
        createChannel(nm, APP_UPDATES, "تحديثات التطبيق", "تنبيه عند توفر إصدار جديد أو اكتمال تحميله",
                NotificationManager.IMPORTANCE_DEFAULT, true, false);
        createChannel(nm, SYSTEM_ALERTS, "تنبيهات النظام", "انقطاع وعودة الإنترنت وإدارة البطارية والموارد",
                NotificationManager.IMPORTANCE_DEFAULT, false, false);
        return 7;
    }

    private static void createChannel(
            NotificationManager nm,
            String id,
            String name,
            String description,
            int importance,
            boolean sound,
            boolean vibration
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.setDescription(description);
        channel.enableVibration(vibration);
        if (!sound) {
            channel.setSound(null, null);
        }
        nm.createNotificationChannel(channel);
    }

    public static String normalizeChannel(String raw) {
        if (VIDEO_PRODUCTION.equals(raw)
                || VIDEO_EXPORT.equals(raw)
                || COMPLETED_JOBS.equals(raw)
                || ERRORS_AND_RETRIES.equals(raw)
                || CLOUD_SYNC.equals(raw)
                || APP_UPDATES.equals(raw)
                || SYSTEM_ALERTS.equals(raw)) {
            return raw;
        }
        return SYSTEM_ALERTS;
    }

    public static int computeJobNotificationId(String jobId) {
        int hash = 0x811c9dc5;
        String src = jobId == null ? "default_job" : jobId;
        for (int i = 0; i < src.length(); i++) {
            hash ^= src.charAt(i);
            hash *= 0x01000193;
        }
        long unsigned = hash & 0xffffffffL;
        return (int) (10000L + (unsigned % 2147470000L));
    }
}
