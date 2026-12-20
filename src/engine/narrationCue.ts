export type SemanticCueKey =
  | "opposite"
  | "adjacent"
  | "hypotenuse"
  | "angle"
  | "rightAngle"
  | "circle"
  | "vector"
  | "area"
  | "tangent"
  | "numerator"
  | "denominator"
  | "midpoint"
  | "perpBisector"
  | "altitude"
  | "median"
  | "angleBisector"
  | "ruler"
  | "compass"
  | "equality"
  | "intersection";

export interface NarrationCueState {
  cues: Record<SemanticCueKey, number>;
  activeCue: {
    key: SemanticCueKey;
    label: string;
    strength: number;
  } | null;
  voicePulse: number;
  breathScale: number;
  activeWordIdx: number;
  words: string[];
  normalizedWords: string[];
  wordWeights: number[];
  wordTimeline: { startFrac: number; endFrac: number }[];
}

export function normalizeArabicCueText(input: string): string {
  return (input || "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[.,،؛:!؟"'()[\]{}<>=+\-*/÷×^]/g, " ")
    .toLowerCase()
    .trim();
}

const CUE_DEFS: {
  key: SemanticCueKey;
  label: string;
  pattern: RegExp;
}[] = [
  {
    key: "opposite",
    label: "المقابل",
    pattern: /(?:^|\s)(?:ال)?مقابل(?:ه|ين|ات)?(?:\s|$)/,
  },
  {
    key: "adjacent",
    label: "المجاور",
    pattern: /(?:^|\s)(?:ال)?(?:مجاور|جاور|قاعده)(?:ه|ين)?(?:\s|$)/,
  },
  {
    key: "hypotenuse",
    label: "الوتر",
    pattern: /(?:^|\s)(?:ال)?وتر(?:ين)?(?:\s|$)/,
  },
  {
    key: "angle",
    label: "الزاوية θ",
    pattern: /(?:زاويه|الزاويه|ثيتا|سيتا|θ|\bsin\b|\bcos\b|\btan\b|جيب|جتا|ظا|ظل)/,
  },
  {
    key: "rightAngle",
    label: "الزاوية 90°",
    pattern: /(?:قائم|قائمه|90|تسعين)/,
  },
  {
    key: "circle",
    label: "الدائرة",
    pattern: /(?:دائره|الدائره|قطر|القطر|محيط|وحده|دوري)/,
  },
  {
    key: "vector",
    label: "المتجه / الشعاع",
    pattern: /(?:سهم|متجه|شعاع|اتجاه|vector|ray)/,
  },
  {
    key: "area",
    label: "المساحة",
    pattern: /(?:مساحه|المساحه|تكامل|مظلل|مظلله)/,
  },
  {
    key: "tangent",
    label: "المماس",
    pattern: /(?:مماس|المماس|ميل|الميل|مشتق|مشتقه|انحدار)/,
  },
  {
    key: "numerator",
    label: "البسط",
    pattern: /(?:بسط|البسط|فوق|العلوي|اجزاء)/,
  },
  {
    key: "denominator",
    label: "المقام",
    pattern: /(?:مقام|المقام|تحت|السفلي|الكل)/,
  },
  {
    key: "midpoint",
    label: "المنتصف",
    pattern: /(?:^|\s)(?:ال)?(?:منتصف|وسط|midpoint)(?:\s|$)|نقط[ةه]\s*(?:ال)?تنصيف|نصف\s*(?:ال)?ضلع/,
  },
  {
    key: "perpBisector",
    label: "العمود المنصف",
    pattern: /(?:محور|المحور|عمود\s*منصف|العمود\s*المنصف|اعمد[هة]\s*منصف[هة]|perpendicular\s*bisector|perp\s*bisector)/,
  },
  {
    key: "altitude",
    label: "الارتفاع",
    pattern: /(?:ارتفاع|الارتفاع|ارتفاعات|الارتفاعات|عمود\s*من\s*الراس|altitude|orthocenter)/,
  },
  {
    key: "median",
    label: "المتوسط",
    pattern: /(?:^|\s)(?:ال)?متوسط(?:ات)?(?:\s|$)|مركز\s*(?:ال)?ثقل|median|centroid/,
  },
  {
    key: "angleBisector",
    label: "منصف الزاوية",
    pattern: /(?:منصف\s*(?:ال)?زاوي[هة]|منصفات\s*(?:ال)?زواي[ااه]|الدائر[هة]\s*(?:ال)?داخل[هة]|angle\s*bisector|incenter)/,
  },
  {
    key: "ruler",
    label: "المسطرة",
    pattern: /(?:مسطره|المسطره|رسم|ارسم|نصل|صل|ruler|line|segment)/,
  },
  {
    key: "compass",
    label: "الفرجار",
    pattern: /(?:فرجار|الفرجار|برجل|قوس|القوس|نفتح|compass|arc)/,
  },
  {
    key: "equality",
    label: "علامات التساوي",
    pattern: /(?:متساوي|تساوي|متساويه|نفس\s*الطول|نصف\s*قطر|انصاف\s*اقطار|equal|congruent|tick)/,
  },
  {
    key: "intersection",
    label: "نقطة التقاطع",
    pattern: /(?:تقاطع|التقاطع|يتقاطع|يلتقي|نقطه\s*الالتقاء|مركز|intersection|center)/,
  },
];

function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function computeWordDurationWeight(rawWord: string): number {
  const noDiacritics = (rawWord || "").replace(/[\u064B-\u065F\u0670\u0640]/g, "");
  const core = noDiacritics.replace(/[.,،؛:!؟"'()[\]{}<>]/g, "");
  let weight = Math.max(2, Math.min(12, core.length + 1.2));
  if (/[.!؟]$/.test(noDiacritics)) weight += 3.5;
  else if (/[,،؛:]$/.test(noDiacritics)) weight += 2.0;
  return weight;
}

export interface AudioCueAnalysisInput {
  audioEnergyProfile?: number[];
  audioSpeechRange?: { startFrac: number; endFrac: number };
}

function sampleEnergyAtFrac(profile: number[], frac: number): number {
  if (!profile.length) return 0.5;
  const clamped = Math.max(0, Math.min(1, frac));
  const scaled = clamped * (profile.length - 1);
  const lo = Math.floor(scaled);
  const hi = Math.min(profile.length - 1, lo + 1);
  const t = scaled - lo;
  return profile[lo] * (1 - t) + profile[hi] * t;
}

function mapProgressByAudioEnergy(
  clampedP: number,
  profile: number[],
  speechRange?: { startFrac: number; endFrac: number }
): { spokenP: number; liveEnergy: number; inSpeech: boolean } {
  const startFrac = Math.max(0, Math.min(0.45, speechRange?.startFrac ?? 0.02));
  const endFrac = Math.max(startFrac + 0.2, Math.min(1, speechRange?.endFrac ?? 0.97));
  const inSpeech = clampedP >= startFrac && clampedP <= endFrac + 0.02;
  const liveEnergy = sampleEnergyAtFrac(profile, clampedP);

  if (clampedP <= startFrac) {
    return { spokenP: 0, liveEnergy, inSpeech: false };
  }
  if (clampedP >= endFrac) {
    return { spokenP: 1, liveEnergy, inSpeech: false };
  }

  // Integrate speech energy inside [startFrac..endFrac] so pauses hold/slow word advance and bursts advance cleanly
  const bins = 48;
  const span = Math.max(0.01, endFrac - startFrac);
  const relP = Math.max(0, Math.min(1, (clampedP - startFrac) / span));
  const weights: number[] = [];
  let totalWeight = 0;
  let passedWeight = 0;
  const exactBin = relP * bins;

  for (let i = 0; i < bins; i++) {
    const f = startFrac + ((i + 0.5) / bins) * span;
    const e = sampleEnergyAtFrac(profile, f);
    // Floor 0.24 guarantees silent pauses still nudge slowly while voiced bursts drive most progression
    const w = 0.24 + 0.76 * Math.max(0, Math.min(1, e));
    weights.push(w);
    totalWeight += w;
  }

  const wholeBins = Math.floor(exactBin);
  for (let i = 0; i < wholeBins && i < weights.length; i++) {
    passedWeight += weights[i];
  }
  const fracBin = exactBin - wholeBins;
  if (wholeBins < weights.length) {
    passedWeight += weights[wholeBins] * fracBin;
  }

  return {
    spokenP: Math.max(0, Math.min(1, passedWeight / (totalWeight || 1))),
    liveEnergy,
    inSpeech,
  };
}

export function computeNarrationCueState(
  narration: string,
  progress: number,
  slideElapsedSec: number,
  speechWindowRatio = 1,
  audioAnalysis?: AudioCueAnalysisInput
): NarrationCueState {
  const words = (narration || "").trim().split(/\s+/).filter(Boolean);
  const normalizedWords = words.map((w) => normalizeArabicCueText(w));
  const clampedP = Math.max(0, Math.min(1, progress));
  const safeWindow = Math.max(0.4, Math.min(1, speechWindowRatio));
  const hasRealEnergy =
    Array.isArray(audioAnalysis?.audioEnergyProfile) &&
    audioAnalysis!.audioEnergyProfile!.length >= 8;

  const energyEval = hasRealEnergy
    ? mapProgressByAudioEnergy(
        clampedP,
        audioAnalysis!.audioEnergyProfile!,
        audioAnalysis?.audioSpeechRange
      )
    : null;

  const spokenP = energyEval
    ? energyEval.spokenP
    : Math.max(0, Math.min(1, clampedP / safeWindow));

  const rawWeights = words.map(computeWordDurationWeight);
  const totalDurWeight = rawWeights.reduce((a, b) => a + b, 0) || 1;
  const wordTimeline: { startFrac: number; endFrac: number }[] = [];
  let accum = 0;
  for (let i = 0; i < rawWeights.length; i++) {
    const startFrac = accum / totalDurWeight;
    accum += rawWeights[i];
    const endFrac = i === rawWeights.length - 1 ? 1 : accum / totalDurWeight;
    wordTimeline.push({ startFrac, endFrac });
  }

  let activeWordIdx = 0;
  let exactPos = 0;
  if (words.length > 0) {
    const pLookup = Math.min(0.99999, spokenP);
    activeWordIdx = wordTimeline.findIndex((seg) => pLookup >= seg.startFrac && pLookup < seg.endFrac);
    if (activeWordIdx === -1) activeWordIdx = words.length - 1;
    const seg = wordTimeline[activeWordIdx];
    const span = Math.max(0.0001, seg.endFrac - seg.startFrac);
    const within = Math.max(0, Math.min(1, (spokenP - seg.startFrac) / span));
    exactPos = activeWordIdx + within;
  }

  const wordWeights = words.map((_, idx) => {
    const dist = Math.abs(exactPos - (idx + 0.5));
    return smoothstep(1 - dist / 1.35);
  });

  const cues: Record<SemanticCueKey, number> = {
    opposite: 0,
    adjacent: 0,
    hypotenuse: 0,
    angle: 0,
    rightAngle: 0,
    circle: 0,
    vector: 0,
    area: 0,
    tangent: 0,
    numerator: 0,
    denominator: 0,
    midpoint: 0,
    perpBisector: 0,
    altitude: 0,
    median: 0,
    angleBisector: 0,
    ruler: 0,
    compass: 0,
    equality: 0,
    intersection: 0,
  };

  for (let i = 0; i < normalizedWords.length; i++) {
    const w = wordWeights[i];
    if (w <= 0.01) continue;
    const single = normalizedWords[i];
    const bigram = i + 1 < normalizedWords.length ? `${single} ${normalizedWords[i + 1]}` : single;

    for (const def of CUE_DEFS) {
      if (def.pattern.test(single) || def.pattern.test(bigram)) {
        cues[def.key] = Math.max(cues[def.key], w);
      }
    }
  }

  let activeCue: NarrationCueState["activeCue"] = null;
  for (const def of CUE_DEFS) {
    const strength = cues[def.key];
    if (strength >= 0.22 && (!activeCue || strength > activeCue.strength)) {
      activeCue = {
        key: def.key,
        label: def.label,
        strength,
      };
    }
  }

  const isSpeaking = energyEval
    ? words.length > 0 && energyEval.inSpeech
    : words.length > 0 && clampedP > 0.005 && clampedP < Math.min(0.995, safeWindow + 0.02);
  const wordFrac = exactPos - Math.floor(exactPos);
  const wordEnvelope = isSpeaking ? Math.sin(Math.max(0, Math.min(1, wordFrac)) * Math.PI) : 0;
  const syllableWave = 0.5 + 0.5 * Math.sin(slideElapsedSec * 10.5);
  const voicePulse = energyEval
    ? isSpeaking
      ? Math.min(1, 0.14 + 0.72 * energyEval.liveEnergy + 0.16 * wordEnvelope)
      : Math.min(0.35, 0.22 * energyEval.liveEnergy)
    : isSpeaking
      ? Math.min(1, 0.22 + 0.48 * wordEnvelope + 0.3 * syllableWave * (activeCue ? 1 : 0.72))
      : 0;

  const cueBoost = activeCue ? activeCue.strength : 0;
  const breathScale =
    1 + 0.028 * Math.sin(slideElapsedSec * 2.3) + 0.038 * cueBoost + 0.016 * voicePulse;

  return {
    cues,
    activeCue,
    voicePulse,
    breathScale,
    activeWordIdx,
    words,
    normalizedWords,
    wordWeights,
    wordTimeline,
  };
}

export function matchLabelCue(
  label: string | undefined,
  cueState: NarrationCueState
): number {
  if (!label || !label.trim()) return 0;
  const norm = normalizeArabicCueText(label);
  if (!norm) return 0;

  let best = 0;
  for (const def of CUE_DEFS) {
    if (def.pattern.test(norm)) {
      best = Math.max(best, cueState.cues[def.key]);
    }
  }

  // Also check direct token overlap with active spoken words
  const labelTokens = norm.split(/\s+/).filter((t) => t.length >= 2);
  if (labelTokens.length > 0) {
    for (let i = 0; i < cueState.normalizedWords.length; i++) {
      const wWeight = cueState.wordWeights[i];
      if (wWeight <= 0.05) continue;
      const spoken = cueState.normalizedWords[i];
      for (const lt of labelTokens) {
        if (spoken === lt || (lt.length >= 3 && (spoken.includes(lt) || lt.includes(spoken)))) {
          best = Math.max(best, wWeight);
        }
      }
    }
  }

  return Math.max(0, Math.min(1, best));
}

export function matchStepCue(
  stepNote: string,
  stepExpr: string,
  cueState: NarrationCueState
): number {
  const combined = normalizeArabicCueText(`${stepNote} ${stepExpr}`);
  if (!combined) return 0;
  const tokens = combined.split(/\s+/).filter((t) => t.length >= 3);
  if (tokens.length === 0) return 0;

  let best = 0;
  for (let i = 0; i < cueState.normalizedWords.length; i++) {
    const wWeight = cueState.wordWeights[i];
    if (wWeight <= 0.08) continue;
    const spoken = cueState.normalizedWords[i];
    if (spoken.length < 2) continue;
    if (tokens.some((t) => t === spoken || t.includes(spoken) || spoken.includes(t))) {
      best = Math.max(best, wWeight);
    }
  }
  return Math.max(0, Math.min(1, best));
}

export function resolveTriangleSideRoles(
  sideA?: string,
  sideB?: string
): {
  sideARole: "opposite" | "adjacent";
  sideBRole: "opposite" | "adjacent";
  acuteVertex: "bottom_right" | "top_left";
} {
  const normA = normalizeArabicCueText(sideA || "");
  const normB = normalizeArabicCueText(sideB || "");

  const bIsOpp = /مقابل|opposite/.test(normB);
  const aIsAdj = /مجاور|جاور|قاعده|adjacent|base/.test(normA);
  const aIsOpp = /مقابل|opposite/.test(normA);

  if ((bIsOpp || aIsAdj) && !aIsOpp) {
    return {
      sideARole: "adjacent",
      sideBRole: "opposite",
      acuteVertex: "top_left",
    };
  }

  return {
    sideARole: "opposite",
    sideBRole: "adjacent",
    acuteVertex: "bottom_right",
  };
}

export function parseTriangleSideLabel(
  rawLabel: string | undefined,
  fallbackExpr: string,
  defaultRoleLabel: string
): { expr: string; roleLabel: string } {
  const trimmed = (rawLabel || "").trim();
  if (!trimmed) {
    return { expr: fallbackExpr, roleLabel: defaultRoleLabel };
  }

  // Match parenthesized Arabic annotation at start or end, e.g. "3 (المقابل)" or "(الوتر) 5"
  const parenMatch = trimmed.match(/^(.*?)\s*\(([\u0600-\u06FF\s]{2,})\)\s*(.*)$/);
  if (parenMatch) {
    const mathPart = `${parenMatch[1]} ${parenMatch[3]}`.trim();
    const arNote = parenMatch[2].trim();
    if (mathPart) {
      return { expr: mathPart, roleLabel: arNote || defaultRoleLabel };
    }
    return { expr: arNote, roleLabel: "" };
  }

  // Match dash-separated Arabic role, e.g. "5 — الوتر" or "3 - المقابل"
  const dashMatch = trimmed.match(/^(.+?)\s*[—\-–]\s*(المقابل|المجاور|الوتر|القاعدة|الارتفاع)\s*$/);
  if (dashMatch) {
    return { expr: dashMatch[1].trim(), roleLabel: dashMatch[2].trim() };
  }

  // Pure role text only (e.g. "المقابل" / "الوتر") -> show once without repeating subtitle
  if (/^(?:ال)?(?:مقابل|مجاور|وتر|قاعدة|ارتفاع)$/i.test(trimmed)) {
    return { expr: trimmed, roleLabel: "" };
  }

  // Mixed Arabic role embedded without parens (e.g. "3 المقابل")
  const inlineRoleMatch = trimmed.match(/^(.+?)\s+(المقابل|المجاور|الوتر)$/);
  if (inlineRoleMatch) {
    return { expr: inlineRoleMatch[1].trim(), roleLabel: inlineRoleMatch[2].trim() };
  }

  return {
    expr: trimmed,
    roleLabel: /مقابل|مجاور|وتر/.test(trimmed) ? "" : defaultRoleLabel,
  };
}

