import { Move, RotateCcw, Sparkles, Trash2, Upload } from "lucide-react";
import { resolveLogoSettings } from "../engine/brandLogoLayout";
import { DEFAULT_LOGO_SETTINGS } from "../presets";
import type {
  ChannelBrand,
  LogoBackdropStyle,
  LogoLayoutDirection,
  LogoMotionType,
  LogoPositionPreset,
  LogoSettings,
  LogoShapeType,
  LogoTextColorMode,
} from "../types";

interface BrandLogoStudioProps {
  brand: ChannelBrand;
  onUpdateBrand: (patch: Partial<ChannelBrand>) => void;
  onAvatarUpload: (file: File | undefined) => void;
}

const POSITION_OPTIONS: { value: LogoPositionPreset; label: string }[] = [
  { value: "top_left", label: "أعلى يسار" },
  { value: "top_center", label: "أعلى وسط" },
  { value: "top_right", label: "أعلى يمين" },
  { value: "center_watermark", label: "وسط (مائي)" },
  { value: "bottom_left", label: "أسفل يسار" },
  { value: "bottom_center", label: "أسفل وسط" },
  { value: "bottom_right", label: "أسفل يمين" },
  { value: "custom", label: "موضع حر" },
];

const MOTION_OPTIONS: { value: LogoMotionType; label: string }[] = [
  { value: "static", label: "ثابت" },
  { value: "float", label: "طفو ناعم" },
  { value: "pulse", label: "نبض خفيف" },
  { value: "orbit_drift", label: "تجوال مائي" },
  { value: "bounce_corner", label: "ارتداد بالشاشة" },
  { value: "marquee_slide", label: "مرور مستمر" },
];

const SHAPE_OPTIONS: { value: LogoShapeType; label: string }[] = [
  { value: "circle", label: "دائري" },
  { value: "rounded", label: "حواف ناعمة" },
  { value: "square", label: "مربع" },
  { value: "free", label: "حر (PNG)" },
];

const WORD_PLACEMENT_OPTIONS: {
  id: string;
  direction: LogoLayoutDirection;
  swapOrder: boolean;
  label: string;
}[] = [
  { id: "h_right", direction: "horizontal", swapOrder: false, label: "يمين الأيقونة" },
  { id: "h_left", direction: "horizontal", swapOrder: true, label: "يسار الأيقونة" },
  { id: "v_bottom", direction: "vertical", swapOrder: false, label: "أسفل الأيقونة" },
  { id: "v_top", direction: "vertical", swapOrder: true, label: "أعلى الأيقونة" },
];

const TEXT_COLOR_OPTIONS: { value: LogoTextColorMode; label: string }[] = [
  { value: "auto", label: "تلقائي" },
  { value: "light", label: "أبيض" },
  { value: "dark", label: "داكن" },
  { value: "accent", label: "بلون التمييز" },
];

const BACKDROP_OPTIONS: { value: LogoBackdropStyle; label: string }[] = [
  { value: "none", label: "بدون خلفية" },
  { value: "glass", label: "زجاجي شفاف" },
  { value: "pill", label: "شارة ملونة" },
];

const COLOR_SWATCHES = ["", "#E63928", "#0F172A", "#0284C7", "#059669", "#D97706"];

