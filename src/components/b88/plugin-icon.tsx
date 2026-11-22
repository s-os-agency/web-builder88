import {
  CalendarDays, ChartColumn, Database, FileSpreadsheet, FileText, Mail, Map, PartyPopper, Puzzle, QrCode, Shapes, Slack, Sparkles, Type, Upload,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  database: Database, upload: Upload, slack: Slack, sheet: FileSpreadsheet, mail: Mail, calendar: CalendarDays,
  chart: ChartColumn, map: Map, shapes: Shapes, sparkles: Sparkles, party: PartyPopper, file: FileText, text: Type, qr: QrCode,
};

const CONNECTOR_ICONS: Record<string, string> = { slack: "slack", google_sheets: "sheet", google_mail: "mail", google_calendar: "calendar" };

export function PluginIcon({ icon, className }: { icon: string; className?: string | undefined }) {
  const I = ICONS[icon] ?? Puzzle;
  return <I className={className} />;
}

export function ConnectorIcon({ id, className }: { id: string; className?: string | undefined }) {
  return <PluginIcon icon={CONNECTOR_ICONS[id] ?? "plug"} className={className} />;
}
