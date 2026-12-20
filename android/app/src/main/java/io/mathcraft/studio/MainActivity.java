package io.mathcraft.studio;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;
import org.json.JSONException;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(BackgroundJobsPlugin.class);
        super.onCreate(savedInstanceState);
        NotificationChannels.ensureAll(this);
        handleDeepLinkIntent(getIntent(), true);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleDeepLinkIntent(intent, false);
    }

    private void handleDeepLinkIntent(Intent intent, boolean coldStart) {
        if (intent == null) return;
        String action = intent.getStringExtra(JobActionReceiver.EXTRA_ACTION);
        String jobId = intent.getStringExtra(JobActionReceiver.EXTRA_JOB_ID);
        String projectId = intent.getStringExtra(JobActionReceiver.EXTRA_PROJECT_ID);
        String route = intent.getStringExtra(JobActionReceiver.EXTRA_ROUTE);
        if (action == null && jobId == null && projectId == null && route == null) return;

        try {
            JSONObject payload = new JSONObject();
            payload.put("action", action != null ? action : "open");
            if (jobId != null) payload.put("jobId", jobId);
            if (projectId != null) payload.put("projectId", projectId);
            payload.put("route", route != null ? route : (projectId != null ? "project" : "jobs"));
            payload.put("timestamp", System.currentTimeMillis());

            if (coldStart) {
                JobStoreNative.savePendingAction(this, payload);
            } else {
                BackgroundJobsPlugin.emitDeepLinkIfAlive(payload);
            }
        } catch (JSONException ignored) {}
    }

    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN && requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX) {
            if (this.bridge != null) {
                PluginHandle pluginHandle = this.bridge.getPlugin("SocialLogin");
                if (pluginHandle != null) {
                    Plugin plugin = pluginHandle.getInstance();
                    if (plugin instanceof SocialLoginPlugin) {
                        ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
                    }
                }
            }
        }
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {
        // Marker required by @capgo/capacitor-social-login for Google scopes & intent routing
    }
}
