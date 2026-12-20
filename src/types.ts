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
  | "animated_diagram"
  | "live_solve"
  | "long_division"
  | "vertical_arithmetic"
  | "sticks_math"
  | "geometry_angles"
  | "venn_sets"
  | "sequence_pattern"
  | "term_breakdown"
  | "quadratic_cross"
  | "visual_3d_solid"
  | "visual_proof"
  | "stats_chart"
  | "viral_puzzle"
  | "pause_challenge"
  | "challenge_outro"
  | "geometry_construction";

export type SlideTheme = "light" | "dark" | "navy" | "chalkboard" | "paper";

export type SlideTransitionType =
  | "none"
  | "fade"
  | "slide_up"
  | "zoom"
  | "slide_right"
  | "flip_pop"
  | "iris_wipe"
  | "whip_pan"
  | "match_cut";

export type VoiceName = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export type NotationMode = "latin" | "arabic";

export type VideoFormatStyle =
  | "live_solve"
  | "qa_quiz"
  | "true_false"
  | "trick"
  | "find_mistake"
  | "compare"
  | "visual_proof"
  | "sticks_visual"
  | "challenge"
  | "quiz_marathon"
  | "deep_mastery";

export type TemplateCategory = "tricks" | "geometry" | "algebra" | "mistakes_compare";

export type MathDomain =
  | "auto"
  | "arithmetic_vertical"
  | "division_long"
  | "sticks_mental"
  | "algebra_equations"
  | "fractions_ratios"
  | "geometry_trig"
  | "functions_calculus"
  | "sets_sequences";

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
  spokenCue?: string;
}

export interface LiveSolveStep {
  expr: string;
  propertyLabel?: string;
  note?: string;
  spokenCue?: string;
  accentPart?: string;
  crossOutPart?: string;
  isFinalAnswer?: boolean;
}

export interface LongDivisionStep {
  partialDividend: string;
  quotientDigit: string;
  product: string;
  remainder: string;
  bringDownDigit?: string;
  note?: string;
}

export interface LongDivisionData {
  dividend: string;
  divisor: string;
  quotient?: string;
  finalRemainder?: string;
  steps?: LongDivisionStep[];
}

export type VerticalArithmeticOp = "add" | "sub" | "mul";

export interface VerticalArithmeticData {
  op: VerticalArithmeticOp;
  operandA: string;
  operandB: string;
  result?: string;
  note?: string;
}

export type SticksMathMode = "japanese_multiply" | "counting_ops";

export interface SticksMathData {
  mode: SticksMathMode;
  op?: VerticalArithmeticOp;
  operandA: string;
  operandB: string;
  captionNote?: string;
}

export type GeometryAnglesMode =
  | "triangle_angles"
  | "parallel_transversal"
  | "circle_metrics";

export interface GeometryAnglesData {
  mode: GeometryAnglesMode;
  angleA?: string;
  angleB?: string;
  angleC?: string;
  labelA?: string;
  labelB?: string;
  labelC?: string;
  radiusLabel?: string;
  highlightIndex?: number;
  ruleNote?: string;
}

export interface VennSetsData {
  labelA: string;
  labelB: string;
  onlyA: string;
  intersection: string;
  onlyB: string;
  outside?: string;
  universalLabel?: string;
  highlightZone?: "intersection" | "union" | "onlyA" | "onlyB" | "all";
}

export interface SequencePatternData {
  terms: string[];
  stepRules?: string[];
  revealedLast?: string;
  ruleSummary?: string;
}

export interface TermBreakdownData {
  leftTerm: string;
  operator: string;
  rightTerm: string;
  leftRootLabel: string;
  rightRootLabel: string;
  leftSubNote?: string;
  rightSubNote?: string;
  factoredExpr: string;
  finalValue?: string;
  mnemonicNote?: string;
}

export type QuadraticCrossMode = "scissors" | "slide_divide";

export interface QuadraticCrossData {
  mode?: QuadraticCrossMode;
  expression: string;
  topLeft: string;
  bottomLeft: string;
  topRight: string;
  bottomRight: string;
  middleCheck?: string;
  factoredExpr: string;
  mnemonicSteps?: string[];
}

