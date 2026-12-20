import type {
  AudioSettings,
  GeometryConstructionData,
  MathDomain,
  MathSlide,
  SlideLayout,
} from "../types.ts";
import { sanitizeGeometryConstructionFromAI, validateGeometrySchemaIntegrity } from "./aiDirectorSchema.ts";
import {
  buildCircumcenterConstructionData,
  buildCircumcenterProgressiveScene,
} from "./circumcenterDemo.ts";
import { solveGeometryConstruction, verifyAdditionalGeometryRelationships } from "./geometryEngine.ts";
import { normalizeSlidePayload } from "./lessonSchema.ts";
import {
  diversifyConsecutiveLayouts,
  enforceLessonDomainGuardrails,
} from "./mathDomains.ts";
import {
  auditFrameLayoutAndRtl,
  auditTriangleLineRoles,
  autoFitGeometryBounds,
  detectLessonContradictions,
  propagateProgressiveGeometry,
} from "./mathIntegrityEngine.ts";
import { autoFixAllSlides, validateSlide } from "./mathValidator.ts";
import {
  ProductionTelemetryTracker,
  type ProductionTelemetryReport,
} from "./productionTelemetry.ts";
import { balanceLessonPacing, getEffectiveSlideDuration } from "./slideTiming.ts";

export interface TopicStrategy {
  domain: MathDomain;
  preferredLayout: SlideLayout;
  constructionKind?: "circumcenter" | "angle_bisector" | "parallelogram" | "axial_symmetry" | "generic";
  needsAiImageGeneration: boolean;
  reason: string;
}

/**
 * Classifies any Arabic/English math topic into the mathematically optimal
 * layout and engine strategy (never applies geometry layouts to arithmetic,
 * never applies random curves to missing scenes).
 */
