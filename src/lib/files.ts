/** Shared helpers for stored files (paths, safe types, public URLs). */
const PATH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(assets|uploads)\/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,120}$/;

const INLINE = new Set([
  "image/png", "image/jpeg", "image/gif", "image/webp", "image/avif",
  "application/pdf", "video/mp4", "video/webm", "audio/mpeg", "audio/wav", "audio/ogg", "audio/webm", "text/plain",
]);

export function safeFileName(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/-\./g, ".")
    .replace(/^[-.]+/, "")
    .slice(-120);
  return base || "file";
}

export function storagePath(projectId: string, folder: "assets" | "uploads", name: string): string {
  return `${projectId}/${folder}/${crypto.randomUUID()}-${safeFileName(name)}`;
}

export function isValidStoragePath(path: string): boolean {
  return PATH.test(path);
}

export function inlineSafe(type: string): boolean {
  return INLINE.has(type.split(";")[0]!.trim().toLowerCase());
}

/** SVG/HTML and unknown types are stored as plain bytes so they can never run as a page. */
export function storedContentType(type: string): string {
  const t = type.split(";")[0]!.trim().toLowerCase();
  return INLINE.has(t) || /^[a-z]+\/[a-z0-9.+-]+$/.test(t) ? t || "application/octet-stream" : "application/octet-stream";
}

export function fileUrl(path: string): string {
  return `/api/public/files/${path}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
