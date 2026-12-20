import {
  PRODUCTION_STAGES,
  calculateStageProgress,
  type NotificationEventType,
  type ProductionJob,
} from "./jobTypes.ts";
import type { ProductionJobManager } from "./jobManager.ts";

export interface StageExecutionContext {
  job: ProductionJob;
  signal: AbortSignal;
  artifacts: Record<string, unknown>;
  reportStageProgress: (fraction: number, completedScenes?: number, totalScenes?: number) => Promise<void>;
  isOnline: () => boolean;
}

export type StageHandler = (ctx: StageExecutionContext) => Promise<unknown>;

export interface PipelineRunOptions {
  manager: ProductionJobManager;
  jobId: string;
  handlers: Partial<Record<number, StageHandler>>;
  signal?: AbortSignal;
  isOnline?: () => boolean;
  isWifiConnected?: () => boolean;
  onEmitEvent?: (event: NotificationEventType, job: ProductionJob, detail?: string) => void;
  stopBeforeWebViewStages?: boolean;
}

export interface PipelineRunResult {
  job: ProductionJob | undefined;
  executedStages: number[];
  skippedStages: number[];
  pausedForWebView: boolean;
  completed: boolean;
  failed: boolean;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, signal: AbortSignal, stage: number): Promise<T> {
  if (signal.aborted) {
    throw new Error("JOB_CANCELLED");
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("JOB_CANCELLED"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      reject(new Error(`STAGE_${stage}_TIMEOUT_504`));
    }, timeoutMs);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (val) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        reject(err);
      }
    );
  });
}

/**
 * Executes the 14-stage production pipeline strictly using durable checkpoints:
 * - Already completed stages in `job.checkpoint.completedStageKeys` are skipped (no double API calls!).
 * - Respects user Wi-Fi-only preference and online state.
 * - Respects per-stage timeout and exclusive execution lock.
 * - Honestly pauses before WebView-dependent stages (11..12) when `stopBeforeWebViewStages` is set.
 */
