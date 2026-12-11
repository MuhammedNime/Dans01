import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { MathProject } from "../types";
import { getExportDimensions } from "./aspectRatio";
import { scheduleBackgroundMusic, scheduleCustomMusicBuffer, scheduleSlideSfx } from "./audioEngine";
import { renderSlideFrame } from "./canvasRenderer";
import { drawRichMath } from "./mathNotation";
import { clampNarrationSpeed } from "./slideTiming";
import { computeTransitionFx } from "./stageMotionFx";
import { resolveSlidePalette } from "./themePalette";

function renderFrameWithTransition(
  ctx: CanvasRenderingContext2D,
  transitionScratchCanvas: HTMLCanvasElement | null,
  dims: { width: number; height: number; scaleX: number; scaleY: number },
  project: MathProject,
  slideTimings: SlideTiming[],
  activeIdx: number,
  localElapsed: number,
  totalElapsed: number,
  avatarImage: HTMLImageElement | null
) {
  const transition = project.brand.overlaySettings?.transition || "none";
  const transDur =
    transition === "match_cut" ? 0.68 : transition === "iris_wipe" ? 0.52 : 0.42;
  const hasTransition =
    transition !== "none" &&
    activeIdx > 0 &&
    localElapsed < transDur &&
    transitionScratchCanvas !== null;

  if (hasTransition && transitionScratchCanvas) {
    const prevIdx = activeIdx - 1;
    const prevDur = slideTimings[prevIdx]?.duration ?? project.slides[prevIdx].durationSec ?? 4;
    ctx.save();
    ctx.scale(dims.scaleX, dims.scaleY);
    renderSlideFrame(
      ctx,
      project.slides[prevIdx],
      prevIdx,
      project.slides.length,
      project.brand,
      prevDur,
      avatarImage,
      totalElapsed,
      project.aspectRatio,
      project.slides
    );
    ctx.restore();

    const sCtx = transitionScratchCanvas.getContext("2d");
    if (sCtx) {
      sCtx.clearRect(0, 0, dims.width, dims.height);
      sCtx.save();
      sCtx.scale(dims.scaleX, dims.scaleY);
      renderSlideFrame(
        sCtx,
        project.slides[activeIdx],
        activeIdx,
        project.slides.length,
        project.brand,
        localElapsed,
        avatarImage,
        totalElapsed,
        project.aspectRatio,
        project.slides
      );
      sCtx.restore();

      const transFx = computeTransitionFx(transition, localElapsed, true);
      const activeSlide = project.slides[activeIdx];
      const prevSlide = project.slides[prevIdx];
      const palette = resolveSlidePalette(
        activeSlide.theme,
        project.brand.customTheme,
        project.brand.visualStyle
      );

      ctx.save();
      if (transFx.irisRadiusPct !== null) {
        const irisR = Math.max(
          8,
          (transFx.irisRadiusPct / 100) * Math.hypot(dims.width * 0.5, dims.height * 0.52)
        );
        ctx.beginPath();
        ctx.arc(dims.width * 0.5, dims.height * 0.48, irisR, 0, Math.PI * 2);
        ctx.clip();
      }

      ctx.globalAlpha = transFx.opacity;
      ctx.translate(
        dims.width / 2 + transFx.translateX * dims.scaleX,
        dims.height / 2 + transFx.translateY * dims.scaleY
      );
      if (transFx.scale !== 1) {
        ctx.scale(transFx.scale, transFx.scale);
      }
      if (transFx.skewXDeg !== 0) {
        ctx.transform(1, 0, Math.tan((transFx.skewXDeg * Math.PI) / 180), 1, 0, 0);
      }
      ctx.translate(-dims.width / 2, -dims.height / 2);
      ctx.drawImage(transitionScratchCanvas, 0, 0);
      ctx.restore();

      // Iris glowing ring
      if (transFx.irisRingAlpha > 0.02 && transFx.irisRadiusPct !== null) {
        const irisR = Math.max(
          12,
          (transFx.irisRadiusPct / 100) * Math.hypot(dims.width * 0.5, dims.height * 0.52)
        );
        ctx.save();
        ctx.globalAlpha = transFx.irisRingAlpha;
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 10 * dims.scaleX;
        ctx.beginPath();
        ctx.arc(dims.width * 0.5, dims.height * 0.48, irisR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Whip Pan speed streaks
      if (transFx.whipStreakAlpha > 0.02) {
        ctx.save();
        ctx.lineCap = "round";
        [0.18, 0.31, 0.46, 0.62, 0.77].forEach((yFrac, sIdx) => {
          ctx.globalAlpha = transFx.whipStreakAlpha * (0.5 + 0.1 * sIdx);
          ctx.strokeStyle = sIdx % 2 === 0 ? palette.accent : palette.secondaryAccent;
          ctx.lineWidth = (5 + (sIdx % 3) * 2) * dims.scaleX;
          ctx.beginPath();
          ctx.moveTo(dims.width * (0.08 + sIdx * 0.06), dims.height * yFrac);
          ctx.lineTo(dims.width * (0.76 + (sIdx % 2) * 0.16), dims.height * yFrac);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Match-Cut outgoing carried equation
      if (transFx.matchCutCarryAlpha > 0.02 && prevSlide?.mainExpression) {
        ctx.save();
        ctx.scale(dims.scaleX, dims.scaleY);
        const logicW = dims.width / dims.scaleX;
        const logicH = dims.height / dims.scaleY;
        const carryScale = 1.04 - 0.18 * transFx.matchCutCarryProgress;
        const carryY = logicH * 0.44 + 70 - transFx.matchCutCarryProgress * 54;
        ctx.translate(logicW * 0.5, carryY);
        ctx.scale(carryScale, carryScale);
        drawRichMath(ctx, prevSlide.mainExpression, {
          cx: 0,
          cy: 0,
          baseSize: logicW > logicH ? 56 : 76,
          maxWidth: logicW - 240,
          inkColor: palette.accent,
          accentColor: palette.accent,
          alpha: transFx.matchCutCarryAlpha,
          notationMode: project.brand.notationMode || "latin",
        });
        ctx.restore();
      }
      return;
    }
  }

  ctx.save();
  ctx.scale(dims.scaleX, dims.scaleY);
  renderSlideFrame(
    ctx,
    project.slides[activeIdx],
    activeIdx,
    project.slides.length,
    project.brand,
    localElapsed,
    avatarImage,
    totalElapsed,
    project.aspectRatio,
    project.slides
  );
  ctx.restore();
}

function applyMusicDuckingEnvelope(
  gainParam: AudioParam,
  baseStart: number,
  baseVol: number,
  slideTimings: { start: number; duration: number; buffer?: AudioBuffer }[],
  includeTts: boolean,
  duckingEnabled: boolean,
  speed: number
) {
  gainParam.setValueAtTime(baseVol, baseStart);
  if (!duckingEnabled || !includeTts) return;

  const duckVol = Math.max(0.0005, baseVol * 0.24);
  let lastT = baseStart;

  for (const st of slideTimings) {
    if (!st.buffer) continue;
    const talkDur = Math.min(st.duration - 0.1, st.buffer.duration / speed);
    if (talkDur <= 0.15) continue;

    const tDownStart = Math.max(lastT, baseStart + st.start - 0.04);
    const tDownEnd = Math.max(tDownStart + 0.02, baseStart + st.start + 0.08);
    const tUpStart = Math.max(tDownEnd + 0.02, baseStart + st.start + talkDur - 0.05);
    const tUpEnd = Math.max(tUpStart + 0.04, baseStart + st.start + talkDur + 0.22);

    gainParam.setValueAtTime(baseVol, tDownStart);
    gainParam.linearRampToValueAtTime(duckVol, tDownEnd);
    gainParam.setValueAtTime(duckVol, tUpStart);
    gainParam.linearRampToValueAtTime(baseVol, tUpEnd);
    lastT = tUpEnd;
  }
}

function createMasterAudioBus(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  totalDuration: number
): AudioNode {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-14, startTime);
  compressor.knee.setValueAtTime(12, startTime);
  compressor.ratio.setValueAtTime(4, startTime);
  compressor.attack.setValueAtTime(0.005, startTime);
  compressor.release.setValueAtTime(0.18, startTime);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(1.0, startTime);
  if (totalDuration > 0.6) {
    const fadeStart = startTime + totalDuration - 0.25;
    masterGain.gain.setValueAtTime(1.0, fadeStart);
    masterGain.gain.linearRampToValueAtTime(0.001, startTime + totalDuration);
  }

  compressor.connect(masterGain);
  masterGain.connect(destination);
  return compressor;
}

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
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

interface SlideTiming {
  start: number;
  duration: number;
  buffer?: AudioBuffer;
}

async function loadAvatarImage(dataUrl?: string): Promise<HTMLImageElement | null> {
  if (!dataUrl) return null;
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function pickSupportedVideoCodec(
  width: number,
  height: number,
  bitrate: number
): Promise<string | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  const candidates = ["avc1.4d002a", "avc1.42002a", "avc1.64002a", "avc1.42E01F"];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: 30,
      });
      if (support.supported) return codec;
    } catch {
      // try next codec
    }
  }
  return null;
}

