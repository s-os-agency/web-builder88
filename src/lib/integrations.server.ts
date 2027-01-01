/**
 * Runs a real integration action for a project, as the teammate who set the
 * integration up, and records it in the Neon activity log. Server-only.
 */
import { connectorMeta, type ConnectorId, type IntegrationConfig } from "@/lib/connectors";
import { neonSql } from "@/lib/neon-db.server";
import {
  IntegrationError, calendarCreate, calendarUpcoming, gmailSend, sheetsAppend, sheetsRows, slackSend,
} from "@/lib/providers.server";

export type Source = "live" | "preview" | "automation" | "test";

export type IntegrationOp = "slack.send" | "sheets.append" | "sheets.rows" | "gmail.notify" | "calendar.createEvent" | "calendar.upcoming";

const OP_CONNECTOR: Record<IntegrationOp, ConnectorId> = {
  "slack.send": "slack",
  "sheets.append": "google_sheets",
  "sheets.rows": "google_sheets",
  "gmail.notify": "google_mail",
  "calendar.createEvent": "google_calendar",
  "calendar.upcoming": "google_calendar",
};

export function isIntegrationOp(a: string): a is IntegrationOp {
  return a in OP_CONNECTOR;
}

type IntegrationRow = { config: IntegrationConfig | null; connected_by: string | null };
export async function logEvent(projectId: string, provider: string, action: string, status: "ok" | "error", source: Source, detail: string | null) {
  try {
    await neonSql()`
      INSERT INTO public.integration_events (project_id, provider, action, status, source, detail)
      VALUES (${projectId}, ${provider}, ${action}, ${status}, ${source}, ${detail?.slice(0, 300) ?? null})
    `;
  } catch (error) {
    console.error("Could not write the Neon integration event.", error);
  }
}

export async function loadIntegration(projectId: string, connectorId: ConnectorId): Promise<{ config: IntegrationConfig; connectedBy: string }> {
  const rows = await neonSql()<IntegrationRow[]>`
    SELECT config, connected_by FROM public.integrations
    WHERE project_id = ${projectId} AND provider = ${connectorId} LIMIT 1
  `;
  const data = rows[0];
  const name = connectorMeta(connectorId)?.name ?? connectorId;
  if (!data || !data.connected_by) throw new IntegrationError("not_setup", `${name} isn't set up for this app yet. Open the app dashboard → Integrations.`);
  return { config: data.config ?? {}, connectedBy: data.connected_by };
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function performIntegration(projectId: string, op: IntegrationOp, payload: Record<string, unknown>, source: Source): Promise<unknown> {
  const connectorId = OP_CONNECTOR[op];
  try {
    const { config, connectedBy } = await loadIntegration(projectId, connectorId);
    let result: unknown;
    let detail = "";
    switch (op) {
      case "slack.send": {
        const text = str(payload["text"], 3000);
        if (!text) throw new IntegrationError("invalid", "The Slack message is empty.");
        if (!config.channelId) throw new IntegrationError("not_setup", "Pick a Slack channel in the dashboard first.");
        await slackSend(connectedBy, config.channelId, text);
        result = { ok: true };
        detail = `Posted to #${config.channelName ?? "channel"}`;
        break;
      }
      case "sheets.append": {
        if (!config.spreadsheetId) throw new IntegrationError("not_setup", "Choose a spreadsheet in the dashboard first.");
        const row = payload["row"];
        if (JSON.stringify(row ?? null).length > 20000) throw new IntegrationError("invalid", "That row is too large.");
        await sheetsAppend(connectedBy, config.spreadsheetId, config.sheetName ?? "Sheet1", row);
        result = { ok: true };
        detail = `Row added to ${config.spreadsheetTitle ?? "spreadsheet"}`;
        break;
      }
      case "sheets.rows": {
        if (!config.spreadsheetId) throw new IntegrationError("not_setup", "Choose a spreadsheet in the dashboard first.");
        if (!config.allowRead && source !== "test") throw new IntegrationError("disabled", "Reading the sheet is turned off for this app.");
        result = await sheetsRows(connectedBy, config.spreadsheetId, config.sheetName ?? "Sheet1");
        detail = `Read ${(result as unknown[]).length} rows`;
        break;
      }
      case "gmail.notify": {
        if (!config.notifyEmail) throw new IntegrationError("not_setup", "Set the notification email in the dashboard first.");
        const subject = str(payload["subject"], 200) || "New activity in your app";
        const text = str(payload["text"], 10000);
        if (!text) throw new IntegrationError("invalid", "The email body is empty.");
        await gmailSend(connectedBy, config.notifyEmail, subject, text);
        result = { ok: true };
        detail = `Emailed “${subject.slice(0, 80)}”`;
        break;
      }
      case "calendar.createEvent": {
        const title = str(payload["title"], 200) || "New event";
        const ev = await calendarCreate(connectedBy, config.calendarId || "primary", {
          title,
          start: str(payload["start"], 60),
          ...(str(payload["end"], 60) ? { end: str(payload["end"], 60) } : {}),
          ...(str(payload["description"], 4000) ? { description: str(payload["description"], 4000) } : {}),
          ...(str(payload["location"], 300) ? { location: str(payload["location"], 300) } : {}),
        });
        result = ev;
        detail = `Event “${title.slice(0, 80)}” created`;
        break;
      }
      case "calendar.upcoming": {
        if (!config.allowRead && source !== "test") throw new IntegrationError("disabled", "Reading the calendar is turned off for this app.");
        result = await calendarUpcoming(connectedBy, config.calendarId || "primary");
        detail = `Read ${(result as unknown[]).length} upcoming events`;
        break;
      }
    }
    await logEvent(projectId, connectorId, op, "ok", source, detail);
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong";
    await logEvent(projectId, connectorId, op, "error", source, message);
    throw err instanceof IntegrationError ? err : new IntegrationError("provider", message);
  }
}
