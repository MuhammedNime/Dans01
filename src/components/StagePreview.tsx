import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import { scheduleBackgroundMusic, scheduleSlideSfx } from "../engine/audioEngine";
import type { AudioSettings, ChannelBrand, MathSlide, OverlaySettings } from "../types";
import { KatexStage } from "./KatexStage";

export interface PreviewSeekSignal {
  slideIndex: number;
  timeSec: number;
  nonce: number;
}

interface StagePreviewProps {
  slides: MathSlide[];
  brand: ChannelBrand;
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
}: StagePreviewProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAudioSlideIdRef = useRef<string | null>(null);
  const previewAudioCtxRef = useRef<AudioContext | null>(null);
  const stopBgMusicRef = useRef<(() => void) | null>(null);
  const skipNextResetRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [localTime, setLocalTime] = useState(0);
  const [showMergeOptions, setShowMergeOptions] = useState(false);
  const localTimeRef = useRef(0);

  const currentSlide = slides[activeSlideIndex] || slides[0];
  const slideDurations = slides.map((s) => Math.max(1.5, s.audioDurationSec || s.durationSec || 4));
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

  const audioSettings = brand.audioSettings || {
    includeTts: true,
    sfxEnabled: false,
    musicEnabled: false,
    musicVolume: 0.12,
  };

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

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = previewAudioCtxRef.current || new AudioCtx();
    previewAudioCtxRef.current = ctx;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    stopBgMusicRef.current = scheduleBackgroundMusic(
      ctx,
      ctx.destination,
      ctx.currentTime + 0.02,
      Math.max(12, totalDuration),
      audioSettings.musicVolume ?? 0.12
    );

    return () => {
      if (stopBgMusicRef.current) {
        stopBgMusicRef.current();
        stopBgMusicRef.current = null;
      }
    };
  }, [isPlaying, isMuted, audioSettings.musicEnabled, audioSettings.musicVolume, totalDuration]);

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
          const audio = new Audio(`data:audio/wav;base64,${currentSlide.audioBase64}`);
          audio.currentTime = Math.min(
            localTimeRef.current,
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
    slideDuration,
  ]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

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

  if (compact) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center gap-3">
        <div
          dir="ltr"
          className="relative w-[108px] aspect-[9/16] rounded-xl overflow-hidden border border-slate-200 bg-[#F2F2F0] shrink-0"
        >
          {currentSlide && (
            <KatexStage
              slide={currentSlide}
              slideIndex={activeSlideIndex}
              totalSlides={slides.length}
              brand={brand}
              slideElapsedSec={timeToRender}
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
          <span>1080×1920</span>
          <span aria-hidden="true">·</span>
          <span>{slides.length} مشاهد</span>
          <span aria-hidden="true">·</span>
          <span>{totalDuration.toFixed(1)} ث</span>
        </div>
        <div className="flex items-center gap-2">
          <span>الصوت: {audioReadyCount}/{slides.length}</span>
          <span aria-hidden="true">·</span>
          <span>{brand.notationMode === "arabic" ? "عربي (س، ١)" : "لاتيني (x, 1)"}</span>
        </div>
      </div>

      {/* 9:16 Vertical Phone Stage (KaTeX Math Renderer) */}
      <div
        dir="ltr"
        className="relative w-full max-w-[320px] aspect-[9/16] rounded-2xl overflow-hidden border border-slate-200 bg-[#F2F2F0] shadow-sm"
      >
        {currentSlide && (
          <KatexStage
            slide={currentSlide}
            slideIndex={activeSlideIndex}
            totalSlides={slides.length}
            brand={brand}
            slideElapsedSec={timeToRender}
          />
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
