import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { MathProject } from "../types";
import { getExportDimensions } from "./aspectRatio";
import { scheduleBackgroundMusic, scheduleCustomMusicBuffer, scheduleSlideSfx } from "./audioEngine";
import { connectVoicePolishChain } from "./audioPolish";
import { renderSlideFrame, renderYoutubeEndScreenFrame } from "./canvasRenderer";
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
  avatarImage: HTMLImageElement | null,
  pipMediaElement: HTMLImageElement | HTMLVideoElement | null = null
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
      project.slides,
      pipMediaElement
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
        project.slides,
        pipMediaElement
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
    project.slides,
    pipMediaElement
  );
  ctx.restore();

  // True Seamless Loop crossfade on the final 0.55s of the last slide back into Slide 0
  const endScreenActive =
    project.aspectRatio === "16:9" && project.brand.visualStyle?.youtubeEndScreen !== false;
  if (
    project.brand.visualStyle?.seamlessLoop &&
    !endScreenActive &&
    activeIdx === project.slides.length - 1 &&
    project.slides.length > 1 &&
    transitionScratchCanvas
  ) {
    const slideDur = slideTimings[activeIdx]?.duration ?? project.slides[activeIdx].durationSec ?? 4;
    const loopBlendWindow = Math.min(0.55, slideDur * 0.28);
    const remaining = slideDur - localElapsed;
    if (remaining >= 0 && remaining <= loopBlendWindow && loopBlendWindow > 0.05) {
      const blendT = 1 - remaining / loopBlendWindow;
      const eased = blendT * blendT * (3 - 2 * blendT);
      const sCtx = transitionScratchCanvas.getContext("2d");
      if (sCtx) {
        sCtx.clearRect(0, 0, dims.width, dims.height);
        sCtx.save();
        sCtx.scale(dims.scaleX, dims.scaleY);
        renderSlideFrame(
          sCtx,
          project.slides[0],
          0,
          project.slides.length,
          project.brand,
          0.04,
          avatarImage,
          0.04,
          project.aspectRatio,
          project.slides,
          pipMediaElement
        );
        sCtx.restore();

        ctx.save();
        ctx.globalAlpha = eased;
        const zoomIn = 0.97 + 0.03 * eased;
        ctx.translate(dims.width / 2, dims.height / 2);
        ctx.scale(zoomIn, zoomIn);
        ctx.translate(-dims.width / 2, -dims.height / 2);
        ctx.drawImage(transitionScratchCanvas, 0, 0);
        ctx.restore();
      }
    }
  }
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

async function loadPipMediaElement(
  pip?: MathProject["brand"]["visualStyle"] extends infer V
    ? V extends { pipOverlay?: infer P }
      ? P
      : never
    : never
): Promise<HTMLImageElement | HTMLVideoElement | null> {
  if (!pip || !pip.enabled || !pip.mediaDataUrl) return null;
  if (pip.mediaType === "video") {
    return new Promise<HTMLVideoElement | null>((resolve) => {
      const vid = document.createElement("video");
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = "auto";
      const timer = setTimeout(() => resolve(vid), 3000);
      vid.onloadeddata = () => {
        clearTimeout(timer);
        resolve(vid);
      };
      vid.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      vid.src = pip.mediaDataUrl!;
      vid.load();
    });
  }
  return loadAvatarImage(pip.mediaDataUrl);
}

async function seekVideoIfNeeded(el: HTMLImageElement | HTMLVideoElement | null, targetTimeSec: number) {
  if (!el || !(el instanceof HTMLVideoElement)) return;
  const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
  if (dur <= 0) return;
  const loopT = targetTimeSec % dur;
  if (Math.abs(el.currentTime - loopT) < 0.025) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    let fallback: ReturnType<typeof setTimeout> | null = null;
    const onSeeked = () => done();
    const done = () => {
      if (settled) return;
      settled = true;
      if (fallback !== null) clearTimeout(fallback);
      el.removeEventListener("seeked", onSeeked);
      resolve();
    };
    fallback = setTimeout(done, 80);
    el.addEventListener("seeked", onSeeked, { once: true });
    try {
      el.currentTime = loopT;
    } catch {
      done();
    }
  });
}

async function pickSupportedVideoCodec(
  width: number,
  height: number,
  bitrate: number,
  fps = 30
): Promise<string | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  // Include Level 5.1/5.2 profiles for 1440p/4K/60fps support
  const candidates = [
    "avc1.640033",
    "avc1.4d0033",
    "avc1.64002a",
    "avc1.4d002a",
    "avc1.42002a",
    "avc1.42E01F",
  ];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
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

