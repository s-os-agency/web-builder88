import type { ConnectorId } from "./connectors";

/** Real actions an automation can perform once its integration is set up. */
export type ActionType = "slack_message" | "sheets_row" | "gmail_notify" | "calendar_event";

export const ACTION_TYPES: { type: ActionType; label: string; connector: ConnectorId; fields: { key: string; label: string; placeholder: string; multiline?: boolean }[] }[] = [
  { type: "slack_message", label: "Send a Slack message", connector: "slack", fields: [{ key: "text", label: "Message", placeholder: "New signup: {{name}} ({{email}})", multiline: true }] },
  { type: "sheets_row", label: "Add a Google Sheets row", connector: "google_sheets", fields: [{ key: "columns", label: "Columns (comma separated)", placeholder: "name, email, plan" }] },
  { type: "gmail_notify", label: "Email me via Gmail", connector: "google_mail", fields: [{ key: "subject", label: "Subject", placeholder: "New order from {{name}}" }, { key: "text", label: "Body", placeholder: "{{name}} ordered {{item}}", multiline: true }] },
  { type: "calendar_event", label: "Create a calendar event", connector: "google_calendar", fields: [{ key: "title", label: "Event title", placeholder: "Booking: {{name}}" }, { key: "start", label: "Start field", placeholder: "{{start}}" }, { key: "end", label: "End field", placeholder: "{{end}}" }] },
];

export function actionMeta(t: string) {
  return ACTION_TYPES.find((a) => a.type === t);
}

/** Replaces {{field}} / {{nested.field}} with values from the event data. Unknown fields become "". */
export function renderTemplate(tpl: string, data: unknown): string {
  return tpl.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, path: string) => {
    let cur: unknown = data;
    for (const part of path.split(".")) {
      if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) cur = (cur as Record<string, unknown>)[part];
      else return "";
    }
    if (cur === null || cur === undefined) return "";
    return typeof cur === "object" ? JSON.stringify(cur) : String(cur);
  });
}

/** Event names apps may emit: letters, numbers, dot, dash, underscore. */
export function isValidEventName(name: unknown): name is string {
  return typeof name === "string" && /^[a-zA-Z0-9_.-]{1,60}$/.test(name);
}

export const SAMPLE_EVENT_DATA = { name: "Sam Rivera", email: "sam@example.com", item: "Pro plan", plan: "Pro", start: new Date(Date.now() + 864e5).toISOString(), end: new Date(Date.now() + 864e5 + 36e5).toISOString() };

export const SCHEDULES = [
  { value: "hourly", label: "Every hour" },
  { value: "daily", label: "Every day" },
  { value: "weekly", label: "Every week" },
] as const;

/** Whether a scheduled automation should run now. A small grace keeps hourly checks from drifting a day. */
export function isDue(frequency: string | null, lastRunAt: string | null, now = new Date()): boolean {
  const gap = frequency === "hourly" ? 55 * 60e3 : frequency === "weekly" ? 7 * 864e5 - 30 * 60e3 : frequency === "daily" ? 864e5 - 30 * 60e3 : null;
  if (gap === null) return false;
  if (!lastRunAt) return true;
  return now.getTime() - new Date(lastRunAt).getTime() >= gap;
}