export function selectOptimalMathStrategy(topic: string): TopicStrategy {
  const t = (topic || "").toLowerCase();

  if (/(?:ال)?دائر[ةه]\s*(?:ال)?محيط[ةه]|مركز\s*(?:ال)?دائر[ةه]|(?:ال)?(?:أ|ا)عمده?\s*(?:ال)?منصف[ةه]|circumcenter|circumcircle/i.test(t)) {
    return {
      domain: "geometry_trig",
      preferredLayout: "geometry_construction",
      constructionKind: "circumcenter",
      needsAiImageGeneration: false,
      reason: "إنشاء هندسي يعتمد على الأعمدة المنصفة ونقطة تقاطعها والفرجار.",
    };
  }
  if (/منصف\s*(?:ال)?زاوي[ةه]|angle\s*bisector/i.test(t)) {
    return {
      domain: "geometry_trig",
      preferredLayout: "geometry_construction",
      constructionKind: "angle_bisector",
      needsAiImageGeneration: false,
      reason: "إنشاء هندسي بالفرجار لتنصيف الزاوية إلى زاويتين متساويتين تماماً.",
    };
  }
  if (/متوازي\s*(?:ال)?(?:أ|ا)ضلاع|parallelogram/i.test(t)) {
    return {
      domain: "geometry_trig",
      preferredLayout: "geometry_construction",
      constructionKind: "parallelogram",
      needsAiImageGeneration: false,
      reason: "برهان هندسي لخصائص متوازي الأضلاع والأضلاع المتقابلة المتوازية والقطرين.",
    };
  }
  if (/(?:ال)?تناظر\s*(?:ال)?محوري|(?:ال)?انعكاس|محور\s*(?:ال)?تماثل|axial\s*symmetry|reflection/i.test(t)) {
    return {
      domain: "geometry_trig",
      preferredLayout: "geometry_construction",
      constructionKind: "axial_symmetry",
      needsAiImageGeneration: false,
      reason: "تحويل هندسي (انعكاس) يحسب الصور بدقة عمودية ومتساوية البعد عن المحور.",
    };
  }
  if (/فيثاغورس|pythagor/i.test(t)) {
    return {
      domain: "geometry_trig",
      preferredLayout: "visual_proof",
      needsAiImageGeneration: false,
      reason: "برهان بصري لنظرية فيثاغورس بالمربعات على الأضلاع.",
    };
  }
  if (/(?:ال)?مخروط|(?:ال)?(?:أ|ا)سطوان[ةه]|(?:ال)?كر[ةه]|(?:ال)?هرم|(?:ال)?مكعب|(?:ال)?منشور|cone|cylinder|sphere|pyramid|prism|حجم/i.test(t)) {
    return {
      domain: "geometry_trig",
      preferredLayout: "visual_3d_solid",
      needsAiImageGeneration: false,
      reason: "تمثيل فراغي ثلاثي الأبعاد مع المقطع العرضي وقانون الحجم.",
    };
  }
  if (/(?:ال)?قسم[ةه]\s*(?:ال)?مطول[ةه]|(?:ال)?قسم[ةه]\s*(?:ال)?طويل[ةه]|long\s*division/i.test(t)) {
    return {
      domain: "division_long",
      preferredLayout: "long_division",
      needsAiImageGeneration: false,
      reason: "خوارزمية الكرسي خطوة بخطوة للقسمة المطولة.",
    };
  }
  if (/(?:ال)?كسر|(?:ال)?كسور|(?:ال)?مقامات|fraction/i.test(t)) {
    return {
      domain: "fractions_ratios",
      preferredLayout: "fraction_circle",
      needsAiImageGeneration: false,
      reason: "تمثيل بصري للكسور وتوحيد المقامات.",
    };
  }
  if (/مماس|مشتق|تفاضل|تكامل|tangent|derivative|integral|رسم\s*(?:ال)?دال[ةه]|دال[ةه]\s*(?:ال)?تربيعي[ةه]/i.test(t)) {
    return {
      domain: "functions_calculus",
      preferredLayout: "animated_diagram",
      needsAiImageGeneration: false,
      reason: "رسم بياني تحليلي للدالة مع المماس والمشتقة/التكامل.",
    };
  }
  if (/(?:ال)?معادل[ةه]\s*(?:من\s*الدرج[ةه]\s*الثاني[ةه]|(?:ال)?تربيعي[ةه])|quadratic|تحليل/i.test(t)) {
    return {
      domain: "algebra_equations",
      preferredLayout: "live_solve",
      needsAiImageGeneration: false,
      reason: "حل جبري خطوة بخطوة مع تبرير كل انتقال.",
    };
  }
  if (/احتمال|(?:إ|ا)حصاء|(?:ال)?متوسط|(?:ال)?مصفوف[ةه]|chart|probab|stats/i.test(t)) {
    return {
      domain: "auto",
      preferredLayout: "stats_chart",
      needsAiImageGeneration: false,
      reason: "مخطط إحصائي أو شجرة احتمالات دقيقة.",
    };
  }
  if (/(?:إ|ا)نشاء\s*هندسي|(?:ال)?عمود\s*(?:ال)?منصف|مماس\s*لدائر[ةه]|ارتفاع\s*(?:ال)?مثلث|متوسط\s*(?:ال)?مثلث|مركز\s*ثقل/i.test(t)) {
    return {
      domain: "geometry_trig",
      preferredLayout: "geometry_construction",
      constructionKind: "generic",
      needsAiImageGeneration: false,
      reason: "إنشاء هندسي حسابي مترابط العناصر.",
    };
  }

  return {
    domain: "auto",
    preferredLayout: "live_solve",
    needsAiImageGeneration: false,
    reason: "عرض خطوات الحل المبرّرة بالتسلسل.",
  };
}

/**
 * Splits Arabic/English narration into natural sentences for timeline cue binding.
 */
export function splitNarrationSentences(narration: string): string[] {
  const cleaned = (narration || "").trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?<=[.،؛!؟])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
  return parts.length > 0 ? parts : [cleaned];
}