const YOUTUBE_END_SCREEN_SEC = 5.5;

function isNativeCapacitorRuntime(): boolean {
  try {
    const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return Boolean(cap?.isNativePlatform?.());
  } catch {
    return false;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, errMsg: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(errMsg)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function exportWithWebCodecsMp4(
  project: MathProject,
  avatarImage: HTMLImageElement | null,
  pipMediaElement: HTMLImageElement | HTMLVideoElement | null,
  onProgress: (percent: number, statusText: string) => void,
  signal?: AbortSignal
): Promise<ExportResult> {
  const isNative = isNativeCapacitorRuntime();
  const sampleRate = 48000;
  const fps = project.brand.visualStyle?.exportFps === 60 ? 60 : 30;
  const dims = getExportDimensions(
    project.aspectRatio,
    project.exportQuality,
    project.brand.visualStyle?.exportResolution,
    fps
  );

  const videoCodec = await pickSupportedVideoCodec(dims.width, dims.height, dims.bitrate, fps);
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
    voicePolish: true,
  };
  const speed = clampNarrationSpeed(audioSettings.narrationSpeed);
  const duckingEnabled = audioSettings.musicDucking !== false;
  const voicePolishEnabled = audioSettings.voicePolish !== false;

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

  const contentDuration = Math.max(1, cursor);
  const hasEndScreen =
    project.aspectRatio === "16:9" && project.brand.visualStyle?.youtubeEndScreen !== false;
  const endScreenDur = hasEndScreen ? YOUTUBE_END_SCREEN_SEC : 0;
  const totalDuration = contentDuration + endScreenDur;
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
      connectVoicePolishChain(offlineAudio, src, masterBus, voicePolishEnabled);
      src.start(st.start);
    }
    if (audioSettings.sfxEnabled) {
      scheduleSlideSfx(
        offlineAudio,
        masterBus,
        project.slides[idx],
        st.start,
        st.duration,
        idx === 0,
        0,
        audioSettings.sfxVolume ?? 1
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
      scheduleCustomMusicBuffer(
        offlineAudio,
        musicGain,
        customBuf,
        0,
        totalDuration,
        1.0,
        audioSettings.musicStartOffsetSec ?? 0
      );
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
  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const canvas = document.createElement("canvas");
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذّر تهيئة محرك الرسم للتصدير.");
  }

  const needsScratch =
    (project.brand.overlaySettings?.transition || "none") !== "none" ||
    Boolean(project.brand.visualStyle?.seamlessLoop);
  const fadeScratchCanvas = needsScratch ? document.createElement("canvas") : null;
  if (fadeScratchCanvas) {
    fadeScratchCanvas.width = dims.width;
    fadeScratchCanvas.height = dims.height;
  }

  try {
    videoEncoder.configure({
      codec: videoCodec,
      width: dims.width,
      height: dims.height,
      bitrate: dims.bitrate,
      framerate: fps,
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

    const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
    const frameDurationUs = Math.round(1_000_000 / fps);
    const maxEncodeQueue = isNative ? 3 : 8;
    const yieldStep = isNative ? 3 : 6;

    for (let f = 0; f < totalFrames; f++) {
      if (signal?.aborted) throw new Error("EXPORT_CANCELLED");
      if (encoderError) throw encoderError;
      const t = f / fps;

      if (hasEndScreen && t >= contentDuration) {
        const endElapsed = t - contentDuration;
        ctx.save();
        ctx.scale(dims.scaleX, dims.scaleY);
        renderYoutubeEndScreenFrame(
          ctx,
          project.slides[project.slides.length - 1],
          project.brand,
          endElapsed,
          endScreenDur,
          avatarImage,
          project.aspectRatio
        );
        ctx.restore();

        const videoFrame = new VideoFrame(canvas, {
          timestamp: Math.round(t * 1_000_000),
          duration: frameDurationUs,
        });
        videoEncoder.encode(videoFrame, { keyFrame: f % (fps * 2) === 0 });
        videoFrame.close();

        while (videoEncoder.encodeQueueSize > maxEncodeQueue) {
          if (encoderError) throw encoderError;
          await new Promise((r) => setTimeout(r, 8));
        }
        if (f % yieldStep === 0 || f === totalFrames - 1) {
          const pct = Math.min(96, Math.max(15, Math.round(15 + (f / totalFrames) * 81)));
          onProgress(pct, "تصيير شاشة النهاية التفاعلية ليوتيوب...");
          await new Promise((r) => setTimeout(r, 0));
        }
        continue;
      }

      let activeIdx = 0;
      for (let i = 0; i < slideTimings.length; i++) {
        if (t >= slideTimings[i].start) activeIdx = i;
      }
      const localElapsed = t - slideTimings[activeIdx].start;
      if (pipMediaElement instanceof HTMLVideoElement) {
        await seekVideoIfNeeded(pipMediaElement, t);
      }

      renderFrameWithTransition(
        ctx,
        fadeScratchCanvas,
        dims,
        project,
        slideTimings,
        activeIdx,
        localElapsed,
        t,
        avatarImage,
        pipMediaElement
      );

      const videoFrame = new VideoFrame(canvas, {
        timestamp: Math.round(t * 1_000_000),
        duration: frameDurationUs,
      });
      videoEncoder.encode(videoFrame, { keyFrame: f % (fps * 2) === 0 });
      videoFrame.close();

      // Yield occasionally for UI progress updates & encoder backpressure
      while (videoEncoder.encodeQueueSize > maxEncodeQueue) {
        if (encoderError) throw encoderError;
        await new Promise((r) => setTimeout(r, 8));
      }
      if (f % yieldStep === 0 || f === totalFrames - 1) {
        const pct = Math.min(96, Math.max(15, Math.round(15 + (f / totalFrames) * 81)));
        onProgress(pct, `تصيير سريع MP4 (${fps}fps): المشهد ${activeIdx + 1} من ${project.slides.length}`);
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    // Release GPU canvas surfaces BEFORE flush/finalize to keep peak Android WebView RAM low
    canvas.width = 0;
    canvas.height = 0;
    if (fadeScratchCanvas) {
      fadeScratchCanvas.width = 0;
      fadeScratchCanvas.height = 0;
    }

    onProgress(97, "إنهاء ترميز الفيديو والصوت...");
    await withTimeout(videoEncoder.flush(), 25_000, "WEBCODECS_VIDEO_FLUSH_TIMEOUT");
    await withTimeout(audioEncoder.flush(), 15_000, "WEBCODECS_AUDIO_FLUSH_TIMEOUT");

    if (encoderError) throw encoderError;

    onProgress(98, "تجميع ملف MP4 النهائي...");
    await new Promise((r) => setTimeout(r, 0));
    muxer.finalize();
    const mp4Blob = new Blob([target.buffer], { type: "video/mp4" });
    return {
      blob: mp4Blob,
      mimeType: "video/mp4",
      extension: "mp4",
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    if (fadeScratchCanvas) {
      fadeScratchCanvas.width = 0;
      fadeScratchCanvas.height = 0;
    }
    try {
      if (videoEncoder.state !== "closed") videoEncoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder.state !== "closed") audioEncoder.close();
    } catch {
      // ignore
    }
  }
}

async function exportWithMediaRecorder(
  project: MathProject,
  avatarImage: HTMLImageElement | null,
  pipMediaElement: HTMLImageElement | HTMLVideoElement | null,
  onProgress: (percent: number, statusText: string) => void,
  signal?: AbortSignal
): Promise<ExportResult> {
  const fps = project.brand.visualStyle?.exportFps === 60 ? 60 : 30;
  const dims = getExportDimensions(
    project.aspectRatio,
    project.exportQuality,
    project.brand.visualStyle?.exportResolution,
    fps
  );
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

  let stopMusic = () => {};
  let canvasStream: MediaStream | null = null;
  let fadeScratchCanvas: HTMLCanvasElement | null = null;

  try {
    const audioSettings = project.brand.audioSettings || {
      includeTts: true,
      sfxEnabled: false,
      musicEnabled: false,
      musicVolume: 0.12,
      musicDucking: true,
      narrationSpeed: 1,
      voicePolish: true,
    };
    const speed = clampNarrationSpeed(audioSettings.narrationSpeed);
    const duckingEnabled = audioSettings.musicDucking !== false;
    const voicePolishEnabled = audioSettings.voicePolish !== false;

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

    const contentDuration = Math.max(1, cursor);
    const hasEndScreen =
      project.aspectRatio === "16:9" && project.brand.visualStyle?.youtubeEndScreen !== false;
    const endScreenDur = hasEndScreen ? YOUTUBE_END_SCREEN_SEC : 0;
    const totalDuration = contentDuration + endScreenDur;
    canvasStream = canvas.captureStream(fps);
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
        connectVoicePolishChain(audioCtx, src, masterBus, voicePolishEnabled);
        src.start(baseAudioTime + st.start);
      }
      if (audioSettings.sfxEnabled) {
        scheduleSlideSfx(
          audioCtx,
          masterBus,
          project.slides[idx],
          baseAudioTime + st.start,
          st.duration,
          idx === 0,
          0,
          audioSettings.sfxVolume ?? 1
        );
      }
    });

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
        stopMusic = scheduleCustomMusicBuffer(
          audioCtx,
          musicGain,
          customBuf,
          baseAudioTime,
          totalDuration,
          1.0,
          audioSettings.musicStartOffsetSec ?? 0
        );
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

    const needsScratchRec =
      (project.brand.overlaySettings?.transition || "none") !== "none" ||
      Boolean(project.brand.visualStyle?.seamlessLoop);
    fadeScratchCanvas = needsScratchRec ? document.createElement("canvas") : null;
    if (fadeScratchCanvas) {
      fadeScratchCanvas.width = dims.width;
      fadeScratchCanvas.height = dims.height;
    }

    if (pipMediaElement instanceof HTMLVideoElement) {
      pipMediaElement.currentTime = 0;
      pipMediaElement.play().catch(() => {});
    }

    recorder.start(250);
    const startWall = performance.now();

    await new Promise<void>((resolve) => {
      const tick = () => {
        if (signal?.aborted) {
          resolve();
          return;
        }
        const elapsed = (performance.now() - startWall) / 1000;
        if (elapsed >= totalDuration) {
          ctx.save();
          ctx.scale(dims.scaleX, dims.scaleY);
          if (hasEndScreen) {
            renderYoutubeEndScreenFrame(
              ctx,
              project.slides[project.slides.length - 1],
              project.brand,
              endScreenDur,
              endScreenDur,
              avatarImage,
              project.aspectRatio
            );
          } else {
            const lastIdx = project.slides.length - 1;
            const lastTiming = slideTimings[lastIdx];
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
              project.slides,
              pipMediaElement
            );
          }
          ctx.restore();
          onProgress(98, "إنهاء ضغط الفيديو...");
          resolve();
          return;
        }

        if (hasEndScreen && elapsed >= contentDuration) {
          ctx.save();
          ctx.scale(dims.scaleX, dims.scaleY);
          renderYoutubeEndScreenFrame(
            ctx,
            project.slides[project.slides.length - 1],
            project.brand,
            elapsed - contentDuration,
            endScreenDur,
            avatarImage,
            project.aspectRatio
          );
          ctx.restore();
          const pct = Math.min(97, Math.max(12, Math.round(12 + (elapsed / totalDuration) * 85)));
          onProgress(pct, "جارٍ التصيير: شاشة النهاية ليوتيوب");
          requestAnimationFrame(tick);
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
          avatarImage,
          pipMediaElement
        );

        const pct = Math.min(97, Math.max(12, Math.round(12 + (elapsed / totalDuration) * 85)));
        onProgress(pct, `جارٍ التصيير: المشهد ${activeIdx + 1} من ${project.slides.length}`);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    if (recorder.state !== "inactive") {
      recorder.stop();
    }
    const result = await recordingFinished;
    if (signal?.aborted) {
      throw new Error("EXPORT_CANCELLED");
    }
    onProgress(98, "تجهيز ملف الفيديو للحفظ...");
    return result;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    if (fadeScratchCanvas) {
      fadeScratchCanvas.width = 0;
      fadeScratchCanvas.height = 0;
    }
    if (pipMediaElement instanceof HTMLVideoElement) {
      try {
        pipMediaElement.pause();
      } catch {
        // ignore
      }
    }
    try {
      stopMusic();
    } catch {
      // ignore
    }
    try {
      osc.stop();
    } catch {
      // ignore
    }
    try {
      canvasStream?.getTracks().forEach((t) => t.stop());
      dest.stream.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    try {
      await audioCtx.close();
    } catch {
      // ignore cleanup error
    }
  }
}

export async function exportProjectVideo(
  project: MathProject,
  onProgress: (percent: number, statusText: string) => void,
  options?: { signal?: AbortSignal }
): Promise<ExportResult> {
  const signal = options?.signal;
  if (signal?.aborted) throw new Error("EXPORT_CANCELLED");
  const [avatarImage, pipMediaElement] = await Promise.all([
    loadAvatarImage(project.brand.avatarDataUrl),
    loadPipMediaElement(project.brand.visualStyle?.pipOverlay),
  ]);

  try {
    return await exportWithWebCodecsMp4(project, avatarImage, pipMediaElement, onProgress, signal);
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.message === "EXPORT_CANCELLED")) {
      throw new Error("EXPORT_CANCELLED");
    }
    // Fallback cleanly to MediaRecorder if WebCodecs H.264/AAC is unsupported in this browser
    console.warn("Fast WebCodecs MP4 unavailable, falling back to MediaRecorder:", err);
    return exportWithMediaRecorder(project, avatarImage, pipMediaElement, onProgress, signal);
  }
}
