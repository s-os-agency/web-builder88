/**
 * Real Slack / Google calls, made as the Builder88 user who connected the account.
 * Server-only.
 */
import { appUserReconnectRequired, callAsAppUser } from "@/integrations/lovable/appUserConnector";
import { getConnectionKeyForUser, setReconnectRequired } from "@/lib/appUserConnections.server";
import { connectorMeta, GATEWAY_BASE_URL, type ConnectorId } from "@/lib/connectors";

export type IntegrationErrorCode = "not_setup" | "not_connected" | "reconnect" | "provider" | "invalid" | "disabled";

export class IntegrationError extends Error {
  code: IntegrationErrorCode;
  constructor(code: IntegrationErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

async function call<T = Record<string, unknown>>(userId: string, connectorId: ConnectorId, path: string, init?: RequestInit): Promise<T> {
  const meta = connectorMeta(connectorId)!;
  const key = await getConnectionKeyForUser(userId, connectorId);
  if (!key) throw new IntegrationError("not_connected", `${meta.name} isn't connected for this account.`);
  const res = await callAsAppUser({
    gatewayBaseUrl: GATEWAY_BASE_URL,
    connectionAPIKey: key,
    connectorId,
    path,
    requiredScopes: meta.scopes,
    ...(init ? { init } : {}),
  });
  if (await appUserReconnectRequired(res)) {
    await setReconnectRequired(userId, connectorId, true);
    throw new IntegrationError("reconnect", `The ${meta.name} access needs to be renewed. Reconnect ${meta.name} on the Connections page.`);
  }
  const text = await res.text();
  if (!res.ok) {
    console.error(`[${connectorId}] ${path} failed [${res.status}]: ${text.slice(0, 500)}`);
    let reason = text.slice(0, 200);
    try {
      const j = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
      reason = typeof j.error === "string" ? j.error : j.error?.message ?? j.message ?? reason;
    } catch { /* keep raw text */ }
    if (res.status === 404 && /connection/i.test(reason)) {
      throw new IntegrationError("not_connected", `${meta.name} isn't connected for this account.`);
    }
    throw new IntegrationError("provider", `${meta.name} said: ${reason || `error ${res.status}`}`);
  }
  let json: unknown = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = {}; }
  if (connectorId === "slack") {
    const body = json as { ok?: boolean; error?: string };
    if (body.ok === false) {
      console.error(`[slack] ${path} returned error: ${body.error}`);
      throw new IntegrationError("provider", slackErrorText(body.error));
    }
  }
  return json as T;
}

function slackErrorText(code?: string): string {
  switch (code) {
    case "channel_not_found": return "Slack can't find that channel. Pick another channel in the dashboard.";
    case "not_in_channel": return "The Builder88 Slack app isn't in that channel yet. Invite it or pick a public channel.";
    case "is_archived": return "That Slack channel is archived.";
    case "missing_scope": return "Slack needs extra permission. Reconnect Slack on the Connections page.";
    case "msg_too_long": return "That Slack message is too long.";
    case "ratelimited": return "Slack is busy right now. Try again in a minute.";
    default: return `Slack said: ${code ?? "unknown error"}`;
  }
}

/* ---------------- Slack ---------------- */
export async function slackIdentity(userId: string): Promise<string | null> {
  const r = await call<{ team?: string; user?: string }>(userId, "slack", "/api/auth.test", { method: "POST" });
  return [r.team, r.user ? `@${r.user}` : null].filter(Boolean).join(" · ") || null;
}

export async function slackChannels(userId: string): Promise<{ id: string; name: string }[]> {
  const out: { id: string; name: string }[] = [];
  let cursor = "";
  for (let page = 0; page < 5; page++) {
    const q = `types=public_channel&exclude_archived=true&limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const r = await call<{ channels?: { id: string; name: string }[]; response_metadata?: { next_cursor?: string } }>(userId, "slack", `/api/conversations.list?${q}`);
    for (const c of r.channels ?? []) out.push({ id: c.id, name: c.name });
    cursor = r.response_metadata?.next_cursor ?? "";
    if (!cursor) break;
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export async function slackSend(userId: string, channelId: string, text: string): Promise<{ ts: string | null }> {
  const r = await call<{ ts?: string }>(userId, "slack", "/api/chat.postMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ channel: channelId, text: text.slice(0, 3000), unfurl_links: false }),
  });
  return { ts: r.ts ?? null };
}

/* ---------------- Google Sheets ---------------- */
function rangeFor(sheetName: string, cells: string): string {
  return `${encodeURIComponent(`'${sheetName.replace(/'/g, "''")}'`)}!${cells}`;
}

export async function sheetsInfo(userId: string, spreadsheetId: string): Promise<{ title: string; firstSheet: string }> {
  const r = await call<{ properties?: { title?: string }; sheets?: { properties?: { title?: string } }[] }>(
    userId, "google_sheets", `/v4/spreadsheets/${spreadsheetId}?fields=properties.title,sheets.properties.title`,
  );
  return { title: r.properties?.title ?? "Spreadsheet", firstSheet: r.sheets?.[0]?.properties?.title ?? "Sheet1" };
}

export async function sheetsCreate(userId: string, title: string): Promise<{ spreadsheetId: string; title: string; firstSheet: string; url: string }> {
  const r = await call<{ spreadsheetId?: string; spreadsheetUrl?: string; properties?: { title?: string }; sheets?: { properties?: { title?: string } }[] }>(
    userId, "google_sheets", "/v4/spreadsheets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ properties: { title: title.slice(0, 100) } }),
    },
  );
  if (!r.spreadsheetId) throw new IntegrationError("provider", "Google Sheets didn't return the new spreadsheet.");
  return { spreadsheetId: r.spreadsheetId, title: r.properties?.title ?? title, firstSheet: r.sheets?.[0]?.properties?.title ?? "Sheet1", url: r.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${r.spreadsheetId}/edit` };
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.slice(0, 5000);
}

export async function sheetsAppend(userId: string, spreadsheetId: string, sheetName: string, row: unknown): Promise<{ ok: true }> {
  let values: string[];
  if (Array.isArray(row)) {
    values = row.slice(0, 50).map(cell);
  } else if (row && typeof row === "object") {
    const obj = row as Record<string, unknown>;
    const keys = Object.keys(obj).slice(0, 50);
    const head = await call<{ values?: string[][] }>(userId, "google_sheets", `/v4/spreadsheets/${spreadsheetId}/values/${rangeFor(sheetName, "A1:AX1")}`);
    let headers = (head.values?.[0] ?? []).map((h) => String(h));
    const missing = keys.filter((k) => !headers.includes(k));
    if (missing.length) {
      headers = [...headers, ...missing].slice(0, 50);
      await call(userId, "google_sheets", `/v4/spreadsheets/${spreadsheetId}/values/${rangeFor(sheetName, "A1")}?valueInputOption=RAW`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: [headers] }),
      });
    }
    values = headers.map((h) => cell(obj[h]));
  } else {
    throw new IntegrationError("invalid", "Send a row as an object like { Name: 'Sam' } or an array.");
  }
  // RAW: visitor input is never evaluated as a spreadsheet formula.
  await call(userId, "google_sheets", `/v4/spreadsheets/${spreadsheetId}/values/${rangeFor(sheetName, "A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ values: [values] }),
  });
  return { ok: true };
}

export async function sheetsRows(userId: string, spreadsheetId: string, sheetName: string): Promise<Record<string, string>[]> {
  const r = await call<{ values?: string[][] }>(userId, "google_sheets", `/v4/spreadsheets/${spreadsheetId}/values/${rangeFor(sheetName, "A1:AX1000")}`);
  const [head = [], ...rows] = r.values ?? [];
  return rows.map((row) => Object.fromEntries(head.map((h, i) => [String(h), row[i] ?? ""])));
}

/* ---------------- Gmail ---------------- */
const b64 = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""));
const header = (v: string) => (/^[\x00-\x7F]*$/.test(v) ? v : `=?UTF-8?B?${b64(v)}?=`);

export function buildRawEmail(to: string, subject: string, body: string): string {
  const clean = (s: string) => s.replace(/[\r\n]+/g, " ");
  const email = [
    `To: ${clean(to)}`,
    `Subject: ${header(clean(subject))}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    body,
  ].join("\r\n");
  return b64(email).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function gmailSend(userId: string, to: string, subject: string, text: string): Promise<{ id: string | null }> {
  const r = await call<{ id?: string }>(userId, "google_mail", "/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw: buildRawEmail(to, subject.slice(0, 200), text.slice(0, 10000)) }),
  });
  return { id: r.id ?? null };
}

