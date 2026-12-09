import type { MathSlide, MusicPreset, SlideLayout } from "../types";
import { resolveLiveSolveSteps } from "./liveSolveTimeline";
import { resolveMorphStages } from "./morphTimeline";

function ensureNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * 0.28);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.sin((i / length) * Math.PI);
  }
  return buffer;
}

export function playSfxPop(ctx: BaseAudioContext, dest: AudioNode, when: number, volume = 0.22) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(520, when);
  osc.frequency.exponentialRampToValueAtTime(140, when + 0.08);
  gain.gain.setValueAtTime(0.001, when);
  gain.gain.linearRampToValueAtTime(volume, when + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(when);
  osc.stop(when + 0.1);
}

export function playSfxWhoosh(ctx: BaseAudioContext, dest: AudioNode, when: number, volume = 0.14) {
  const src = ctx.createBufferSource();
  src.buffer = ensureNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(360, when);
  filter.frequency.exponentialRampToValueAtTime(1600, when + 0.14);
  filter.frequency.exponentialRampToValueAtTime(420, when + 0.26);
  filter.Q.value = 1.6;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, when);
  gain.gain.linearRampToValueAtTime(volume, when + 0.09);
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.27);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.start(when);
  src.stop(when + 0.28);
}

export function playSfxDing(ctx: BaseAudioContext, dest: AudioNode, when: number, volume = 0.2) {
  const freqs = [659.25, 987.77, 1318.5]; // E5, B5, E6 warm harmonic chime
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(f, when);
    const v = volume / (idx + 1.1);
    gain.gain.setValueAtTime(0.001, when);
    gain.gain.linearRampToValueAtTime(v, when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + 0.55);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(when);
    osc.stop(when + 0.58);
  });
}

export function playSfxTick(ctx: BaseAudioContext, dest: AudioNode, when: number, volume = 0.12) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1100, when);
  osc.frequency.exponentialRampToValueAtTime(420, when + 0.035);
  gain.gain.setValueAtTime(0.001, when);
  gain.gain.linearRampToValueAtTime(volume, when + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.045);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(when);
  osc.stop(when + 0.05);
}

