export interface AudioEnergyAnalysis {
  energyProfile: number[]; // 32 normalized RMS bins [0..1]
  speechRange: { startFrac: number; endFrac: number };
  durationSec: number;
}

export interface ProcessedSlideAudio {
  base64: string;
  mimeType: string;
  durationSec: number;
  energyProfile: number[];
  speechRange: { startFrac: number; endFrac: number };
  trimmedLeadingSec: number;
  trimmedTrailingSec: number;
}

const PROFILE_BINS = 32;

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(""));
}

interface ParsedPcmWav {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  samples: Float32Array; // mono downmixed [-1..1]
  rawPcmChunk: Uint8Array;
  byteRatePerFrame: number;
}

function parsePcmWav(bytes: Uint8Array): ParsedPcmWav | null {
  if (bytes.length < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riff =
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const wave =
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff !== "RIFF" || wave !== "WAVE") return null;

  let offset = 12;
  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const size = view.getUint32(offset + 4, true);
    const chunkBody = offset + 8;

    if (id === "fmt " && chunkBody + 16 <= bytes.length) {
      audioFormat = view.getUint16(chunkBody, true);
      numChannels = Math.max(1, view.getUint16(chunkBody + 2, true));
      sampleRate = Math.max(8000, view.getUint32(chunkBody + 4, true));
      bitsPerSample = view.getUint16(chunkBody + 14, true);
    } else if (id === "data") {
      dataStart = chunkBody;
      dataSize = Math.min(size, bytes.length - chunkBody);
      break;
    }

    offset = chunkBody + size + (size % 2);
  }

  if (dataStart < 0 || dataSize <= 0 || audioFormat !== 1 || bitsPerSample !== 16) {
    return null;
  }

  const byteRatePerFrame = numChannels * 2;
  const totalFrames = Math.floor(dataSize / byteRatePerFrame);
  if (totalFrames <= 0) return null;

  const samples = new Float32Array(totalFrames);
  for (let i = 0; i < totalFrames; i++) {
    let sum = 0;
    for (let ch = 0; ch < numChannels; ch++) {
      const sampleOffset = dataStart + i * byteRatePerFrame + ch * 2;
      sum += view.getInt16(sampleOffset, true) / 32768;
    }
    samples[i] = sum / numChannels;
  }

  return {
    sampleRate,
    numChannels,
    bitsPerSample,
    samples,
    rawPcmChunk: bytes.subarray(dataStart, dataStart + totalFrames * byteRatePerFrame),
    byteRatePerFrame,
  };
}

function encodePcm16Wav(
  pcmData: Uint8Array,
  sampleRate: number,
  numChannels: number
): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(off + i, str.charCodeAt(i));
    }
  };
  const byteRate = sampleRate * numChannels * 2;
  const blockAlign = numChannels * 2;

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmData.byteLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcmData.byteLength, true);

  const out = new Uint8Array(44 + pcmData.byteLength);
  out.set(new Uint8Array(header), 0);
  out.set(pcmData, 44);
  return out;
}

