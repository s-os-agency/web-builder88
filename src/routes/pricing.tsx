import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Builder88" },
      { name: "description", content: "Build and share apps with Builder88. No subscription checkout or paid upgrade is required." },
      { property: "og:title", content: "Builder88 pricing" },
      { property: "og:description", content: "Build and share apps without a Builder88 subscription checkout." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pricing,
});

const INCLUDED = ["Build & Discuss chat", "App styling and version history", "Publishing to shareable links", "Free community template remixes", "Team access controls", "App analytics"];

function Pricing() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="bg-ocean px-5 py-20 text-center">
        <h1 className="text-5xl font-bold md:text-6xl">Builder88 access</h1>
        <p className="mt-4 text-lg text-muted-foreground">No Builder88 subscription checkout is required.</p>
      </section>
      <section className="mx-auto max-w-3xl px-5 py-16">
        <h2 className="text-2xl font-semibold">Included in your account</h2>
        <ul className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          {INCLUDED.map((item) => <li key={item} className="flex gap-2"><Check className="size-4 shrink-0 text-primary" />{item}</li>)}
        </ul>
        <p className="mt-8 text-sm text-muted-foreground">AI generation and connected services depend on available workspace usage and service access. Builder88 does not currently sell subscriptions or paid templates.</p>
        <Button variant="hero" className="mt-8" asChild><Link to="/auth" search={{ mode: "signup" }}>Create your account</Link></Button>
      </section>
      <SiteFooter />
    </div>
  );
}