export interface VideoPlanSlideHint {
  index: number;
  title: string;
  layoutHint: string;
  mathExample?: string;
  goal: string;
}

export type PlanChatStage = "discussing" | "plan_ready" | "execute_now";

export interface PlanAuditReport {
  verified: boolean;
  mathAccuracyOk: boolean;
  startsFromZeroOk: boolean;
  hasWorkedExamplesOk: boolean;
  examplesCount: number;
  summaryVerdict: string;
  checks: string[];
  correctionsMade: string[];
}

export interface VideoPlanProposal {
  title: string;
  formatStyle: VideoFormatStyle;
  estimatedSlides: number;
  ruleSummary?: string;
  workedExamples?: string[];
  summary: string;
  slides: VideoPlanSlideHint[];
  audit?: PlanAuditReport | null;
}

export interface PlanChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  stage?: PlanChatStage;
  plan?: VideoPlanProposal | null;
}

export interface SlideStep {
  expr: string;
  note: string;
  spokenCue?: string;
  accentPart?: string;
  crossOutPart?: string;
}

export interface StripItem {
  label: string;
  sub: string;
  active?: boolean;
}

export type HookVisualStyle =
  | "framed_card"
  | "versus_split"
  | "spotlight_question"
  | "orbital_ring"
  | "blueprint_grid";

export type TemplateVisualTone = "clean" | "bold_accent" | "editorial" | "tech_grid";

export type GradeLevel = "general" | "elementary" | "middle" | "high" | "university";

export type MathAccuracyMode = "standard" | "deep";

export interface SlideVisualData {
  hookStyle?: HookVisualStyle;
  cardTone?: TemplateVisualTone;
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
  challengeAnswer?: string;
  challengeOptions?: string[];
  challengeCountdownSec?: number;
  stepQuizMode?: boolean;
  morphStages?: MorphStage[];
  liveSolveQuestion?: string;
  liveSolveSteps?: LiveSolveStep[];
  longDivision?: LongDivisionData;
  verticalArithmetic?: VerticalArithmeticData;
  sticksMath?: SticksMathData;
  geometryAngles?: GeometryAnglesData;
  vennSets?: VennSetsData;
  sequencePattern?: SequencePatternData;
  termBreakdown?: TermBreakdownData;
  quadraticCross?: QuadraticCrossData;
  animatedDiagram?: AnimatedDiagramData;
  visual3dSolid?: Visual3DSolidData;
  visualProof?: VisualProofData;
  statsChart?: StatsChartData;
  viralPuzzle?: ViralPuzzleData;
  pauseChallenge?: PauseChallengeData;
  geometryConstruction?: GeometryConstructionData;
}

export type Visual3DSolidKind =
  | "cone"
  | "cylinder"
  | "sphere"
  | "cube_prism"
  | "pyramid"
  | "vectors_3d";

export interface Visual3DSolidData {
  solid: Visual3DSolidKind;
  radius?: number;
  height?: number;
  width?: number;
  showCrossSection?: boolean;
  showDimensions?: boolean;
  rotateSpeed?: number;
  formulaTop?: string;
  formulaBottom?: string;
  note?: string;
}

export type VisualProofMode =
  | "pythagoras_squares"
  | "circle_to_rect"
  | "algebra_square"
  | "triangle_area"
  | "triangle_angles_180";

export interface VisualProofData {
  mode: VisualProofMode;
  aVal?: string;
  bVal?: string;
  cVal?: string;
  formulaMain?: string;
  note?: string;
}

export type StatsChartMode =
  | "bar_chart"
  | "pie_chart"
  | "probability_tree"
  | "matrix_ops";

export interface StatsChartItem {
  label: string;
  value: number;
  colorRole?: DiagramColorRole;
}

export interface StatsChartData {
  mode: StatsChartMode;
  items?: StatsChartItem[];
  showMeanLine?: boolean;
  treeRootLabel?: string;
  treeBranches?: {
    label: string;
    prob: string;
    children?: { label: string; prob: string; outcome?: string }[];
  }[];
  matrixA?: string[][];
  matrixOpLabel?: string;
  matrixResult?: string;
  note?: string;
}

