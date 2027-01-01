import { supabase } from "@/integrations/supabase/client";
import { fileUrl } from "@/lib/files";
export type ChatAttachment = { kind: "image" | "file" | "text"; name: string; path: string; type: string; size: number; text?: string };
export const MAX_ASSET_BYTES = 20 * 1024 * 1024;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|html?|css|js|ts|tsx|jsx|xml|yaml|yml|sql)$/i;
export function classifyFile(file: File): ChatAttachment["kind"] { if (/^image\/(png|jpe?g|gif|webp|avif)$/i.test(file.type)) return "image"; if (file.type.startsWith("text/") || file.type === "application/json" || TEXT_EXT.test(file.name)) return "text"; return "file"; }
export async function shrinkImage(file: File, max = 1600): Promise<File> {
  if (!/^image\/(png|jpe?g|webp)$/i.test(file.type) || file.size < 400 * 1024) return file;
  try { const img = await createImageBitmap(file); const scale = Math.min(1, max / Math.max(img.width, img.height)); if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file; const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale); c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.85)); if (!blob || blob.size >= file.size) return file; return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, "") + ".webp", { type: "image/webp" }); } catch { return file; }
}
export async function uploadAsset(projectId: string, input: File): Promise<ChatAttachment> {
  if (input.size > MAX_ASSET_BYTES) throw new Error(`${input.name} is larger than 20 MB.`);
  const kind = classifyFile(input); const file = kind === "image" ? await shrinkImage(input) : input;
  const { data: session } = await supabase.auth.getSession(); if (!session.session) throw new Error("Sign in before uploading.");
  const form = new FormData(); form.set("projectId", projectId); form.set("folder", "assets"); form.set("file", file);
  const response = await fetch("/api/files", { method: "POST", headers: { authorization: `Bearer ${session.session.access_token}` }, body: form });
  const result = await response.json(); if (!response.ok) throw new Error(`Couldn't upload ${input.name}: ${result.error ?? "Please try again."}`);
  const att: ChatAttachment = { kind, name: input.name.slice(0, 120), path: result.path, type: file.type, size: file.size };
  if (kind === "text") att.text = (await input.text()).slice(0, 30_000); return att;
}
const stashKey = (projectId: string) => `b88_start_files_${projectId}`;
export function stashStartAttachments(projectId: string, attachments: ChatAttachment[]) { if (attachments.length) sessionStorage.setItem(stashKey(projectId), JSON.stringify(attachments)); }
export function takeStartAttachments(projectId: string): ChatAttachment[] { try { const raw = sessionStorage.getItem(stashKey(projectId)); sessionStorage.removeItem(stashKey(projectId)); return raw ? JSON.parse(raw) as ChatAttachment[] : []; } catch { return []; } }
export { fileUrl };
