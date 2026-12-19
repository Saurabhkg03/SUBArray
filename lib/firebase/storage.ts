import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { getFirebaseStorage } from "./config";

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses large images slightly via canvas before storing offline or uploading.
 */
async function resizeImageIfNeeded(file: File, maxSize = 256): Promise<{ blob: Blob; dataUrl: string }> {
  const dataUrl = await fileToDataUrl(file);
  if (typeof window === "undefined") return { blob: file, dataUrl };

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({ blob: file, dataUrl });
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const outUrl = canvas.toDataURL("image/png", 0.9);
      canvas.toBlob(
        (blob) => resolve({ blob: blob || file, dataUrl: outUrl }),
        "image/png",
        0.9
      );
    };
    img.onerror = () => resolve({ blob: file, dataUrl });
    img.src = dataUrl;
  });
}

export async function uploadSubscriptionLogo(
  uid: string,
  subscriptionId: string,
  file: File
): Promise<{ url: string; pendingUpload: boolean }> {
  const { blob, dataUrl } = await resizeImageIfNeeded(file);

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { url: dataUrl, pendingUpload: true };
  }

  const storage = getFirebaseStorage();
  if (!storage) {
    return { url: dataUrl, pendingUpload: true };
  }

  try {
    const storageRef = ref(storage, `users/${uid}/logos/${subscriptionId}.png`);
    await uploadBytes(storageRef, blob, { contentType: "image/png" });
    const url = await getDownloadURL(storageRef);
    return { url, pendingUpload: false };
  } catch {
    // Offline or storage rules not yet deployed — keep local image preview seamlessly.
    return { url: dataUrl, pendingUpload: true };
  }
}
