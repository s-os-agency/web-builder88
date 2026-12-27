import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { storagePath } from "@/lib/files";
import { neonSql } from "@/lib/neon-db.server";

const bucket = "build88-files";
const endpoint = process.env["AWS_ENDPOINT_URL_S3"]?.trim();
const region = process.env["AWS_REGION"] || "us-east-2";
let client: S3Client | undefined;
function s3() {
  const accessKeyId = process.env["AWS_ACCESS_KEY_ID"];
  const secretAccessKey = process.env["AWS_SECRET_ACCESS_KEY"];
  if (!accessKeyId || !secretAccessKey) throw new Error("Neon Object Storage credentials are not configured.");
  if (!endpoint) throw new Error("Neon Object Storage endpoint is not configured.");
  return client ??= new S3Client({ region, endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } });
}

export type StoredObject = { project_id: string; path: string; folder: "assets" | "uploads"; name: string; content_type: string; size: number; created_at: string };
type PublicPermission = { allowed: boolean };

export async function putFile(projectId: string, folder: "assets" | "uploads", name: string, type: string, bytes: Uint8Array) {
  const path = storagePath(projectId, folder, name);
  const candidate = type.split(";")[0]?.trim().toLowerCase() || "application/octet-stream";
  const contentType = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(candidate) ? candidate : "application/octet-stream";
  await s3().send(new PutObjectCommand({ Bucket: bucket, Key: path, Body: bytes, ContentType: contentType }));
  try {
    await neonSql()`
      INSERT INTO public.project_files(project_id, path, folder, name, content_type, size)
      VALUES (${projectId}, ${path}, ${folder}, ${name.slice(0, 120)}, ${contentType}, ${bytes.byteLength})
    `;
  } catch (error) {
    await s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: path })).catch(() => undefined);
    throw error;
  }
  return path;
}

export async function listFiles(projectId: string) {
  return await neonSql()<StoredObject[]>`
    SELECT project_id, path, folder, name, content_type, size, created_at
    FROM public.project_files WHERE project_id = ${projectId}
    ORDER BY created_at DESC LIMIT 400
  `;
}

export async function getFile(path: string) {
  const rows = await neonSql()<StoredObject[]>`
    SELECT project_id, path, folder, name, content_type, size, created_at
    FROM public.project_files WHERE path = ${path} LIMIT 1
  `;
  const metadata = rows[0];
  if (!metadata) return null;
  const result = await s3().send(new GetObjectCommand({ Bucket: bucket, Key: path }));
  if (!result.Body) return null;
  return { metadata, body: result.Body };
}

export async function isPublicFileAllowed(path: string) {
  const rows = await neonSql()<PublicPermission[]>`
    SELECT (p.published AND p.visibility = 'public' AND (f.folder = 'assets' OR 'files.upload' = ANY(p.plugins)) AND p.id = f.project_id) AS allowed
    FROM public.project_files f JOIN public.projects p ON p.id = f.project_id
    WHERE f.path = ${path} LIMIT 1
  `;
  return rows[0]?.allowed === true;
}

export async function removeFile(path: string, projectId: string) {
  const storageClient = s3();
  const rows = await neonSql()<StoredObject[]>`
    DELETE FROM public.project_files WHERE path = ${path} AND project_id = ${projectId}
    RETURNING project_id, path, folder, name, content_type, size, created_at
  `;
  if (!rows[0]) return false;
  await storageClient.send(new DeleteObjectCommand({ Bucket: bucket, Key: path }));
  return true;
}

export async function removeProjectFiles(projectId: string) {
  const storageClient = s3();
  const rows = await neonSql()<StoredObject[]>`
    DELETE FROM public.project_files WHERE project_id = ${projectId}
    RETURNING project_id, path, folder, name, content_type, size, created_at
  `;
  await Promise.all(rows.map((row) => storageClient.send(new DeleteObjectCommand({ Bucket: bucket, Key: row.path }))));
}
