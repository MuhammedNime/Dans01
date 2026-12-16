import type { VideoAspectRatio } from "../types";

export function SafeZoneOverlay({ aspectRatio = "9:16" }: { aspectRatio?: VideoAspectRatio }) {
  if (aspectRatio === "16:9") {
    return (
      <div
        dir="rtl"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 select-none text-[9px] font-bold"
      >
        {/* Outer safe margin */}
        <div className="absolute inset-[5%] border border-dashed border-emerald-400/75 rounded-lg" />
        {/* Bottom YouTube player controls bar */}
        <div className="absolute bottom-0 left-0 right-0 h-[12%] bg-rose-500/15 border-t border-dashed border-rose-400/80 flex items-center justify-center text-rose-100">
          <span className="px-1.5 py-0.5 rounded bg-black/55">شريط مشغل الفيديو (YouTube)</span>
        </div>
      </div>
    );
  }

  if (aspectRatio === "1:1" || aspectRatio === "4:5") {
    return (
      <div
        dir="rtl"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 select-none text-[9px] font-bold"
      >
        {/* Outer safe margin */}
        <div className="absolute inset-[5%] border border-dashed border-emerald-400/75 rounded-lg" />
        {/* Bottom feed controls */}
        <div className="absolute bottom-0 left-0 right-0 h-[11%] bg-amber-500/15 border-t border-dashed border-amber-400/80 flex items-center justify-center text-amber-100">
          <span className="px-1.5 py-0.5 rounded bg-black/55">
            {aspectRatio === "4:5" ? "هامش تغذية فيسبوك وإنستغرام (4:5)" : "هامش التفاعل السفلي"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-30 select-none text-[9px] font-bold"
    >
      {/* Top platform status/tabs zone */}
      <div className="absolute top-0 left-0 right-0 h-[7.5%] bg-amber-500/20 border-b border-dashed border-amber-400/80 flex items-center justify-center text-amber-100">
        <span className="px-1.5 py-0.5 rounded bg-black/55">الشريط العلوي</span>
      </div>

      {/* Right-side TikTok / Shorts interaction buttons */}
      <div className="absolute right-0 bottom-[16%] top-[44%] w-[14%] bg-rose-500/20 border-l border-t border-b border-dashed border-rose-400/80 flex flex-col items-center justify-around py-2 text-rose-100">
        <div className="w-5 h-5 rounded-full bg-white/30 border border-white/50" />
        <div className="w-4 h-4 rounded-full bg-white/30" />
        <div className="w-4 h-4 rounded-full bg-white/30" />
        <div className="w-4 h-4 rounded-full bg-white/30" />
        <span className="px-1 py-0.5 rounded bg-black/55 text-[8px] leading-tight text-center">
          أزرار
        </span>
      </div>

      {/* Bottom platform title / caption / music area */}
      <div className="absolute bottom-0 left-0 right-0 h-[16%] bg-rose-500/20 border-t border-dashed border-rose-400/80 flex items-center justify-center text-rose-100">
        <span className="px-1.5 py-0.5 rounded bg-black/55">منطقة الوصف والأزرار السفلية</span>
      </div>

      {/* Inner safe frame */}
      <div className="absolute top-[7.5%] bottom-[16%] left-[3%] right-[14%] border border-dashed border-emerald-400/70 rounded-lg" />
    </div>
  );
}
