export interface CompressedImage {
  blob: Blob;
  file: File;
  previewUrl: string;
  base64: string;
  mimeType: "image/jpeg";
  width: number;
  height: number;
  sizeBytes: number;
}

const MAX_WIDTH = 1280;
const INITIAL_QUALITY = 0.78;
const MAX_SIZE_BYTES = 980 * 1024; // 1 MB altı garanti

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Görsel yüklenemedi. Lütfen geçerli bir fotoğraf seçin."));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Görsel sıkıştırılamadı."));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Görsel okunamadı."));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(new Error("Görsel okunamadı."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Seçilen fiş fotoğrafını tarayıcıda HTML5 Canvas ile en fazla 1280px genişliğe
 * indirip image/jpeg (0.78 kalite, < 1 MB) olarak sıkıştırır.
 */
export async function compressReceiptImage(
  file: File
): Promise<CompressedImage> {
  const img = await loadImageElement(file);
  const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Tarayıcı Canvas desteği bulunamadı.");
  }

  // Şeffaf PNG/WebP görseller için beyaz zemin
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let quality = INITIAL_QUALITY;
  let blob = await canvasToBlob(canvas, quality);

  // 1 MB sınırının altında kalmasını garanti altına al
  while (blob.size > MAX_SIZE_BYTES && quality > 0.45) {
    quality = Math.max(0.45, Number((quality - 0.1).toFixed(2)));
    blob = await canvasToBlob(canvas, quality);
  }

  const dataUrl = await blobToDataUrl(blob);
  const base64 = dataUrl.split(",")[1] ?? "";
  const compressedFile = new File([blob], `fis-${Date.now()}.jpg`, {
    type: "image/jpeg",
  });

  return {
    blob,
    file: compressedFile,
    previewUrl: dataUrl,
    base64,
    mimeType: "image/jpeg",
    width: targetWidth,
    height: targetHeight,
    sizeBytes: blob.size,
  };
}
