// Stores uploaded media on disk so direct publishers (and scheduled posts) can use it later.
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DATA_DIR, type StoredMedia } from "./store";
import { publicBaseUrl } from "./config";

export const MEDIA_DIR = path.join(DATA_DIR, "media");
const SAFE_NAME = /^[a-f0-9-]{36}\.[a-z0-9]{1,5}$/;

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v",
  ".webm": "video/webm",
};

export async function saveUpload(file: File): Promise<StoredMedia> {
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  let ext = path.extname(file.name).toLowerCase();
  if (!/^\.[a-z0-9]{1,5}$/.test(ext)) ext = file.type.startsWith("video/") ? ".mp4" : ".jpg";
  const name = `${randomUUID()}${ext}`;
  await fs.writeFile(path.join(MEDIA_DIR, name), Buffer.from(await file.arrayBuffer()));
  return { name: file.name, type: file.type || MIME[ext] || "application/octet-stream", size: file.size, file: name };
}

export function mediaFilePath(name: string) {
  if (!SAFE_NAME.test(name)) return null;
  return path.join(MEDIA_DIR, name);
}

export function mimeFor(name: string) {
  return MIME[path.extname(name).toLowerCase()] ?? "application/octet-stream";
}

/** Bytes of a stored file or a remote URL. */
export async function readMedia(m: StoredMedia): Promise<{ buf: Buffer; type: string }> {
  if (m.file) {
    const p = mediaFilePath(m.file);
    if (!p) throw new Error("Invalid media reference");
    return { buf: await fs.readFile(p), type: m.type };
  }
  if (!m.url) throw new Error("Media has neither file nor url");
  const res = await fetch(m.url);
  if (!res.ok) throw new Error(`Could not download media ${m.url} (${res.status})`);
  return { buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") || m.type };
}

export async function mediaBlob(m: StoredMedia) {
  const { buf, type } = await readMedia(m);
  return new Blob([new Uint8Array(buf)], { type });
}

/** A URL that Meta's servers can download (Instagram requires this). */
export function publicMediaUrl(m: StoredMedia) {
  if (m.url) return m.url;
  const base = publicBaseUrl();
  if (!base) {
    throw new Error(
      "Instagram needs media at a public URL. Set PUBLIC_BASE_URL (e.g. your deployed domain or an ngrok https URL) or paste public media URLs instead of uploading files.",
    );
  }
  return `${base}/api/media/${m.file}`;
}
