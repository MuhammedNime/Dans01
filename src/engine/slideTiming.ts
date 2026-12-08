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
