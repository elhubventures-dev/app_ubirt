import { uploadMediaFile } from "@/api/storage";
import { validateMediaFile } from "@/lib/uploadPolicy";
import { getApiUrl } from "@/lib/apiBase";

/**
 * Upload an image or video to Storage and, for videos, optionally ingest into Mux
 * via /api/video/ingest for adaptive HLS playback (falling back cleanly to the direct URL).
 */
export async function processMediaUpload(file, userId) {
  const mediaType = validateMediaFile(file);
  const { path, publicUrl } = await uploadMediaFile(file, userId);

  let muxAssetId = null;
  let muxPlaybackId = null;

  if (mediaType === "video" && publicUrl?.startsWith("http")) {
    try {
      const res = await fetch(getApiUrl("/api/video/ingest"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: publicUrl }),
      });
      if (res.ok) {
        const json = await res.json();
        muxAssetId = json.muxAssetId ?? null;
        muxPlaybackId = json.muxPlaybackId ?? null;
      }
    } catch {
      // Mux not configured or unreachable — keep direct publicUrl
    }
  }

  return {
    storagePath: path,
    mediaUrl: publicUrl,
    mediaType,
    muxAssetId,
    muxPlaybackId,
  };
}

export const processImageUpload = processMediaUpload;
export const processVideoUpload = processMediaUpload;

export function isMuxConfigured() {
  return Boolean(import.meta.env.VITE_MUX_ENABLED === "true");
}
