export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);

export const ALLOWED_CHAT_FILE_TYPES = new Set([
  ...ALLOWED_IMAGE_TYPES,
  ...ALLOWED_VIDEO_TYPES,
  "application/pdf",
  "text/plain",
  "application/zip",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export const ALLOWED_IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";
export const ALLOWED_VIDEO_ACCEPT = ".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm";
export const ALLOWED_MEDIA_ACCEPT = `${ALLOWED_IMAGE_ACCEPT},${ALLOWED_VIDEO_ACCEPT}`;
export const ALLOWED_CHAT_ACCEPT = `${ALLOWED_MEDIA_ACCEPT},.pdf,.txt,.doc,.docx,.zip`;

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_VIDEO_BYTES = 150 * 1024 * 1024; // 150 MB
export const MAX_CHAT_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

export function isAllowedImageFile(file) {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (ALLOWED_IMAGE_TYPES.has(type)) return true;
  const ext = file.name?.split(".").pop()?.toLowerCase();
  return ext === "jpg" || ext === "jpeg" || ext === "png" || ext === "webp";
}

export function isAllowedVideoFile(file) {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (ALLOWED_VIDEO_TYPES.has(type)) return true;
  const ext = file.name?.split(".").pop()?.toLowerCase();
  return ext === "mp4" || ext === "mov" || ext === "webm";
}

export function isAllowedMediaFile(file) {
  return isAllowedImageFile(file) || isAllowedVideoFile(file);
}

export function validateImageFile(file) {
  if (!file) {
    throw new Error("Please select an image.");
  }
  if (!isAllowedImageFile(file)) {
    throw new Error("Only JPG, PNG, and WebP images are supported.");
  }
  if (file.size && file.size > MAX_IMAGE_BYTES) {
    throw new Error("Image must be under 15 MB.");
  }
}

export function validateMediaFile(file) {
  if (!file) {
    throw new Error("Please select a photo or video.");
  }
  if (isAllowedVideoFile(file)) {
    if (file.size && file.size > MAX_VIDEO_BYTES) {
      throw new Error("Video must be under 150 MB.");
    }
    return "video";
  }
  if (isAllowedImageFile(file)) {
    if (file.size && file.size > MAX_IMAGE_BYTES) {
      throw new Error("Image must be under 15 MB.");
    }
    return "image";
  }
  throw new Error("Supported formats: JPG, PNG, WebP images or MP4, MOV, WebM videos.");
}

export function validateChatAttachment(file) {
  if (!file) throw new Error("Please choose a file.");
  if (file.size && file.size > MAX_CHAT_FILE_BYTES) {
    throw new Error("Attachment must be under 25 MB.");
  }
  if (isAllowedImageFile(file)) return "image";
  if (isAllowedVideoFile(file)) return "video";
  const type = (file.type || "").toLowerCase();
  const ext = file.name?.split(".").pop()?.toLowerCase();
  if (
    ALLOWED_CHAT_FILE_TYPES.has(type) ||
    ["pdf", "txt", "doc", "docx", "zip"].includes(ext)
  ) {
    return "file";
  }
  throw new Error("Unsupported attachment format. Use images, videos, PDF, TXT, DOC, or ZIP.");
}
