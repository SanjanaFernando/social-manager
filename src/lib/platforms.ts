// Shared (client + server) platform metadata.

export type MediaKind = "text" | "photo" | "video";

export const PLATFORMS = [
  { id: "linkedin", label: "LinkedIn", color: "#0A66C2", captionLimit: 3000, supports: { text: true, photo: true, video: true } },
  { id: "facebook", label: "Facebook", color: "#1877F2", captionLimit: 63206, supports: { text: true, photo: true, video: true } },
  { id: "instagram", label: "Instagram", color: "#E1306C", captionLimit: 2200, supports: { text: false, photo: true, video: true } },
  { id: "tiktok", label: "TikTok", color: "#111111", captionLimit: 2200, supports: { text: false, photo: true, video: true } },
  { id: "pinterest", label: "Pinterest", color: "#E60023", captionLimit: 500, supports: { text: false, photo: true, video: true } },
  { id: "youtube", label: "YouTube", color: "#FF0000", captionLimit: 5000, supports: { text: false, photo: false, video: true } },
] as const;

export type PlatformId = (typeof PLATFORMS)[number]["id"];
export const PLATFORM_IDS = PLATFORMS.map((p) => p.id) as PlatformId[];

export function isPlatformId(v: string): v is PlatformId {
  return (PLATFORM_IDS as string[]).includes(v);
}

export function platformInfo(id: PlatformId) {
  return PLATFORMS.find((p) => p.id === id)!;
}

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|avi|mkv)(\?|#|$)/i;

export function isVideo(item: { type?: string; url?: string }) {
  if (item.type) return item.type.startsWith("video/");
  return !!item.url && VIDEO_EXT.test(item.url);
}

export function detectMediaKind(files: { type: string }[], urls: string[]): MediaKind {
  const items = [...files.map((f) => ({ type: f.type })), ...urls.map((url) => ({ url }))];
  if (items.length === 0) return "text";
  return items.some(isVideo) ? "video" : "photo";
}

export function unsupportedReason(id: PlatformId, kind: MediaKind): string | null {
  if (platformInfo(id).supports[kind]) return null;
  if (kind === "text") return "needs an image or video";
  if (kind === "photo") return "needs a video";
  return "not supported";
}