export function scheduleSlideSfx(
  ctx: BaseAudioContext,
  dest: AudioNode,
  slideOrLayout: SlideLayout | MathSlide,
  slideStartTime: number,
  slideDuration: number,
  isFirstSlide: boolean,
  seekOffsetSec = 0
) {
  const slide = typeof slideOrLayout === "string" ? null : slideOrLayout;
  const layout: SlideLayout = typeof slideOrLayout === "string" ? slideOrLayout : slideOrLayout.layout;
  const safeDur = Math.max(1.2, slideDuration);
  const safeSeek = Math.max(0, seekOffsetSec);

  const at = (offsetSec: number, fn: (when: number) => void) => {
    if (offsetSec < safeSeek - 0.03) return;
    const delta = Math.max(0.005, offsetSec - safeSeek);
    fn(slideStartTime + delta);
  };

  if (!isFirstSlide) {
    at(0, (w) => playSfxWhoosh(ctx, dest, w, 0.12));
  }
  at(0.08, (w) => playSfxPop(ctx, dest, w, 0.16));

  if (layout === "radial_answer") {
    at(0.22, (w) => playSfxDing(ctx, dest, w, 0.18));
  } else if (layout === "steps_list") {
    const count = Math.min(4, Math.max(2, slide?.steps?.length || 3));
    for (let i = 1; i < count; i++) {
      const t = 0.45 + i * Math.min(0.5, (safeDur - 0.9) / count);
      if (t < safeDur - 0.15) {
        at(t, (w) => playSfxPop(ctx, dest, w, 0.11));
      }
    }
    if (safeDur > 1.8) {
      at(Math.min(safeDur - 0.25, safeDur * 0.88), (w) => playSfxDing(ctx, dest, w, 0.14));
    }
  } else if (layout === "find_mistake") {
    const revealOffset = Math.min(safeDur * 0.52, 1.75);
    at(0.4, (w) => playSfxTick(ctx, dest, w, 0.1));
    if (revealOffset > 1.05) {
      at(0.95, (w) => playSfxTick(ctx, dest, w, 0.1));
    }
    at(revealOffset, (w) => playSfxDing(ctx, dest, w, 0.17));
  } else if (layout === "challenge_outro") {
    at(0.6, (w) => playSfxTick(ctx, dest, w, 0.11));
    if (safeDur > 2.2) {
      at(1.4, (w) => playSfxTick(ctx, dest, w, 0.11));
    }
    if (safeDur > 3.0) {
      at(2.2, (w) => playSfxTick(ctx, dest, w, 0.11));
    }
  } else if (layout === "live_solve") {
    const steps = slide ? resolveLiveSolveSteps(slide) : [{ expr: "a", isFinalAnswer: false }, { expr: "b", isFinalAnswer: true }];
    const n = steps.length;
    const tStart = Math.min(0.36, safeDur * 0.08);
    const tEnd = Math.max(tStart + 1.0, safeDur * 0.92);
    const tSpan = tEnd - tStart;
    const weights = steps.map((st) => Math.max(12, (st.expr || "").trim().length * 0.9 + ((st.propertyLabel || st.note || "").trim() ? 12 : 0)));
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = tStart;
    steps.forEach((st, idx) => {
      const span = (weights[idx] / totalW) * tSpan;
      if (cursor < safeDur - 0.15) {
        const cOffset = cursor + 0.02;
        at(cOffset, (w) => playSfxTick(ctx, dest, w, 0.065));
      }
      if (st.isFinalAnswer || idx === n - 1) {
        const finalAt = Math.min(safeDur - 0.2, cursor + span * 0.72);
        at(finalAt, (w) => playSfxDing(ctx, dest, w, 0.15));
      }
      cursor += span;
    });
  } else if (layout === "equation_morph") {
    const stages = slide ? resolveMorphStages(slide) : [{ expr: "a" }, { expr: "b" }];
    const m = Math.max(1, stages.length - 1);
    const morphStart = Math.min(0.55, safeDur * 0.14);
    const morphEnd = Math.max(morphStart + 0.9, safeDur * 0.86);
    const perTrans = (morphEnd - morphStart) / m;
    for (let i = 0; i < m; i++) {
      const ws = morphStart + i * perTrans;
      const flyAt = ws + perTrans * 0.28;
      const settleAt = ws + perTrans * 0.76;
      if (flyAt < safeDur - 0.2) at(flyAt, (w) => playSfxWhoosh(ctx, dest, w, 0.065));
      if (settleAt < safeDur - 0.15) at(settleAt, (w) => playSfxPop(ctx, dest, w, 0.095));
    }
    at(Math.min(safeDur - 0.2, morphEnd), (w) => playSfxDing(ctx, dest, w, 0.15));
  } else if (layout === "area_model") {
    [0.08, 0.38, 0.68, 0.98].forEach((offset) => {
      if (offset < safeDur - 0.2) {
        at(offset, (w) => playSfxPop(ctx, dest, w, 0.085));
      }
    });
    at(Math.min(safeDur - 0.2, 1.38), (w) => playSfxDing(ctx, dest, w, 0.14));
  } else if (layout === "long_division" || layout === "vertical_arithmetic" || layout === "sticks_math") {
    const tickCount = 3;
    for (let i = 0; i < tickCount; i++) {
      const t = 0.28 + i * Math.min(0.65, (safeDur - 0.7) / tickCount);
      if (t < safeDur - 0.25) {
        at(t, (w) => playSfxTick(ctx, dest, w, 0.07));
      }
    }
    at(Math.min(safeDur - 0.22, safeDur * 0.86), (w) => playSfxDing(ctx, dest, w, 0.15));
  } else if (layout === "geometry_angles") {
    [0.25, 0.58, 0.92].forEach((offset) => {
      if (offset < safeDur - 0.3) {
        at(offset, (w) => playSfxTick(ctx, dest, w, 0.075));
      }
    });
    at(Math.min(safeDur - 0.22, safeDur * 0.72), (w) => playSfxDing(ctx, dest, w, 0.15));
  } else if (layout === "venn_sets") {
    at(0.24, (w) => playSfxPop(ctx, dest, w, 0.095));
    at(0.56, (w) => playSfxPop(ctx, dest, w, 0.095));
    if (safeDur > 1.3) {
      at(0.95, (w) => playSfxWhoosh(ctx, dest, w, 0.07));
    }
    at(Math.min(safeDur - 0.22, safeDur * 0.76), (w) => playSfxDing(ctx, dest, w, 0.15));
  } else if (layout === "sequence_pattern") {
    const termsCount = Math.min(6, Math.max(3, slide?.visualData?.sequencePattern?.terms?.length || 5));
    const span = Math.min(0.42, (safeDur * 0.68) / termsCount);
    for (let i = 1; i < termsCount; i++) {
      const t = 0.24 + i * span;
      if (t < safeDur - 0.3) {
        at(t, (w) => playSfxTick(ctx, dest, w, 0.08));
      }
    }
    at(Math.min(safeDur - 0.22, safeDur * 0.78), (w) => playSfxDing(ctx, dest, w, 0.16));
  } else if (layout === "step_equation") {
    if (safeDur > 0.8) {
      at(0.52, (w) => playSfxTick(ctx, dest, w, 0.08));
    }
    at(Math.min(safeDur - 0.22, 0.95), (w) => playSfxDing(ctx, dest, w, 0.14));
  } else if (layout === "split_compare") {
    if (safeDur > 0.9) {
      at(0.58, (w) => playSfxPop(ctx, dest, w, 0.1));
    }
    at(Math.min(safeDur - 0.22, 1.05), (w) => playSfxDing(ctx, dest, w, 0.15));
  } else if (layout === "term_breakdown") {
    at(0.22, (w) => playSfxTick(ctx, dest, w, 0.08));
    at(0.42, (w) => playSfxPop(ctx, dest, w, 0.095));
    if (safeDur > 1.4) {
      at(0.75, (w) => playSfxWhoosh(ctx, dest, w, 0.065));
    }
    at(Math.min(safeDur - 0.22, safeDur * 0.74), (w) => playSfxDing(ctx, dest, w, 0.16));
  } else if (layout === "quadratic_cross") {
    [0.24, 0.48, 0.72].forEach((offset) => {
      if (offset < safeDur - 0.3) {
        at(offset, (w) => playSfxTick(ctx, dest, w, 0.08));
      }
    });
    at(Math.min(safeDur - 0.22, safeDur * 0.78), (w) => playSfxDing(ctx, dest, w, 0.16));
  } else if (layout === "number_line" || layout === "fraction_circle" || layout === "balance_scale") {
    at(Math.min(safeDur - 0.22, 0.95), (w) => playSfxDing(ctx, dest, w, 0.13));
  }
}

