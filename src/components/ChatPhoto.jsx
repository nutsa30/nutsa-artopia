import { useEffect, useState } from "react";

// Only one small file is sent, never a remote URL or the original filename.
export async function preparePhoto(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      !file.size || file.size > 12 * 1024 * 1024) throw Error("image");
  if (typeof createImageBitmap !== "function") {
    if (file.size > 5 * 1024 * 1024) throw Error("image");
    return file;
  }
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const photo = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", .9));
    if (!photo || photo.size > 5 * 1024 * 1024) throw Error("image");
    return photo;
  } finally { bitmap.close(); }
}

export function ChatPhoto({ file, alt }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // Reserve the photo's space before the chat scrolls to the last action.
  return <img src={src || undefined} alt={alt} style={{ visibility: src ? "visible" : "hidden" }} />;
}
