import type { ExportQuality, VideoAspectRatio } from "../types";

export interface AspectRatioSpec {
  id: VideoAspectRatio;
  label: string;
  shortLabel: string;
  dimensionsLabel: string;
  width: number;
  height: number;
  stageScale: number;
  stageOffsetX: number;
  stageOffsetY: number;
  headerRight: number;
  headerTop: number;
  headerScale: number;
  headerMaxWidth: number;
  captionTopPx: number;
  captionSingleY: number;
  captionRow1Y: number;
  captionRow2Y: number;
  captionFontSize: number;
  captionMaxRowWidth: number;
  captionMarginX: number;
  progressY: number;
  progressMarginX: number;
}

export const ASPECT_RATIO_OPTIONS: {
  value: VideoAspectRatio;
  label: string;
  shortLabel: string;
  desc: string;
}[] = [
  {
    value: "9:16",
    label: "عمودي 9:16 (شورتس / ريلز)",
    shortLabel: "9:16 عمودي",
    desc: "1080×1920",
  },
  {
    value: "16:9",
    label: "عرضي 16:9 (يوتيوب / شاشات)",
    shortLabel: "16:9 عرضي",
    desc: "1920×1080",
  },
  {
    value: "1:1",
    label: "مربع 1:1 (إنستغرام / منشورات)",
    shortLabel: "1:1 مربع",
    desc: "1080×1080",
  },
];

const SPECS: Record<VideoAspectRatio, AspectRatioSpec> = {
  "9:16": {
    id: "9:16",
    label: "عمودي 9:16 (شورتس / ريلز)",
    shortLabel: "9:16",
    dimensionsLabel: "1080×1920",
    width: 1080,
    height: 1920,
    stageScale: 1,
    stageOffsetX: 0,
    stageOffsetY: 0,
    headerRight: 86,
    headerTop: 125,
    headerScale: 1,
    headerMaxWidth: 680,
    captionTopPx: 1470,
    captionSingleY: 1540,
    captionRow1Y: 1506,
    captionRow2Y: 1574,
    captionFontSize: 44,
    captionMaxRowWidth: 880,
    captionMarginX: 96,
    progressY: 1790,
    progressMarginX: 96,
  },
  "16:9": {
    id: "16:9",
    label: "عرضي 16:9 (يوتيوب / شاشات)",
    shortLabel: "16:9",
    dimensionsLabel: "1920×1080",
    width: 1920,
    height: 1080,
    stageScale: 0.78,
    stageOffsetX: (1920 - 1080 * 0.78) / 2,
    stageOffsetY: 540 - 860 * 0.78,
    headerRight: 96,
    headerTop: 44,
    headerScale: 0.85,
    headerMaxWidth: 1120,
    captionTopPx: 900,
    captionSingleY: 945,
    captionRow1Y: 918,
    captionRow2Y: 972,
    captionFontSize: 38,
    captionMaxRowWidth: 1480,
    captionMarginX: 160,
    progressY: 1032,
    progressMarginX: 96,
  },
  "1:1": {
    id: "1:1",
    label: "مربع 1:1 (إنستغرام / منشورات)",
    shortLabel: "1:1",
    dimensionsLabel: "1080×1080",
    width: 1080,
    height: 1080,
    stageScale: 0.72,
    stageOffsetX: (1080 - 1080 * 0.72) / 2,
    stageOffsetY: 535 - 860 * 0.72,
    headerRight: 72,
    headerTop: 44,
    headerScale: 0.82,
    headerMaxWidth: 680,
    captionTopPx: 880,
    captionSingleY: 935,
    captionRow1Y: 908,
    captionRow2Y: 962,
    captionFontSize: 36,
    captionMaxRowWidth: 880,
    captionMarginX: 80,
    progressY: 1032,
    progressMarginX: 72,
  },
};

export const EXPORT_QUALITY_OPTIONS: {
  value: ExportQuality;
  label: string;
  desc: string;
}[] = [
  { value: "1080p", label: "دقة عالية 1080p (Full HD)", desc: "الأفضل لليوتيوب" },
  { value: "720p", label: "سريعة وخفيفة 720p (HD)", desc: "أسرع 2x للهواتف" },
];

export function resolveAspectRatio(ratio?: VideoAspectRatio): VideoAspectRatio {
  if (ratio === "16:9" || ratio === "1:1" || ratio === "9:16") return ratio;
  return "9:16";
}

export function getAspectRatioSpec(ratio?: VideoAspectRatio): AspectRatioSpec {
  return SPECS[resolveAspectRatio(ratio)];
}

export function getExportDimensions(
  ratio?: VideoAspectRatio,
  quality?: ExportQuality
): { width: number; height: number; bitrate: number; scaleX: number; scaleY: number } {
  const spec = getAspectRatioSpec(ratio);
  if (quality === "720p") {
    const scale = 2 / 3;
    const width = Math.round((spec.width * scale) / 2) * 2;
    const height = Math.round((spec.height * scale) / 2) * 2;
    return {
      width,
      height,
      bitrate: 3_400_000,
      scaleX: width / spec.width,
      scaleY: height / spec.height,
    };
  }
  return {
    width: spec.width,
    height: spec.height,
    bitrate: 6_500_000,
    scaleX: 1,
    scaleY: 1,
  };
}