export type ViralPuzzleMode = "emoji_algebra" | "pemdas_trap" | "matchstick_riddle";

export interface ViralPuzzleRow {
  expr: string;
  result: string;
  isQuestion?: boolean;
}

export interface ViralPuzzleData {
  mode: ViralPuzzleMode;
  rows?: ViralPuzzleRow[];
  trapAnswer?: string;
  correctAnswer: string;
  debateHint?: string;
  matchBefore?: string;
  matchAfter?: string;
  matchMoveNote?: string;
}

export interface PauseChallengeData {
  questionExpr: string;
  pausePrompt?: string;
  waitSeconds?: number;
  revealAnswer: string;
  revealRule?: string;
  options?: string[];
}

export interface FreehandStroke {
  id: string;
  color: string;
  width: number;
  isLaser?: boolean;
  points: { xPct: number; yPct: number }[];
}

export interface PipOverlaySettings {
  enabled: boolean;
  mediaDataUrl?: string;
  mediaType?: "image" | "video";
  position: "top_left" | "top_right" | "bottom_left" | "bottom_right";
  sizePct?: number; // 14 to 28
  shape?: "circle" | "rounded";
  borderGlow?: boolean;
}

export interface AbHookVariant {
  id: string;
  styleLabel: string;
  title: string;
  kicker: string;
  mainExpression: string;
  badgeText: string;
  narration: string;
}

export type DiagramColorRole = "accent" | "secondary" | "ink" | "muted";

export interface AnimatedFunctionCurve {
  expr: string;
  label?: string;
  color?: DiagramColorRole;
  drawStart?: number;
  drawEnd?: number;
  trackDot?: boolean;
  trackFromX?: number;
  trackToX?: number;
  trackStart?: number;
  trackEnd?: number;
  fillUnderCurve?: boolean;
  areaFromX?: number;
  areaToX?: number;
  areaToExpr?: string;
  tangentDot?: boolean;
  riemannMode?: "auto" | "steps" | "off";
}

export type AnimatedShapeKind =
  | "point"
  | "line"
  | "arrow"
  | "circle"
  | "arc"
  | "rect"
  | "polygon"
  | "right_angle";

export interface AnimatedShapeElement {
  kind: AnimatedShapeKind;
  label?: string;
  color?: DiagramColorRole;
  dashed?: boolean;
  fill?: boolean;
  fillOpacity?: number;
  openDot?: boolean;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  radius?: number;
  startAngleDeg?: number;
  endAngleDeg?: number;
  width?: number;
  height?: number;
  points?: { x: number; y: number }[];
  rotationDeg?: number;
  scale?: number;
  toX?: number;
  toY?: number;
  toX2?: number;
  toY2?: number;
  toRadius?: number;
  toEndAngleDeg?: number;
  toRotationDeg?: number;
  toScale?: number;
  drawProgress?: boolean;
  appearAt?: number;
  animStart?: number;
  animEnd?: number;
  loopOscillate?: boolean;
}

export interface AnimatedParameterSlider {
  name: string;
  label?: string;
  from: number;
  to: number;
  unit?: string;
  startAt?: number;
  endAt?: number;
}

export interface AnimatedDiagramData {
  showGrid?: boolean;
  showAxes?: boolean;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  parameters?: AnimatedParameterSlider[];
  functions?: AnimatedFunctionCurve[];
  elements?: AnimatedShapeElement[];
}

export type CalloutStyle = "badge" | "arrow_down" | "arrow_up" | "ring";

export interface SlideCallout {
  enabled: boolean;
  text: string;
  xPct: number; // 10 to 90 (% of stage width)
  yPct: number; // 20 to 80 (% of stage height)
  style: CalloutStyle;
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
  callout?: SlideCallout;
  narration: string;
  hideCaption?: boolean;
  durationSec: number;
  voiceOverride?: VoiceName;
  freehandStrokes?: FreehandStroke[];
  audioBase64?: string;
  audioMimeType?: string;
  audioSource?: "tts" | "custom";
  audioDurationSec?: number;
  audioEnergyProfile?: number[];
  audioSpeechRange?: { startFrac: number; endFrac: number };
}

