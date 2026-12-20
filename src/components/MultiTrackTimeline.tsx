import { CopyPlus, Film, Layers, Mic, Trash2, Type } from "lucide-react";
import { t } from "../engine/i18n";
import { getEffectiveSlideDuration } from "../engine/slideTiming";
import type { AudioSettings, MathSlide, StudioLanguage } from "../types";

interface MultiTrackTimelineProps {
  slides: MathSlide[];
  audioSettings?: AudioSettings;
  activeSlideIndex: number;
  localTime: number;
  lang?: StudioLanguage;
  onSelectSlide: (idx: number) => void;
  onSeek: (slideIndex: number, timeSec: number) => void;
  onUpdateDuration?: (idx: number, durationSec: number) => void;
  onDuplicateSlide?: (idx: number) => void;
  onDeleteSlide?: (idx: number) => void;
}

export function MultiTrackTimeline({
  slides,
  audioSettings,
  activeSlideIndex,
  localTime,
  lang = "ar",
  onSelectSlide,
  onSeek,
  onUpdateDuration,
  onDuplicateSlide,
  onDeleteSlide,
}: MultiTrackTimelineProps) {
  const durations = slides.map((s) => Math.max(1.5, getEffectiveSlideDuration(s, audioSettings)));
  const totalSec = Math.max(1, durations.reduce((a, b) => a + b, 0));
  const offsets: number[] = [];
  let acc = 0;
  for (const d of durations) {
    offsets.push(acc);
    acc += d;
  }
  const playheadSec = (offsets[activeSlideIndex] || 0) + localTime;
  const playheadPct = Math.max(0, Math.min(100, (playheadSec / totalSec) * 100));

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const targetSec = frac * totalSec;
    let idx = 0;
    for (let i = 0; i < offsets.length; i++) {
      if (targetSec >= offsets[i]) idx = i;
    }
    const innerT = Math.max(0, Math.min(durations[idx], targetSec - offsets[idx]));
    onSelectSlide(idx);
    onSeek(idx, innerT);
  };

  const activeSlide = slides[activeSlideIndex];

  return (
    <div
      dir={lang === "en" ? "ltr" : "rtl"}
      className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100">
          <Film className="h-4 w-4 text-sky-600" />
          <span>{t(lang, "timeline")}</span>
          <span dir="ltr" className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
            {playheadSec.toFixed(1)}s / {totalSec.toFixed(1)}s
          </span>
        </div>

        {activeSlide && (
          <div className="flex items-center gap-1.5">
            {onUpdateDuration && (
              <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                <span>⏱</span>
                <input
                  type="number"
                  min={2}
                  max={60}
                  step={0.5}
                  dir="ltr"
                  value={Number((activeSlide.durationSec || durations[activeSlideIndex]).toFixed(1))}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v)) {
                      onUpdateDuration(activeSlideIndex, Math.max(2, Math.min(60, v)));
                    }
                  }}
                  className="h-8 w-16 rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-center font-mono text-xs font-bold text-slate-800"
                />
                <span>s</span>
              </label>
            )}
            {onDuplicateSlide && (
              <button
                type="button"
                onClick={() => onDuplicateSlide(activeSlideIndex)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                title="Duplicate"
              >
                <CopyPlus className="h-3.5 w-3.5" />
              </button>
            )}
            {onDeleteSlide && slides.length > 1 && (
              <button
                type="button"
                onClick={() => onDeleteSlide(activeSlideIndex)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                title="Delete"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Scrollable multi-track grid */}
      <div className="relative overflow-x-auto pb-1">
        <div className="min-w-[320px] space-y-1.5">
          {/* Track 1: Scenes */}
          <div className="flex items-center gap-2">
            <div className="flex w-20 shrink-0 items-center gap-1 text-[10px] font-bold text-slate-500">
              <Layers className="h-3 w-3" />
              <span className="truncate">{t(lang, "trackScenes")}</span>
            </div>
            <div
              dir="ltr"
              onClick={handleTrackClick}
              className="relative flex h-9 flex-1 cursor-pointer items-center gap-0.5 rounded-lg bg-slate-100 p-0.5"
            >
              {slides.map((s, i) => {
                const wPct = (durations[i] / totalSec) * 100;
                const active = i === activeSlideIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSlide(i);
                      onSeek(i, 0);
                    }}
                    style={{ width: `${wPct}%` }}
                    className={`h-full truncate rounded-md px-1 text-[10px] font-bold transition ${
                      active
                        ? "bg-sky-600 text-white shadow-sm"
                        : "bg-white text-slate-700 hover:bg-sky-50"
                    }`}
                    title={s.title}
                  >
                    {i + 1}
                  </button>
                );
              })}
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-500"
              />
            </div>
          </div>

          {/* Track 2: Geometry & Animation keyframes */}
          <div className="flex items-center gap-2">
            <div className="flex w-20 shrink-0 items-center gap-1 text-[10px] font-bold text-slate-500">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
              <span className="truncate">{t(lang, "trackGeometry")}</span>
            </div>
            <div
              dir="ltr"
              onClick={handleTrackClick}
              className="relative flex h-5 flex-1 cursor-pointer items-center gap-0.5 rounded-md bg-slate-50 p-0.5"
            >
              {slides.map((s, i) => {
                const wPct = (durations[i] / totalSec) * 100;
                const isGeo =
                  s.layout === "geometry_construction" ||
                  s.layout === "animated_diagram" ||
                  s.layout === "visual_3d_solid" ||
                  s.layout === "visual_proof";
                return (
                  <div
                    key={`g_${s.id}`}
                    style={{ width: `${wPct}%` }}
                    className={`h-full rounded-sm ${isGeo ? "bg-amber-400/80" : "bg-slate-200/70"}`}
                  />
                );
              })}
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-500"
              />
            </div>
          </div>

          {/* Track 3: Audio */}
          <div className="flex items-center gap-2">
            <div className="flex w-20 shrink-0 items-center gap-1 text-[10px] font-bold text-slate-500">
              <Mic className="h-3 w-3 text-emerald-600" />
              <span className="truncate">{t(lang, "trackAudio")}</span>
            </div>
            <div
              dir="ltr"
              onClick={handleTrackClick}
              className="relative flex h-5 flex-1 cursor-pointer items-center gap-0.5 rounded-md bg-slate-50 p-0.5"
            >
              {slides.map((s, i) => {
                const wPct = (durations[i] / totalSec) * 100;
                const hasAudio = Boolean(s.audioBase64);
                return (
                  <div
                    key={`a_${s.id}`}
                    style={{ width: `${wPct}%` }}
                    className={`h-full rounded-sm ${hasAudio ? "bg-emerald-500/75" : "bg-rose-200/70"}`}
                    title={hasAudio ? "Audio ready" : "No TTS audio"}
                  />
                );
              })}
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-500"
              />
            </div>
          </div>

          {/* Track 4: Captions */}
          <div className="flex items-center gap-2">
            <div className="flex w-20 shrink-0 items-center gap-1 text-[10px] font-bold text-slate-500">
              <Type className="h-3 w-3 text-indigo-600" />
              <span className="truncate">{t(lang, "trackCaptions")}</span>
            </div>
            <div
              dir="ltr"
              onClick={handleTrackClick}
              className="relative flex h-4 flex-1 cursor-pointer items-center gap-0.5 rounded-md bg-slate-50 p-0.5"
            >
              {slides.map((s, i) => {
                const wPct = (durations[i] / totalSec) * 100;
                const hasCap = Boolean(s.narration?.trim()) && !s.hideCaption;
                return (
                  <div
                    key={`c_${s.id}`}
                    style={{ width: `${wPct}%` }}
                    className={`h-full rounded-sm ${hasCap ? "bg-indigo-400/70" : "bg-slate-200/50"}`}
                  />
                );
              })}
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-500"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
