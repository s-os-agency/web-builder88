import { neon } from "@neondatabase/serverless";

type NeonSql = ReturnType<typeof neon>;
export type NeonRowQuery = <T extends object[] = Record<string, unknown>[] >(
  strings: TemplateStringsArray,
  ...params: any[]
) => Promise<T>;
let client: NeonSql | undefined;

/** Server-side, parameterized Neon SQL over HTTPS (works in Node and Cloudflare Workers). */
export function neonSql(): NeonRowQuery {
  const connectionString = process.env["NEON_DATABASE_URL"]?.trim();
  if (!connectionString) throw new Error("NEON_DATABASE_URL is not configured for server-side Neon operations.");
  client ??= neon(connectionString);
  return client as unknown as NeonRowQuery;
}