async function isAacSupported(sampleRate: number): Promise<boolean> {
  if (typeof AudioEncoder === "undefined" || typeof AudioData === "undefined") return false;
  try {
    const support = await AudioEncoder.isConfigSupported({
      codec: "mp4a.40.2",
      sampleRate,
      numberOfChannels: 2,
      bitrate: 128_000,
    });
    return Boolean(support.supported);
  } catch {
    return false;
  }
}

async function exportWithWebCodecsMp4(
  project: MathProject,
  avatarImage: HTMLImageElement | null,
  onProgress: (percent: number, statusText: string) => void
): Promise<ExportResult> {
  const sampleRate = 48000;
  const fps = 30;
  const dims = getExportDimensions(project.aspectRatio, project.exportQuality);

  const videoCodec = await pickSupportedVideoCodec(dims.width, dims.height, dims.bitrate);
  const aacOk = await isAacSupported(sampleRate);
  if (!videoCodec || !aacOk || typeof OfflineAudioContext === "undefined") {
    throw new Error("WEBCODECS_UNSUPPORTED");
  }
  try {
    await document.fonts?.ready;
  } catch {
    // Ignore font readiness wait failure
  }

  const audioSettings = project.brand.audioSettings || {
    includeTts: true,
    sfxEnabled: false,
    musicEnabled: false,
    musicVolume: 0.12,
    musicDucking: true,
    narrationSpeed: 1,
  };
  const speed = clampNarrationSpeed(audioSettings.narrationSpeed);
  const duckingEnabled = audioSettings.musicDucking !== false;

  // Decode TTS audio buffers first
  const decodeCtx = new OfflineAudioContext(2, sampleRate, sampleRate);
  const slideTimings: SlideTiming[] = [];
  let cursor = 0;

  for (let i = 0; i < project.slides.length; i++) {
    const slide = project.slides[i];
    onProgress(Math.round((i / project.slides.length) * 10), "تجهيز المسارات الصوتية...");
    let decoded: AudioBuffer | undefined;
    let dur = slide.durationSec || 4;
    if (audioSettings.includeTts && slide.audioBase64) {
      try {
        decoded = await decodeCtx.decodeAudioData(base64ToArrayBuffer(slide.audioBase64));
        dur = Math.max(1.8, (decoded.duration + 0.35) / speed);
      } catch {
        // Fallback to configured duration
      }
    }
    slideTimings.push({ start: cursor, duration: dur, buffer: decoded });
    cursor += dur;
  }

  const totalDuration = Math.max(1, cursor);
  const totalAudioSamples = Math.ceil(totalDuration * sampleRate);

  // Render full mixed audio offline (instantaneous, sample-accurate)
  onProgress(12, "مزج الصوت والمؤثرات بجودة عالية...");
  const offlineAudio = new OfflineAudioContext(2, totalAudioSamples, sampleRate);
  const masterBus = createMasterAudioBus(offlineAudio, offlineAudio.destination, 0, totalDuration);

  slideTimings.forEach((st, idx) => {
    if (audioSettings.includeTts && st.buffer) {
      const src = offlineAudio.createBufferSource();
      src.buffer = st.buffer;
      src.playbackRate.value = speed;
      src.connect(masterBus);
      src.start(st.start);
    }
    if (audioSettings.sfxEnabled) {
      scheduleSlideSfx(
        offlineAudio,
        masterBus,
        project.slides[idx],
        st.start,
        st.duration,
        idx === 0
      );
    }
  });
  if (audioSettings.musicEnabled && audioSettings.musicVolume > 0) {
    const musicGain = offlineAudio.createGain();
    musicGain.connect(masterBus);
    applyMusicDuckingEnvelope(
      musicGain.gain,
      0,
      audioSettings.musicVolume,
      slideTimings,
      audioSettings.includeTts,
      duckingEnabled,
      speed
    );

    let customBuf: AudioBuffer | null = null;
    if (audioSettings.customMusicBase64) {
      try {
        customBuf = await offlineAudio.decodeAudioData(
          base64ToArrayBuffer(audioSettings.customMusicBase64)
        );
      } catch {
        customBuf = null;
      }
    }
    if (customBuf) {
      scheduleCustomMusicBuffer(offlineAudio, musicGain, customBuf, 0, totalDuration, 1.0);
    } else {
      scheduleBackgroundMusic(
        offlineAudio,
        musicGain,
        0,
        totalDuration,
        1.0,
        audioSettings.musicPreset || "lofi"
      );
    }
  }
  const renderedAudio = await offlineAudio.startRendering();

  // Setup MP4 Muxer & Encoders
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width: dims.width,
      height: dims.height,
    },
    audio: {
      codec: "aac",
      sampleRate,
      numberOfChannels: 2,
    },
    fastStart: "in-memory",
  });

  let encoderError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });
  videoEncoder.configure({
    codec: videoCodec,
    width: dims.width,
    height: dims.height,
    bitrate: dims.bitrate,
    framerate: fps,
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });
  audioEncoder.configure({
    codec: "mp4a.40.2",
    sampleRate,
    numberOfChannels: 2,
    bitrate: 128_000,
  });

  // Encode stereo PCM audio in 1024-sample chunks
  const ch0 = renderedAudio.getChannelData(0);
  const ch1 = renderedAudio.numberOfChannels > 1 ? renderedAudio.getChannelData(1) : ch0;
  const chunkFrames = 1024;
  for (let offset = 0; offset < renderedAudio.length; offset += chunkFrames) {
    if (encoderError) throw encoderError;
    const count = Math.min(chunkFrames, renderedAudio.length - offset);
    const planar = new Float32Array(count * 2);
    planar.set(ch0.subarray(offset, offset + count), 0);
    planar.set(ch1.subarray(offset, offset + count), count);

    const audioData = new AudioData({
      format: "f32-planar",
      sampleRate,
      numberOfFrames: count,
      numberOfChannels: 2,
      timestamp: Math.round((offset / sampleRate) * 1_000_000),
      data: planar,
    });
    audioEncoder.encode(audioData);
    audioData.close();
  }

  // Render and encode video frames offline (faster than real-time, zero frame drops)
  const canvas = document.createElement("canvas");
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذّر تهيئة محرك الرسم للتصدير.");
  }

  const fadeScratchCanvas =
    (project.brand.overlaySettings?.transition || "none") !== "none"
      ? document.createElement("canvas")
      : null;
  if (fadeScratchCanvas) {
    fadeScratchCanvas.width = dims.width;
    fadeScratchCanvas.height = dims.height;
  }

  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let f = 0; f < totalFrames; f++) {
    if (encoderError) throw encoderError;
    const t = f / fps;

    let activeIdx = 0;
    for (let i = 0; i < slideTimings.length; i++) {
      if (t >= slideTimings[i].start) activeIdx = i;
    }
    const localElapsed = t - slideTimings[activeIdx].start;

    renderFrameWithTransition(
      ctx,
      fadeScratchCanvas,
      dims,
      project,
      slideTimings,
      activeIdx,
      localElapsed,
      t,
      avatarImage
    );

    const videoFrame = new VideoFrame(canvas, {
      timestamp: Math.round(t * 1_000_000),
      duration: frameDurationUs,
    });
    videoEncoder.encode(videoFrame, { keyFrame: f % (fps * 2) === 0 });
    videoFrame.close();

    // Yield occasionally for UI progress updates & encoder backpressure
    while (videoEncoder.encodeQueueSize > 8) {
      await new Promise((r) => setTimeout(r, 8));
    }
    if (f % 6 === 0 || f === totalFrames - 1) {
      const pct = Math.min(96, Math.max(15, Math.round(15 + (f / totalFrames) * 81)));
      onProgress(pct, `تصيير سريع MP4: المشهد ${activeIdx + 1} من ${project.slides.length}`);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress(98, "تجميع ملف MP4 النهائي...");
  await videoEncoder.flush();
  await audioEncoder.flush();
  videoEncoder.close();
  audioEncoder.close();

  if (encoderError) throw encoderError;

  muxer.finalize();
  onProgress(100, "اكتمل تصدير MP4 بنجاح!");
  return {
    blob: new Blob([target.buffer], { type: "video/mp4" }),
    mimeType: "video/mp4",
    extension: "mp4",
  };
}

async function exportWithMediaRecorder(
  project: MathProject,
  avatarImage: HTMLImageElement | null,
  onProgress: (percent: number, statusText: string) => void
): Promise<ExportResult> {
  const dims = getExportDimensions(project.aspectRatio, project.exportQuality);
  const canvas = document.createElement("canvas");
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذّر تهيئة محرك الرسم للتصدير.");
  }
  try {
    await document.fonts?.ready;
  } catch {
    // Ignore font readiness wait failure
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    musicDucking: true,
    narrationSpeed: 1,
  };
  const speed = clampNarrationSpeed(audioSettings.narrationSpeed);
  const duckingEnabled = audioSettings.musicDucking !== false;

  const slideTimings: SlideTiming[] = [];
  let cursor = 0;
  for (let i = 0; i < project.slides.length; i++) {
    const slide = project.slides[i];
    onProgress(Math.round((i / project.slides.length) * 12), "تجهيز المسارات الصوتية...");
    let decoded: AudioBuffer | undefined;
    let dur = slide.durationSec || 4;
    if (audioSettings.includeTts && slide.audioBase64) {
      try {
        decoded = await audioCtx.decodeAudioData(base64ToArrayBuffer(slide.audioBase64));
        dur = Math.max(1.8, (decoded.duration + 0.35) / speed);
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
    preferredMimes.find((c) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c.mime)) || {
      mime: "video/webm",
      ext: "webm",
    };

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: dims.bitrate,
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
  const masterBus = createMasterAudioBus(audioCtx, dest, baseAudioTime, totalDuration);

  slideTimings.forEach((st, idx) => {
    if (audioSettings.includeTts && st.buffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = st.buffer;
      src.playbackRate.value = speed;
      src.connect(masterBus);
      src.start(baseAudioTime + st.start);
    }
    if (audioSettings.sfxEnabled) {
      scheduleSlideSfx(
        audioCtx,
        masterBus,
        project.slides[idx],
        baseAudioTime + st.start,
        st.duration,
        idx === 0
      );
    }
  });

  let stopMusic = () => {};
  if (audioSettings.musicEnabled && audioSettings.musicVolume > 0) {
    const musicGain = audioCtx.createGain();
    musicGain.connect(masterBus);
    applyMusicDuckingEnvelope(
      musicGain.gain,
      baseAudioTime,
      audioSettings.musicVolume,
      slideTimings,
      audioSettings.includeTts,
      duckingEnabled,
      speed
    );

    let customBuf: AudioBuffer | null = null;
    if (audioSettings.customMusicBase64) {
      try {
        customBuf = await audioCtx.decodeAudioData(
          base64ToArrayBuffer(audioSettings.customMusicBase64)
        );
      } catch {
        customBuf = null;
      }
    }
    if (customBuf) {
      stopMusic = scheduleCustomMusicBuffer(audioCtx, musicGain, customBuf, baseAudioTime, totalDuration, 1.0);
    } else {
      stopMusic = scheduleBackgroundMusic(
        audioCtx,
        musicGain,
        baseAudioTime,
        totalDuration,
        1.0,
        audioSettings.musicPreset || "lofi"
      );
    }
  }

  const fadeScratchCanvas =
    (project.brand.overlaySettings?.transition || "none") !== "none"
      ? document.createElement("canvas")
      : null;
  if (fadeScratchCanvas) {
    fadeScratchCanvas.width = dims.width;
    fadeScratchCanvas.height = dims.height;
  }

  recorder.start(250);
  const startWall = performance.now();

  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - startWall) / 1000;
      if (elapsed >= totalDuration) {
        const lastIdx = project.slides.length - 1;
        const lastTiming = slideTimings[lastIdx];
        ctx.save();
        ctx.scale(dims.scaleX, dims.scaleY);
        renderSlideFrame(
          ctx,
          project.slides[lastIdx],
          lastIdx,
          project.slides.length,
          project.brand,
          lastTiming.duration,
          avatarImage,
          totalDuration,
          project.aspectRatio,
          project.slides
        );
        ctx.restore();
        onProgress(98, "إنهاء ضغط الفيديو...");
        resolve();
        return;
      }

      let activeIdx = 0;
      for (let i = 0; i < slideTimings.length; i++) {
        if (elapsed >= slideTimings[i].start) activeIdx = i;
      }
      const localElapsed = elapsed - slideTimings[activeIdx].start;
      renderFrameWithTransition(
        ctx,
        fadeScratchCanvas,
        dims,
        project,
        slideTimings,
        activeIdx,
        localElapsed,
        elapsed,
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

export async function exportProjectVideo(
  project: MathProject,
  onProgress: (percent: number, statusText: string) => void
): Promise<ExportResult> {
  const avatarImage = await loadAvatarImage(project.brand.avatarDataUrl);

  try {
    return await exportWithWebCodecsMp4(project, avatarImage, onProgress);
  } catch (err) {
    // Fallback cleanly to MediaRecorder if WebCodecs H.264/AAC is unsupported in this browser
    console.warn("Fast WebCodecs MP4 unavailable, falling back to MediaRecorder:", err);
    return exportWithMediaRecorder(project, avatarImage, onProgress);
  }
}
