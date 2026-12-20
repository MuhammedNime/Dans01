package io.mathcraft.studio;

import android.app.PendingIntent;
import android.content.Intent;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Handles Firebase Cloud Messaging (FCM) token refresh and push notifications
 * with strict channel routing and deep-link opening into the target project.
 * Never embeds any service account keys or server secrets on the client.
 */
public class MathCraftMessagingService extends FirebaseMessagingService {

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        JobStoreNative.saveFcmToken(this, token);
        BackgroundJobsPlugin.emitFcmTokenIfAlive(token);
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        NotificationChannels.ensureAll(this);

        Map<String, String> data = remoteMessage.getData();
        String title = remoteMessage.getNotification() != null && remoteMessage.getNotification().getTitle() != null
                ? remoteMessage.getNotification().getTitle()
                : data.getOrDefault("title", "استوديو ماث كرافت");
        String body = remoteMessage.getNotification() != null && remoteMessage.getNotification().getBody() != null
                ? remoteMessage.getNotification().getBody()
                : data.getOrDefault("body", "");
        String channelId = NotificationChannels.normalizeChannel(data.get("channelId"));
        String jobId = data.get("jobId");
        String projectId = data.get("projectId");
        String route = data.getOrDefault("route", projectId != null && !projectId.isEmpty() ? "project" : "jobs");

        int notifId = NotificationChannels.computeJobNotificationId(
                jobId != null && !jobId.isEmpty() ? jobId : String.valueOf(System.currentTimeMillis())
        );

        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(JobActionReceiver.EXTRA_ACTION, "open");
        intent.putExtra(JobActionReceiver.EXTRA_ROUTE, route);
        if (jobId != null) intent.putExtra(JobActionReceiver.EXTRA_JOB_ID, jobId);
        if (projectId != null) intent.putExtra(JobActionReceiver.EXTRA_PROJECT_ID, projectId);

        PendingIntent pi = PendingIntent.getActivity(
                this,
                Math.abs(notifId) % 100000,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setContentIntent(pi)
                .setPriority(NotificationCompat.PRIORITY_HIGH);

        try {
            NotificationManagerCompat.from(this).notify(notifId, builder.build());
        } catch (SecurityException ignored) {
            // Respect POST_NOTIFICATIONS denial on Android 13+
        }
    }
}
