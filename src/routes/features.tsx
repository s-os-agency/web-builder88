import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { FEATURES } from "@/lib/features";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "Features — Builder88" },
      { name: "description", content: "AI chat with Build and Discuss modes, one-click publishing, styling tools, integrations, automations and analytics." },
      { property: "og:title", content: "Builder88 features" },
      { property: "og:description", content: "Everything you need to go from idea to live app." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Features,
});

const MODES = [
  { t: "Build mode", d: "Describe a change and Builder88 rewrites the app live: new screens, data, logic and styling. Every change is saved as a version you can restore." },
  { t: "Discuss mode", d: "Brainstorm, ask questions and plan before anything changes. When you're ready, send the idea to Build mode with one tap." },
];

function Features() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="bg-ocean">
        <div className="mx-auto max-w-4xl px-5 py-20 text-center">
          <h1 className="text-5xl font-bold md:text-6xl">From idea to live app, <span className="text-gradient">instantly.</span></h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">One place to build, style, publish and grow your app.</p>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-5 px-5 py-16 md:grid-cols-2">
        {MODES.map((m) => (
          <div key={m.t} className="rounded-3xl border border-border bg-surface p-8 shadow-card">
            <span className="rounded-full bg-gradient-primary px-3 py-1 text-xs font-semibold text-primary-foreground">{m.t}</span>
            <p className="mt-5 text-lg leading-relaxed">{m.d}</p>
          </div>
        ))}
      </section>
      <section className="mx-auto max-w-6xl space-y-4 px-5 pb-24">
        {FEATURES.map((f, i) => (
          <div key={f.title} className="flex flex-col gap-4 rounded-2xl border border-border p-6 md:flex-row md:items-center">
            <span className="font-mono text-sm text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
            <f.icon className="size-6 text-primary" />
            <h3 className="text-xl font-semibold md:w-80">{f.title}</h3>
            <p className="flex-1 text-muted-foreground">{f.text}</p>
          </div>
        ))}
        <div className="pt-8 text-center"><Button variant="hero" size="xl" asChild><Link to="/auth" search={{ mode: "signup" }}>Try it free</Link></Button></div>
      </section>
      <SiteFooter />
    </div>
  );
}
