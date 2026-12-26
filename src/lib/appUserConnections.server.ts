/**
 * Server-only store of each Builder88 user's encrypted connector handle.
 * Callers verify the user before reaching this module; plaintext keys never enter Neon.
 */
import { decryptConnectionKey, encryptConnectionKey } from "@/lib/connectionKeyCrypto.server";
import { neonSql } from "@/lib/neon-db.server";

export type StoredConnection = { connector_id: string; account_label: string | null; reconnect_required: boolean; updated_at: string };

type CipherRow = { connection_key_ciphertext: string };

export async function saveConnectionKeyForUser(userId: string, connectorId: string, connectionAPIKey: string, accountLabel: string | null) {
  const encrypted = encryptConnectionKey(connectionAPIKey);
  await neonSql()`
    INSERT INTO public.app_user_connections
      (user_id, connector_id, connection_key_ciphertext, account_label, reconnect_required, updated_at)
    VALUES (${userId}, ${connectorId}, ${encrypted}, ${accountLabel}, false, now())
    ON CONFLICT (user_id, connector_id) DO UPDATE SET
      connection_key_ciphertext = EXCLUDED.connection_key_ciphertext,
      account_label = EXCLUDED.account_label,
      reconnect_required = false,
      updated_at = now()
  `;
}

export async function getConnectionKeyForUser(userId: string, connectorId: string): Promise<string | null> {
  const rows = await neonSql()<CipherRow[]>`
    SELECT connection_key_ciphertext FROM public.app_user_connections
    WHERE user_id = ${userId} AND connector_id = ${connectorId} LIMIT 1
  `;
  return rows[0] ? decryptConnectionKey(rows[0].connection_key_ciphertext) : null;
}

export async function listConnectionsForUser(userId: string): Promise<StoredConnection[]> {
  return await neonSql()<StoredConnection[]>`
    SELECT connector_id, account_label, reconnect_required, updated_at
    FROM public.app_user_connections WHERE user_id = ${userId}
    ORDER BY updated_at DESC
  `;
}

export async function setReconnectRequired(userId: string, connectorId: string, flag: boolean) {
  await neonSql()`
    UPDATE public.app_user_connections SET reconnect_required = ${flag}, updated_at = now()
    WHERE user_id = ${userId} AND connector_id = ${connectorId}
  `;
}

export async function deleteConnectionForUser(userId: string, connectorId: string) {
  await neonSql()`
    DELETE FROM public.app_user_connections WHERE user_id = ${userId} AND connector_id = ${connectorId}
  `;
}