export type MusicPreset = "lofi" | "upbeat" | "calm" | "tension" | "cinematic" | "quiz_show";

export interface AudioSettings {
  includeTts: boolean;
  sfxEnabled: boolean;
  sfxVolume?: number; // 0.2 to 1.5
  musicEnabled: boolean;
  musicVolume: number; // 0 to 0.35
  musicDucking?: boolean;
  musicPreset?: MusicPreset;
  musicStartOffsetSec?: number;
  narrationSpeed?: number; // 0.85 to 1.25
  customMusicBase64?: string;
  customMusicName?: string;
  voicePolish?: boolean;
  autoTrimSilence?: boolean;
}

export type CaptionPosition = "bottom" | "middle" | "top";
export type CaptionHighlightStyle = "pill" | "text" | "underline" | "glow" | "tiktok_pop";
export type SlideHeaderAlign = "right" | "center" | "left";

export type ProgressBarStyle = "continuous" | "segments" | "top_line";

export type BackgroundPattern =
  | "auto"
  | "grid"
  | "dots"
  | "notebook"
  | "isometric"
  | "math_watermark"
  | "concentric"
  | "diagonal"
  | "aurora_mesh"
  | "clean";

export type FontStylePreset = "cairo" | "tajawal" | "almarai" | "changa" | "readex" | "amiri";

export type CardStylePreset =
  | "auto"
  | "rounded"
  | "sharp_editorial"
  | "paper_stack"
  | "neon_glow"
  | "glass";

export type StageMotionPreset =
  | "smooth_glide"
  | "kinetic_pop"
  | "manim_glow"
  | "neon_pulse"
  | "chalk_sketch"
  | "handwriting_flow"
  | "pen_strike"
  | "camera_focus"
  | "cinematic_burst"
  | "branch_cascade"
  | "kinetic_slam"
  | "calculus_riemann"
  | "audio_reactive";

export type CameraMotionMode = "auto" | "on" | "off";

export interface BrandVisualStyle {
  presentationPackId?: string;
  backgroundPattern?: BackgroundPattern;
  fontPreset?: FontStylePreset;
  cardStyle?: CardStylePreset;
  motionStyle?: StageMotionPreset;
  cameraMotion?: CameraMotionMode;
  audioVisualizer?: boolean;
  patternOpacity?: number; // 0.4 to 1.6 multiplier
  seamlessLoop?: boolean;
  semanticColorCoding?: boolean;
  spotlightActiveStep?: boolean;
  pipOverlay?: PipOverlaySettings;
  exportFps?: ExportFps;
  exportResolution?: ExportResolution;
  youtubeEndScreen?: boolean;
  showChapterBumpers?: boolean;
  showPinnedFormula?: boolean;
  youtubeGrowth?: YoutubeGrowthPack;
  studioLanguage?: StudioLanguage;
  editorMode?: StudioEditorMode;
  motionTemplate?: MotionTemplateId;
  teacherCharacter?: TeacherCharacterSettings;
}

export interface OverlaySettings {
  showHeader: boolean;
  showCounter: boolean;
  showSlideTitle?: boolean;
  showKicker?: boolean;
  slideHeaderAlign?: SlideHeaderAlign;
  showCaptions: boolean;
  showProgressBar: boolean;
  progressBarStyle?: ProgressBarStyle;
  transition?: SlideTransitionType;
  captionPosition?: CaptionPosition;
  captionScale?: number; // 0.8 to 1.3
  captionHighlightStyle?: CaptionHighlightStyle;
}

export type LogoPositionPreset =
  | "top_left"
  | "top_right"
  | "top_center"
  | "center_watermark"
  | "bottom_left"
  | "bottom_right"
  | "bottom_center"
  | "custom";

