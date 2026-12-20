import type { AudioSettings, MathSlide } from "../types";

export function clampNarrationSpeed(rawSpeed?: number): number {
  const s = Number(rawSpeed);
  if (!Number.isFinite(s) || s <= 0) return 1;
  return Math.max(0.85, Math.min(1.25, s));
}

export function getEffectiveSlideDuration(
  slide: MathSlide,
  audioSettings?: Partial<AudioSettings>
): number {
  const speed = clampNarrationSpeed(audioSettings?.narrationSpeed);
  const includeAudio = audioSettings?.includeTts !== false;
  if (includeAudio && slide.audioBase64 && slide.audioDurationSec) {
    return Math.max(1.5, slide.audioDurationSec / speed);
  }
  return Math.max(1.5, slide.durationSec || 4);
}

/**
 * Returns the normalized [0..1] fraction of slide duration during which active TTS speech plays
 * (accounting for the 0.35s end pause appended to audioDurationSec).
 */
export function getSpeechWindowRatio(
  slide: MathSlide,
  audioSettings?: Partial<AudioSettings>
): number {
  const includeAudio = audioSettings?.includeTts !== false;
  if (!includeAudio || !slide.audioBase64 || !slide.audioDurationSec) return 0.96;
  const speed = clampNarrationSpeed(audioSettings?.narrationSpeed);
  const effectiveDur = Math.max(1.5, slide.audioDurationSec / speed);
  const pauseTail = 0.35 / speed;
  if (effectiveDur <= pauseTail + 0.4) return 0.92;
  return Math.max(0.68, Math.min(0.97, (effectiveDur - pauseTail) / effectiveDur));
}

export function computeIdealSlideDuration(slide: MathSlide, narrationSpeed?: number): number {
  const speed = clampNarrationSpeed(narrationSpeed);
  const words = (slide.narration || "").trim().split(/\s+/).filter(Boolean).length;
  const narrationTarget = words > 0 ? (words * 0.42 + 1.2) / speed : 3.4 / speed;

  const vd = slide.visualData;
  let layoutMin = 3.2;

  switch (slide.layout) {
    case "hero_hook":
      layoutMin = 3.4;
      break;
    case "radial_answer":
    case "step_equation":
      layoutMin = 3.6;
      break;
    case "live_solve": {
      const n = Math.max(2, vd?.liveSolveSteps?.length || 3);
      layoutMin = Math.min(16, n * 2.2 + 1.2);
      break;
    }
    case "equation_morph": {
      const n = Math.max(2, vd?.morphStages?.length || 3);
      layoutMin = Math.min(14, n * 2.0 + 0.8);
      break;
    }
    case "long_division": {
      const n = Math.max(2, vd?.longDivision?.steps?.length || 3);
      layoutMin = Math.min(16, n * 2.6 + 2.0);
      break;
    }
    case "vertical_arithmetic":
      layoutMin = 8.4;
      break;
    case "sticks_math":
      layoutMin = 8.0;
      break;
    case "steps_list":
    case "find_mistake": {
      const n = Math.max(2, slide.steps?.length || 3);
      layoutMin = Math.min(13.5, 2.4 + n * 1.45);
      break;
    }
    case "sequence_pattern": {
      const n = Math.max(3, vd?.sequencePattern?.terms?.length || 5);
      layoutMin = Math.min(11, 3.0 + n * 0.9);
      break;
    }
    case "geometry_construction":
      layoutMin = 10.5;
      break;
    case "geometry_angles":
    case "venn_sets":
    case "area_model":
    case "animated_diagram":
      layoutMin = 5.6;
      break;
    case "challenge_outro":
      layoutMin = vd?.challengeAnswer ? 5.2 : 4.4;
      break;
    default:
      layoutMin = 3.8;
  }

  const raw = Math.max(layoutMin, narrationTarget);
  return Math.round(Math.max(2.8, Math.min(18.0, raw)) * 10) / 10;
}

export function balanceLessonPacing(
  slides: MathSlide[],
  audioSettings?: Partial<AudioSettings>
): MathSlide[] {
  const speed = clampNarrationSpeed(audioSettings?.narrationSpeed);
  const includeAudio = audioSettings?.includeTts !== false;

  return slides.map((s) => {
    if (includeAudio && s.audioBase64 && s.audioDurationSec) {
      const synced = Math.round(Math.max(1.8, s.audioDurationSec / speed) * 10) / 10;
      return { ...s, durationSec: synced };
    }
    return { ...s, durationSec: computeIdealSlideDuration(s, speed) };
  });
}

