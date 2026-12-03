import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { PromptBox } from "@/components/b88/prompt-box";
import { Button } from "@/components/ui/button";
import { FEATURES } from "@/lib/features";
import { supabase } from "@/integrations/supabase/client";
import { TemplateCard } from "@/components/b88/template-card";
import { isTemplateAvailable } from "@/lib/publishing";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Build88 — Turn your words into working apps" },
      { name: "description", content: "Describe your idea and Build88's AI builds the interface, data and logic in minutes. Publish in one click. No code required." },
      { property: "og:title", content: "Build88 — Turn your words into working apps" },
      { property: "og:description", content: "Describe it. Build88 builds it. Publish in one click." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const STEPS = [
  { n: "01", t: "Describe", d: "Tell Build88 what you need, like you'd explain it to a friend." },
  { n: "02", t: "Refine", d: "Chat to tweak features, style it, or switch to Discuss mode to think it through." },
  { n: "03", t: "Publish", d: "One click and your app is live on a shareable link, ready for users." },
];

function Home() {
  const { data: templates } = useQuery({
    queryKey: ["templates", "home"],
    queryFn: async () => {
      const { data, error } = await supabase.from("templates").select("id,name,description,category,price_label,uses,author_name,html").eq("price_label", "Free").order("uses", { ascending: false }).limit(3);
      if (error) throw error;
      return (data ?? []).filter((t) => isTemplateAvailable(t.price_label));
    },
  });
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="relative overflow-hidden bg-ocean">
        <div className="absolute inset-0 grid-lines [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" aria-hidden />
        <div className="relative mx-auto max-w-5xl px-5 pb-24 pt-20 text-center md:pt-28">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/60 px-4 py-1.5 text-xs text-muted-foreground backdrop-blur">
            <span className="size-1.5 rounded-full bg-primary" /> AI app builder · no code required
          </span>
          <h1 className="mx-auto mt-6 max-w-4xl text-5xl font-bold leading-[1.02] md:text-7xl">
            If you can describe it, <span className="text-gradient">you can build it.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
            Type your idea in plain words. Build88 turns it into a working app in minutes and puts it online with one click.
          </p>
          <div className="mt-10"><PromptBox /></div>
          <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {["Cloud data plugin", "Team access controls", "Live in one click"].map((x) => (
              <span key={x} className="flex items-center gap-1.5"><Check className="size-4 text-primary" />{x}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-widest text-primary">Everything included</p>
          <h2 className="mt-3 text-4xl font-bold md:text-5xl">We handle the technology. You focus on the idea.</h2>
        </div>
        <div className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="group bg-background p-7 transition hover:bg-surface">
              <div className="flex size-11 items-center justify-center rounded-xl bg-surface-2 text-primary transition group-hover:bg-gradient-primary group-hover:text-primary-foreground">
                <f.icon className="size-5" />
              </div>
              <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-surface/40">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-24 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n}>
              <span className="font-mono text-5xl font-medium text-gradient">{s.n}</span>
              <h3 className="mt-4 text-2xl font-semibold">{s.t}</h3>
              <p className="mt-2 text-muted-foreground">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-primary">Community templates</p>
            <h2 className="mt-3 text-4xl font-bold">Start from something great</h2>
          </div>
          <Button variant="glass" asChild><Link to="/templates">Browse all <ArrowRight /></Link></Button>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {(templates ?? []).map((t) => <TemplateCard key={t.id} t={t} />)}
        </div>
      </section>

      <section className="px-5 pb-24">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] border border-border bg-ocean px-6 py-16 text-center shadow-glow">
          <h2 className="text-4xl font-bold md:text-5xl">Your next app is one sentence away.</h2>
          <p className="mx-auto mt-4 max-w-lg text-muted-foreground">Free to start. No credit card. No setup.</p>
          <Button variant="hero" size="xl" className="mt-8" asChild><Link to="/auth" search={{ mode: "signup" }}>Start building free <ArrowRight /></Link></Button>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
