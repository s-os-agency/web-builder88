import type { ConnectorId } from "./connectors";

/**
 * Plugins are capabilities a maker switches on per app. Each one teaches the AI
 * how to use it (the `ai` text is added to the build instructions) and, for
 * runtime plugins, unlocks the matching `window.Builder88` API in the generated app.
 */
export type PluginCategory = "Data" | "Integrations" | "Interface" | "Media";

export type Plugin = {
  key: string;
  name: string;
  description: string;
  category: PluginCategory;
  icon: string;
  /** Needs this real connection to be set up in the dashboard. */
  connector?: ConnectorId;
  /** Bridge actions (namespace before the dot) this plugin unlocks. */
  actions?: string[];
  ai: string;
};

export const PLUGINS: Plugin[] = [
  {
    key: "cloud_db",
    name: "Cloud database",
    description: "Save records in Builder88's cloud so everyone using your app sees the same data.",
    category: "Data",
    icon: "database",
    actions: ["db"],
    ai: `CLOUD DATABASE (window.Builder88.db) — shared data stored in the cloud for every visitor of the app.
- const tasks = Builder88.db.collection("tasks");
- await tasks.list({ limit: 200 }) → array of records, newest first. Each record is { id, ...fields, createdAt, updatedAt }.
- await tasks.add({ title: "Call Sam", done: false }) → the new record.
- await tasks.update(id, { done: true }) → updated record (fields are merged).
- await tasks.remove(id) → true.  await tasks.get(id) → record or null.
- Collection names: letters, numbers, - and _ only. Keep each record under 50 KB.
- Use this instead of localStorage for anything that must be shared between users or devices. Show loading and empty states, handle errors with a friendly message.
- Adding a record also fires the automation event "<collection>.added".`,
  },
  {
    key: "file_uploads",
    name: "File uploads",
    description: "Let people upload images, PDFs and documents (up to 10 MB each).",
    category: "Media",
    icon: "upload",
    actions: ["files"],
    ai: `FILE UPLOADS (window.Builder88.files) — real cloud file storage.
- const f = await Builder88.files.upload(fileFromInput) → { url, name, size, type }. Use f.url directly in <img src> or <a href download>.
- Accept files from <input type="file"> and drag-and-drop; show progress/uploading state, file size limit 10 MB, and errors.
- NEVER store files as base64 in localStorage. Store only the returned url (e.g. in a Builder88.db record when the Cloud database plugin is on).`,
  },
  {
    key: "slack",
    name: "Slack",
    description: "Post messages to your Slack channel from the app.",
    category: "Integrations",
    icon: "slack",
    connector: "slack",
    actions: ["slack"],
    ai: `SLACK (window.Builder88.slack) — posts to the Slack channel the owner picked.
- await Builder88.slack.send("New booking: Sam, Friday 10:00") → { ok: true }. Plain text, max 3000 characters; Slack *bold* and _italic_ work.
- Use it for notifications (new sign-ups, orders, form submissions). Never block the main flow on it: catch errors and continue.`,
  },
  {
    key: "google_sheets",
    name: "Google Sheets",
    description: "Add rows to a Google Sheet and read them back.",
    category: "Integrations",
    icon: "sheet",
    connector: "google_sheets",
    actions: ["sheets"],
    ai: `GOOGLE SHEETS (window.Builder88.sheets) — the owner's connected spreadsheet.
- await Builder88.sheets.append({ Name: "Sam", Email: "sam@acme.com" }) → adds a row; object keys become column headers automatically. Arrays are also accepted.
- await Builder88.sheets.rows() → array of objects keyed by the header row (only works when the owner allowed reading; handle the error otherwise).
- Treat Sheets as slow storage: call it on user actions, never in loops or timers.`,
  },
  {
    key: "google_mail",
    name: "Gmail",
    description: "Email the owner when something happens in the app.",
    category: "Integrations",
    icon: "mail",
    connector: "google_mail",
    actions: ["gmail"],
    ai: `GMAIL (window.Builder88.gmail) — sends a notification email to the app owner's chosen address from their Gmail.
- await Builder88.gmail.notify({ subject: "New lead", text: "Sam from Acme wants a demo" }) → { ok: true }.
- It cannot email arbitrary visitors. Use it for owner alerts only.`,
  },
  {
    key: "google_calendar",
    name: "Google Calendar",
    description: "Create events in the owner's Google Calendar.",
    category: "Integrations",
    icon: "calendar",
    connector: "google_calendar",
    actions: ["calendar"],
    ai: `GOOGLE CALENDAR (window.Builder88.calendar) — the owner's connected calendar.
- await Builder88.calendar.createEvent({ title, start: "2026-05-01T10:00:00+04:00", end: "...", description, location }) → { id, link }. Use ISO date-times with offset.
- await Builder88.calendar.upcoming() → [{ id, title, start, end }] (only when the owner allowed reading).
- Great for booking apps: create the event after the visitor confirms.`,
  },
  {
    key: "charts",
    name: "Charts",
    description: "Beautiful, interactive charts and dashboards.",
    category: "Interface",
    icon: "chart",
    ai: `CHARTS — load Chart.js 4 from https://cdn.jsdelivr.net/npm/chart.js and build responsive, animated charts (line, bar, doughnut) styled with the app's colors. Destroy and recreate charts when data changes.`,
  },
  {
    key: "maps",
    name: "Maps",
    description: "Interactive maps with markers and locations.",
    category: "Interface",
    icon: "map",
    ai: `MAPS — use Leaflet 1.9 (https://unpkg.com/leaflet@1.9.4/dist/leaflet.css and leaflet.js) with OpenStreetMap tiles (https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png, include the attribution). Give the map container an explicit height.`,
  },
  {
    key: "icons",
    name: "Icon set",
    description: "Crisp, consistent icons everywhere.",
    category: "Interface",
    icon: "shapes",
    ai: `ICONS — use Lucide icons via https://unpkg.com/lucide@latest (add <i data-lucide="name"></i> then call lucide.createIcons() after every render). Never use emoji as icons.`,
  },
  {
    key: "animations",
    name: "Motion",
    description: "Smooth page and scroll animations.",
    category: "Interface",
    icon: "sparkles",
    ai: `MOTION — use GSAP 3 (https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js, plus ScrollTrigger when needed) for tasteful entrance, hover and scroll animations. Respect prefers-reduced-motion.`,
  },
  {
    key: "confetti",
    name: "Celebrations",
    description: "Confetti bursts for wins and milestones.",
    category: "Interface",
    icon: "party",
    ai: `CELEBRATIONS — use canvas-confetti (https://cdn.jsdelivr.net/npm/canvas-confetti@1/dist/confetti.browser.min.js) to celebrate completed goals, purchases and milestones. Keep it short and joyful.`,
  },
  {
    key: "pdf_export",
    name: "PDF export",
    description: "Download invoices, reports and tickets as PDF.",
    category: "Media",
    icon: "file",
    ai: `PDF EXPORT — use jsPDF 2 (https://cdn.jsdelivr.net/npm/jspdf@2/dist/jspdf.umd.min.js, window.jspdf.jsPDF) to generate clean, well-laid-out PDFs (invoices, reports, tickets) and download them.`,
  },
  {
    key: "markdown",
    name: "Rich text",
    description: "Write and display formatted text with Markdown.",
    category: "Interface",
    icon: "text",
    ai: `RICH TEXT — render Markdown with marked (https://cdn.jsdelivr.net/npm/marked/marked.min.js) and ALWAYS sanitize with DOMPurify (https://cdn.jsdelivr.net/npm/dompurify@3/dist/purify.min.js) before inserting HTML.`,
  },
  {
    key: "qr_codes",
    name: "QR codes",
    description: "Generate QR codes for tickets, links and check-ins.",
    category: "Media",
    icon: "qr",
    ai: `QR CODES — use qrcode-generator (https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js) to render QR codes as SVG or canvas.`,
  },
];

export const PLUGIN_CATEGORIES: PluginCategory[] = ["Data", "Integrations", "Media", "Interface"];

export function pluginByKey(key: string): Plugin | undefined {
  return PLUGINS.find((p) => p.key === key);
}

/** Which plugin must be on for a bridge action like "slack.send". `emit` is always allowed. */
export function pluginForAction(action: string): Plugin | null | undefined {
  const ns = action.split(".")[0] ?? "";
  if (ns === "emit") return null;
  return PLUGINS.find((p) => p.actions?.includes(ns));
}

export function isActionAllowed(action: string, enabled: readonly string[]): boolean {
  const p = pluginForAction(action);
  if (p === null) return true;
  if (!p) return false;
  return enabled.includes(p.key);
}