export type LogoMotionType =
  | "static"
  | "float"
  | "pulse"
  | "orbit_drift"
  | "bounce_corner"
  | "marquee_slide";

export type LogoShapeType = "circle" | "rounded" | "square" | "free";
export type LogoLayoutDirection = "horizontal" | "vertical";
export type LogoBackdropStyle = "none" | "glass" | "pill";
export type LogoTextColorMode = "auto" | "light" | "dark" | "accent";

export interface LogoSettings {
  showImage: boolean;
  showName: boolean;
  subtitle?: string;
  position: LogoPositionPreset;
  customX: number; // 0 to 100 (% of canvas width)
  customY: number; // 0 to 100 (% of canvas height)
  scale: number; // 0.5 to 2.2
  opacity: number; // 0.1 to 1.0
  shape: LogoShapeType;
  layoutDirection: LogoLayoutDirection;
  swapOrder?: boolean;
  textColorMode?: LogoTextColorMode;
  backdrop: LogoBackdropStyle;
  badgeColor?: string;
  motion: LogoMotionType;
  motionSpeed: number; // 0.5 to 2.0
}

export interface CustomThemePalette {
  enabled: boolean;
  paletteId?: string;
  bg: string;
  ink: string;
  accent: string;
  secondaryAccent?: string;
}

export interface ChannelBrand {
  channelName: string;
  avatarText: string;
  avatarDataUrl?: string;
  voiceName: VoiceName;
  notationMode: NotationMode;
  audioSettings: AudioSettings;
  overlaySettings: OverlaySettings;
  logoSettings?: LogoSettings;
  customTheme?: CustomThemePalette;
  visualStyle?: BrandVisualStyle;
}

export interface ChannelBrandKit {
  brand: ChannelBrand;
  defaultTheme?: SlideTheme;
  savedAt: string;
}

export type VideoAspectRatio = "9:16" | "16:9" | "1:1" | "4:5";
export type ExportQuality = "1080p" | "720p";
export type ExportResolution = "720p" | "1080p" | "1440p" | "4k";
export type ExportFps = 30 | 60;

export interface QuestionAnalysisSummary {
  coreQuestion: string;
  mathDomain: string;
  foundationalRule?: string;
  solvedStepsCheck: string;
  exactFinalAnswer: string;
  strictScopeRule?: string;
  workedExamples?: string[];
  verificationBadges?: {
    mathVerified: boolean;
    fromZeroVerified: boolean;
    examplesVerified: boolean;
  };
  verificationNotes?: string[];
  verifiedAt?: string;
}

export interface MathProject {
  id: string;
  title: string;
  category?: TemplateCategory;
  aspectRatio?: VideoAspectRatio;
  exportQuality?: ExportQuality;
  hashtags: string;
  description: string;
  createdAt: string;
  questionAnalysis?: QuestionAnalysisSummary;
  abHooks?: AbHookVariant[];
  brand: ChannelBrand;
  slides: MathSlide[];
}

export type QuotaRole = "ai" | "tts" | "vision";
export type QuotaKeyHealth = "ready" | "rpm_cooldown" | "daily_exhausted" | "invalid";
export type QuotaCategoryId =
  | "videoLesson"
  | "ttsAudio"
  | "visionLesson"
  | "slideImprove"
  | "planChat";

export interface QuotaKeySlotStatus {
  slotId: string;
  index: number;
  source: "dedicated" | "shared" | "both";
  status: QuotaKeyHealth;
  cooldownRemainingSec: number;
  requestsToday: number;
  successesToday: number;
  rateLimitsToday: number;
  tokensToday: number;
  lastErrorCode: string | null;
  lastErrorText: string | null;
  lastUsedAt: string | null;
}

export interface QuotaCategoryStats {
  id: QuotaCategoryId;
  label: string;
  role: QuotaRole;
  requests: number;
  successes: number;
  failures: number;
  rateLimited: number;
  promptTokens: number;
  outputTokens: number;
  itemsGenerated: number;
  lastUsedAt: string | null;
  lastModel: string | null;
}

