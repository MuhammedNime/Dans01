import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ASPECT_RATIO_OPTIONS, getAspectRatioSpec, resolveAspectRatio } from "../engine/aspectRatio";
import { scheduleBackgroundMusic, scheduleSlideSfx } from "../engine/audioEngine";
import { clampNarrationSpeed, getEffectiveSlideDuration } from "../engine/slideTiming";
import type { AudioSettings, ChannelBrand, MathSlide, OverlaySettings, VideoAspectRatio } from "../types";
import { KatexStage } from "./KatexStage";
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
  onUpdateAudioSettings: (patch: Partial<AudioSettings>) => void;
  onUpdateOverlaySettings: (patch: Partial<OverlaySettings>) => void;
  onExportVideo: () => void;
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
  onUpdateAudioSettings,
  onUpdateOverlaySettings,
  onExportVideo,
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
}: StagePreviewProps) {
  const activeRatio = resolveAspectRatio(aspectRatio);
  const ratioSpec = getAspectRatioSpec(activeRatio);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAudioSlideIdRef = useRef<string | null>(null);
  const previewAudioCtxRef = useRef<AudioContext | null>(null);
  const stopBgMusicRef = useRef<(() => void) | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const skipNextResetRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [localTime, setLocalTime] = useState(0);
  const [showMergeOptions, setShowMergeOptions] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(false);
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
          src.start(ctx.currentTime + 0.02);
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
        1.0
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
            currentSlide.layout,
            ctx.currentTime + 0.02,
            slideDuration,
            activeSlideIndex === 0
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
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeSlideIndex, slides.length, slideDuration, currentSlide, onSelectSlide]);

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
      : currentSlide?.layout === "equation_morph"
        ? Math.max(0.5, slideDuration * 0.88)
        : Math.min(slideDuration * 0.72, 1.8);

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
        : "w-full max-w-[320px] aspect-[9/16]";

  if (compact) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center gap-3">
        <div
          dir="ltr"
          className={`relative ${compactFrameClass} rounded-xl overflow-hidden border border-slate-200 bg-[#F2F2F0] shrink-0`}
        >
          {currentSlide && (
            <KatexStage
              slide={currentSlide}
              slideIndex={activeSlideIndex}
              totalSlides={slides.length}
              brand={brand}
              aspectRatio={activeRatio}
              slideElapsedSec={timeToRender}
              globalElapsedSec={(slideStartOffsets[activeSlideIndex] || 0) + timeToRender}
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
              className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? "إيقاف" : "تشغيل"}</span>
            </button>
            {onOpenFullPreview && (
              <button
                type="button"
                onClick={onOpenFullPreview}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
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
                  className={`min-h-[24px] px-2 py-0.5 rounded-md text-[11px] font-mono-num font-bold transition-colors whitespace-nowrap ${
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
          <button
            type="button"
            onClick={() => onUpdateOverlaySettings({ showCaptions: !overlaySettings.showCaptions })}
            title="إظهار أو إخفاء الكلام أسفل الفيديو"
            className={`min-h-[28px] px-2 py-0.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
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
            className={`min-h-[28px] px-2 py-0.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
              showSafeZones
                ? "bg-amber-50 border-amber-300 text-amber-900"
                : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Shield className="w-3 h-3" />
            <span>مناطق الأمان</span>
          </button>
        </div>
      </div>

      {/* Multi-Aspect Video Stage (9:16 / 16:9 / 1:1) */}
      <div
        dir="ltr"
        className={`relative ${fullFrameClass} rounded-2xl overflow-hidden border border-slate-200 bg-[#F2F2F0] shadow-sm transition-all`}
      >
        {currentSlide && (
          <KatexStage
            slide={currentSlide}
            slideIndex={activeSlideIndex}
            totalSlides={slides.length}
            brand={brand}
            aspectRatio={activeRatio}
            slideElapsedSec={timeToRender}
            globalElapsedSec={(slideStartOffsets[activeSlideIndex] || 0) + timeToRender}
            onDragLogo={onDragLogo}
          />
        )}
        {showSafeZones && <SafeZoneOverlay aspectRatio={activeRatio} />}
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

      {/* Quick Slide Strip Inside Preview */}
      <div className="w-full max-w-[360px] flex items-center gap-1.5 overflow-x-auto py-1 no-scrollbar">
        {slides.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => handleStep(idx)}
            className={`min-h-[36px] min-w-[40px] px-2.5 rounded-lg text-xs font-mono-num font-semibold transition-colors whitespace-nowrap shrink-0 ${
              idx === activeSlideIndex
                ? "bg-[#DC2626] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {String(idx + 1).padStart(2, "0")}
          </button>
        ))}
      </div>

      {/* Explicit Optional Merge & Overlay Controls (Desktop / Full mode) */}
      {showMergePanel && (
        <>
          <div className="w-full border-t border-slate-100 pt-3 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setShowMergeOptions((v) => !v)}
              className="min-h-[38px] flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>خيارات الدمج في الفيديو (كلها اختيارية)</span>
              </span>
              <span className="text-slate-400">{showMergeOptions ? "إخفاء" : "تعديل"}</span>
            </button>

            {showMergeOptions && (
              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={audioSettings.includeTts}
                    onChange={(e) => onUpdateAudioSettings({ includeTts: e.target.checked })}
                    className="accent-[#0F172A]"
                  />
                  <span>دمج التعليق الصوتي</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={audioSettings.sfxEnabled}
                    onChange={(e) => onUpdateAudioSettings({ sfxEnabled: e.target.checked })}
                    className="accent-[#0F172A]"
                  />
                  <span>دمج المؤثرات الصوتية</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={audioSettings.musicEnabled}
                    onChange={(e) => onUpdateAudioSettings({ musicEnabled: e.target.checked })}
                    className="accent-[#0F172A]"
                  />
                  <span>دمج موسيقى الخلفية</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showCaptions}
                    onChange={(e) => onUpdateOverlaySettings({ showCaptions: e.target.checked })}
                    className="accent-[#0F172A]"
                  />
                  <span>الترجمة السفلية</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showHeader}
                    onChange={(e) => onUpdateOverlaySettings({ showHeader: e.target.checked })}
                    className="accent-[#0F172A]"
                  />
                  <span>شعار القناة</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showCounter}
                    onChange={(e) => onUpdateOverlaySettings({ showCounter: e.target.checked })}
                    className="accent-[#0F172A]"
                  />
                  <span>عداد المشاهد</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer col-span-2 min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={overlaySettings.showProgressBar}
                    onChange={(e) => onUpdateOverlaySettings({ showProgressBar: e.target.checked })}
                    className="accent-[#0F172A]"
                  />
                  <span>شريط التقدم السفلي</span>
                </label>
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
              <button
                type="button"
                onClick={onExportVideo}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#DC2626] text-white text-sm font-semibold hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>تصدير الفيديو بالخيارات المختارة</span>
              </button>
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
