import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { useServerFn } from "@tanstack/react-start";
import { startTemplateCheckout, claimTemplatePurchase } from "@/lib/template-checkout.functions";
import { toast } from "sonner";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { TemplateCard, type TemplateRow } from "@/components/b88/template-card";
import { Button } from "@/components/ui/button";
import { neonClient } from "@/integrations/supabase/client";
import { BUILTIN_TEMPLATES, loadTemplateCatalog } from "@/lib/template-catalog";
import { createMyProject } from "@/lib/neon-projects";
import { formatPrice, isTemplateAvailable } from "@/lib/publishing";

export const Route = createFileRoute("/templates")({
  head: () => ({
    meta: [
      { title: "Templates — Builder88" },
      { name: "description", content: "Browse Builder88 templates and animated Motion Sites designs. Choose a model and customize it." },
      { property: "og:title", content: "Builder88 templates" },
      { property: "og:description", content: "Start your next app or animated website with a template." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: z.object({ paid: z.string().optional(), checkout: z.string().optional() }),
  component: Templates,
});

function Templates() {
  const [cat, setCat] = useState("All");
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    void neonClient.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
    const { data } = neonClient.auth.onAuthStateChange((_, session) => setUserId(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  const navigate = useNavigate();
  const { data = BUILTIN_TEMPLATES } = useQuery({
    queryKey: ["templates", "catalog"],
    queryFn: loadTemplateCatalog,
    placeholderData: BUILTIN_TEMPLATES,
    staleTime: 60_000,
    retry: false,
  });
  const cats = ["All", ...new Set(data.map((t) => t.category))];
  const search = Route.useSearch();
  const startCheckout = useServerFn(startTemplateCheckout);
  const claim = useServerFn(claimTemplatePurchase);
  const [buying, setBuying] = useState<string | null>(null);
  const claimed = useRef(false);

  async function copyIntoApps(name: string, description: string, html: string) {
    const { data: { user } } = await neonClient.auth.getUser();
    if (!user) { void navigate({ to: "/auth", search: { redirect: "/templates" } }); return; }
    let project: { id: string };
    try {
      project = await createMyProject({ name, description, html });
    } catch {
      toast.error("Could not save the template to your account.");
      return;
    }
    const { error: versionError } = await neonClient.from("project_versions").insert({ project_id: project.id, html, prompt: `Started from template: ${name}` });
    if (versionError) toast.error("The template was saved, but its first version could not be recorded.");
    await navigate({ to: "/build/$id", params: { id: project.id }, search: {} });
  }

  useEffect(() => {
    if (search.checkout === "cancelled") toast("Checkout cancelled — you weren't charged.");
    if (search.checkout === "failed") toast.error("The payment didn't go through. Please try again.");
    if (!search.paid || claimed.current) return;
    claimed.current = true;
    const intentId = search.paid;
    void claim({ data: { intentId } })
      .then((r) => {
        if (!r.ok) { toast.error(r.error); return; }
        toast.success("Payment received — your template is ready.");
        return copyIntoApps(r.name, r.description, r.html);
      })
      .catch(() => toast.error("We couldn't confirm your payment. Reload this page to try again."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.paid, search.checkout]);

  async function use(t: TemplateRow) {
    if (!userId) { void navigate({ to: "/auth", search: { redirect: "/templates" } }); return; }
    if (!isTemplateAvailable(t.price_label, t.price_fils)) { toast.error("This template has no available checkout"); return; }
    if (t.price_fils) {
      setBuying(t.id);
      try {
        const r = await startCheckout({ data: { templateId: t.id, origin: window.location.origin } });
        if (!r.ok) throw new Error(r.error);
        window.location.assign(r.url);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not start checkout");
        setBuying(null);
      }
      return;
    }
    await copyIntoApps(t.name, t.description, t.html);
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="bg-ocean px-5 py-20 text-center">
        <h1 className="text-5xl font-bold md:text-6xl">Templates</h1>
        <p className="mx-auto mt-4 max-w-lg text-lg text-muted-foreground">Choose a working app or an animated website, then make it yours.</p>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-12">
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <Button key={c} variant={cat === c ? "default" : "outline"} onClick={() => setCat(c)}>{c}</Button>
          ))}
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.filter((t) => cat === "All" || t.category === cat).map((t) => (
            <TemplateCard key={t.id} t={t} action={<Button variant="hero" className="mt-4 w-full" disabled={buying === t.id || !isTemplateAvailable(t.price_label, t.price_fils)} onClick={() => use(t)}>{!isTemplateAvailable(t.price_label, t.price_fils) ? "Checkout unavailable" : t.price_fils ? (buying === t.id ? "Opening checkout…" : `Buy for ${formatPrice(t.price_fils, t.currency ?? "AED")}`) : "Use template"}</Button>} />
          ))}
        </div>
        {!userId && <div className="mt-8 text-center"><Button variant="hero" onClick={() => void navigate({ to: "/auth", search: { redirect: "/templates" } })}>See more templates</Button></div>}
      </section>
      <SiteFooter />
    </div>
  );
}
