/** Public endpoint configuration for Neon Managed Auth and the Data API. */
export function getNeonEndpoints() {
  const buildEnv = import.meta.env;
  const runtimeEnv = typeof process === "undefined" ? {} : process.env;
  const authUrl = buildEnv["VITE_NEON_AUTH_URL"]?.trim() || runtimeEnv["NEON_AUTH_URL"]?.trim() || "";
  const dataApiUrl = buildEnv["VITE_NEON_DATA_API_URL"]?.trim() || runtimeEnv["NEON_DATA_API_URL"]?.trim() || "";

  const missing = [
    ...(!authUrl ? ["NEON_AUTH_URL / VITE_NEON_AUTH_URL"] : []),
    ...(!dataApiUrl ? ["NEON_DATA_API_URL / VITE_NEON_DATA_API_URL"] : []),
  ];
  if (missing.length) throw new Error(`Missing Neon environment variable(s): ${missing.join(", ")}`);

  return { authUrl, dataApiUrl };
}