export async function runCheckpointedPipeline(opts: PipelineRunOptions): Promise<PipelineRunResult> {
  const { manager, jobId, handlers } = opts;
  await manager.init();
  const initialJob = manager.getJob(jobId);
  if (!initialJob) {
    return {
      job: undefined,
      executedStages: [],
      skippedStages: [],
      pausedForWebView: false,
      completed: false,
      failed: true,
    };
  }

  if (initialJob.status === "COMPLETED") {
    return {
      job: initialJob,
      executedStages: [],
      skippedStages: PRODUCTION_STAGES.map((s) => s.stage),
      pausedForWebView: false,
      completed: true,
      failed: false,
    };
  }

  if (!manager.acquireLock(jobId)) {
    return {
      job: manager.getJob(jobId),
      executedStages: [],
      skippedStages: [],
      pausedForWebView: false,
      completed: false,
      failed: false,
    };
  }

  const controller = new AbortController();
  const externalAbort = () => controller.abort();
  opts.signal?.addEventListener("abort", externalAbort, { once: true });

  const executedStages: number[] = [];
  const skippedStages: number[] = [];
  const isOnline = opts.isOnline ?? (() => true);
  const settings = manager.getSettings();

  try {
    if (!isOnline() || (settings.wifiOnlyProduction && opts.isWifiConnected && !opts.isWifiConnected())) {
      const waiting = await manager.markWaitingNetwork(jobId);
      if (waiting) opts.onEmitEvent?.("offline", waiting);
      return {
        job: waiting,
        executedStages,
        skippedStages,
        pausedForWebView: false,
        completed: false,
        failed: false,
      };
    }

    const startJob = await manager.updateJob(jobId, {
      status: "RUNNING",
      errorDetails: undefined,
      nextRetryAt: undefined,
    });
    if (startJob) opts.onEmitEvent?.("job_started", startJob);

    for (const def of PRODUCTION_STAGES) {
      const liveJob = manager.getJob(jobId);
      if (!liveJob || liveJob.status === "CANCELLED" || liveJob.status === "PAUSED" || controller.signal.aborted) {
        return {
          job: liveJob,
          executedStages,
          skippedStages,
          pausedForWebView: false,
          completed: false,
          failed: false,
        };
      }

      const completedKeys = new Set(liveJob.checkpoint.completedStageKeys || []);
      if (completedKeys.has(def.key) || liveJob.checkpoint.lastCompletedStage >= def.stage) {
        skippedStages.push(def.stage);
        continue;
      }

      if (opts.stopBeforeWebViewStages && def.executionMode === "webview_required") {
        const paused = await manager.updateJob(jobId, {
          status: "PAUSED",
          currentStage: def.stage,
          stageLabel:
            settings.language === "en"
              ? "Ready for video rendering (open app)"
              : "جاهز لتصيير الفيديو (افتح التطبيق للمتابعة)",
          checkpoint: {
            ...liveJob.checkpoint,
            awaitingWebView: true,
            savedAt: new Date().toISOString(),
          },
        });
        return {
          job: paused,
          executedStages,
          skippedStages,
          pausedForWebView: true,
          completed: false,
          failed: false,
        };
      }

      const handler = handlers[def.stage];
      if (!handler) {
        // Stage not registered in this execution profile; stop cleanly so caller can continue it
        continue;
      }

      if (!isOnline() || (settings.wifiOnlyProduction && opts.isWifiConnected && !opts.isWifiConnected())) {
        const waiting = await manager.markWaitingNetwork(jobId);
        if (waiting) opts.onEmitEvent?.("offline", waiting);
        return {
          job: waiting,
          executedStages,
          skippedStages,
          pausedForWebView: false,
          completed: false,
          failed: false,
        };
      }

      const runningStageJob = await manager.updateJob(jobId, {
        currentStage: def.stage,
        stageLabel: settings.language === "en" ? def.enLabel : def.arLabel,
        status: "RUNNING",
        checkpoint: {
          ...liveJob.checkpoint,
          awaitingWebView: false,
          savedAt: new Date().toISOString(),
        },
      });
      if (runningStageJob && def.stage === 11) {
        opts.onEmitEvent?.("export_started", runningStageJob);
      }

      try {
        const artifact = await withTimeout(
          handler({
            job: runningStageJob || liveJob,
            signal: controller.signal,
            artifacts: { ...(liveJob.checkpoint.stageArtifacts || {}) },
            isOnline,
            reportStageProgress: async (fraction, completedScenes, totalScenes) => {
              const cur = manager.getJob(jobId);
              if (!cur || cur.status === "CANCELLED" || cur.status === "PAUSED") return;
              const pct = calculateStageProgress(def.stage, fraction, cur.checkpoint.lastCompletedStage);
              const updated = await manager.updateJob(jobId, {
                progress: pct,
                ...(completedScenes !== undefined ? { completedScenes } : {}),
                ...(totalScenes !== undefined ? { totalScenes } : {}),
              });
              if (updated) {
                opts.onEmitEvent?.(def.stage >= 11 ? "export_progress" : "job_progress", updated);
              }
            },
          }),
          def.timeoutMs,
          controller.signal,
          def.stage
        );

        const afterCheckpoint = await manager.saveCheckpoint(jobId, def.stage, def.key, artifact);
        executedStages.push(def.stage);

        if (afterCheckpoint) {
          if (def.stage === 2) opts.onEmitEvent?.("script_done", afterCheckpoint);
          else if (def.stage === 4) opts.onEmitEvent?.("scenes_done", afterCheckpoint);
          else if (def.stage === 8) opts.onEmitEvent?.("tts_done", afterCheckpoint);
        }
      } catch (err) {
        const failure = await manager.recordStageFailure(jobId, def.stage, err);
        if (failure.job) {
          if (failure.error.isQuotaExhausted) {
            opts.onEmitEvent?.("quota_exhausted", failure.job, failure.error.message);
          } else if (failure.willRetry) {
            opts.onEmitEvent?.("job_retrying", failure.job, failure.error.message);
          } else if (failure.error.code !== "CANCELLED") {
            opts.onEmitEvent?.("stage_failed", failure.job, failure.error.message);
          }
        }
        return {
          job: failure.job,
          executedStages,
          skippedStages,
          pausedForWebView: false,
          completed: false,
          failed: !failure.willRetry && failure.error.code !== "CANCELLED",
        };
      }
    }

    const finalJob = manager.getJob(jobId);
    if (finalJob && finalJob.checkpoint.lastCompletedStage >= 14) {
      const done = await manager.updateJob(jobId, {
        status: "COMPLETED",
        currentStage: 14,
        progress: 100,
        stageLabel: settings.language === "en" ? "Completed" : "اكتمل الإنتاج",
      });
      if (done) opts.onEmitEvent?.("video_completed", done);
      return {
        job: done,
        executedStages,
        skippedStages,
        pausedForWebView: false,
        completed: true,
        failed: false,
      };
    }

    return {
      job: finalJob,
      executedStages,
      skippedStages,
      pausedForWebView: false,
      completed: false,
      failed: false,
    };
  } finally {
    opts.signal?.removeEventListener("abort", externalAbort);
    manager.releaseLock(jobId);
  }
}