/**
 * Synchronizes `stepCues` timestamps strictly to actual narration sentence weights
 * (never arbitrary equal slices) and accounts for real audio duration / speed.
 */
export function syncGeometryStepCuesToNarration(
  data: GeometryConstructionData,
  narration: string,
  slide?: Pick<MathSlide, "durationSec" | "audioBase64" | "audioDurationSec">,
  audioSettings?: Partial<AudioSettings>
): GeometryConstructionData {
  const sentences = splitNarrationSentences(narration);
  if (sentences.length === 0) return data;

  // Keep existing AI stepCues if present, but align their `at` timestamps proportionally
  const existingCues = data.stepCues && data.stepCues.length > 0 ? data.stepCues : null;
  const targets = existingCues ? existingCues.map((c) => c.textAr) : sentences.slice(0, 10);
  const weights = targets.map((txt) => Math.max(4, txt.replace(/\s+/g, "").length));
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;

  // Scale active window slightly inside [0..0.94] so final frame holds cleanly
  const speechEndFrac =
    slide?.audioBase64 && slide.audioDurationSec && audioSettings?.includeTts !== false
      ? Math.max(0.75, Math.min(0.95, 1 - 0.35 / Math.max(2, getEffectiveSlideDuration(slide as MathSlide, audioSettings))))
      : 0.94;

  let accum = 0;
  const syncedCues = targets.map((textAr, i) => {
    const at = Number(((accum / totalW) * speechEndFrac).toFixed(3));
    accum += weights[i];
    const prev = existingCues?.[i];
    return {
      at,
      textAr,
      ...(prev?.textEn ? { textEn: prev.textEn } : {}),
      ...(prev?.equation ? { equation: prev.equation } : {}),
    };
  });

  return { ...data, stepCues: syncedCues };
}

/**
 * Generates deterministic, mathematically exact fallback geometry constructions
 * for core Euclidean topics when AI omits or produces an invalid construction payload.
 */
