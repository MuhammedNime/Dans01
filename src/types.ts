export type SlideLayout =
  | "hero_hook"
  | "step_equation"
  | "equation_morph"
  | "steps_list"
  | "radial_answer"
  | "number_strip"
  | "fraction_circle"
  | "area_model"
  | "number_line"
  | "right_triangle"
  | "balance_scale"
  | "find_mistake"
  | "split_compare"
  | "challenge_outro";

export type SlideTheme = "light" | "dark" | "navy";

export type VoiceName = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export type NotationMode = "latin" | "arabic";

export type VideoFormatStyle =
  | "trick"
  | "find_mistake"
  | "compare"
  | "visual_proof"
  | "challenge";

export type TemplateCategory = "tricks" | "geometry" | "algebra" | "mistakes_compare";

export type MorphMotionType =
  | "to_exponent"
  | "cross_equals"
  | "flip_sign"
  | "arc_up"
  | "cancel_merge";

export interface MorphStage {
  expr: string;
  movingToken?: string;
  toToken?: string;
  motionType?: MorphMotionType;
  note?: string;
}

export interface SlideStep {
  expr: string;
  note: string;
}

export interface StripItem {
  label: string;
  sub: string;
  active?: boolean;
}

export interface SlideVisualData {
  numerator?: number;
  denominator?: number;
  topLabelA?: string;
  topLabelB?: string;
  sideLabelA?: string;
  sideLabelB?: string;
  topLeft?: string;
  topRight?: string;
  bottomLeft?: string;
  bottomRight?: string;
  lineMin?: number;
  lineMax?: number;
  markerValue?: number;
  markerLabel?: string;
  sideA?: string;
  sideB?: string;
  sideC?: string;
  leftPan?: string;
  rightPan?: string;
  mistakeLineIndex?: number;
  correctionText?: string;
  traditionalLines?: string[];
  shortcutLine?: string;
  traditionalLabel?: string;
  shortcutLabel?: string;
  morphStages?: MorphStage[];
}

export interface MathSlide {
  id: string;
  layout: SlideLayout;
  theme: SlideTheme;
  kicker: string;
  title: string;
  mainExpression: string;
  secondaryExpression?: string;
  accentPart?: string;
  crossOutPart?: string;
  badgeText?: string;
  steps?: SlideStep[];
  stripItems?: StripItem[];
  visualData?: SlideVisualData;
  narration: string;
  durationSec: number;
  audioBase64?: string;
  audioDurationSec?: number;
}

export interface AudioSettings {
  includeTts: boolean;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  musicVolume: number; // 0 to 0.35
}

export interface OverlaySettings {
  showHeader: boolean;
  showCounter: boolean;
  showCaptions: boolean;
  showProgressBar: boolean;
}

export interface ChannelBrand {
  channelName: string;
  avatarText: string;
  avatarDataUrl?: string;
  voiceName: VoiceName;
  notationMode: NotationMode;
  audioSettings: AudioSettings;
  overlaySettings: OverlaySettings;
}

export interface MathProject {
  id: string;
  title: string;
  category?: TemplateCategory;
  hashtags: string;
  description: string;
  createdAt: string;
  brand: ChannelBrand;
  slides: MathSlide[];
}