export interface QuotaPoolSummary {
  role: QuotaRole;
  label: string;
  totalKeys: number;
  dedicatedKeys: number;
  sharedKeys: number;
  readyKeys: number;
  cooldownKeys: number;
  dailyExhaustedKeys: number;
  invalidKeys: number;
  minCooldownRemainingSec: number;
  requestsToday: number;
  successesToday: number;
  tokensToday: number;
  estimatedRpdPerProject: number;
  estimatedTotalRpd: number;
  estimatedRemainingRpd: number;
  suspectedSharedProject: boolean;
  keys: QuotaKeySlotStatus[];
}

export interface QuotaStatusSnapshot {
  pacificDay: string;
  nextDailyResetIso: string;
  msUntilDailyReset: number;
  uniqueKeysCount: number;
  totalConfiguredSlots: number;
  pools: Record<QuotaRole, QuotaPoolSummary>;
  categories: Record<QuotaCategoryId, QuotaCategoryStats>;
  recentEvents: Array<{
    at: string;
    category: QuotaCategoryId;
    role: QuotaRole;
    slotId: string;
    outcome: "ok" | "rpm" | "rpd" | "invalid" | "error";
    detail: string;
  }>;
}

export type ViralIdeaArchetype =
  | "mix"
  | "paradox_3b1b"
  | "viral_debate"
  | "olympiad_hack"
  | "storytelling_history"
  | "real_life_magic"
  | "exam_killer";

export interface ViralIdeaCard {
  id: string;
  archetype: Exclude<ViralIdeaArchetype, "mix">;
  archetypeLabel: string;
  title: string;
  hook3Sec: string;
  whyViral: string;
  visualMotionPlan: string;
  storyBeats: string[];
  commentBait: string;
  recommendedFormat: VideoFormatStyle;
  recommendedDomain: MathDomain;
  estimatedSlides: number;
  promptSeed: string;
}

export interface SavedIdeaItem extends ViralIdeaCard {
  savedAt: string;
}

export interface YoutubeThumbnailVariant {
  id: string;
  angleLabel: string;
  videoTitle: string;
  thumbnailMainText: string;
  thumbnailSubText: string;
  badgeText: string;
  accentHex?: string;
  ctrReason: string;
}

export interface YoutubeGrowthPack {
  generatedAt: string;
  variants: YoutubeThumbnailVariant[];
  tags: string[];
  communityPoll: {
    question: string;
    options: string[];
    explanationNote: string;
  };
  englishSegments: {
    slideIndex: number;
    text: string;
  }[];
  englishDescription?: string;
}

// ============================================================
// Math Motion Engine — Upgraded Computational Geometry & Factory Types
// ============================================================

export type StudioLanguage = "ar" | "en";
export type StudioEditorMode = "auto" | "pro";

export type AnimationEasing =
  | "linear"
  | "easeInQuad"
  | "easeOutQuad"
  | "easeInOutQuad"
  | "easeInCubic"
  | "easeOutCubic"
  | "easeInOutCubic"
  | "easeOutBack"
  | "easeInOutSine"
  | "spring";

export type MotionTemplateId =
  | "interactive_whiteboard"
  | "engineering_notebook"
  | "modern_motion"
  | "dark_board"
  | "clean_white"
  | "math_lab"
  | "animated_cards"
  | "cartoon_teacher";

export interface TeacherCharacterSettings {
  enabled: boolean;
  style: "scholar" | "engineer" | "friendly";
  position: "bottom_left" | "bottom_right";
  scale?: number; // 0.7 to 1.3
  gesture?: "auto" | "point" | "explain" | "celebrate";
}

export type GeoColorRole = "accent" | "secondary" | "primary" | "ink" | "muted" | "success" | "warning";