export function computeEnergyProfileFromSamples(
  samples: Float32Array,
  sampleRate: number
): AudioEnergyAnalysis {
  const total = samples.length;
  const durationSec = total / Math.max(1, sampleRate);
  if (total === 0) {
    return {
      energyProfile: new Array(PROFILE_BINS).fill(0.45),
      speechRange: { startFrac: 0.03, endFrac: 0.96 },
      durationSec: 0,
    };
  }

  const binSize = Math.max(1, Math.floor(total / PROFILE_BINS));
  const rawBins: number[] = [];
  let maxRms = 0.0001;

  for (let b = 0; b < PROFILE_BINS; b++) {
    const start = Math.floor((b * total) / PROFILE_BINS);
    const end = Math.min(total, Math.max(start + 1, Math.floor(((b + 1) * total) / PROFILE_BINS)));
    let sq = 0;
    for (let i = start; i < end; i++) {
      const s = samples[i];
      sq += s * s;
    }
    const rms = Math.sqrt(sq / Math.max(1, end - start));
    rawBins.push(rms);
    if (rms > maxRms) maxRms = rms;
  }

  // Smooth & normalize with soft floor compression so quiet consonants stay visible
  const energyProfile = rawBins.map((v, idx) => {
    const prev = rawBins[Math.max(0, idx - 1)];
    const next = rawBins[Math.min(rawBins.length - 1, idx + 1)];
    const smoothed = 0.2 * prev + 0.6 * v + 0.2 * next;
    const norm = Math.pow(Math.min(1, smoothed / maxRms), 0.72);
    return Math.round(norm * 1000) / 1000;
  });

  // Detect active speech start/end via 10ms RMS windows
  const winFrames = Math.max(1, Math.floor(sampleRate * 0.01));
  const numWins = Math.max(1, Math.floor(total / winFrames));
  const winRms = new Float32Array(numWins);
  let peakWin = 0.0001;
  for (let w = 0; w < numWins; w++) {
    const s0 = w * winFrames;
    const s1 = Math.min(total, s0 + winFrames);
    let sq = 0;
    for (let i = s0; i < s1; i++) {
      sq += samples[i] * samples[i];
    }
    const r = Math.sqrt(sq / Math.max(1, s1 - s0));
    winRms[w] = r;
    if (r > peakWin) peakWin = r;
  }

  const threshold = Math.max(0.008, peakWin * 0.085);
  let firstActive = 0;
  while (firstActive < numWins - 1 && winRms[firstActive] < threshold) {
    firstActive++;
  }
  let lastActive = numWins - 1;
  while (lastActive > firstActive && winRms[lastActive] < threshold) {
    lastActive--;
  }

  const startFrac = Math.max(0, Math.min(0.45, firstActive / numWins));
  const endFrac = Math.max(startFrac + 0.2, Math.min(1, (lastActive + 1) / numWins));

  return {
    energyProfile,
    speechRange: {
      startFrac: Math.round(startFrac * 1000) / 1000,
      endFrac: Math.round(endFrac * 1000) / 1000,
    },
    durationSec: Number(durationSec.toFixed(2)),
  };
}

