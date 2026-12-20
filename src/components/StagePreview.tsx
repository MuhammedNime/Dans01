import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Crosshair,
  Download,
  FileText,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  Shield,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ASPECT_RATIO_OPTIONS, getAspectRatioSpec, resolveAspectRatio } from "../engine/aspectRatio";
import { scheduleBackgroundMusic, scheduleSlideSfx } from "../engine/audioEngine";
import { connectVoicePolishChain } from "../engine/audioPolish";
import { renderYoutubeEndScreenFrame } from "../engine/canvasRenderer";
import { computeNarrationCueState } from "../engine/narrationCue";
import {
  clampNarrationSpeed,
  getEffectiveSlideDuration,
  getSpeechWindowRatio,
} from "../engine/slideTiming";
import {
  BACKGROUND_PATTERN_OPTIONS,
  CAPTION_STYLE_OPTIONS,
  CARD_STYLE_OPTIONS,
  FONT_PRESET_OPTIONS,
  PROGRESS_STYLE_OPTIONS,
  STAGE_MOTION_OPTIONS,
  TRANSITION_OPTIONS,
  buildBrandPatchForPresentationPack,
  generateUniqueVisualLook,
  stepPresentationStylePack,
  type PresentationStyleCategory,
} from "../engine/visualDirector";
import type {
  AudioSettings,
  BackgroundPattern,
  CameraMotionMode,
  CaptionHighlightStyle,
  CardStylePreset,
  ChannelBrand,
  FontStylePreset,
  MathSlide,
  OverlaySettings,
  SlideHeaderAlign,
  SlideTransitionType,
  StageMotionPreset,
  VideoAspectRatio,
} from "../types";
import { KatexStage } from "./KatexStage";
import { PresentationStyleGallery } from "./PresentationStyleGallery";
import { SafeZoneOverlay } from "./SafeZoneOverlay";

export interface PreviewSeekSignal {
  slideIndex: number;
  timeSec: number;
  nonce: number;
}

interface StagePreviewProps {
  slides: MathSlide[];
  brand: ChannelBrand;
  aspectRatio?: VideoAspectRatio;
  onChangeAspectRatio?: (ratio: VideoAspectRatio) => void;
  activeSlideIndex: number;
  onSelectSlide: (idx: number) => void;
  onMoveSlide?: (from: number, to: number) => void;
  onUpdateAudioSettings: (patch: Partial<AudioSettings>) => void;
  onUpdateOverlaySettings: (patch: Partial<OverlaySettings>) => void;
  onExportVideo: () => void;
  onExportPdf?: () => void;
  onExportWorksheetPdf?: () => void;
  onExportPptx?: () => void;
  isExporting: boolean;
  exportProgress: number;
  exportStatus: string;
  exportedUrl: string | null;
  exportedFilename: string;
  showMergePanel?: boolean;
  compact?: boolean;
  onOpenFullPreview?: () => void;
  seekSignal?: PreviewSeekSignal | null;
  onDragLogo?: (customX: number, customY: number) => void;
  onUpdateBrand?: (patch: Partial<ChannelBrand>) => void;
  onUpdateSlide?: (idx: number, patch: Partial<MathSlide>) => void;
}

