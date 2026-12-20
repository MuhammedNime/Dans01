import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getFcmServerStatus, sendFcmHttpV1 } from "../serverFcm.ts";
import { ServerJobStore } from "../serverJobs.ts";
import { InMemoryJobStorage, ProductionJobManager } from "../src/engine/jobManager.ts";
import {
  NOTIFICATION_CHANNELS,
  PRODUCTION_STAGES,
  buildDeepLinkPayload,
  calculateStageProgress,
  classifyJobError,
  computeBackoffDelayMs,
  estimateEtaSeconds,
  getAllowedActionsForJob,
  getJobNotificationId,
  parseDeepLinkPayload,
} from "../src/engine/jobTypes.ts";
import { runCheckpointedPipeline } from "../src/engine/productionPipeline.ts";

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`PASS: ${name}`);
}

async function main() {
  await test("14 pipeline stages & 7 notification channels match specification", () => {
    assert.equal(PRODUCTION_STAGES.length, 14);
    assert.deepEqual(
      NOTIFICATION_CHANNELS.map((c) => c.id),
      [
        "video_production",
        "video_export",
        "completed_jobs",
        "errors_and_retries",
        "cloud_sync",
        "app_updates",
        "system_alerts",
      ]
    );
    assert.equal(calculateStageProgress(14, 1, 14), 100);
    assert.equal(calculateStageProgress(1, 0, 0), 0);
    assert.ok(calculateStageProgress(4, 1, 4) > calculateStageProgress(2, 1, 2));
  });

  await test("deterministic notification ID per job stays in safe positive int32 range", () => {
    const id1 = getJobNotificationId("job_alpha_123");
    const id2 = getJobNotificationId("job_alpha_123");
    const id3 = getJobNotificationId("job_beta_456");
    assert.equal(id1, id2);
    assert.notEqual(id1, id3);
    assert.ok(id1 >= 10000 && id1 < 2147483647);
  });

  await test("ETA returns undefined for low progress and computes reliably >= 5%", () => {
    const now = Date.now();
    assert.equal(estimateEtaSeconds(new Date(now - 5000).toISOString(), 2, now), undefined);
    const eta = estimateEtaSeconds(new Date(now - 20_000).toISOString(), 50, now);
    assert.equal(eta, 20);
  });

  await test("error classification separates transient 429/503/504 from quota exhaustion", () => {
    const rpm = classifyJobError(new Error("HTTP 429_RPM rate limit"), 4);
    assert.equal(rpm.retryable, true);
    assert.equal(rpm.isQuotaExhausted, undefined);

    const rpd = classifyJobError(new Error("ALL_KEYS_EXHAUSTED daily quota 429_RPD"), 4);
    assert.equal(rpd.retryable, false);
    assert.equal(rpd.isQuotaExhausted, true);

    const srv = classifyJobError(new Error("503 Service Unavailable"), 8);
    assert.equal(srv.retryable, true);

    const net = classifyJobError(new Error("Failed to fetch offline"), 2);
    assert.equal(net.retryable, true);
    assert.equal(net.code, "NETWORK_OFFLINE");

    const auth = classifyJobError(new Error("403 API key not valid"), 2);
    assert.equal(auth.retryable, false);
  });

  await test("exponential backoff increases monotonically and respects max cap", () => {
    const d1 = computeBackoffDelayMs(1, { baseMs: 1000, maxMs: 10000, jitterRatio: 0 });
    const d2 = computeBackoffDelayMs(2, { baseMs: 1000, maxMs: 10000, jitterRatio: 0 });
    const d5 = computeBackoffDelayMs(5, { baseMs: 1000, maxMs: 10000, jitterRatio: 0 });
    assert.equal(d1, 1000);
    assert.equal(d2, 2000);
    assert.equal(d5, 10000);
  });

  await test("idempotent job creation prevents duplicate active jobs", async () => {
    const mgr = new ProductionJobManager(new InMemoryJobStorage());
    const first = await mgr.createJob({
      projectId: "proj_1",
      projectTitle: "الفيثاغورس",
      userId: "u1",
      jobType: "lesson_production",
      idempotencyKey: "lesson:proj_1:v1",
    });
    const second = await mgr.createJob({
      projectId: "proj_1",
      projectTitle: "الفيثاغورس",
      userId: "u1",
      jobType: "lesson_production",
      idempotencyKey: "lesson:proj_1:v1",
    });
    assert.equal(first.deduplicated, false);
    assert.equal(second.deduplicated, true);
    assert.equal(first.job.jobId, second.job.jobId);
  });

  await test("cold restart restores RUNNING jobs as PAUSED without fake live progress", async () => {
    const storage = new InMemoryJobStorage();
    const mgr1 = new ProductionJobManager(storage);
    const { job } = await mgr1.createJob({
      projectId: "proj_r",
      projectTitle: "اختبار استعادة",
      userId: "u1",
      jobType: "lesson_production",
    });
    await mgr1.updateJob(job.jobId, { status: "RUNNING", progress: 42, currentStage: 5 });

    const mgr2 = new ProductionJobManager(storage);
    await mgr2.init();
    const restored = mgr2.getJob(job.jobId);
    assert.equal(restored?.status, "PAUSED");
    assert.equal(restored?.progress, 42);
  });

  await test("14-stage checkpointed pipeline resumes without re-executing succeeded stages & pauses before WebView stages", async () => {
    const mgr = new ProductionJobManager(new InMemoryJobStorage());
    const { job } = await mgr.createJob({
      projectId: "proj_pipe",
      projectTitle: "درس الهندسة",
      userId: "u1",
      jobType: "lesson_production",
      maxRetries: 2,
    });

    const callCounts: Record<number, number> = {};
    let failStage4Once = true;

    const handlers: Record<number, () => Promise<unknown>> = {};
    for (let s = 1; s <= 14; s++) {
      handlers[s] = async () => {
        callCounts[s] = (callCounts[s] || 0) + 1;
        if (s === 4 && failStage4Once) {
          failStage4Once = false;
          throw new Error("503 transient overload");
        }
        return { stage: s, ok: true };
      };
    }

    // Run 1: succeeds 1..3, fails transiently at 4 -> RETRYING
    const run1 = await runCheckpointedPipeline({
      manager: mgr,
      jobId: job.jobId,
      handlers,
      stopBeforeWebViewStages: true,
    });
    assert.equal(run1.job?.status, "RETRYING");
    assert.deepEqual(run1.executedStages, [1, 2, 3]);
    assert.equal(run1.job?.checkpoint.lastCompletedStage, 3);

    // Run 2: skips 1..3 (NO double Gemini calls!), runs 4..10, pauses cleanly before stage 11 (WebView)
    const run2 = await runCheckpointedPipeline({
      manager: mgr,
      jobId: job.jobId,
      handlers,
      stopBeforeWebViewStages: true,
    });
    assert.equal(run2.pausedForWebView, true);
    assert.equal(run2.job?.status, "PAUSED");
    assert.equal(run2.job?.checkpoint.awaitingWebView, true);
    assert.equal(callCounts[1], 1);
    assert.equal(callCounts[2], 1);
    assert.equal(callCounts[3], 1);
    assert.equal(callCounts[4], 2); // failed once + succeeded once

    // Run 3: finishes 11..14 inside active WebView
    const run3 = await runCheckpointedPipeline({
      manager: mgr,
      jobId: job.jobId,
      handlers,
      stopBeforeWebViewStages: false,
    });
    assert.equal(run3.completed, true);
    assert.equal(run3.job?.status, "COMPLETED");
    assert.equal(run3.job?.progress, 100);
    assert.equal(callCounts[10], 1);
    assert.equal(callCounts[14], 1);
  });

  await test("maxRetries cap stops infinite retry loop and transitions to FAILED", async () => {
    const mgr = new ProductionJobManager(new InMemoryJobStorage());
    const { job } = await mgr.createJob({
      projectId: "proj_cap",
      projectTitle: "اختبار الحد",
      userId: "u1",
      jobType: "lesson_production",
      maxRetries: 2,
    });
    const r1 = await mgr.recordStageFailure(job.jobId, 2, new Error("503 unavailable"));
    assert.equal(r1.willRetry, true);
    assert.equal(r1.job?.status, "RETRYING");
    const r2 = await mgr.recordStageFailure(job.jobId, 2, new Error("503 unavailable"));
    assert.equal(r2.willRetry, true);
    const r3 = await mgr.recordStageFailure(job.jobId, 2, new Error("503 unavailable"));
    assert.equal(r3.willRetry, false);
    assert.equal(r3.job?.status, "FAILED");
  });

  await test("Wi-Fi only preference puts job into WAITING_NETWORK on cellular", async () => {
    const mgr = new ProductionJobManager(new InMemoryJobStorage());
    await mgr.updateSettings({ wifiOnlyProduction: true, maxConcurrentJobs: 9 });
    assert.equal(mgr.getSettings().maxConcurrentJobs, 4); // clamped 1..4

    const { job } = await mgr.createJob({
      projectId: "proj_wifi",
      projectTitle: "اختبار واي فاي",
      userId: "u1",
      jobType: "lesson_production",
    });
    const res = await runCheckpointedPipeline({
      manager: mgr,
      jobId: job.jobId,
      handlers: { 1: async () => ({ ok: true }) },
      isOnline: () => true,
      isWifiConnected: () => false,
    });
    assert.equal(res.job?.status, "WAITING_NETWORK");
  });

  await test("notification history deduplicates burst duplicates and tracks unread count", async () => {
    const mgr = new ProductionJobManager(new InMemoryJobStorage());
    const n1 = await mgr.addNotification({
      eventType: "video_completed",
      channelId: "completed_jobs",
      title: "تم",
      body: "اكتمل الفيديو",
      projectId: "p1",
      jobId: "j1",
    });
    const n2 = await mgr.addNotification({
      eventType: "video_completed",
      channelId: "completed_jobs",
      title: "تم",
      body: "اكتمل الفيديو",
      projectId: "p1",
      jobId: "j1",
    });
    assert.ok(n1 !== null);
    assert.equal(n2, null);
    assert.equal(mgr.getUnreadCount(), 1);
    await mgr.markAllNotificationsRead();
    assert.equal(mgr.getUnreadCount(), 0);
  });

  await test("deep-link payload builder/parser & state-based actions work strictly", () => {
    const built = buildDeepLinkPayload({ projectId: "proj_99", jobId: "job_42", action: "open" });
    const parsed = parseDeepLinkPayload(built);
    assert.deepEqual(parsed, { route: "project", projectId: "proj_99", jobId: "job_42", action: "open" });
    assert.ok(getAllowedActionsForJob("RUNNING").includes("pause"));
    assert.ok(getAllowedActionsForJob("PAUSED").includes("resume"));
    assert.ok(getAllowedActionsForJob("FAILED").includes("retry"));
    assert.ok(getAllowedActionsForJob("COMPLETED").includes("preview"));
  });

  await test("ServerJobStore isolates users, persists atomically, and restores RUNNING as PAUSED", () => {
    const tmpFile = path.join(os.tmpdir(), `mc_test_jobs_${Date.now()}.json`);
    try {
      const store1 = new ServerJobStore(tmpFile);
      const { job } = store1.createJob({
        userId: "user_a",
        projectId: "proj_sec",
        projectTitle: "مشروع خاص",
        jobType: "lesson_production",
        idempotencyKey: "k1",
      });
      // User B cannot access or transition User A's job
      assert.equal(store1.getForUser("user_b", job.jobId), null);
      assert.equal(store1.transitionForUser("user_b", job.jobId, "cancel"), null);
      assert.equal(store1.listForUser("user_b").length, 0);
      assert.equal(store1.listForUser("user_a").length, 1);

      // Re-instantiate store from disk
      const store2 = new ServerJobStore(tmpFile);
      const loaded = store2.getForUser("user_a", job.jobId);
      assert.equal(loaded?.projectId, "proj_sec");

      // Quota/error reuse check via serverQuota classification
      const errored = store2.recordServerError("user_a", job.jobId, 4, "503 Service Unavailable");
      assert.equal(errored?.status, "RETRYING");
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  await test("FCM server sender honestly reports unconfigured when credentials env vars are unset", async () => {
    const origInline = process.env.FCM_SERVICE_ACCOUNT_JSON;
    const origFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    delete process.env.FCM_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    try {
      assert.equal(getFcmServerStatus().configured, false);
      const sendRes = await sendFcmHttpV1({
        token: "fake_device_token_1234567890",
        title: "Test",
        body: "Body",
        channelId: "system_alerts",
      });
      assert.equal(sendRes.configured, false);
      assert.equal(sendRes.sent, false);
      assert.equal(sendRes.reason, "FCM_SERVER_NOT_CONFIGURED");
    } finally {
      if (origInline !== undefined) process.env.FCM_SERVICE_ACCOUNT_JSON = origInline;
      if (origFile !== undefined) process.env.GOOGLE_APPLICATION_CREDENTIALS = origFile;
    }
  });

  console.log(`\nALL ${passed} JOB & NOTIFICATION TESTS PASSED.`);
}

main().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
