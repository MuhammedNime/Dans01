import { useState } from "react";
import { ChevronLeft, ChevronRight, Layers, Shuffle, Sparkles, Video } from "lucide-react";
import {
  PRESENTATION_STYLE_CATEGORY_TABS,
  PRESENTATION_STYLE_PACKS,
  STAGE_MOTION_OPTIONS,
  resolveActivePresentationPack,
  type PresentationStyleCategory,
  type PresentationStylePack,
} from "../engine/visualDirector";
import type { CameraMotionMode, ChannelBrand, StageMotionPreset } from "../types";

interface PresentationStyleGalleryProps {
  brand: ChannelBrand;
  onSelectPack: (packId: string) => void;
  onStepPack: (delta: 1 | -1, category: PresentationStyleCategory) => void;
  onRandomLook: () => void;
  onChangeMotionStyle?: (motion: StageMotionPreset) => void;
  onChangeCameraMotion?: (cameraMotion: CameraMotionMode) => void;
  defaultExpanded?: boolean;
  compact?: boolean;
}

function PackMiniPreviewSvg({ pack }: { pack: PresentationStylePack }) {
  const { bg, ink, accent, secondaryAccent } = pack.palette;
  const sec = secondaryAccent || accent;
  const pattern = pack.visualStyle.backgroundPattern || "grid";
  const cardStyle = pack.visualStyle.cardStyle || "rounded";

  return (
    <svg
      viewBox="0 0 160 74"
      className="w-full h-14 rounded-lg border border-slate-200/70 shrink-0"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="160" height="74" rx="8" fill={bg} />

      {pattern === "grid" && (
        <g stroke={ink} strokeOpacity="0.14" strokeWidth="0.8">
          <line x1="32" y1="0" x2="32" y2="74" />
          <line x1="64" y1="0" x2="64" y2="74" />
          <line x1="96" y1="0" x2="96" y2="74" />
          <line x1="128" y1="0" x2="128" y2="74" />
          <line x1="0" y1="24" x2="160" y2="24" />
          <line x1="0" y1="48" x2="160" y2="48" />
        </g>
      )}

      {pattern === "dots" && (
        <g fill={ink} fillOpacity="0.24">
          {[20, 50, 80, 110, 140].map((cx) =>
            [18, 37, 56].map((cy) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.4" />)
          )}
        </g>
      )}

      {pattern === "notebook" && (
        <g>
          {[18, 32, 46, 60].map((y) => (
            <line key={y} x1="0" y1={y} x2="160" y2={y} stroke={ink} strokeOpacity="0.16" strokeWidth="1" />
          ))}
          <line x1="22" y1="0" x2="22" y2="74" stroke={accent} strokeOpacity="0.45" strokeWidth="1.5" />
        </g>
      )}

      {pattern === "diagonal" && (
        <g stroke={ink} strokeOpacity="0.15" strokeWidth="1">
          {[-20, 10, 40, 70, 100, 130].map((x) => (
            <line key={x} x1={x} y1="0" x2={x + 48} y2="74" />
          ))}
        </g>
      )}

      {pattern === "isometric" && (
        <g stroke={ink} strokeOpacity="0.16" strokeWidth="0.9">
          {[-10, 30, 70, 110].map((x) => (
            <g key={x}>
              <line x1={x} y1="0" x2={x + 60} y2="74" />
              <line x1={x + 60} y1="0" x2={x} y2="74" />
            </g>
          ))}
        </g>
      )}

      {pattern === "concentric" && (
        <g fill="none" stroke={ink} strokeOpacity="0.18" strokeWidth="1">
          <circle cx="80" cy="37" r="16" />
          <circle cx="80" cy="37" r="28" />
          <circle cx="80" cy="37" r="40" />
        </g>
      )}

      {pattern === "aurora_mesh" && (
        <g>
          <circle cx="132" cy="14" r="28" fill={accent} fillOpacity="0.22" />
          <circle cx="28" cy="60" r="30" fill={sec} fillOpacity="0.22" />
        </g>
      )}

      {pattern === "math_watermark" && (
        <g fill={ink} fillOpacity="0.16" fontSize="14" fontWeight="800" textAnchor="middle">
          <text x="26" y="24">π</text>
          <text x="134" y="22">∑</text>
          <text x="30" y="60">√</text>
          <text x="130" y="62">∫</text>
        </g>
      )}

      {/* Stage Frame */}
      <rect
        x="16"
        y="12"
        width="128"
        height="50"
        rx={cardStyle === "sharp_editorial" ? "4" : "10"}
        fill={ink}
        fillOpacity="0.06"
        stroke={cardStyle === "neon_glow" ? accent : ink}
        strokeOpacity={cardStyle === "neon_glow" ? "0.85" : "0.24"}
        strokeWidth={cardStyle === "neon_glow" ? "2" : "1.2"}
      />

      {/* Top Accent Bar */}
      <rect x="28" y="18" width="44" height="4" rx="2" fill={accent} />
      <circle cx="128" cy="20" r="3.5" fill={sec} />

      {/* Equation Line */}
      <text
        x="80"
        y="44"
        textAnchor="middle"
        dominantBaseline="middle"
        fill={ink}
        fontSize="16"
        fontWeight="800"
      >
        y = x² + 1
      </text>
    </svg>
  );
}

export function PresentationStyleGallery({
  brand,
  onSelectPack,
  onStepPack,
  onRandomLook,
  onChangeMotionStyle,
  onChangeCameraMotion,
  defaultExpanded = false,
  compact = false,
}: PresentationStyleGalleryProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [category, setCategory] = useState<PresentationStyleCategory>("all");

  const activePack = resolveActivePresentationPack(brand);
  const activeMotion = brand.visualStyle?.motionStyle || "smooth_glide";
  const activeCameraMode: CameraMotionMode = brand.visualStyle?.cameraMotion || "auto";

  const filteredPacks =
    category === "all"
      ? PRESENTATION_STYLE_PACKS
      : PRESENTATION_STYLE_PACKS.filter((p) => p.category === category);

  const activeIdxInPool = activePack
    ? filteredPacks.findIndex((p) => p.id === activePack.id)
    : -1;

  return (
    <div dir="rtl" className="w-full rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 flex flex-col gap-2.5">
      {/* Compact Instant Style Flipper Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => onStepPack(-1, category)}
            title="الأسلوب السابق"
            aria-label="الأسلوب السابق"
            className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="min-w-0 px-2 flex flex-col">
            <span className="text-[11px] font-bold text-slate-900 truncate">
              {activePack ? activePack.name : "أسلوب مخصّص"}
            </span>
            <span className="text-[10px] text-slate-500 font-mono-num truncate">
              {activeIdxInPool >= 0
                ? `${activeIdxInPool + 1} / ${filteredPacks.length}`
                : `${filteredPacks.length} أسلوب متاح`}{" "}
              · {STAGE_MOTION_OPTIONS.find((m) => m.id === activeMotion)?.label || "حركة متزنة"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onStepPack(1, category)}
            title="الأسلوب التالي"
            aria-label="الأسلوب التالي"
            className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onRandomLook}
            title="تبديل عشوائي بين الألوان والأنماط"
            className="min-h-[44px] sm:min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-800 hover:bg-slate-100 transition-colors flex items-center gap-1 whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5 text-[#DC2626]" />
            <span>عشوائي</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border text-[11px] font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              isExpanded
                ? "bg-[#0F172A] text-white border-[#0F172A]"
                : "bg-white text-slate-800 border-slate-300 hover:bg-slate-100"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isExpanded ? "إغلاق المعرض" : `كل الأساليب (${PRESENTATION_STYLE_PACKS.length})`}</span>
          </button>
        </div>
      </div>

      {/* Expandable Visual Gallery + Motion Selector */}
      {isExpanded && (
        <div className="flex flex-col gap-3 pt-2 border-t border-slate-200/80">
          {/* Category Segmented Filter */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
            {PRESENTATION_STYLE_CATEGORY_TABS.map((tab) => {
              const selected = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`min-h-[38px] sm:min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? "bg-[#0F172A] text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Curated Style Cards Grid */}
          <div
            className={`grid gap-2 max-h-[320px] overflow-y-auto pr-0.5 ${
              compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2"
            }`}
          >
            {filteredPacks.map((pack) => {
              const isSelected = activePack?.id === pack.id;
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => onSelectPack(pack.id)}
                  className={`p-2 rounded-xl border text-right transition-all flex flex-col gap-1.5 ${
                    isSelected
                      ? "border-[#DC2626] bg-white ring-1 ring-[#DC2626]"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <PackMiniPreviewSvg pack={pack} />
                  <div className="flex items-center justify-between gap-1.5 w-full">
                    <span className="text-xs font-bold text-slate-900 truncate">{pack.name}</span>
                    {isSelected && (
                      <span className="text-[10px] font-bold text-[#DC2626] shrink-0">نشط</span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 leading-snug line-clamp-1">
                    {pack.tagline}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Animation Motion Personality Selector */}
          {onChangeMotionStyle && (
            <div className="pt-2 border-t border-slate-200/80 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#DC2626]" />
                  <span>شخصية الحركة والأنيميشن (تعمل مع أي أسلوب):</span>
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {STAGE_MOTION_OPTIONS.map((m) => {
                  const selected = activeMotion === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeMotionStyle(m.id)}
                      title={m.desc}
                      className={`min-h-[42px] sm:min-h-[36px] px-2 py-1 rounded-lg border text-right transition-colors flex flex-col justify-center ${
                        selected
                          ? "bg-[#0F172A] text-white border-[#0F172A]"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <span className="text-[11px] font-bold leading-tight truncate">{m.label}</span>
                      <span
                        className={`text-[9px] truncate ${
                          selected ? "text-slate-300" : "text-slate-400"
                        }`}
                      >
                        {m.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Smart Camera Pan & Zoom Toggle */}
          {onChangeCameraMotion && (
            <div className="pt-2 border-t border-slate-200/80 flex flex-col gap-1.5">
              <span className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                <Video className="w-3.5 h-3.5 text-[#DC2626]" />
                <span>تتبع الكاميرا الذكي (تقريب على الخطوة النشطة):</span>
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "auto", label: "تلقائي" },
                    { id: "on", label: "مفعّل دائماً" },
                    { id: "off", label: "ثابت" },
                  ] as const
                ).map((camOpt) => {
                  const selected = activeCameraMode === camOpt.id;
                  return (
                    <button
                      key={camOpt.id}
                      type="button"
                      onClick={() => onChangeCameraMotion(camOpt.id)}
                      className={`min-h-[42px] sm:min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors whitespace-nowrap ${
                        selected
                          ? "bg-[#0F172A] text-white border-[#0F172A]"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {camOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
