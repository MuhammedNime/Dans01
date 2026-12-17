import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

// Multiple of 3 bytes (384 KB) so every base64 chunk concatenates cleanly with zero '=' padding in the middle.
const NATIVE_WRITE_CHUNK_BYTES = 384 * 1024;

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const sliceSize = 8192;
  let binary = "";
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const sub = bytes.subarray(i, Math.min(i + sliceSize, bytes.length));
    binary += String.fromCharCode.apply(null, Array.from(sub));
  }
  return btoa(binary);
}

function isShareCanceledError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return /cancel|abort|dismiss/i.test(msg);
}

export async function saveOrDownloadBlob(
  blob: Blob,
  filename: string,
  shareTitle?: string,
  onSaveProgress?: (fraction: number) => void
): Promise<"native" | "browser"> {
  if (Capacitor.isNativePlatform()) {
    const safeFile = filename.replace(/[^\w.\u0600-\u06FF-]+/g, "_") || "math_video.mp4";
    const totalBytes = blob.size;

    try {
      await Filesystem.deleteFile({ path: safeFile, directory: Directory.Cache });
    } catch {
      // File may not exist yet
    }

    if (totalBytes === 0) {
      throw new Error("ملف الفيديو الناتج فارغ ولا يمكن حفظه.");
    }

    let offset = 0;
    let isFirstChunk = true;
    while (offset < totalBytes) {
      const end = Math.min(totalBytes, offset + NATIVE_WRITE_CHUNK_BYTES);
      const buffer = await blob.slice(offset, end).arrayBuffer();
      const chunkBase64 = uint8ArrayToBase64(new Uint8Array(buffer));

      if (isFirstChunk) {
        await Filesystem.writeFile({
          path: safeFile,
          data: chunkBase64,
          directory: Directory.Cache,
          recursive: true,
        });
        isFirstChunk = false;
      } else {
        await Filesystem.appendFile({
          path: safeFile,
          data: chunkBase64,
          directory: Directory.Cache,
        });
      }

      offset = end;
      onSaveProgress?.(Math.min(1, offset / totalBytes));
      // Yield to UI thread so Android WebView stays responsive and never triggers ANR
      await new Promise((r) => setTimeout(r, 0));
    }

    const { uri } = await Filesystem.getUri({
      path: safeFile,
      directory: Directory.Cache,
    });

    try {
      await Share.share({
        title: shareTitle || safeFile,
        url: uri,
        dialogTitle: "حفظ أو مشاركة الملف",
      });
    } catch (shareErr) {
      if (!isShareCanceledError(shareErr)) {
        throw shareErr;
      }
    }
    return "native";
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "browser";
}

export async function saveOrDownloadDataUrl(
  dataUrl: string,
  filename: string,
  shareTitle?: string
): Promise<"native" | "browser"> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return saveOrDownloadBlob(blob, filename, shareTitle);
}
