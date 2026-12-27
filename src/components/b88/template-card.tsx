import { Users } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { sandboxHtml } from "@/lib/sandbox";
import { formatPrice } from "@/lib/publishing";

export type TemplateRow = { id: string; name: string; description: string; category: string; price_label: string; uses: number; author_name: string; html: string; price_fils?: number | null; currency?: string; sourceUrl?: string };

export function TemplateCard({ t, action }: { t: TemplateRow; action?: React.ReactNode }) {
  return (
    <div className="group overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition hover:-translate-y-1 hover:shadow-glow">
      <div className="relative h-48 overflow-hidden bg-background">
        <iframe title={t.name} srcDoc={sandboxHtml(t.html, `tpl_${t.id}`)} sandbox="allow-scripts" tabIndex={-1} className="pointer-events-none absolute left-0 top-0 h-[200%] w-[200%] max-w-none origin-top-left scale-50 border-0" />
        <span className="absolute right-3 top-3 rounded-full bg-background/80 px-2.5 py-1 text-xs font-semibold backdrop-blur">{t.price_fils ? formatPrice(t.price_fils, t.currency ?? "AED") : t.price_label}</span>
      </div>
      <div className="p-5">
        <p className="font-mono text-[11px] uppercase tracking-widest text-primary">{t.category}</p>
        <h3 className="mt-1 text-lg font-semibold">{t.name}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>{t.author_name}{t.sourceUrl && <> · <a className="text-primary hover:underline" href={t.sourceUrl} target="_blank" rel="noreferrer">Source</a></>}</span>
          <span className="flex items-center gap-1" title="Template uses"><Users className="size-3.5" />{t.uses} uses</span>
        </div>
        {action ?? <Link to="/templates" className="mt-4 block text-sm font-medium text-primary">Use template →</Link>}
      </div>
    </div>
  );
}
