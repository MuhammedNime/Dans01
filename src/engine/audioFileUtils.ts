export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function blobToAudioPayload(
  blob: Blob
): Promise<{ base64: string; mimeType: string; durationSec: number }> {
  const buf = await blob.arrayBuffer();
  const base64 = arrayBufferToBase64(buf);
  const mimeType = blob.type || "audio/webm";
  const durationSec = await decodeAudioBufferDuration(buf);
  return { base64, mimeType, durationSec };
}

export async function decodeAudioBufferDuration(arrayBuffer: ArrayBuffer): Promise<number> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    // Pass a copy because decodeAudioData detaches the ArrayBuffer
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    return decoded.duration;
  } finally {
    await ctx.close();
  }
}

export function pickSupportedAudioRecorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const m of candidates) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}
