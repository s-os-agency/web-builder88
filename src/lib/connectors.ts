/**
 * Real third-party connections. Each Builder88 user connects their OWN account
 * (per-user OAuth through Lovable's connector gateway). Safe for the browser:
 * only names, scopes and env-var NAMES live here — never secrets.
 */
export type ConnectorId = "slack" | "google_sheets" | "google_mail" | "google_calendar";

export type ConnectorMeta = {
  id: ConnectorId;
  name: string;
  family: "Slack" | "Google Workspace";
  description: string;
  /** What the app can do once connected, shown to makers. */
  abilities: string[];
  scopes: string[];
  /** Name of the server env var holding the workspace client key for this connector. */
  clientEnv: string;
};

export const GATEWAY_BASE_URL = "https://connector-gateway.lovable.dev";

export const CONNECTORS: ConnectorMeta[] = [
  {
    id: "slack",
    name: "Slack",
    family: "Slack",
    description: "Post messages and alerts into a channel of your Slack workspace.",
    abilities: ["Send a message when someone signs up, orders or books", "Pick any public channel"],
    scopes: ["channels:read", "chat:write", "chat:write.public"],
    clientEnv: "SLACK_APP_USER_CONNECTOR_CLIENT_API_KEY",
  },
  {
    id: "google_sheets",
    name: "Google Sheets",
    family: "Google Workspace",
    description: "Add rows to a spreadsheet and read them back in your app.",
    abilities: ["Save form entries as new rows", "Show sheet data inside the app"],
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    clientEnv: "GOOGLE_SHEETS_APP_USER_CONNECTOR_CLIENT_API_KEY",
  },
  {
    id: "google_mail",
    name: "Gmail",
    family: "Google Workspace",
    description: "Email you a notification from your own Gmail when something happens.",
    abilities: ["Get an email for every new lead or booking"],
    scopes: ["https://www.googleapis.com/auth/gmail.send"],
    clientEnv: "GOOGLE_MAIL_APP_USER_CONNECTOR_CLIENT_API_KEY",
  },
  {
    id: "google_calendar",
    name: "Google Calendar",
    family: "Google Workspace",
    description: "Put bookings and appointments straight into your calendar.",
    abilities: ["Create events from your app", "Show upcoming events"],
    scopes: ["https://www.googleapis.com/auth/calendar.events"],
    clientEnv: "GOOGLE_CALENDAR_APP_USER_CONNECTOR_CLIENT_API_KEY",
  },
];

export const CONNECTOR_IDS = CONNECTORS.map((c) => c.id);

export function connectorMeta(id: string): ConnectorMeta | undefined {
  return CONNECTORS.find((c) => c.id === id);
}

export function isConnectorId(id: unknown): id is ConnectorId {
  return typeof id === "string" && (CONNECTOR_IDS as string[]).includes(id);
}

/** Extracts the spreadsheet ID from a Google Sheets URL, or returns the input when it already is an ID. */
export function parseSpreadsheetId(input: string): string | null {
  const t = input.trim();
  const m = t.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (m?.[1]) return m[1];
  return /^[a-zA-Z0-9_-]{20,}$/.test(t) ? t : null;
}

/** Per-project configuration saved for each integration. */
export type IntegrationConfig = {
  channelId?: string;
  channelName?: string;
  spreadsheetId?: string;
  spreadsheetTitle?: string;
  sheetName?: string;
  notifyEmail?: string;
  calendarId?: string;
  /** Lets the generated app read data back (sheet rows / upcoming events). */
  allowRead?: boolean;
};