function formatTimeSec(sec: number): string {
  const clamped = Math.max(0, Math.round(sec));
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function StagePreview({
  slides,
  brand,
  aspectRatio,
  onChangeAspectRatio,
  activeSlideIndex,
  onSelectSlide,
  onMoveSlide,
  onUpdateAudioSettings,
  onUpdateOverlaySettings,
  onExportVideo,
  onExportPdf,
  onExportWorksheetPdf,
  onExportPptx,
  isExporting,
  exportProgress,
  exportStatus,
  exportedUrl,
  exportedFilename,
  showMergePanel = true,
  compact = false,
  onOpenFullPreview,
  seekSignal,
  onDragLogo,
  onUpdateBrand,
  onUpdateSlide,
}: StagePreviewProps) {
  const activeRatio = resolveAspectRatio(aspectRatio);
  const ratioSpec = getAspectRatioSpec(activeRatio);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAudioSlideIdRef = useRef<string | null>(null);
  const previewAudioCtxRef = useRef<AudioContext | null>(null);
  const stopBgMusicRef = useRef<(() => void) | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const skipNextResetRef = useRef(false);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const analyserDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const audioAmpRef = useRef(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [localTime, setLocalTime] = useState(0);
  const [audioAmplitude, setAudioAmplitude] = useState(0);
  const [showMergeOptions, setShowMergeOptions] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [showEndScreenPreview, setShowEndScreenPreview] = useState(false);
  const endScreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [penMode, setPenMode] = useState<"off" | "pen" | "laser">("off");
  const [penColor, setPenColor] = useState<string>("#DC2626");
  const localTimeRef = useRef(0);

  const audioSettings = brand.audioSettings || {
    includeTts: true,
    sfxEnabled: false,
    musicEnabled: false,
    musicVolume: 0.12,
    musicDucking: true,
    narrationSpeed: 1,
  };
  const narrationSpeed = clampNarrationSpeed(audioSettings.narrationSpeed);

  const currentSlide = slides[activeSlideIndex] || slides[0];
  const slideDurations = slides.map((s) => getEffectiveSlideDuration(s, audioSettings));
  const slideDuration = slideDurations[activeSlideIndex] || 4;

  const slideStartOffsets: number[] = [];
  let runningTotal = 0;
  for (const d of slideDurations) {
    slideStartOffsets.push(runningTotal);
    runningTotal += d;
  }
  const totalDuration = Math.max(1.5, runningTotal);
  const globalElapsed = Math.min(
    totalDuration,
    (slideStartOffsets[activeSlideIndex] || 0) + localTime
  );

  const overlaySettings = brand.overlaySettings || {
    showHeader: true,
    showCounter: true,
    showSlideTitle: true,
    showKicker: true,
    slideHeaderAlign: "right" as SlideHeaderAlign,
    showCaptions: true,
    showProgressBar: true,
  };

  const stopLiveSfxAndMusic = () => {
    if (stopBgMusicRef.current) {
      stopBgMusicRef.current();
      stopBgMusicRef.current = null;
    }
    musicGainRef.current = null;
    if (previewAudioCtxRef.current) {
      previewAudioCtxRef.current.close().catch(() => {});
      previewAudioCtxRef.current = null;
    }
  };

  const stopAudio = () => {
    analyserRef.current = null;
    analyserDataRef.current = null;
    audioAmpRef.current = 0;
    setAudioAmplitude(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    lastAudioSlideIdRef.current = null;
  };

  // Optional background music during live preview
  useEffect(() => {
    if (!isPlaying || isMuted || !audioSettings.musicEnabled) {
      if (stopBgMusicRef.current) {
        stopBgMusicRef.current();
        stopBgMusicRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = previewAudioCtxRef.current || new AudioCtx();
    previewAudioCtxRef.current = ctx;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const startMusic = async () => {
      const musicGain = ctx.createGain();
      const baseVol = audioSettings.musicVolume ?? 0.12;
      const shouldDuck =
        audioSettings.musicDucking !== false &&
        audioSettings.includeTts &&
        Boolean(currentSlide?.audioBase64);
      musicGain.gain.setValueAtTime(shouldDuck ? baseVol * 0.24 : baseVol, ctx.currentTime + 0.02);
      musicGain.connect(ctx.destination);
      musicGainRef.current = musicGain;

      if (audioSettings.customMusicBase64) {
        try {
          const bin = atob(audioSettings.customMusicBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const buf = await ctx.decodeAudioData(bytes.buffer.slice(0));
          if (cancelled) return;
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          src.connect(musicGain);
          const offsetSec =
            buf.duration > 0.25 ? Math.max(0, (audioSettings.musicStartOffsetSec || 0) % buf.duration) : 0;
          src.start(ctx.currentTime + 0.02, offsetSec);
          stopBgMusicRef.current = () => {
            try {
              src.stop();
              musicGain.disconnect();
            } catch {
              // ignore
            }
          };
          return;
        } catch {
          // fallback to procedural music
        }
      }
      if (cancelled) return;
      const stopProcedural = scheduleBackgroundMusic(
        ctx,
        musicGain,
        ctx.currentTime + 0.02,
        Math.max(12, totalDuration),
        1.0,
        audioSettings.musicPreset || "lofi"
      );
      stopBgMusicRef.current = () => {
        stopProcedural();
        try {
          musicGain.disconnect();
        } catch {
          // ignore
        }
      };
    };

    startMusic();

    return () => {
      cancelled = true;
      musicGainRef.current = null;
      if (stopBgMusicRef.current) {
        stopBgMusicRef.current();
        stopBgMusicRef.current = null;
      }
    };
  }, [
    isPlaying,
    isMuted,
    audioSettings.musicEnabled,
    audioSettings.musicVolume,
    audioSettings.musicPreset,
    audioSettings.musicStartOffsetSec,
    audioSettings.customMusicBase64,
    totalDuration,
  ]);

  // Live auto-ducking gain automation as slides change
  useEffect(() => {
    const gainNode = musicGainRef.current;
    const ctx = previewAudioCtxRef.current;
    if (!gainNode || !ctx || !isPlaying || !audioSettings.musicEnabled) return;
    const baseVol = audioSettings.musicVolume ?? 0.12;
    const shouldDuck =
      audioSettings.musicDucking !== false &&
      audioSettings.includeTts &&
      Boolean(currentSlide?.audioBase64);
    const target = shouldDuck ? baseVol * 0.24 : baseVol;
    try {
      gainNode.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    } catch {
      // ignore
    }
  }, [
    isPlaying,
    activeSlideIndex,
    currentSlide?.audioBase64,
    audioSettings.musicEnabled,
    audioSettings.musicVolume,
    audioSettings.musicDucking,
    audioSettings.includeTts,
  ]);

  // Optional TTS + optional SFX during live preview
  useEffect(() => {
    if (!isPlaying || !currentSlide) {
      stopAudio();
      return;
    }

    if (lastAudioSlideIdRef.current !== currentSlide.id) {
      stopAudio();
      lastAudioSlideIdRef.current = currentSlide.id;

      if (!isMuted) {
        if (audioSettings.includeTts && currentSlide.audioBase64) {
          const mime = currentSlide.audioMimeType || "audio/wav";
          const audio = new Audio(`data:${mime};base64,${currentSlide.audioBase64}`);
          audio.playbackRate = narrationSpeed;
          audio.currentTime = Math.min(
            localTimeRef.current * narrationSpeed,
            Math.max(0, (currentSlide.audioDurationSec || 4) - 0.1)
          );
          try {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            const ctx = previewAudioCtxRef.current || new AudioCtx();
            previewAudioCtxRef.current = ctx;
            if (ctx.state === "suspended") {
              ctx.resume().catch(() => {});
            }
            const srcNode = ctx.createMediaElementSource(audio);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            connectVoicePolishChain(ctx, srcNode, analyser, audioSettings.voicePolish !== false);
            analyser.connect(ctx.destination);
            analyserRef.current = analyser;
            analyserDataRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          } catch {
            analyserRef.current = null;
            analyserDataRef.current = null;
          }
          audio.play().catch(() => {});
          audioRef.current = audio;
        }

        if (audioSettings.sfxEnabled) {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = previewAudioCtxRef.current || new AudioCtx();
          previewAudioCtxRef.current = ctx;
          if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
          }
          scheduleSlideSfx(
            ctx,
            ctx.destination,
            currentSlide,
            ctx.currentTime + 0.02,
            slideDuration,
            activeSlideIndex === 0,
            localTimeRef.current,
            audioSettings.sfxVolume ?? 1.0
          );
        }
      }
    }
  }, [
    isPlaying,
    activeSlideIndex,
    currentSlide?.id,
    currentSlide?.audioBase64,
    currentSlide?.layout,
    isMuted,
    audioSettings.includeTts,
    audioSettings.sfxEnabled,
    audioSettings.sfxVolume,
    narrationSpeed,
    slideDuration,
  ]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
      audioRef.current.playbackRate = narrationSpeed;
    }
  }, [isMuted, narrationSpeed]);

  useEffect(() => {
    return () => {
      stopAudio();
      stopLiveSfxAndMusic();
    };
  }, []);

  useEffect(() => {
    if (!isPlaying || !currentSlide) return;

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const next = localTimeRef.current + dt;
      if (next >= slideDuration) {
        if (activeSlideIndex < slides.length - 1) {
          localTimeRef.current = 0;
          setLocalTime(0);
          onSelectSlide(activeSlideIndex + 1);
          return;
        } else {
          localTimeRef.current = slideDuration;
          setLocalTime(slideDuration);
          setIsPlaying(false);
          return;
        }
      }

      localTimeRef.current = next;
      setLocalTime(next);

      if (analyserRef.current && analyserDataRef.current && !isMuted) {
        analyserRef.current.getByteTimeDomainData(analyserDataRef.current);
        let sumSq = 0;
        const arr = analyserDataRef.current;
        for (let i = 0; i < arr.length; i++) {
          const norm = (arr[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.min(1, Math.sqrt(sumSq / arr.length) * 3.4);
        const smoothed = audioAmpRef.current * 0.58 + rms * 0.42;
        audioAmpRef.current = smoothed;
        setAudioAmplitude(smoothed);
      } else if (audioAmpRef.current > 0.01) {
        audioAmpRef.current = 0;
        setAudioAmplitude(0);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isMuted, activeSlideIndex, slides.length, slideDuration, currentSlide, onSelectSlide]);

  // Handle external seek requests (from morph row click or global scrubber)
  useEffect(() => {
    if (!seekSignal) return;
    setIsPlaying(false);
    stopAudio();
    const clamped = Math.max(0.01, Math.min(slideDurations[seekSignal.slideIndex] || slideDuration, seekSignal.timeSec));
    if (seekSignal.slideIndex !== activeSlideIndex) {
      skipNextResetRef.current = true;
      onSelectSlide(seekSignal.slideIndex);
    }
    localTimeRef.current = clamped;
    setLocalTime(clamped);
  }, [seekSignal?.nonce]);

  useEffect(() => {
    if (skipNextResetRef.current) {
      skipNextResetRef.current = false;
      return;
    }
    localTimeRef.current = 0;
    setLocalTime(0);
  }, [activeSlideIndex]);

  const timeToRender =
    isPlaying || localTime > 0
      ? localTime
      : currentSlide?.layout === "equation_morph" ||
          currentSlide?.layout === "live_solve" ||
          currentSlide?.layout === "long_division" ||
          currentSlide?.layout === "vertical_arithmetic" ||
          currentSlide?.layout === "sticks_math" ||
          currentSlide?.layout === "term_breakdown" ||
          currentSlide?.layout === "quadratic_cross"
        ? Math.max(0.5, slideDuration * 0.88)
        : Math.min(slideDuration * 0.72, 1.8);

  const previewProgress = Math.max(0, Math.min(1, timeToRender / Math.max(0.1, slideDuration)));
  const previewCueState = currentSlide
    ? computeNarrationCueState(
        currentSlide.narration,
        previewProgress,
        timeToRender,
        getSpeechWindowRatio(currentSlide, audioSettings),
        {
          audioEnergyProfile: currentSlide.audioEnergyProfile,
          audioSpeechRange: currentSlide.audioSpeechRange,
        }
      )
    : null;
  const studioPulse = isPlaying
    ? Math.max(audioAmplitude, previewCueState?.voicePulse || 0)
    : previewCueState?.activeCue
      ? previewCueState.activeCue.strength * 0.55
      : 0;

  // Render live 16:9 YouTube End Screen preview canvas when toggled
  useEffect(() => {
    if (!showEndScreenPreview || activeRatio !== "16:9") return;
    const canvas = endScreenCanvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let img: HTMLImageElement | null = null;
    if (brand.avatarDataUrl) {
      img = new Image();
      img.src = brand.avatarDataUrl;
    }
    const startT = performance.now();
    const draw = (now: number) => {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const el = ((now - startT) / 1000) % 5.5;
        renderYoutubeEndScreenFrame(
          ctx,
          slides[slides.length - 1],
          brand,
          el,
          5.5,
          img && img.complete ? img : null,
          "16:9"
        );
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [showEndScreenPreview, activeRatio, brand, slides]);

  const handleStep = (nextIdx: number) => {
    stopAudio();
    localTimeRef.current = 0;
    setLocalTime(0);
    onSelectSlide(Math.max(0, Math.min(slides.length - 1, nextIdx)));
  };

  const handleGlobalScrub = (targetGlobalSec: number) => {
    setIsPlaying(false);
    stopAudio();
    const clamped = Math.max(0, Math.min(totalDuration - 0.01, targetGlobalSec));
    let targetIdx = 0;
    for (let i = 0; i < slideStartOffsets.length; i++) {
      if (clamped >= slideStartOffsets[i]) targetIdx = i;
    }
    const nextLocal = Math.max(0.01, clamped - (slideStartOffsets[targetIdx] || 0));
    if (targetIdx !== activeSlideIndex) {
      skipNextResetRef.current = true;
      onSelectSlide(targetIdx);
    }
    localTimeRef.current = nextLocal;
    setLocalTime(nextLocal);
  };

  const handleTogglePlay = () => {
    if (!isPlaying) {
      if (activeSlideIndex === slides.length - 1 && localTimeRef.current >= slideDuration - 0.1) {
        localTimeRef.current = 0;
        setLocalTime(0);
        onSelectSlide(0);
      }
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    stopAudio();
    stopLiveSfxAndMusic();
    localTimeRef.current = 0;
    setLocalTime(0);
    onSelectSlide(0);
  };

  const audioReadyCount = slides.filter((s) => Boolean(s.audioBase64)).length;

  const compactFrameClass =
    activeRatio === "16:9"
      ? "w-[148px] aspect-video"
      : activeRatio === "1:1"
        ? "w-[118px] aspect-square"
        : activeRatio === "4:5"
          ? "w-[108px] aspect-[4/5]"
          : "w-[104px] aspect-[9/16]";

  const fullFrameClass =
    activeRatio === "16:9"
      ? showMergePanel
        ? "w-full max-w-[520px] aspect-video"
        : "w-full max-w-[760px] aspect-video"
      : activeRatio === "1:1"
        ? showMergePanel
          ? "w-full max-w-[400px] aspect-square"
          : "w-full max-w-[480px] aspect-square"
        : activeRatio === "4:5"
          ? showMergePanel
            ? "w-full max-w-[350px] aspect-[4/5]"
            : "w-full max-w-[400px] aspect-[4/5]"
          : "w-full max-w-[320px] aspect-[9/16]";

  if (compact) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center gap-3">
        <div
          dir="ltr"
          style={{
            boxShadow:
              studioPulse > 0.1
                ? `0 0 ${Math.round(14 * studioPulse)}px rgba(245, 158, 11, ${(0.35 * studioPulse).toFixed(2)})`
                : undefined,
          }}
          className={`relative ${compactFrameClass} rounded-xl overflow-hidden border ${
            studioPulse > 0.25 ? "border-amber-400" : "border-slate-200"
          } bg-[#F2F2F0] shrink-0 transition-shadow`}
        >
          {currentSlide && (
            <KatexStage
              slide={currentSlide}
              slideIndex={activeSlideIndex}
              totalSlides={slides.length}
              allSlides={slides}
              brand={brand}
              aspectRatio={activeRatio}
              slideElapsedSec={timeToRender}
              globalElapsedSec={(slideStartOffsets[activeSlideIndex] || 0) + timeToRender}
              audioAmplitude={isPlaying ? audioAmplitude : 0}
            />
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span className="font-bold text-slate-900 truncate">{currentSlide?.title || "المشهد الحالي"}</span>
            <span className="font-mono-num shrink-0">
              {activeSlideIndex + 1}/{slides.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono-num text-slate-500 w-9">
              {localTime.toFixed(1)}s
            </span>
            <input
              type="range"
              min={0}
              max={slideDuration}
              step={0.05}
              value={Math.min(localTime, slideDuration)}
              onChange={(e) => {
                const val = Number(e.target.value);
                setIsPlaying(false);
                localTimeRef.current = val;
                setLocalTime(val);
              }}
              aria-label="مؤشر وقت المشهد"
              className="flex-1 accent-[#DC2626] h-1.5"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="flex-1 min-h-[44px] sm:min-h-[40px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? "إيقاف" : "تشغيل"}</span>
            </button>
            {onOpenFullPreview && (
              <button
                type="button"
                onClick={onOpenFullPreview}
                className="min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                تكبير
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col items-center gap-4">
      <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 font-mono-num">
          <span>{ratioSpec.dimensionsLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{slides.length} مشاهد</span>
          <span aria-hidden="true">·</span>
          <span>{totalDuration.toFixed(1)} ث</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {onChangeAspectRatio && (
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 border border-slate-200">
              {ASPECT_RATIO_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeAspectRatio(opt.value)}
                  className={`min-h-[38px] sm:min-h-[26px] px-2.5 sm:px-2 py-0.5 rounded-md text-[11px] font-mono-num font-bold transition-colors whitespace-nowrap ${
                    activeRatio === opt.value
                      ? "bg-[#0F172A] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.value}
                </button>
              ))}
            </div>
          )}
          <span>الصوت: {audioReadyCount}/{slides.length}</span>
          <span aria-hidden="true">·</span>
          <span>{brand.notationMode === "arabic" ? "عربي (س، ١)" : "لاتيني (x, 1)"}</span>
          {(() => {
            const headerVisible =
              overlaySettings.showCounter !== false ||
              overlaySettings.showSlideTitle !== false ||
              overlaySettings.showKicker !== false;
            const currentAlign = overlaySettings.slideHeaderAlign || "right";
            const label = !headerVisible
              ? "العنوان: مخفي"
              : currentAlign === "center"
                ? "العنوان: وسط"
                : currentAlign === "left"
                  ? "العنوان: يسار"
                  : "العنوان: يمين";
            const cycleHeader = () => {
              if (!headerVisible) {
                onUpdateOverlaySettings({
                  showCounter: true,
                  showSlideTitle: true,
                  showKicker: true,
                  slideHeaderAlign: "right",
                });
              } else if (currentAlign === "right") {
                onUpdateOverlaySettings({ slideHeaderAlign: "center" });
              } else if (currentAlign === "center") {
                onUpdateOverlaySettings({ slideHeaderAlign: "left" });
              } else {
                onUpdateOverlaySettings({
                  showCounter: false,
                  showSlideTitle: false,
                  showKicker: false,
                });
              }
            };
            return (
              <button
                type="button"
                onClick={cycleHeader}
                title="تبديل موضع العنوان والعداد العلوي (يمين / وسط / يسار / إخفاء)"
                className={`min-h-[38px] sm:min-h-[28px] px-2.5 sm:px-2 py-0.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                  headerVisible
                    ? "bg-slate-900 border-slate-900 text-white"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                }`}
              >
                <span>{label}</span>
              </button>
            );
          })()}
          <button
            type="button"
            onClick={() => onUpdateOverlaySettings({ showCaptions: !overlaySettings.showCaptions })}
            title="إظهار أو إخفاء الكلام أسفل الفيديو"
            className={`min-h-[38px] sm:min-h-[28px] px-2.5 sm:px-2 py-0.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
              overlaySettings.showCaptions
                ? "bg-slate-900 border-slate-900 text-white"
                : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
            }`}
          >
            <span>{overlaySettings.showCaptions ? "الكلام السفلي: ظاهر" : "الكلام السفلي: مخفي"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSafeZones((v) => !v)}
            title="إظهار حدود أزرار المنصة أثناء المعاينة فقط"
            className={`min-h-[38px] sm:min-h-[28px] px-2.5 sm:px-2 py-0.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
              showSafeZones
                ? "bg-amber-50 border-amber-300 text-amber-900"
                : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Shield className="w-3 h-3" />
            <span>مناطق الأمان</span>
          </button>
          {onUpdateBrand && (
            <button
              type="button"
              onClick={() => {
                const bundle = generateUniqueVisualLook(brand);
                onUpdateBrand({
                  customTheme: bundle.customTheme,
                  visualStyle: bundle.visualStyle,
                  overlaySettings: {
                    ...brand.overlaySettings,
                    ...bundle.overlayPatch,
                  },
                });
              }}
              title="تبديل الألوان والخلفية والخط والإطار بمظهر فريد"
              className="min-h-[38px] sm:min-h-[28px] px-2.5 sm:px-2 py-0.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 text-[11px] font-bold hover:bg-amber-100 flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <Shuffle className="w-3 h-3" />
              <span>مظهر فريد 🎲</span>
            </button>
          )}
        </div>
      </div>

      {/* Multi-Aspect Video Stage (9:16 / 16:9 / 1:1) with Live Studio Voice Pulse */}
      <div
        dir="ltr"
        style={{
          boxShadow:
            studioPulse > 0.08
              ? `0 0 ${Math.round(28 * studioPulse)}px rgba(245, 158, 11, ${(0.34 * studioPulse).toFixed(2)})`
              : undefined,
        }}
        className={`relative ${fullFrameClass} rounded-2xl overflow-hidden border-2 ${
          previewCueState?.activeCue
            ? "border-amber-400"
            : studioPulse > 0.25
              ? "border-[#DC2626]/60"
              : "border-slate-200"
        } bg-[#F2F2F0] shadow-sm transition-all`}
      >
        {currentSlide && (
          <KatexStage
            slide={currentSlide}
            slideIndex={activeSlideIndex}
            totalSlides={slides.length}
            allSlides={slides}
            brand={brand}
            aspectRatio={activeRatio}
            slideElapsedSec={timeToRender}
            globalElapsedSec={(slideStartOffsets[activeSlideIndex] || 0) + timeToRender}
            audioAmplitude={isPlaying ? audioAmplitude : 0}
            onDragLogo={penMode === "off" ? onDragLogo : undefined}
            drawMode={
              onUpdateSlide && penMode !== "off"
                ? {
                    enabled: true,
                    color: penColor,
                    isLaser: penMode === "laser",
                    width: penMode === "laser" ? 10 : 6,
                  }
                : undefined
            }
            onAddFreehandStroke={
              onUpdateSlide
                ? (stroke) =>
                    onUpdateSlide(activeSlideIndex, {
                      freehandStrokes: [...(currentSlide.freehandStrokes || []), stroke],
                    })
                : undefined
            }
            onMoveGeometryVertex={
              onUpdateSlide && currentSlide.visualData?.geometryConstruction
                ? (nodeId, x, y) => {
                    const gc = currentSlide.visualData!.geometryConstruction!;
                    const nextNodes = gc.nodes.map((n) =>
                      n.id === nodeId ? { ...n, x, y } : n
                    );
                    const nextCases = gc.cases?.map((c) =>
                      c.id === gc.activeCaseId
                        ? { ...c, vertices: { ...c.vertices, [nodeId]: { x, y } } }
                        : c
                    );
                    onUpdateSlide(activeSlideIndex, {
                      visualData: {
                        ...currentSlide.visualData,
                        geometryConstruction: {
                          ...gc,
                          nodes: nextNodes,
                          cases: nextCases,
                        },
                      },
                    });
                  }
                : undefined
            }
          />
        )}
        {showEndScreenPreview && activeRatio === "16:9" && (
          <canvas
            ref={endScreenCanvasRef}
            width={1920}
            height={1080}
            className="absolute inset-0 w-full h-full object-cover z-30"
          />
        )}
        {showSafeZones && <SafeZoneOverlay aspectRatio={activeRatio} />}
      </div>

      {/* Interactive Pen & Laser Pointer Toolbar over Stage */}
      {onUpdateSlide && currentSlide && (
        <div
          dir="rtl"
          className="w-full max-w-[360px] flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]"
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPenMode((m) => (m === "pen" ? "off" : "pen"))}
              className={`min-h-[32px] px-2.5 rounded-lg border font-bold flex items-center gap-1 transition-colors whitespace-nowrap ${
                penMode === "pen"
                  ? "bg-[#DC2626] border-[#DC2626] text-white"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>قلم حر</span>
            </button>
            <button
              type="button"
              onClick={() => setPenMode((m) => (m === "laser" ? "off" : "laser"))}
              className={`min-h-[32px] px-2.5 rounded-lg border font-bold flex items-center gap-1 transition-colors whitespace-nowrap ${
                penMode === "laser"
                  ? "bg-amber-500 border-amber-500 text-white"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Crosshair className="w-3 h-3" />
              <span>مؤشر ليزر</span>
            </button>
          </div>
          <div className="flex items-center gap-1">
            {["#DC2626", "#F59E0B", "#38BDF8", "#10B981", "#FFFFFF"].map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`لون القلم ${c}`}
                onClick={() => {
                  setPenColor(c);
                  if (penMode === "off") setPenMode("pen");
                }}
                style={{ backgroundColor: c }}
                className={`w-4 h-4 rounded-full border transition-transform ${
                  penColor === c ? "scale-125 ring-2 ring-slate-900 border-white" : "border-slate-300"
                }`}
              />
            ))}
            {(currentSlide.freehandStrokes?.length || 0) > 0 && (
              <>
                <button
                  type="button"
                  title="تراجع عن آخر خط"
                  onClick={() =>
                    onUpdateSlide(activeSlideIndex, {
                      freehandStrokes: (currentSlide.freehandStrokes || []).slice(0, -1),
                    })
                  }
                  className="min-h-[28px] px-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <Undo2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title="مسح كل الرسومات"
                  onClick={() => onUpdateSlide(activeSlideIndex, { freehandStrokes: [] })}
                  className="min-h-[28px] px-1.5 rounded border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Live Studio Voice-Motion Sync Pulse Strip */}
      <div
        dir="rtl"
        className="w-full max-w-[360px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
      >
        <div className="flex items-center gap-2">
          <span className="inline-flex items-end gap-[3px] h-4 w-5 justify-center">
            {[0.55, 1, 0.72, 0.88].map((mult, barIdx) => {
              const hPct = isPlaying
                ? Math.max(22, Math.min(100, Math.round((0.18 + studioPulse * mult) * 100)))
                : 24;
              return (
                <span
                  key={barIdx}
                  style={{ height: `${hPct}%` }}
                  className={`w-[3px] rounded-full transition-all duration-75 ${
                    isPlaying
                      ? previewCueState?.activeCue
                        ? "bg-amber-500"
                        : "bg-[#DC2626]"
                      : "bg-slate-300"
                  }`}
                />
              );
            })}
          </span>
          <span className="font-semibold text-slate-700">
            {isPlaying ? "نبض الاستديو متزامن مع الصوت" : "نبض الاستديو التفاعلي"}
          </span>
        </div>

        {previewCueState?.activeCue ? (
          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[11px] whitespace-nowrap">
            يضيء الآن: {previewCueState.activeCue.label}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap">
            {isPlaying ? "حركة حيّة" : "شغّل المعاينة"}
          </span>
        )}
      </div>

      {/* Continuous Global Video Timeline + Active Slide Scrubber */}
      <div className="w-full max-w-[360px] flex flex-col gap-3">
        {/* Global Timeline Bar across all slides */}
        <div className="flex flex-col gap-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
            <span>الخط الزمني للفيديو الكامل</span>
            <span className="font-mono-num">
              {formatTimeSec(globalElapsed)} / {formatTimeSec(totalDuration)}
            </span>
          </div>
          <div className="relative flex items-center h-5">
            <input
              type="range"
              min={0}
              max={totalDuration}
              step={0.05}
              value={globalElapsed}
              onChange={(e) => handleGlobalScrub(Number(e.target.value))}
              aria-label="الخط الزمني الكامل للفيديو"
              className="w-full accent-[#0F172A] cursor-pointer h-1.5 z-10"
            />
          </div>
        </div>

        {/* Active Slide Scrubber */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono-num text-slate-500 w-10 text-left">
            {localTime.toFixed(1)}s
          </span>
          <input
            type="range"
            min={0}
            max={slideDuration}
            step={0.05}
            value={Math.min(localTime, slideDuration)}
            onChange={(e) => {
              const val = Number(e.target.value);
              setIsPlaying(false);
              localTimeRef.current = val;
              setLocalTime(val);
            }}
            aria-label="مؤشر وقت المشهد"
            className="flex-1 accent-[#DC2626] cursor-pointer h-1.5"
          />
          <span className="text-xs font-mono-num text-slate-500 w-10 text-right">
            {slideDuration.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleReset}
              title="إعادة من البداية"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleStep(activeSlideIndex - 1)}
              disabled={activeSlideIndex === 0}
              title="المشهد السابق"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleTogglePlay}
            className="flex-1 min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? "إيقاف" : "تشغيل المعاينة"}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleStep(activeSlideIndex + 1)}
              disabled={activeSlideIndex >= slides.length - 1}
              title="المشهد التالي"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              title={isMuted ? "تشغيل الصوت" : "كتم الصوت"}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Presentation & Animation Style Flipper + Gallery */}
      {onUpdateBrand && (
        <div className="w-full max-w-[380px]">
          <PresentationStyleGallery
            brand={brand}
            compact
            onSelectPack={(packId) => {
              const res = buildBrandPatchForPresentationPack(brand, packId);
              if (res) onUpdateBrand(res.brandPatch);
            }}
            onStepPack={(delta: 1 | -1, category: PresentationStyleCategory) => {
              const res = stepPresentationStylePack(brand, delta, category);
              onUpdateBrand(res.brandPatch);
            }}
            onRandomLook={() => {
              const bundle = generateUniqueVisualLook(brand);
              onUpdateBrand({
                customTheme: bundle.customTheme,
                visualStyle: bundle.visualStyle,
                overlaySettings: {
                  ...brand.overlaySettings,
                  ...bundle.overlayPatch,
                },
              });
            }}
            onChangeMotionStyle={(motionStyle: StageMotionPreset) =>
              onUpdateBrand({
                visualStyle: {
                  ...brand.visualStyle,
                  presentationPackId: undefined,
                  motionStyle,
                },
              })
            }
            onChangeCameraMotion={(cameraMotion: CameraMotionMode) =>
              onUpdateBrand({
                visualStyle: {
                  ...brand.visualStyle,
                  cameraMotion,
                },
              })
            }
          />
        </div>
      )}

      {/* Visual Multi-Slide Proportional Timeline */}
      <div className="w-full max-w-[380px] flex flex-col gap-1.5">
        <div className="flex items-center gap-1 overflow-x-auto py-1 no-scrollbar">
          {slides.map((s, idx) => {
            const dur = slideDurations[idx] || 4;
            const isActive = idx === activeSlideIndex;
            const playheadPct = isActive ? Math.max(0, Math.min(100, (localTime / dur) * 100)) : 0;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleStep(idx)}
                style={{ flexGrow: Math.max(0.6, dur), flexBasis: "46px" }}
                title={`${s.title || `مشهد ${idx + 1}`} (${dur.toFixed(1)} ث)`}
                className={`relative min-h-[42px] min-w-[46px] px-2 py-1 rounded-lg overflow-hidden text-right transition-all border shrink-0 flex flex-col justify-between ${
                  isActive
                    ? "border-[#DC2626] bg-red-50 text-[#0F172A] shadow-xs"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {isActive && (
                  <span
                    className="absolute inset-y-0 right-0 bg-[#DC2626]/15 pointer-events-none transition-all duration-75"
                    style={{ width: `${playheadPct}%` }}
                  />
                )}
                <span className="relative z-10 flex items-center justify-between gap-1 text-[10px] font-mono-num font-bold leading-none">
                  <span className={isActive ? "text-[#DC2626]" : "text-slate-800"}>
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className={s.audioBase64 ? "text-emerald-600" : "text-slate-300"}>♪</span>
                </span>
                <span className="relative z-10 text-[9px] font-mono-num text-slate-500 leading-none">
                  {dur.toFixed(1)}s
                </span>
              </button>
            );
          })}
        </div>
        {onMoveSlide && slides.length > 1 && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 px-0.5">
            <span className="truncate min-w-0">
              المشهد {activeSlideIndex + 1}: {currentSlide?.title || "بدون عنوان"}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={activeSlideIndex === 0}
                onClick={() => onMoveSlide(activeSlideIndex, activeSlideIndex - 1)}
                className="min-h-[40px] sm:min-h-[28px] px-2.5 py-0.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
              >
                تقديم ←
              </button>
              <button
                type="button"
                disabled={activeSlideIndex >= slides.length - 1}
                onClick={() => onMoveSlide(activeSlideIndex, activeSlideIndex + 1)}
                className="min-h-[40px] sm:min-h-[28px] px-2.5 py-0.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
              >
                → تأخير
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Explicit Optional Merge & Overlay Controls (Desktop / Full mode) */}
      {showMergePanel && (
        <>
          <div className="w-full border-t border-slate-100 pt-3 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setShowMergeOptions((v) => !v)}
              className="min-h-[44px] sm:min-h-[38px] flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>خيارات الدمج في الفيديو (كلها اختيارية)</span>
              </span>
              <span className="text-slate-400">{showMergeOptions ? "إخفاء" : "تعديل"}</span>
            </button>

            {showMergeOptions && (
              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={audioSettings.includeTts}
                    onChange={(e) => onUpdateAudioSettings({ includeTts: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>دمج التعليق الصوتي</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={audioSettings.sfxEnabled}
                    onChange={(e) => onUpdateAudioSettings({ sfxEnabled: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>دمج المؤثرات الصوتية</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={audioSettings.musicEnabled}
                    onChange={(e) => onUpdateAudioSettings({ musicEnabled: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>دمج موسيقى الخلفية</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showCaptions}
                    onChange={(e) => onUpdateOverlaySettings({ showCaptions: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>الترجمة السفلية</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showHeader}
                    onChange={(e) => onUpdateOverlaySettings({ showHeader: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>شعار القناة</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showCounter !== false}
                    onChange={(e) => onUpdateOverlaySettings({ showCounter: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>عداد المشاهد</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showSlideTitle !== false}
                    onChange={(e) => onUpdateOverlaySettings({ showSlideTitle: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>عنوان المشهد</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showKicker !== false}
                    onChange={(e) => onUpdateOverlaySettings({ showKicker: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>الوسم التوضيحي</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showProgressBar}
                    onChange={(e) => onUpdateOverlaySettings({ showProgressBar: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>شريط التقدم</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={audioSettings.voicePolish !== false}
                    onChange={(e) => onUpdateAudioSettings({ voicePolish: e.target.checked })}
                    className="accent-[#0F172A] w-4 h-4"
                  />
                  <span>تنقية الصوت الاحترافية (EQ)</span>
                </label>
                {onUpdateBrand && (
                  <>
                    <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                      <input
                        type="checkbox"
                        checked={brand.visualStyle?.showChapterBumpers !== false}
                        onChange={(e) =>
                          onUpdateBrand({
                            visualStyle: {
                              ...brand.visualStyle,
                              showChapterBumpers: e.target.checked,
                            },
                          })
                        }
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span>فواصل الفصول</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer min-h-[40px] sm:min-h-[32px]">
                      <input
                        type="checkbox"
                        checked={Boolean(brand.visualStyle?.showPinnedFormula)}
                        onChange={(e) =>
                          onUpdateBrand({
                            visualStyle: {
                              ...brand.visualStyle,
                              showPinnedFormula: e.target.checked,
                            },
                          })
                        }
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span>تثبيت القاعدة المرجعية</span>
                    </label>
                  </>
                )}
                {activeRatio === "16:9" && onUpdateBrand && (
                  <div className="col-span-2 flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                    <label className="flex items-center gap-2 cursor-pointer min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={brand.visualStyle?.youtubeEndScreen !== false}
                        onChange={(e) =>
                          onUpdateBrand({
                            visualStyle: {
                              ...brand.visualStyle,
                              youtubeEndScreen: e.target.checked,
                            },
                          })
                        }
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span>إضافة شاشة نهاية يوتيوب (5.5 ث)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowEndScreenPreview((v) => !v)}
                      className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-bold transition-colors ${
                        showEndScreenPreview
                          ? "bg-[#DC2626] text-white border-[#DC2626]"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {showEndScreenPreview ? "إغلاق المعاينة" : "معاينة النهاية"}
                    </button>
                  </div>
                )}
                {overlaySettings.showProgressBar && (
                  <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                    <span className="font-semibold text-slate-600">شكل شريط التقدم:</span>
                    <div className="inline-flex flex-wrap items-center gap-1">
                      {PROGRESS_STYLE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateOverlaySettings({ progressBarStyle: opt.id })}
                          className={`min-h-[38px] sm:min-h-[26px] px-2.5 sm:px-2 py-0.5 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap ${
                            (overlaySettings.progressBarStyle || "continuous") === opt.id
                              ? "bg-[#0F172A] text-white border-[#0F172A]"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="col-span-2 flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                  <span className="font-semibold text-slate-600">موضع العنوان العلوي:</span>
                  <div className="inline-flex items-center gap-1">
                    {(
                      [
                        { id: "right", label: "يمين" },
                        { id: "center", label: "وسط" },
                        { id: "left", label: "يسار" },
                      ] as { id: SlideHeaderAlign; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateOverlaySettings({ slideHeaderAlign: opt.id })}
                        className={`min-h-[38px] sm:min-h-[26px] px-2.5 py-0.5 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap ${
                          (overlaySettings.slideHeaderAlign || "right") === opt.id
                            ? "bg-[#0F172A] text-white border-[#0F172A]"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {onUpdateBrand && (
                  <div className="col-span-2 grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-200/70">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-semibold text-slate-500">الخلفية</span>
                      <select
                        value={brand.visualStyle?.backgroundPattern || "auto"}
                        onChange={(e) =>
                          onUpdateBrand({
                            visualStyle: {
                              ...brand.visualStyle,
                              backgroundPattern: e.target.value as BackgroundPattern,
                            },
                          })
                        }
                        className="min-h-[40px] sm:min-h-[30px] px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold"
                      >
                        {BACKGROUND_PATTERN_OPTIONS.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-semibold text-slate-500">الخط</span>
                      <select
                        value={brand.visualStyle?.fontPreset || "cairo"}
                        onChange={(e) =>
                          onUpdateBrand({
                            visualStyle: {
                              ...brand.visualStyle,
                              fontPreset: e.target.value as FontStylePreset,
                            },
                          })
                        }
                        className="min-h-[40px] sm:min-h-[30px] px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold"
                      >
                        {FONT_PRESET_OPTIONS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-semibold text-slate-500">إطار البطاقات</span>
                      <select
                        value={brand.visualStyle?.cardStyle || "auto"}
                        onChange={(e) =>
                          onUpdateBrand({
                            visualStyle: {
                              ...brand.visualStyle,
                              cardStyle: e.target.value as CardStylePreset,
                            },
                          })
                        }
                        className="min-h-[40px] sm:min-h-[30px] px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold"
                      >
                        {CARD_STYLE_OPTIONS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-semibold text-slate-500">الانتقال</span>
                      <select
                        value={overlaySettings.transition || "none"}
                        onChange={(e) =>
                          onUpdateOverlaySettings({
                            transition: e.target.value as SlideTransitionType,
                          })
                        }
                        className="min-h-[40px] sm:min-h-[30px] px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold"
                      >
                        {TRANSITION_OPTIONS.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-semibold text-slate-500">شخصية الحركة</span>
                      <select
                        value={brand.visualStyle?.motionStyle || "smooth_glide"}
                        onChange={(e) =>
                          onUpdateBrand({
                            visualStyle: {
                              ...brand.visualStyle,
                              presentationPackId: undefined,
                              motionStyle: e.target.value as StageMotionPreset,
                            },
                          })
                        }
                        className="min-h-[40px] sm:min-h-[30px] px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold"
                      >
                        {STAGE_MOTION_OPTIONS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-semibold text-slate-500">الكاميرا الذكية</span>
                      <select
                        value={brand.visualStyle?.cameraMotion || "auto"}
                        onChange={(e) =>
                          onUpdateBrand({
                            visualStyle: {
                              ...brand.visualStyle,
                              cameraMotion: e.target.value as CameraMotionMode,
                            },
                          })
                        }
                        className="min-h-[40px] sm:min-h-[30px] px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold"
                      >
                        <option value="auto">تلقائي حسب الأسلوب</option>
                        <option value="on">تتبع وتقريب نشط</option>
                        <option value="off">ثابت بدون تقريب</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-semibold text-slate-500">مطياف الصوت</span>
                      <select
                        value={
                          brand.visualStyle?.audioVisualizer === true
                            ? "on"
                            : brand.visualStyle?.audioVisualizer === false
                            ? "off"
                            : "auto"
                        }
                        onChange={(e) => {
                          const nextVal =
                            e.target.value === "on"
                              ? true
                              : e.target.value === "off"
                              ? false
                              : undefined;
                          onUpdateBrand({
                            visualStyle: {
                              ...brand.visualStyle,
                              audioVisualizer: nextVal,
                            },
                          });
                        }}
                        className="min-h-[40px] sm:min-h-[30px] px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold"
                      >
                        <option value="auto">تلقائي حسب الأسلوب</option>
                        <option value="on">مفعّل دائماً</option>
                        <option value="off">إيقاف</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-semibold text-slate-500">تمييز الكلمة الناطقة</span>
                      <select
                        value={overlaySettings.captionHighlightStyle || "pill"}
                        onChange={(e) =>
                          onUpdateOverlaySettings({
                            captionHighlightStyle: e.target.value as CaptionHighlightStyle,
                          })
                        }
                        className="min-h-[40px] sm:min-h-[30px] px-2 py-0.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold"
                      >
                        {CAPTION_STYLE_OPTIONS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="w-full border-t border-slate-100 pt-3 flex flex-col gap-2.5">
            {isExporting ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>{exportStatus}</span>
                  <span className="font-mono-num">{exportProgress}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#DC2626] transition-all duration-150"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onExportVideo}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#DC2626] text-white text-sm font-semibold hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>تصدير الفيديو بالخيارات المختارة</span>
                </button>
                {(onExportPdf || onExportWorksheetPdf || onExportPptx) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {onExportPdf && (
                      <button
                        type="button"
                        onClick={onExportPdf}
                        className="min-h-[44px] sm:min-h-[40px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>ملف PDF</span>
                      </button>
                    )}
                    {onExportWorksheetPdf && (
                      <button
                        type="button"
                        onClick={onExportWorksheetPdf}
                        className="min-h-[44px] sm:min-h-[40px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-emerald-300 bg-emerald-50/70 text-emerald-950 text-xs font-semibold hover:bg-emerald-100/70 transition-colors whitespace-nowrap"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>ورقة عمل</span>
                      </button>
                    )}
                    {onExportPptx && (
                      <button
                        type="button"
                        onClick={onExportPptx}
                        className="min-h-[44px] sm:min-h-[40px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <Presentation className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>PowerPoint</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {exportedUrl && !isExporting && (
              <a
                href={exportedUrl}
                download={exportedFilename}
                className="w-full min-h-[42px] flex items-center justify-center gap-2 py-2 px-4 rounded-xl border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل الملف الجاهز ({exportedFilename})</span>
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}
