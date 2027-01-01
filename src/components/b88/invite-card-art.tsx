import { Sparkles } from "lucide-react";

export function InviteCardArt(props: { kind: "referral" | "gift"; code: string; highlight: string; subtitle?: string | undefined; footerNote?: string | undefined }) {
  const isGift = props.kind === "gift";
  return (
    <div className="relative overflow-hidden rounded-3xl border border-primary/35 bg-ocean p-6 text-foreground shadow-glow sm:p-8">
      <div className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-primary/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-16 size-56 rounded-full bg-primary/15 blur-3xl" />
      <svg viewBox="0 0 120 120" aria-hidden className="pointer-events-none absolute -right-4 top-6 size-28 opacity-60">
        <circle cx="60" cy="60" r="26" fill="none" stroke="currentColor" className="text-primary" strokeWidth="1.5" />
        <ellipse cx="60" cy="60" rx="52" ry="18" fill="none" stroke="currentColor" className="text-primary" strokeWidth="1" transform="rotate(-24 60 60)" />
        <circle cx="101" cy="42" r="4" fill="currentColor" className="text-primary" />
      </svg>
      <div className="relative flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-primary">
        <Sparkles className="size-3.5" />
        {isGift ? "Builder88 · Gift Invitation" : "Builder88 · Founding Circle"}
      </div>
      <div className="relative mt-6 text-xs uppercase tracking-wider text-muted-foreground">{isGift ? "Gift card code" : "Invitation code"}</div>
      <div className="relative mt-1 font-mono text-2xl font-bold tracking-wider sm:text-3xl">{props.code}</div>
      <div className="relative mt-5 inline-flex rounded-full bg-gradient-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">{props.highlight}</div>
      {props.subtitle && <p className="relative mt-4 max-w-md text-sm text-muted-foreground">{props.subtitle}</p>}
      <div className="relative mt-6 flex items-center justify-between border-t border-border/70 pt-4 text-[11px] text-muted-foreground">
        <span>builder88.io</span>
        <span>{props.footerNote ?? "Credits only · No cash value"}</span>
      </div>
    </div>
  );
}