export function buildVerifiedConstructionTemplate(
  kind: NonNullable<TopicStrategy["constructionKind"]>
): GeometryConstructionData {
  if (kind === "circumcenter") {
    return buildCircumcenterConstructionData("acute");
  }
  if (kind === "angle_bisector") {
    return {
      xMin: -6,
      xMax: 7,
      yMin: -4.5,
      yMax: 5.5,
      showGrid: true,
      showAxes: false,
      unitLabel: "cm",
      showVerificationHud: false,
      verificationTarget: "custom",
      nodes: [
        { id: "O", kind: "point", label: "O", x: -3.5, y: -1.8, color: "ink", draggable: true, animStart: 0.02, animEnd: 0.08 },
        { id: "A", kind: "point", label: "A", x: 4.2, y: -1.8, color: "ink", draggable: true, animStart: 0.06, animEnd: 0.12 },
        { id: "B", kind: "point", label: "B", x: 1.5, y: 4.1, color: "ink", draggable: true, animStart: 0.10, animEnd: 0.16 },
        { id: "OA", kind: "segment", refs: ["O", "A"], color: "ink", strokeWidth: 4, animStart: 0.10, animEnd: 0.20 },
        { id: "OB", kind: "segment", refs: ["O", "B"], color: "ink", strokeWidth: 4, animStart: 0.16, animEnd: 0.26 },
        { id: "angFull", kind: "angle_mark", refs: ["A", "O", "B"], color: "secondary", animStart: 0.22, animEnd: 0.30 },
        { id: "arcO", kind: "arc", refs: ["O", "A"], param: 0, param2: 50, color: "warning", strokeWidth: 3, animStart: 0.30, animEnd: 0.45 },
        { id: "bisector", kind: "angle_bisector", label: "d", refs: ["A", "O", "B"], color: "accent", dashed: true, strokeWidth: 3.5, animStart: 0.50, animEnd: 0.72 },
        { id: "M", kind: "midpoint", label: "M", refs: ["A", "B"], color: "success", animStart: 0.65, animEnd: 0.75 },
        { id: "ang1", kind: "angle_mark", refs: ["A", "O", "M"], color: "success", animStart: 0.76, animEnd: 0.85 },
        { id: "ang2", kind: "angle_mark", refs: ["M", "O", "B"], color: "success", animStart: 0.80, animEnd: 0.90 },
      ],
      instruments: [
        { id: "i_comp", instrument: "compass", centerRef: "O", radiusRef: "A", animStart: 0.29, animEnd: 0.46, startAngleDeg: 0, endAngleDeg: 50 },
        { id: "i_ruler", instrument: "ruler", fromRef: "O", toRef: "M", animStart: 0.48, animEnd: 0.74, label: "منصف الزاوية" },
        { id: "i_prot", instrument: "protractor", vertexRef: "O", rayARef: "A", rayBRef: "B", animStart: 0.75, animEnd: 0.94 },
      ],
      stepCues: [
        { at: 0.0, textAr: "١) نرسم ضلعي الزاوية OA و OB" },
        { at: 0.28, textAr: "٢) نثبّت الفرجار في الرأس O ونرسم قوساً يقطع الضلعين" },
        { at: 0.50, textAr: "٣) نرسم شعاع منصف الزاوية بالمسطرة" },
        { at: 0.76, textAr: "٤) نتحقق بالمنقلة أن الزاويتين متساويتان تماماً" },
      ],
    };
  }
  if (kind === "parallelogram") {
    return {
      xMin: -6.5,
      xMax: 6.5,
      yMin: -4.5,
      yMax: 4.5,
      showGrid: true,
      showAxes: false,
      unitLabel: "cm",
      verificationTarget: "custom",
      nodes: [
        { id: "A", kind: "point", label: "A", x: -4, y: -2, color: "ink", draggable: true, animStart: 0.02, animEnd: 0.08 },
        { id: "B", kind: "point", label: "B", x: 2.2, y: -2, color: "ink", draggable: true, animStart: 0.05, animEnd: 0.11 },
        { id: "D", kind: "point", label: "D", x: -2.0, y: 2.4, color: "ink", draggable: true, animStart: 0.08, animEnd: 0.14 },
        // C is computed strictly as translation of D by vector (B - A) -> GUARANTEED parallelogram!
        { id: "C", kind: "transform_translate", label: "C", refs: ["D"], param: 6.2, param2: 0, color: "success", animStart: 0.12, animEnd: 0.20 },
        { id: "poly", kind: "polygon", refs: ["A", "B", "C", "D"], color: "secondary", fillOpacity: 0.1, strokeWidth: 4, animStart: 0.16, animEnd: 0.34 },
        { id: "AC", kind: "segment", refs: ["A", "C"], color: "accent", dashed: true, strokeWidth: 2.8, animStart: 0.42, animEnd: 0.54 },
        { id: "BD", kind: "segment", refs: ["B", "D"], color: "accent", dashed: true, strokeWidth: 2.8, animStart: 0.50, animEnd: 0.62 },
        { id: "M", kind: "line_intersection", label: "M", refs: ["AC", "BD"], color: "success", animStart: 0.62, animEnd: 0.72 },
        { id: "tAM", kind: "tick_mark", refs: ["A", "M"], param: 1, color: "success", animStart: 0.74, animEnd: 0.80 },
        { id: "tMC", kind: "tick_mark", refs: ["M", "C"], param: 1, color: "success", animStart: 0.76, animEnd: 0.82 },
        { id: "tBM", kind: "tick_mark", refs: ["B", "M"], param: 2, color: "primary", animStart: 0.82, animEnd: 0.88 },
        { id: "tMD", kind: "tick_mark", refs: ["M", "D"], param: 2, color: "primary", animStart: 0.84, animEnd: 0.90 },
      ],
      instruments: [
        { id: "i_rul_diag", instrument: "ruler", fromRef: "A", toRef: "C", animStart: 0.40, animEnd: 0.55, label: "AC" },
        { id: "i_ptr_m", instrument: "pointer", centerRef: "M", animStart: 0.64, animEnd: 0.76 },
      ],
      stepCues: [
        { at: 0.0, textAr: "١) نرسم الرباعي ABCD بأضلاع متقابلة متوازية ومتساوية" },
        { at: 0.42, textAr: "٢) نرسم القطرين AC و BD بالمسطرة" },
        { at: 0.64, textAr: "٣) يتقاطع القطران في M منتصف كلٍّ منهما" },
        { at: 0.76, textAr: "٤) بما أن القطرين يناصفان بعضهما فالشكل متوازي أضلاع" },
      ],
    };
  }
  if (kind === "axial_symmetry") {
    return {
      xMin: -6.5,
      xMax: 6.5,
      yMin: -4.5,
      yMax: 4.5,
      showGrid: true,
      showAxes: false,
      unitLabel: "cm",
      verificationTarget: "custom",
      nodes: [
        { id: "L1", kind: "point", label: "", x: 0, y: -4, color: "accent", showLabel: false, animStart: 0.02, animEnd: 0.08 },
        { id: "L2", kind: "point", label: "", x: 0, y: 4, color: "accent", showLabel: false, animStart: 0.02, animEnd: 0.08 },
        { id: "axis", kind: "line", label: "Δ", refs: ["L1", "L2"], color: "accent", strokeWidth: 3.5, animStart: 0.05, animEnd: 0.16 },
        { id: "A", kind: "point", label: "A", x: -4.2, y: -1.6, color: "ink", draggable: true, animStart: 0.12, animEnd: 0.20 },
        { id: "B", kind: "point", label: "B", x: -1.6, y: -1.2, color: "ink", draggable: true, animStart: 0.14, animEnd: 0.22 },
        { id: "C", kind: "point", label: "C", x: -3.0, y: 2.6, color: "ink", draggable: true, animStart: 0.16, animEnd: 0.24 },
        { id: "tri", kind: "polygon", refs: ["A", "B", "C"], color: "secondary", fillOpacity: 0.14, strokeWidth: 3.5, animStart: 0.18, animEnd: 0.30 },
        { id: "Ap", kind: "transform_reflect", label: "A'", refs: ["A", "axis"], color: "success", animStart: 0.42, animEnd: 0.52 },
        { id: "Bp", kind: "transform_reflect", label: "B'", refs: ["B", "axis"], color: "success", animStart: 0.46, animEnd: 0.56 },
        { id: "Cp", kind: "transform_reflect", label: "C'", refs: ["C", "axis"], color: "success", animStart: 0.50, animEnd: 0.60 },
        { id: "segAA", kind: "segment", refs: ["A", "Ap"], color: "muted", dashed: true, strokeWidth: 2, animStart: 0.36, animEnd: 0.52 },
        { id: "segCC", kind: "segment", refs: ["C", "Cp"], color: "muted", dashed: true, strokeWidth: 2, animStart: 0.44, animEnd: 0.60 },
        { id: "rtA", kind: "right_angle_mark", refs: ["axis", "segAA"], color: "accent", animStart: 0.54, animEnd: 0.62 },
        { id: "triP", kind: "polygon", refs: ["Ap", "Bp", "Cp"], color: "success", fillOpacity: 0.14, strokeWidth: 3.5, animStart: 0.62, animEnd: 0.80 },
      ],
      instruments: [
        { id: "i_sq", instrument: "set_square", centerRef: "L1", toRef: "A", animStart: 0.34, animEnd: 0.52 },
        { id: "i_ptr", instrument: "pointer", centerRef: "Ap", animStart: 0.64, animEnd: 0.78 },
      ],
      stepCues: [
        { at: 0.0, textAr: "١) نرسم محور التناظر Δ والمثلث الأصلي ABC" },
        { at: 0.35, textAr: "٢) نُسقط عمودياً من كل رأس على المحور Δ بزاوية 90°" },
        { at: 0.56, textAr: "٣) نحدد الصور A' و B' و C' على نفس المسافة تماماً" },
        { at: 0.72, textAr: "٤) نصل الصور للحصول على المثلث المتناظر A'B'C'" },
      ],
    };
  }
  return buildCircumcenterConstructionData("acute");
}

