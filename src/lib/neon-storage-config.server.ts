export type NeonObjectStorageConfig = {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export function getNeonObjectStorageConfig(
  env: Record<string, string | undefined> = process.env,
): NeonObjectStorageConfig {
  const bucket = env["NEON_OBJECT_STORAGE_BUCKET"]?.trim();
  const endpoint = env["AWS_ENDPOINT_URL_S3"]?.trim();
  const region = env["AWS_REGION"]?.trim() || "us-east-2";
  const accessKeyId = env["AWS_ACCESS_KEY_ID"]?.trim();
  const secretAccessKey = env["AWS_SECRET_ACCESS_KEY"]?.trim();

  if (!bucket) throw new Error("NEON_OBJECT_STORAGE_BUCKET is not configured.");
  if (
    !/^[a-z0-9](?:[a-z0-9.-]{1,61}[a-z0-9])$/.test(bucket) ||
    bucket.includes("..") ||
    bucket.includes(".-") ||
    bucket.includes("-.")
  ) {
    throw new Error("NEON_OBJECT_STORAGE_BUCKET must be a valid lowercase S3 bucket name.");
  }
  if (!endpoint) throw new Error("Neon Object Storage endpoint is not configured.");
  let parsedEndpoint: URL;
  try {
    parsedEndpoint = new URL(endpoint);
  } catch {
    throw new Error("Neon Object Storage endpoint must be a valid HTTPS URL.");
  }
  if (parsedEndpoint.protocol !== "https:" || !parsedEndpoint.hostname) {
    throw new Error("Neon Object Storage endpoint must be a valid HTTPS URL.");
  }
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("Neon Object Storage credentials are not configured.");
  }
  if (!region || /\s/.test(region)) throw new Error("AWS_REGION is not valid.");

  return { bucket, endpoint, region, accessKeyId, secretAccessKey };
}