export type GeoNodeKind =
  | "point"
  | "midpoint"
  | "segment"
  | "line"
  | "ray"
  | "vector"
  | "polygon"
  | "perp_bisector"
  | "angle_bisector"
  | "altitude"
  | "median"
  | "perpendicular_line"
  | "parallel_line"
  | "line_intersection"
  | "circumcenter"
  | "incenter"
  | "centroid"
  | "orthocenter"
  | "circle_center_point"
  | "circumcircle"
  | "incircle"
  | "arc"
  | "tangent"
  | "tick_mark"
  | "parallel_mark"
  | "right_angle_mark"
  | "angle_mark"
  | "measure_length"
  | "measure_area"
  | "transform_translate"
  | "transform_rotate"
  | "transform_reflect"
  | "transform_dilate"
  | "region_fill"
  | "formula_callout";

export interface GeoNode {
  id: string;
  kind: GeoNodeKind;
  label?: string;
  // Coordinates (used by free points & callouts)
  x?: number;
  y?: number;
  // Dependency node IDs (safe allow-listed symbolic refs)
  refs?: string[];
  // Optional numeric parameters
  param?: number; // e.g., rotation degrees, scale factor, tick count, translation dx
  param2?: number; // e.g., translation dy, radius override, arc end angle
  // Visual styling
  color?: GeoColorRole;
  dashed?: boolean;
  strokeWidth?: number;
  fillOpacity?: number;
  showLabel?: boolean;
  showValue?: boolean;
  helper?: boolean; // Can be hidden on conclusion step
  draggable?: boolean; // True for user-editable vertices
  // Frame-accurate animation window (normalized 0..1 of slide duration)
  animStart?: number;
  animEnd?: number;
  easing?: AnimationEasing;
  // Optional visibility hide window (e.g., hide helpers at end)
  hideAt?: number;
  // Optional equation/text for callouts
  text?: string;
  // Optional unit label
  unit?: string;
}

export type GeoInstrumentKind =
  | "ruler"
  | "compass"
  | "protractor"
  | "set_square"
  | "pen"
  | "eraser"
  | "pointer";

export interface GeoInstrumentAction {
  id: string;
  instrument: GeoInstrumentKind;
  // Referenced geometry nodes so instrument tracks real computed coordinates!
  targetNodeId?: string;
  fromRef?: string;
  toRef?: string;
  centerRef?: string;
  radiusRef?: string;
  vertexRef?: string;
  rayARef?: string;
  rayBRef?: string;
  animStart: number; // 0..1
  animEnd: number;   // 0..1
  easing?: AnimationEasing;
  label?: string;
  startAngleDeg?: number;
  endAngleDeg?: number;
}

export interface GeoCameraKeyframe {
  at: number; // 0..1
  centerX: number; // world coord
  centerY: number; // world coord
  zoom: number; // 0.6..2.5
  easing?: AnimationEasing;
}

export interface GeoCaseVariant {
  id: string;
  labelAr: string;
  labelEn: string;
  vertices: Record<string, { x: number; y: number }>;
  noteAr?: string;
  noteEn?: string;
}

export interface GeometryConstructionData {
  // Mathematical coordinate plane bounds (world units, isotropic scale!)
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  showGrid?: boolean;
  showAxes?: boolean;
  unitLabel?: string;
  nodes: GeoNode[];
  instruments?: GeoInstrumentAction[];
  cameraKeyframes?: GeoCameraKeyframe[];
  cases?: GeoCaseVariant[];
  activeCaseId?: string;
  // Dynamic caption banner updated per step (synced with animation progress)
  stepCues?: { at: number; textAr: string; textEn?: string; equation?: string }[];
  // Show live computed verification badge (e.g., OA = OB = OC)
  showVerificationHud?: boolean;
  verificationTarget?: "circumcenter" | "incenter" | "centroid" | "orthocenter" | "pythagoras" | "custom";
}

export interface ProjectValidationIssue {
  id: string;
  slideIndex: number; // -1 for project-level
  slideTitle: string;
  category: "math" | "geometry" | "algebra" | "layout" | "audio" | "timing" | "asset";
  severity: "error" | "warning" | "info";
  messageAr: string;
  messageEn: string;
  autoFixable?: boolean;
  blockingExport?: boolean;
}

export interface ProjectValidationReport {
  ok: boolean;
  canExport: boolean;
  errorCount: number;
  warningCount: number;
  issues: ProjectValidationIssue[];
  checkedAt: string;
}

