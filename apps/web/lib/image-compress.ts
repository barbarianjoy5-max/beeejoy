"use client";

// ==============================================================================
// Client-side image compression for seller uploads.
// Downscales to WebP before upload to cut InsForge egress dramatically.
// Falls back to the original file whenever compression is unavailable or fails,
// so uploads never break on unsupported browsers or undecodable images.
// ==============================================================================

export interface CompressImageOptions {
  /** Maximum width in pixels. Height scales proportionally. */
  maxWidth: number;
  /** WebP quality 0-1. */
  quality?: number;
}

/**
 * Returns a compressed WebP File, or the original file on any failure.
 * Never throws — upload flows must not depend on canvas support.
 */
export async function compressImageToWebP(
  file: File,
  { maxWidth, quality = 0.82 }: CompressImageOptions
): Promise<File> {
  // Only raster images can go through canvas; skip SVG/GIF/unknown types.
  if (!file.type || !file.type.startsWith("image/")) return file;
  if (file.type === "image/svg+xml" || file.type === "image/gif") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;

    // Already small enough and reasonably sized — still re-encode to WebP
    // only when it actually saves bytes; otherwise keep the original.
    const scale = width > maxWidth ? maxWidth / width : 1;
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }

    // White matte avoids transparent->black surprises on formats without alpha.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality)
    );
    if (!blob || blob.size === 0) return file;

    // Keep the original when compression would not save meaningful bytes
    // (e.g. an already-tiny optimized image).
    if (blob.size >= file.size * 0.95) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