export async function analyzeAndPolishSlideAudio(
  base64: string,
  mimeType: string,
  options?: { trimSilence?: boolean }
): Promise<ProcessedSlideAudio> {
  const bytes = base64ToUint8Array(base64);
  const parsed = mimeType.includes("wav") ? parsePcmWav(bytes) : null;

  if (parsed) {
    const { sampleRate, samples, numChannels, rawPcmChunk, byteRatePerFrame } = parsed;
    const totalFrames = samples.length;

    if (options?.trimSilence && totalFrames > sampleRate * 0.45) {
      const winFrames = Math.max(1, Math.floor(sampleRate * 0.01));
      const numWins = Math.floor(totalFrames / winFrames);
      const winRms = new Float32Array(numWins);
      let peak = 0.0001;
      for (let w = 0; w < numWins; w++) {
        let sq = 0;
        const s0 = w * winFrames;
        for (let i = s0; i < s0 + winFrames; i++) {
          sq += samples[i] * samples[i];
        }
        const r = Math.sqrt(sq / winFrames);
        winRms[w] = r;
        if (r > peak) peak = r;
      }

      const gate = Math.max(0.009, peak * 0.075);
      let firstWin = 0;
      while (firstWin < numWins - 1 && winRms[firstWin] < gate) firstWin++;
      let lastWin = numWins - 1;
      while (lastWin > firstWin && winRms[lastWin] < gate) lastWin--;

      // Keep 45ms lead-in and 95ms natural tail so syllables are never cut
      const leadPadFrames = Math.floor(sampleRate * 0.045);
      const tailPadFrames = Math.floor(sampleRate * 0.095);
      const startFrame = Math.max(0, firstWin * winFrames - leadPadFrames);
      const endFrame = Math.min(totalFrames, (lastWin + 1) * winFrames + tailPadFrames);

      const trimmedLeadingSec = startFrame / sampleRate;
      const trimmedTrailingSec = (totalFrames - endFrame) / sampleRate;

      // Only rewrite WAV if we actually save noticeable dead air (>= 110ms)
      if (
        endFrame - startFrame > sampleRate * 0.35 &&
        trimmedLeadingSec + trimmedTrailingSec >= 0.11
      ) {
        const slicedPcm = rawPcmChunk.subarray(
          startFrame * byteRatePerFrame,
          endFrame * byteRatePerFrame
        );
        // Apply crisp 6ms fade-in/out to prevent clicks
        const copy = new Uint8Array(slicedPcm.length);
        copy.set(slicedPcm);
        const view = new DataView(copy.buffer);
        const fadeFrames = Math.min(Math.floor(sampleRate * 0.006), Math.floor((endFrame - startFrame) / 4));
        const slicedFrames = endFrame - startFrame;
        for (let f = 0; f < fadeFrames; f++) {
          const gIn = f / fadeFrames;
          const gOut = f / fadeFrames;
          for (let ch = 0; ch < numChannels; ch++) {
            const offIn = f * byteRatePerFrame + ch * 2;
            view.setInt16(offIn, Math.round(view.getInt16(offIn, true) * gIn), true);
            const offOut = (slicedFrames - 1 - f) * byteRatePerFrame + ch * 2;
            view.setInt16(offOut, Math.round(view.getInt16(offOut, true) * gOut), true);
          }
        }

        const newWav = encodePcm16Wav(copy, sampleRate, numChannels);
        const slicedSamples = samples.subarray(startFrame, endFrame);
        const analysis = computeEnergyProfileFromSamples(slicedSamples, sampleRate);
        return {
          base64: uint8ArrayToBase64(newWav),
          mimeType: "audio/wav",
          durationSec: analysis.durationSec,
          energyProfile: analysis.energyProfile,
          speechRange: analysis.speechRange,
          trimmedLeadingSec: Number(trimmedLeadingSec.toFixed(2)),
          trimmedTrailingSec: Number(trimmedTrailingSec.toFixed(2)),
        };
      }
    }

    const analysis = computeEnergyProfileFromSamples(samples, sampleRate);
    return {
      base64: base64.replace(/^data:[^;]+;base64,/, ""),
      mimeType,
      durationSec: analysis.durationSec,
      energyProfile: analysis.energyProfile,
      speechRange: analysis.speechRange,
      trimmedLeadingSec: 0,
      trimmedTrailingSec: 0,
    };
  }

  // Fallback for MP3/OGG/WebM custom uploads: decode via WebAudio AudioContext
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const arrayCopy = bytes.slice().buffer;
      const decoded = await ctx.decodeAudioData(arrayCopy);
      const mono = new Float32Array(decoded.length);
      for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
        const chData = decoded.getChannelData(ch);
        for (let i = 0; i < decoded.length; i++) {
          mono[i] += chData[i] / decoded.numberOfChannels;
        }
      }
      const analysis = computeEnergyProfileFromSamples(mono, decoded.sampleRate);
      return {
        base64: base64.replace(/^data:[^;]+;base64,/, ""),
        mimeType,
        durationSec: analysis.durationSec || decoded.duration,
        energyProfile: analysis.energyProfile,
        speechRange: analysis.speechRange,
        trimmedLeadingSec: 0,
        trimmedTrailingSec: 0,
      };
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return {
      base64: base64.replace(/^data:[^;]+;base64,/, ""),
      mimeType,
      durationSec: 3.5,
      energyProfile: new Array(PROFILE_BINS).fill(0.55),
      speechRange: { startFrac: 0.03, endFrac: 0.96 },
      trimmedLeadingSec: 0,
      trimmedTrailingSec: 0,
    };
  }
}

/**
 * Broadcast Voice Polish EQ Chain:
 * 1) 85Hz high-pass (cuts room rumble / mic pops)
 * 2) 190Hz subtle low-shelf warmth (+1.6dB)
 * 3) 3.1kHz vocal clarity/presence peaking boost (+3.2dB, Q=1.1)
 * 4) 6.8kHz gentle de-esser (-2.0dB, Q=2.0)
 * Works on both live AudioContext and offline OfflineAudioContext during MP4 export.
 */
export function connectVoicePolishChain(
  ctx: BaseAudioContext,
  input: AudioNode,
  output: AudioNode,
  enabled = true
): void {
  if (!enabled) {
    input.connect(output);
    return;
  }

  try {
    const highPass = ctx.createBiquadFilter();
    highPass.type = "highpass";
    highPass.frequency.value = 85;
    highPass.Q.value = 0.7;

    const warmth = ctx.createBiquadFilter();
    warmth.type = "peaking";
    warmth.frequency.value = 190;
    warmth.Q.value = 0.9;
    warmth.gain.value = 1.6;

    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 3150;
    presence.Q.value = 1.1;
    presence.gain.value = 3.2;

    const deEss = ctx.createBiquadFilter();
    deEss.type = "peaking";
    deEss.frequency.value = 6800;
    deEss.Q.value = 2.0;
    deEss.gain.value = -2.0;

    input.connect(highPass);
    highPass.connect(warmth);
    warmth.connect(presence);
    presence.connect(deEss);
    deEss.connect(output);
  } catch {
    input.connect(output);
  }
}
