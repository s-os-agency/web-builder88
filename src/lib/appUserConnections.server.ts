/**
 * Server-only store of each Builder88 user's encrypted connector handle.
 * Only reached through server functions/routes after the caller is verified.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { decryptConnectionKey, encryptConnectionKey } from "@/lib/connectionKeyCrypto.server";

export type StoredConnection = { connector_id: string; account_label: string | null; reconnect_required: boolean; updated_at: string };

export async function saveConnectionKeyForUser(userId: string, connectorId: string, connectionAPIKey: string, accountLabel: string | null) {
  const { error } = await supabaseAdmin.from("app_user_connections").upsert(
    {
      user_id: userId,
      connector_id: connectorId,
      connection_key_ciphertext: encryptConnectionKey(connectionAPIKey),
      account_label: accountLabel,
      reconnect_required: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,connector_id" },
  );
  if (error) throw new Error(`Could not save the connection: ${error.message}`);
}

export async function getConnectionKeyForUser(userId: string, connectorId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("app_user_connections")
    .select("connection_key_ciphertext")
    .eq("user_id", userId)
    .eq("connector_id", connectorId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the connection: ${error.message}`);
  return data ? decryptConnectionKey(data.connection_key_ciphertext) : null;
}

export async function listConnectionsForUser(userId: string): Promise<StoredConnection[]> {
  const { data, error } = await supabaseAdmin
    .from("app_user_connections")
    .select("connector_id, account_label, reconnect_required, updated_at")
    .eq("user_id", userId);
  if (error) throw new Error(`Could not list connections: ${error.message}`);
  return data ?? [];
}

export async function setReconnectRequired(userId: string, connectorId: string, flag: boolean) {
  await supabaseAdmin.from("app_user_connections").update({ reconnect_required: flag }).eq("user_id", userId).eq("connector_id", connectorId);
}

export async function deleteConnectionForUser(userId: string, connectorId: string) {
  const { error } = await supabaseAdmin.from("app_user_connections").delete().eq("user_id", userId).eq("connector_id", connectorId);
  if (error) throw new Error(`Could not remove the connection: ${error.message}`);
}