export const MUSIC_PRESET_OPTIONS: { value: MusicPreset; label: string }[] = [
  { value: "lofi", label: "لو-فاي هادئ (Lo-Fi)" },
  { value: "upbeat", label: "حيوي إيقاعي (Upbeat)" },
  { value: "calm", label: "تأملي علمي (Calm)" },
  { value: "tension", label: "حماسي وتشويق (Challenge)" },
];

/**
 * Schedules a warm, unobtrusive procedural synth progression
 * directly on the AudioContext so it works offline & exports cleanly into video.
 */
export function scheduleBackgroundMusic(
  ctx: BaseAudioContext,
  dest: AudioNode,
  startTime: number,
  totalDuration: number,
  volume: number,
  preset: MusicPreset = "lofi"
): () => void {
  if (volume <= 0.001 || totalDuration <= 0) {
    return () => {};
  }

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(volume, startTime);
  masterGain.connect(dest);

  const presetSpecs: Record<
    MusicPreset,
    {
      chords: number[][];
      beatDur: number;
      padWave: OscillatorType;
      bassWave: OscillatorType;
      pulseBeats: number[];
      arpeggio?: boolean;
    }
  > = {
    lofi: {
      chords: [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 329.63],
      ],
      beatDur: 0.55,
      padWave: "sine",
      bassWave: "triangle",
      pulseBeats: [0, 2],
    },
    upbeat: {
      chords: [
        [293.66, 369.99, 440.0, 587.33], // D major
        [220.0, 277.18, 329.63, 440.0], // A major
        [246.94, 293.66, 369.99, 493.88], // Bm7
        [196.0, 246.94, 293.66, 392.0], // G major
      ],
      beatDur: 0.42,
      padWave: "triangle",
      bassWave: "triangle",
      pulseBeats: [0, 1, 2, 3],
      arpeggio: true,
    },
    calm: {
      chords: [
        [261.63, 392.0, 493.88],
        [220.0, 329.63, 440.0],
        [174.61, 261.63, 349.23],
        [196.0, 293.66, 392.0],
      ],
      beatDur: 0.72,
      padWave: "sine",
      bassWave: "sine",
      pulseBeats: [0],
    },
    tension: {
      chords: [
        [220.0, 261.63, 329.63], // Am
        [196.0, 246.94, 293.66], // G
        [174.61, 220.0, 261.63], // F
        [164.81, 207.65, 246.94], // E
      ],
      beatDur: 0.36,
      padWave: "triangle",
      bassWave: "sawtooth",
      pulseBeats: [0, 1, 2, 3],
      arpeggio: true,
    },
  };

  const cfg = presetSpecs[preset] || presetSpecs.lofi;
  const nodes: OscillatorNode[] = [];
  const beatDur = cfg.beatDur;
  const chordDur = beatDur * 4;
  const endTime = startTime + totalDuration;

  let cursor = startTime;
  let barIdx = 0;

  while (cursor < endTime) {
    const chord = cfg.chords[barIdx % cfg.chords.length];
    const dur = Math.min(chordDur, endTime - cursor);

    // Warm chord pad
    chord.forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = cfg.padWave;
      osc.frequency.setValueAtTime(freq, cursor);
      const peak = cfg.padWave === "triangle" ? 0.12 : 0.17;
      g.gain.setValueAtTime(0.0001, cursor);
      g.gain.linearRampToValueAtTime(peak, cursor + 0.08);
      g.gain.setValueAtTime(peak * 0.82, Math.max(cursor + 0.09, cursor + dur - 0.12));
      g.gain.exponentialRampToValueAtTime(0.0001, cursor + dur);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(cursor);
      osc.stop(cursor + dur + 0.02);
      nodes.push(osc);
    });

    // Optional soft arpeggio shimmer for upbeat / tension
    if (cfg.arpeggio) {
      for (let step = 0; step < 4; step++) {
        const t = cursor + step * beatDur;
        if (t >= endTime) break;
        const noteFreq = chord[step % chord.length] * 2;
        const arp = ctx.createOscillator();
        const ag = ctx.createGain();
        arp.type = "sine";
        arp.frequency.setValueAtTime(noteFreq, t);
        ag.gain.setValueAtTime(0.0001, t);
        ag.gain.linearRampToValueAtTime(0.09, t + 0.02);
        ag.gain.exponentialRampToValueAtTime(0.0001, Math.min(endTime, t + beatDur * 0.75));
        arp.connect(ag);
        ag.connect(masterGain);
        arp.start(t);
        arp.stop(Math.min(endTime + 0.02, t + beatDur * 0.8));
        nodes.push(arp);
      }
    }

    // Bass pulse
    cfg.pulseBeats.forEach((beatNum) => {
      const t = cursor + beatDur * beatNum;
      if (t >= endTime) return;
      const bass = ctx.createOscillator();
      const bg = ctx.createGain();
      bass.type = cfg.bassWave;
      bass.frequency.setValueAtTime(chord[0] / 2, t);
      const bassPeak = cfg.bassWave === "sawtooth" ? 0.11 : 0.24;
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(bassPeak, t + 0.025);
      bg.gain.exponentialRampToValueAtTime(0.0001, Math.min(endTime, t + beatDur * 0.95));
      bass.connect(bg);
      bg.connect(masterGain);
      bass.start(t);
      bass.stop(Math.min(endTime + 0.02, t + beatDur * 1.0));
      nodes.push(bass);
    });

    cursor += chordDur;
    barIdx++;
  }

  return () => {
    nodes.forEach((n) => {
      try {
        n.stop();
      } catch {
        // already stopped
      }
    });
    try {
      masterGain.disconnect();
    } catch {
      // ignore
    }
  };
}

export function scheduleCustomMusicBuffer(
  ctx: BaseAudioContext,
  dest: AudioNode,
  buffer: AudioBuffer,
  startTime: number,
  totalDuration: number,
  volume: number
): () => void {
  if (volume <= 0.001 || totalDuration <= 0) {
    return () => {};
  }
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, startTime);
  gain.connect(dest);

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.connect(gain);
  src.start(startTime);
  src.stop(startTime + totalDuration + 0.05);

  return () => {
    try {
      src.stop();
    } catch {
      // ignore
    }
    try {
      gain.disconnect();
    } catch {
      // ignore
    }
  };
}
