import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { storagePath } from "@/lib/files";
import { neonSql } from "@/lib/neon-db.server";
import { getNeonObjectStorageConfig } from "@/lib/neon-storage-config.server";
import {
  cleanupUploadedObjectAfterMetadataFailure,
  removeObjectsBeforeMetadata,
} from "@/lib/file-cleanup.server";

let client: S3Client | undefined;
function storage() {
  const config = getNeonObjectStorageConfig();
  client ??= new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  return { client, bucket: config.bucket };
}

export type StoredObject = { project_id: string; path: string; folder: "assets" | "uploads"; name: string; content_type: string; size: number; created_at: string };
type PublicPermission = { allowed: boolean };

export async function putFile(projectId: string, folder: "assets" | "uploads", name: string, type: string, bytes: Uint8Array) {
  const { client: storageClient, bucket } = storage();
  const path = storagePath(projectId, folder, name);
  const candidate = type.split(";")[0]?.trim().toLowerCase() || "application/octet-stream";
  const contentType = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(candidate) ? candidate : "application/octet-stream";
  await storageClient.send(new PutObjectCommand({ Bucket: bucket, Key: path, Body: bytes, ContentType: contentType }));
  try {
    await neonSql()`
      INSERT INTO public.project_files(project_id, path, folder, name, content_type, size)
      VALUES (${projectId}, ${path}, ${folder}, ${name.slice(0, 120)}, ${contentType}, ${bytes.byteLength})
    `;
  } catch (error) {
    await cleanupUploadedObjectAfterMetadataFailure(
      () => storageClient.send(new DeleteObjectCommand({ Bucket: bucket, Key: path })),
      error,
    );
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
  const { client: storageClient, bucket } = storage();
  const result = await storageClient.send(new GetObjectCommand({ Bucket: bucket, Key: path }));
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
  const rows = await neonSql()<StoredObject[]>`
    SELECT project_id, path, folder, name, content_type, size, created_at
    FROM public.project_files WHERE path = ${path} AND project_id = ${projectId} LIMIT 1
  `;
  if (!rows[0]) return false;
  const { client: storageClient, bucket } = storage();
  await storageClient.send(new DeleteObjectCommand({ Bucket: bucket, Key: path }));
  const removed = await neonSql()<StoredObject[]>`
    DELETE FROM public.project_files WHERE path = ${path} AND project_id = ${projectId}
    RETURNING project_id, path, folder, name, content_type, size, created_at
  `;
  return removed.length > 0;
}

export async function removeProjectFiles(projectId: string) {
  const rows = await neonSql()<StoredObject[]>`
    SELECT project_id, path, folder, name, content_type, size, created_at
    FROM public.project_files WHERE project_id = ${projectId}
  `;
  if (!rows.length) return;
  const { client: storageClient, bucket } = storage();
  await removeObjectsBeforeMetadata(
    rows,
    (row) => storageClient.send(new DeleteObjectCommand({ Bucket: bucket, Key: row.path })),
    async () => {
      await neonSql()`DELETE FROM public.project_files WHERE project_id = ${projectId}`;
    },
  );
}
