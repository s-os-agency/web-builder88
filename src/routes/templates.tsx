import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { TemplateCard, type TemplateRow } from "@/components/b88/template-card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/templates")({
  head: () => ({
    meta: [
      { title: "Templates — Build88" },
      { name: "description", content: "Ready-to-use app templates built by the Build88 community. Remix them or sell your own." },
      { property: "og:title", content: "Build88 community templates" },
      { property: "og:description", content: "Jumpstart your next app with a community template." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Templates,
});

function Templates() {
  const [cat, setCat] = useState("All");
  const navigate = useNavigate();
  const { data = [] } = useQuery({
    queryKey: ["templates", "all"],
    queryFn: async () => (await supabase.from("templates").select("id,name,description,category,price_label,uses,author_name,html").order("uses", { ascending: false })).data ?? [],
  });
  const cats = ["All", ...new Set(data.map((t) => t.category))];

  async function use(t: TemplateRow) {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { navigate({ to: "/auth", search: { redirect: "/templates" } }); return; }
    const { data: p, error } = await supabase.from("projects").insert({ owner_id: u.user.id, name: t.name, description: t.description, html: t.html }).select("id").single();
    if (error || !p) { toast.error("Could not copy the template"); return; }
    await supabase.from("project_versions").insert({ project_id: p.id, html: t.html, prompt: `Started from template: ${t.name}` });
    await supabase.rpc("bump_template_uses", { _tid: t.id });
    navigate({ to: "/build/$id", params: { id: p.id }, search: {} });
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="bg-ocean px-5 py-20 text-center">
        <h1 className="text-5xl font-bold md:text-6xl">Community templates</h1>
        <p className="mx-auto mt-4 max-w-lg text-lg text-muted-foreground">Pick one, make it yours. Publish your own from any app's dashboard.</p>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-12">
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <button key={c} onClick={() => setCat(c)} className={`rounded-full border px-4 py-1.5 text-sm transition ${cat === c ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>{c}</button>
          ))}
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.filter((t) => cat === "All" || t.category === cat).map((t) => (
            <TemplateCard key={t.id} t={t} action={<Button variant="hero" className="mt-4 w-full" onClick={() => use(t)}>Use template</Button>} />
          ))}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
