import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      if (comma < 0) {
        reject(new Error("تعذّر تجهيز الملف للحفظ على الجهاز."));
        return;
      }
      resolve(result.slice(comma + 1));
    };
    reader.onerror = () => reject(reader.error || new Error("فشل قراءة الملف."));
    reader.readAsDataURL(blob);
  });
}

export async function saveOrDownloadBlob(
  blob: Blob,
  filename: string,
  shareTitle?: string
): Promise<"native" | "browser"> {
  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToBase64(blob);
    const safeFile = filename.replace(/[^\w.\u0600-\u06FF-]+/g, "_");
    const saved = await Filesystem.writeFile({
      path: safeFile,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({
      title: shareTitle || safeFile,
      url: saved.uri,
      dialogTitle: "حفظ أو مشاركة الملف",
    });
    return "native";
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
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
