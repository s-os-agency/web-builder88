import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Build88" },
      { name: "description", content: "Start free. Upgrade when your app takes off." },
      { property: "og:title", content: "Build88 pricing" },
      { property: "og:description", content: "Start free. Upgrade when your app takes off." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pricing,
});

const PLANS = [
  { n: "Starter", p: "$0", d: "For trying ideas", f: ["3 apps", "Build & Discuss chat", "Publish to share links", "Community templates"] },
  { n: "Pro", p: "$25", d: "For makers shipping real apps", f: ["Unlimited apps", "Custom domains", "Analytics + AI insights", "Automations & integrations", "Sell templates"], hot: true },
  { n: "Team", p: "$60", d: "For teams building together", f: ["Everything in Pro", "Unlimited teammates", "Roles & access control", "Priority support"] },
];

function Pricing() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="bg-ocean px-5 py-20 text-center">
        <h1 className="text-5xl font-bold md:text-6xl">Simple pricing</h1>
        <p className="mt-4 text-lg text-muted-foreground">Start free. Upgrade when your app takes off.</p>
      </section>
      <section className="mx-auto grid max-w-6xl gap-5 px-5 py-16 md:grid-cols-3">
        {PLANS.map((p) => (
          <div key={p.n} className={`rounded-3xl border p-8 ${p.hot ? "border-primary bg-surface shadow-glow" : "border-border bg-surface/50"}`}>
            <h3 className="text-xl font-semibold">{p.n}</h3>
            <p className="text-sm text-muted-foreground">{p.d}</p>
            <p className="mt-6 font-display text-5xl font-bold">{p.p}<span className="text-base font-normal text-muted-foreground">/mo</span></p>
            <ul className="mt-6 space-y-3 text-sm">
              {p.f.map((x) => <li key={x} className="flex gap-2"><Check className="size-4 text-primary" />{x}</li>)}
            </ul>
            <Button variant={p.hot ? "hero" : "glass"} className="mt-8 w-full" asChild><Link to="/auth" search={{ mode: "signup" }}>Get started</Link></Button>
          </div>
        ))}
      </section>
      <SiteFooter />
    </div>
  );
}
