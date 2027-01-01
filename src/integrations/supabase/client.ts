import { createClient } from "@neon/neon-js/supabase";
import type { Database } from "./types";
import { getNeonEndpoints } from "@/lib/neon-config";

function createNeonClient() {
  const { authUrl, dataApiUrl } = getNeonEndpoints();
  return createClient<Database>({
    auth: { url: authUrl, allowAnonymous: true },
    dataApi: { url: dataApiUrl, options: { global: { fetch: globalThis.fetch } } },
  });
}

export type Builder88NeonClient = ReturnType<typeof createNeonClient>;
let _client: Builder88NeonClient | undefined;

/** Compatibility import path used by existing Builder88 UI modules. */
export const neonClient = new Proxy({} as Builder88NeonClient, {
  get(_, prop, receiver) {
    if (!_client) _client = createNeonClient();
    return Reflect.get(_client, prop, receiver);
  },
});

/** Legacy API-shape alias; the backing Auth and Data API are Neon. */
export const supabase = neonClient;