/* ---------------- Google Calendar ---------------- */
export async function calendarCreate(
  userId: string,
  calendarId: string,
  ev: { title: string; start: string; end?: string; description?: string; location?: string },
): Promise<{ id: string | null; link: string | null }> {
  const start = new Date(ev.start);
  if (Number.isNaN(start.getTime())) throw new IntegrationError("invalid", "The event needs a valid start date and time.");
  const endDate = ev.end ? new Date(ev.end) : new Date(start.getTime() + 60 * 60 * 1000);
  if (Number.isNaN(endDate.getTime()) || endDate <= start) throw new IntegrationError("invalid", "The event end must be after its start.");
  const r = await call<{ id?: string; htmlLink?: string }>(userId, "google_calendar", `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      summary: ev.title.slice(0, 200),
      description: ev.description?.slice(0, 4000),
      location: ev.location?.slice(0, 300),
      start: { dateTime: start.toISOString() },
      end: { dateTime: endDate.toISOString() },
    }),
  });
  return { id: r.id ?? null, link: r.htmlLink ?? null };
}

export async function calendarUpcoming(userId: string, calendarId: string, max = 10): Promise<{ id: string; title: string; start: string | null; end: string | null }[]> {
  const q = `timeMin=${encodeURIComponent(new Date().toISOString())}&maxResults=${max}&singleEvents=true&orderBy=startTime`;
  const r = await call<{ items?: { id: string; summary?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string } }[] }>(
    userId, "google_calendar", `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${q}`,
  );
  return (r.items ?? []).map((e) => ({ id: e.id, title: e.summary ?? "(no title)", start: e.start?.dateTime ?? e.start?.date ?? null, end: e.end?.dateTime ?? e.end?.date ?? null }));
}
