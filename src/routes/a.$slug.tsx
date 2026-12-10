import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { LogoMark } from "@/components/b88/logo";
import { sandboxHtml, listenSandboxStorage } from "@/lib/sandbox";
import { attachBridge } from "@/lib/bridge";

const getApp = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => d)
  .handler(async ({ data }) => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const sb = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
          h.set("apikey", key);
          return fetch(input, { ...init, headers: h });
        },
      },
    });
    const { data: rows } = await sb.rpc("get_public_app", { _slug: data.slug });
    return rows?.[0] ?? null;
  });

export const Route = createFileRoute("/a/$slug")({
  loader: async ({ params }) => {
    const app = await getApp({ data: { slug: params.slug } });
    if (!app) throw notFound();
    return app;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.name} — made with Builder88` : "App unavailable — Builder88" },
      { name: "description", content: loaderData?.description || "An app built with Builder88." },
      { property: "og:title", content: loaderData?.name ?? "Builder88 app" },
      { property: "og:description", content: loaderData?.description || "An app built with Builder88." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  notFoundComponent: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center">
      <LogoMark className="size-12" />
      <h1 className="text-3xl font-bold">This app isn't available</h1>
      <p className="text-muted-foreground">It may be private or not published yet.</p>
      <Link to="/" className="text-primary">Build your own with Builder88 →</Link>
    </div>
  ),
  component: PublicApp,
});

function PublicApp() {
  const app = Route.useLoaderData();
  const { slug } = Route.useParams();
  const frameRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => listenSandboxStorage(), []);
  useEffect(() => attachBridge({ getFrame: () => frameRef.current, target: { slug } }), [slug]);
  useEffect(() => {
    let v = localStorage.getItem("b88_vid");
    if (!v) { v = crypto.randomUUID(); localStorage.setItem("b88_vid", v); }
    supabase.rpc("log_app_view", { _slug: slug, _visitor: v, _referrer: document.referrer || "" });
  }, [slug]);
  return (
    <div className="fixed inset-0">
      <iframe ref={frameRef} title={app.name} srcDoc={sandboxHtml(app.html ?? "", `pub_${slug}`)} sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads" className="h-full w-full border-0 bg-foreground" />
      <a href="/" className="fixed bottom-4 right-4 flex items-center gap-1.5 rounded-full border border-border bg-background/90 px-3 py-1.5 text-xs font-medium shadow-card backdrop-blur">
        <LogoMark className="size-4" /> Made with Builder88
      </a>
    </div>
  );
}
