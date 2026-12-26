import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import { LogoMark } from "@/components/b88/logo";
import { sandboxHtml, listenSandboxStorage } from "@/lib/sandbox";
import { attachBridge } from "@/lib/bridge";
import { neonSql } from "@/lib/neon-db.server";

type PublicAppRow = { name: string; description: string | null; html: string | null };

const getApp = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => d)
  .handler(async ({ data }) => {
    const rows = await neonSql()<PublicAppRow[]>`
      SELECT name, description, html FROM public.projects
      WHERE slug = ${data.slug} AND published = true AND visibility = 'public' AND html IS NOT NULL
      LIMIT 1
    `;
    return rows[0] ?? null;
  });

const logAppView = createServerFn({ method: "POST" })
  .inputValidator((d: { slug: string; visitor: string; referrer: string }) => d)
  .handler(async ({ data }) => {
    await neonSql()`
      INSERT INTO public.page_views (project_id, visitor_id, referrer)
      SELECT p.id, left(${data.visitor}, 64), left(${data.referrer}, 300)
      FROM public.projects p
      WHERE p.slug = ${data.slug} AND p.published = true AND p.visibility = 'public'
    `;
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
    void logAppView({ data: { slug, visitor: v, referrer: document.referrer || "" } }).catch(() => undefined);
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