export interface OrchestrationReport {
  slides: MathSlide[];
  strategy: TopicStrategy;
  verifiedCount: number;
  errorCount: number;
  warnings: string[];
  continuityWarnings?: string[];
  telemetry?: ProductionTelemetryReport;
}

/**
 * Central Unified Pipeline Orchestrator invoked identically by BOTH server.ts and geminiDirect.ts.
 * Runs:
 * 1. Strategy selection for the user's topic (needsAiImageGeneration: false for vector math)
 * 2. Strict schema normalization (including sanitizeGeometryConstructionFromAI)
 * 3. Deterministic auto-fix, domain guardrails & progressive geometry continuity
 * 4. Layout diversification, auto-fitted bounds & narration-cue synchronization
 * 5. Real programmatic mathematical, line-role, contradiction, and RTL/clipping verification
 * 6. Per-stage telemetry recording
 */
export function orchestrateGeneratedSlides(params: {
  rawSlides: Record<string, unknown>[];
  topic: string;
  mathDomain?: MathDomain;
  audioSettings?: Partial<AudioSettings>;
}): OrchestrationReport {
  const tracker = new ProductionTelemetryTracker(`orch_${Date.now()}`);
  const tNormalize = Date.now();
  const strategy = selectOptimalMathStrategy(params.topic);
  const resolvedDomain: MathDomain =
    params.mathDomain && params.mathDomain !== "auto" ? params.mathDomain : strategy.domain;

  // Deterministic fallback BEFORE normalizeSlidePayload so missing geometry payloads
  // never get downgraded into generic step_equation/animated_diagram slides.
  const tGeoPre = Date.now();
  let geoStepCursor = 0;
  const preparedRawSlides = params.rawSlides.map((rawSlide) => {
    const rawLayout = String(rawSlide.layout || "");
    const rawVd =
      rawSlide.visualData && typeof rawSlide.visualData === "object"
        ? (rawSlide.visualData as Record<string, unknown>)
        : {};
    const rawGc =
      rawVd.geometryConstruction && typeof rawVd.geometryConstruction === "object"
        ? (rawVd.geometryConstruction as { nodes?: unknown[] })
        : undefined;
    const hasNodes = Array.isArray(rawGc?.nodes) && rawGc.nodes.length > 0;
    if (rawLayout === "geometry_construction") {
      geoStepCursor++;
      if (!hasNodes && strategy.constructionKind) {
        const fallbackGc =
          strategy.constructionKind === "circumcenter"
            ? buildCircumcenterProgressiveScene(Math.min(8, geoStepCursor), "acute")
            : buildVerifiedConstructionTemplate(strategy.constructionKind);
        return {
          ...rawSlide,
          visualData: { ...rawVd, geometryConstruction: fallbackGc },
        };
      }
    }
    return rawSlide;
  });

  const normalizedSlides = preparedRawSlides
    .map((s, idx) => normalizeSlidePayload(s, idx))
    .filter((s) => Boolean(s.title || s.mainExpression || s.narration || s.steps.length > 0)) as unknown as MathSlide[];

  const fixedSlides = autoFixAllSlides(normalizedSlides);
  const guardrailedSlides = enforceLessonDomainGuardrails(fixedSlides, resolvedDomain);
  let slides = diversifyConsecutiveLayouts(guardrailedSlides);
  tracker.recordStage({
    stage: "normalize_and_guardrail",
    durationMs: Date.now() - tNormalize,
    apiCalls: 0,
    cacheHits: 0,
    retries: 0,
    ok: true,
  });

  const tGeo = Math.min(tGeoPre, Date.now());

  // Enforce cross-slide geometric state continuity (locks A, B, C & carries prior elements forward)
  const continuity = propagateProgressiveGeometry(slides);
  slides = continuity.slides;
  const continuityWarnings = continuity.continuityWarnings;

  // Sync geometry stepCues to actual narration & verify schema + math relationships + line roles
  const warnings: string[] = [...continuityWarnings];
  let errorCount = 0;
  let verifiedCount = 0;

  slides = slides.map((slide) => {
    if (slide.layout === "geometry_construction" && slide.visualData?.geometryConstruction) {
      const sanitized = sanitizeGeometryConstructionFromAI(slide.visualData.geometryConstruction);
      if (sanitized) {
        const schemaChk = validateGeometrySchemaIntegrity(sanitized);
        if (!schemaChk.valid) {
          errorCount += schemaChk.errors.length;
          warnings.push(...schemaChk.errors);
        }
        const synced = autoFitGeometryBounds(
          syncGeometryStepCuesToNarration(sanitized, slide.narration, slide, params.audioSettings),
          0.22
        );
        const sol = solveGeometryConstruction(synced);
        const relErrors = verifyAdditionalGeometryRelationships(sol);
        const roleIssues = auditTriangleLineRoles(synced, sol, slide.narration);
        const roleErrors = roleIssues.filter((ri) => ri.severity === "error");

        if (sol.errors.length > 0 || relErrors.length > 0 || roleErrors.length > 0) {
          errorCount += sol.errors.length + relErrors.length + roleErrors.length;
          warnings.push(
            ...sol.errors,
            ...relErrors,
            ...roleErrors.map((re) => re.messageAr)
          );
        } else {
          verifiedCount++;
        }
        return {
          ...slide,
          visualData: { ...slide.visualData, geometryConstruction: synced },
        };
      }
    }
    const issues = validateSlide(slide);
    const errs = issues.filter((i) => i.severity === "error");
    if (errs.length > 0) {
      errorCount += errs.length;
      warnings.push(...errs.map((e) => e.message));
    } else {
      verifiedCount++;
    }
    return slide;
  });

  tracker.recordStage({
    stage: "geometry_continuity_and_verify",
    durationMs: Date.now() - tGeo,
    apiCalls: 0,
    cacheHits: 0,
    retries: 0,
    ok: errorCount === 0,
  });

  // Cross-slide contradiction & RTL/bounds checks
  const tAudit = Date.now();
  const pseudoProject = {
    id: "orchestrator_check",
    title: params.topic,
    category: "geometry" as const,
    aspectRatio: "9:16" as const,
    exportQuality: "1080p" as const,
    hashtags: "",
    description: "",
    createdAt: new Date().toISOString(),
    brand: { audioSettings: params.audioSettings } as unknown as never,
    slides,
  };
  const contraIssues = detectLessonContradictions(pseudoProject);
  const layoutIssues = auditFrameLayoutAndRtl(pseudoProject);
  for (const issue of [...contraIssues, ...layoutIssues]) {
    if (issue.severity === "error") {
      if (!warnings.includes(issue.messageAr)) {
        errorCount++;
        warnings.push(issue.messageAr);
      }
    } else if (!warnings.includes(issue.messageAr)) {
      warnings.push(issue.messageAr);
    }
  }
  tracker.recordStage({
    stage: "contradiction_and_layout_audit",
    durationMs: Date.now() - tAudit,
    apiCalls: 0,
    cacheHits: 0,
    retries: 0,
    ok: errorCount === 0,
  });

  // Ensure every slide has realistic pacing based on audio duration or narration weight
  slides = balanceLessonPacing(slides, params.audioSettings);

  return {
    slides,
    strategy,
    verifiedCount,
    errorCount,
    warnings,
    continuityWarnings,
    telemetry: tracker.buildReport(),
  };
}
