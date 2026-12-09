import type { MusicPreset, SlideLayout } from "../types";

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
  layout: SlideLayout,
  slideStartTime: number,
  slideDuration: number,
  isFirstSlide: boolean
) {
  if (!isFirstSlide) {
    playSfxWhoosh(ctx, dest, slideStartTime, 0.13);
  }
  playSfxPop(ctx, dest, slideStartTime + 0.08, 0.18);

  if (layout === "radial_answer") {
    playSfxDing(ctx, dest, slideStartTime + 0.22, 0.2);
  } else if (layout === "steps_list") {
    playSfxPop(ctx, dest, slideStartTime + 0.55, 0.14);
    if (slideDuration > 2.4) {
      playSfxPop(ctx, dest, slideStartTime + 1.0, 0.14);
    }
  } else if (layout === "find_mistake") {
    const revealOffset = Math.min(slideDuration * 0.55, 1.8);
    playSfxTick(ctx, dest, slideStartTime + 0.4, 0.11);
    playSfxTick(ctx, dest, slideStartTime + 0.95, 0.11);
    playSfxDing(ctx, dest, slideStartTime + revealOffset, 0.18);
  } else if (layout === "challenge_outro") {
    playSfxTick(ctx, dest, slideStartTime + 0.6, 0.12);
    if (slideDuration > 2.2) {
      playSfxTick(ctx, dest, slideStartTime + 1.4, 0.12);
    }
    if (slideDuration > 3.0) {
      playSfxTick(ctx, dest, slideStartTime + 2.2, 0.12);
    }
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
