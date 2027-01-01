/** Server-only Neon Postgres pool (direct SQL via node-postgres — no Supabase, no PostgREST).
 * Reads DATABASE_URL (or NEON_DATABASE_URL). Tables auto-create idempotently on first use. */
import { Pool, type QueryResultRow } from "pg";
import schemaSql from "../../db/neon/001_credits.sql?raw";

const globalStore = globalThis as unknown as { __b88PgPool?: Pool | undefined };

export function databaseUrl(): string | null {
  const raw = process.env["DATABASE_URL"]?.trim() || process.env["NEON_DATABASE_URL"]?.trim();
  return raw || null;
}

function pool(): Pool {
  const cs = databaseUrl();
  if (!cs) throw new Error("DATABASE_URL is not set. Point it to your Neon Postgres connection string.");
  if (!globalStore.__b88PgPool) {
    const isLocal = /localhost|127\.0\.0\.1|\[::1\]/.test(cs);
    globalStore.__b88PgPool = new Pool({
      connectionString: cs,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
    });
  }
  return globalStore.__b88PgPool;
}

async function migrate(): Promise<void> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(88120477)");
    await client.query(schemaSql);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

let migrateInFlight: Promise<void> | null = null;
let lastReadyAt = 0;

/** Returns true once the billing tables exist (auto-creating them on first run). */
export async function ensureDatabase(force = false): Promise<boolean> {
  if (!databaseUrl()) return false;
  if (!force && lastReadyAt && Date.now() - lastReadyAt < 30_000) return true;
  try {
    const t = await pool().query<{ t: string | null }>("SELECT to_regclass('public.b88_credit_wallets') AS t");
    if (!t.rows[0]?.t) {
      if (!migrateInFlight) migrateInFlight = migrate().finally(() => { migrateInFlight = null; });
      await migrateInFlight;
    }
    lastReadyAt = Date.now();
    return true;
  } catch (err) {
    console.error("[neon-db] database init failed:", err instanceof Error ? err.message : err);
    return false;
  }
}

export async function queryRows<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await queryRows<T>(text, params);
  return rows[0] ?? null;
}

type ArgType = "uuid" | "integer" | "text" | "boolean";
const RPC_SIGNATURES: Record<string, { types: ArgType[]; names: string[] }> = {
  b88_grant_credits: { names: ["p_wallet", "p_delta", "p_reason", "p_ref"], types: ["uuid", "integer", "text", "text"] },
  b88_spend_credits: { names: ["p_wallet", "p_amount", "p_reason", "p_ref"], types: ["uuid", "integer", "text", "text"] },
  b88_refund_credits: { names: ["p_wallet", "p_amount", "p_reason", "p_ref"], types: ["uuid", "integer", "text", "text"] },
  b88_fulfill_credit_order: { names: ["p_order_id", "p_capture_id"], types: ["uuid", "text"] },
  b88_claim_gift_card: { names: ["p_code", "p_wallet"], types: ["text", "uuid"] },
  b88_bind_inviter: { names: ["p_code", "p_wallet"], types: ["text", "uuid"] },
  b88_mint_gift_cards: { names: ["p_credits", "p_count", "p_label", "p_created_by"], types: ["integer", "integer", "text", "uuid"] },
  b88_check_rate_limit: { names: ["p_key", "p_window_seconds", "p_max_hits"], types: ["text", "integer", "integer"] },
};

/** Calls a whitelisted b88_* Postgres function with explicit parameter type casts. */
export async function callFunction(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const spec = RPC_SIGNATURES[fn];
  if (!spec) throw new Error(`Unknown database function: ${fn}`);
  const values = spec.names.map((n) => (args[n] === undefined ? null : args[n]));
  const placeholders = spec.types.map((t, i) => `$${i + 1}::${t}`).join(", ");
  const row = await queryOne<{ result: unknown }>(`SELECT public.${fn}(${placeholders}) AS result`, values);
  return row?.result ?? null;
}

export async function callJsonFunction(fn: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await callFunction(fn, args);
  return r && typeof r === "object" ? (r as Record<string, unknown>) : {};
}

export async function closePoolForTests(): Promise<void> {
  if (globalStore.__b88PgPool) {
    await globalStore.__b88PgPool.end();
    globalStore.__b88PgPool = undefined;
  }
}
