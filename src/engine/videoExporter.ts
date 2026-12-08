import type { MathProject } from "../types";
import { scheduleBackgroundMusic, scheduleSlideSfx } from "./audioEngine";
import { CANVAS_HEIGHT, CANVAS_WIDTH, renderSlideFrame } from "./canvasRenderer";

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function decodeWavDuration(base64: string): Promise<number> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const buffer = await ctx.decodeAudioData(base64ToArrayBuffer(base64));
    return buffer.duration;
  } finally {
    await ctx.close();
  }
}

export interface ExportResult {
  blob: Blob;
  mimeType: string;
  extension: string;
}

export async function exportProjectVideo(
  project: MathProject,
  onProgress: (percent: number, statusText: string) => void
): Promise<ExportResult> {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذّر تهيئة محرك الرسم للتصدير.");
  }

  let avatarImage: HTMLImageElement | null = null;
  if (project.brand.avatarDataUrl) {
    avatarImage = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = project.brand.avatarDataUrl!;
    });
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();

  // Subtle carrier ensures MediaRecorder audio track remains active
  const silentGain = audioCtx.createGain();
  silentGain.gain.value = 0.0001;
  const osc = audioCtx.createOscillator();
  osc.frequency.value = 1;
  osc.connect(silentGain);
  silentGain.connect(dest);
  osc.start();

  const audioSettings = project.brand.audioSettings || {
    includeTts: true,
    sfxEnabled: false,
    musicEnabled: false,
    musicVolume: 0.12,
  };

  const slideTimings: { start: number; duration: number; buffer?: AudioBuffer }[] = [];
  let cursor = 0;
  for (let i = 0; i < project.slides.length; i++) {
    const slide = project.slides[i];
    onProgress(Math.round((i / project.slides.length) * 12), "تجهيز المسارات الصوتية...");
    let decoded: AudioBuffer | undefined;
    let dur = slide.durationSec || 4;
    if (audioSettings.includeTts && slide.audioBase64) {
      try {
        decoded = await audioCtx.decodeAudioData(base64ToArrayBuffer(slide.audioBase64));
        dur = Math.max(2.2, decoded.duration + 0.35);
      } catch {
        // Fallback to configured duration
      }
    }
    slideTimings.push({ start: cursor, duration: dur, buffer: decoded });
    cursor += dur;
  }

  const totalDuration = Math.max(1, cursor);
  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const preferredMimes = [
    { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
  ];

  const chosen =
    preferredMimes.find((c) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c.mime)) ||
    { mime: "video/webm", ext: "webm" };

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: 6_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const recordingFinished = new Promise<ExportResult>((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: chosen.mime });
      resolve({ blob, mimeType: chosen.mime, extension: chosen.ext });
    };
    recorder.onerror = () => reject(new Error("فشل تسجيل ملف الفيديو."));
  });

  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }

  const baseAudioTime = audioCtx.currentTime + 0.08;

  // Schedule optional TTS voiceover + optional SFX per slide
  slideTimings.forEach((st, idx) => {
    if (audioSettings.includeTts && st.buffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = st.buffer;
      src.connect(dest);
      src.start(baseAudioTime + st.start);
    }
    if (audioSettings.sfxEnabled) {
      scheduleSlideSfx(
        audioCtx,
        dest,
        project.slides[idx].layout,
        baseAudioTime + st.start,
        st.duration,
        idx === 0
      );
    }
  });

  // Schedule optional ambient Lo-Fi background music across entire video
  let stopMusic = () => {};
  if (audioSettings.musicEnabled && audioSettings.musicVolume > 0) {
    stopMusic = scheduleBackgroundMusic(
      audioCtx,
      dest,
      baseAudioTime,
      totalDuration,
      audioSettings.musicVolume
    );
  }

  recorder.start(250);
  const startWall = performance.now();

  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - startWall) / 1000;
      if (elapsed >= totalDuration) {
        const lastIdx = project.slides.length - 1;
        const lastTiming = slideTimings[lastIdx];
        renderSlideFrame(
          ctx,
          project.slides[lastIdx],
          lastIdx,
          project.slides.length,
          project.brand,
          lastTiming.duration,
          avatarImage
        );
        onProgress(98, "إنهاء ضغط الفيديو...");
        resolve();
        return;
      }

      let activeIdx = 0;
      for (let i = 0; i < slideTimings.length; i++) {
        if (elapsed >= slideTimings[i].start) activeIdx = i;
      }
      const localElapsed = elapsed - slideTimings[activeIdx].start;
      renderSlideFrame(
        ctx,
        project.slides[activeIdx],
        activeIdx,
        project.slides.length,
        project.brand,
        localElapsed,
        avatarImage
      );

      const pct = Math.min(97, Math.max(12, Math.round(12 + (elapsed / totalDuration) * 85)));
      onProgress(pct, `جارٍ التصيير: المشهد ${activeIdx + 1} من ${project.slides.length}`);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  recorder.stop();
  const result = await recordingFinished;

  try {
    stopMusic();
    osc.stop();
    await audioCtx.close();
  } catch {
    // ignore cleanup error
  }

  onProgress(100, "اكتمل التصدير بنجاح!");
  return result;
}