export function BrandLogoStudio({
  brand,
  onUpdateBrand,
  onAvatarUpload,
}: BrandLogoStudioProps) {
  const logo = resolveLogoSettings(brand);
  const showHeader = brand.overlaySettings?.showHeader !== false;

  const updateLogo = (patch: Partial<LogoSettings>) => {
    onUpdateBrand({
      overlaySettings: {
        ...brand.overlaySettings,
        showHeader: true,
      },
      logoSettings: {
        ...logo,
        ...patch,
      },
    });
  };

  return (
    <div className="flex flex-col gap-4 text-xs">
      {/* Master Visibility + Reset */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
        <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-900">
          <input
            type="checkbox"
            checked={showHeader}
            onChange={(e) =>
              onUpdateBrand({
                overlaySettings: { ...brand.overlaySettings, showHeader: e.target.checked },
              })
            }
            className="accent-[#0F172A] w-4 h-4"
          />
          <span>إظهار الشعار والاسم على الفيديو</span>
        </label>

        <button
          type="button"
          onClick={() =>
            onUpdateBrand({
              logoSettings: { ...DEFAULT_LOGO_SETTINGS },
              overlaySettings: { ...brand.overlaySettings, showHeader: true },
            })
          }
          title="إعادة ضبط الشعار"
          className="min-h-[32px] px-2 flex items-center gap-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
        >
          <RotateCcw className="w-3 h-3" />
          <span>افتراضي</span>
        </button>
      </div>

      {/* Name, Subtitle & Image toggles */}
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-2">
          <label className="min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
            <input
              type="checkbox"
              checked={logo.showImage}
              onChange={(e) => updateLogo({ showImage: e.target.checked })}
              className="accent-[#0F172A] w-3.5 h-3.5"
            />
            <span className="font-semibold text-slate-800">صورة / أيقونة</span>
          </label>
          <label className="min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
            <input
              type="checkbox"
              checked={logo.showName}
              onChange={(e) => updateLogo({ showName: e.target.checked })}
              className="accent-[#0F172A] w-3.5 h-3.5"
            />
            <span className="font-semibold text-slate-800">اسم القناة</span>
          </label>
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-semibold text-slate-700">اسم القناة / العلامة</label>
          <input
            type="text"
            dir="auto"
            value={brand.channelName}
            onChange={(e) => onUpdateBrand({ channelName: e.target.value })}
            placeholder="اسم القناة بالعربي أو الإنجليزي"
            className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-semibold text-slate-700">سطر تعريفي تحت الاسم (اختياري)</label>
          <input
            type="text"
            dir="auto"
            value={logo.subtitle || ""}
            onChange={(e) => updateLogo({ subtitle: e.target.value })}
            placeholder="مثلاً: @math.shorts أو رياضيات ببساطة"
            className="w-full min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
        </div>

        {/* Upload Image + Fallback Monogram + Color */}
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-4 flex flex-col gap-1">
            <label className="font-semibold text-slate-700">أحرف مختصرة</label>
            <input
              type="text"
              dir="auto"
              maxLength={3}
              value={brand.avatarText}
              onChange={(e) => onUpdateBrand({ avatarText: e.target.value })}
              className="w-full min-h-[40px] px-2.5 py-2 text-sm font-mono-num rounded-lg border border-slate-200 text-center"
            />
          </div>

          <label className="col-span-8 min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            <span>{brand.avatarDataUrl ? "تغيير صورة الشعار" : "رفع صورة / لوجو (PNG/JPG)"}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onAvatarUpload(e.target.files?.[0])}
            />
          </label>
        </div>

        {brand.avatarDataUrl && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={brand.avatarDataUrl}
                alt="معاينة الشعار"
                className="w-8 h-8 object-contain rounded bg-white border border-slate-200 shrink-0"
              />
              <span className="text-[11px] text-slate-600 truncate">صورة الشعار مرفوعة</span>
            </div>
            <button
              type="button"
              onClick={() => onUpdateBrand({ avatarDataUrl: undefined })}
              className="min-h-[30px] px-2 flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 rounded-md shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              <span>حذف</span>
            </button>
          </div>
        )}
      </div>

      {/* Shape, Direction & Backdrop */}
      <div className="border-t border-slate-100 pt-3 flex flex-col gap-2.5">
        <div className="flex flex-col gap-1">
          <span className="font-semibold text-slate-700">شكل إطار الصورة</span>
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            {SHAPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateLogo({ shape: opt.value })}
                className={`min-h-[32px] px-1.5 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  logo.shape === opt.value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-semibold text-slate-700">موضع اسم القناة بالنسبة للأيقونة</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            {WORD_PLACEMENT_OPTIONS.map((opt) => {
              const active =
                logo.layoutDirection === opt.direction &&
                Boolean(logo.swapOrder) === opt.swapOrder;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateLogo({
                      layoutDirection: opt.direction,
                      swapOrder: opt.swapOrder,
                    })
                  }
                  className={`min-h-[32px] px-1.5 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700">لون اسم الشعار</span>
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
              {TEXT_COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateLogo({ textColorMode: opt.value })}
                  className={`min-h-[30px] px-1 text-[10px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    (logo.textColorMode || "auto") === opt.value
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700">خلفية الشعار</span>
            <select
              value={logo.backdrop}
              onChange={(e) => updateLogo({ backdrop: e.target.value as LogoBackdropStyle })}
              className="w-full min-h-[38px] px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white font-semibold"
            >
              {BACKDROP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-700">لون الشارة</span>
          <div className="flex items-center gap-1.5">
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={hex || "auto"}
                type="button"
                onClick={() => updateLogo({ badgeColor: hex })}
                title={hex || "تلقائي حسب سمة المشهد"}
                className={`w-6 h-6 rounded-full border transition-transform ${
                  (logo.badgeColor || "") === hex
                    ? "border-slate-900 scale-110 ring-2 ring-slate-900/20"
                    : "border-slate-300"
                }`}
                style={{
                  background: hex || "linear-gradient(135deg, #E63928 50%, #0284C7 50%)",
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Size & Transparency (Opacity) */}
      <div className="border-t border-slate-100 pt-3 flex flex-col gap-2.5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700">حجم الشعار والاسم</span>
            <span className="font-mono-num font-bold text-slate-900">
              {Math.round(logo.scale * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.2}
            step={0.05}
            value={logo.scale}
            onChange={(e) => updateLogo({ scale: Number(e.target.value) })}
            aria-label="حجم الشعار"
            className="w-full accent-[#0F172A]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700">الشفافية (علامة مائية أو واضح)</span>
            <span className="font-mono-num font-bold text-slate-900">
              {Math.round(logo.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={logo.opacity}
            onChange={(e) => updateLogo({ opacity: Number(e.target.value) })}
            aria-label="شفافية الشعار"
            className="w-full accent-[#DC2626]"
          />
        </div>
      </div>

      {/* Position Presets & Free X/Y Placement */}
      <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
        <span className="font-semibold text-slate-700 flex items-center gap-1.5">
          <Move className="w-3.5 h-3.5" />
          <span>مكان الشعار فوق الفيديو</span>
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {POSITION_OPTIONS.map((pos) => (
            <button
              key={pos.value}
              type="button"
              onClick={() => updateLogo({ position: pos.value })}
              className={`min-h-[34px] px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                logo.position === pos.value
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {pos.label}
            </button>
          ))}
        </div>

        {logo.position === "custom" && (
          <div className="grid grid-cols-2 gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700">أفقياً (X)</span>
                <span className="font-mono-num">{Math.round(logo.customX)}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                step={1}
                value={logo.customX}
                onChange={(e) => updateLogo({ customX: Number(e.target.value) })}
                className="w-full accent-[#0F172A]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700">عمودياً (Y)</span>
                <span className="font-mono-num">{Math.round(logo.customY)}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                step={1}
                value={logo.customY}
                onChange={(e) => updateLogo({ customY: Number(e.target.value) })}
                className="w-full accent-[#0F172A]"
              />
            </div>
          </div>
        )}
        <p className="text-[11px] text-slate-500">
          تلميح: يمكنك سحب الشعار مباشرة بإصبعك أو الفأرة فوق شاشة المعاينة لنقله لأي نقطة.
        </p>
      </div>

      {/* Motion Above Video */}
      <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
        <span className="font-semibold text-slate-700 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#DC2626]" />
          <span>حركة الشعار فوق الفيديو</span>
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {MOTION_OPTIONS.map((mot) => (
            <button
              key={mot.value}
              type="button"
              onClick={() => updateLogo({ motion: mot.value })}
              className={`min-h-[34px] px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                logo.motion === mot.value
                  ? "bg-[#DC2626] text-white border-[#DC2626]"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {mot.label}
            </button>
          ))}
        </div>

        {logo.motion !== "static" && (
          <div className="flex flex-col gap-1 pt-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700">سرعة الحركة</span>
              <span className="font-mono-num font-bold">{logo.motionSpeed.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={logo.motionSpeed}
              onChange={(e) => updateLogo({ motionSpeed: Number(e.target.value) })}
              className="w-full accent-[#DC2626]"
            />
          </div>
        )}
      </div>
    </div>
  );
}
