import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/b88/logo";

type Details = { client?: { name?: string; redirect_uri?: string } | null; scope?: string; redirect_url?: string; redirect_to?: string; user?: { email?: string } | null };
type Res = { data: Details | null; error: { message: string } | null };
type OAuthApi = {
  getAuthorizationDetails: (id: string) => Promise<Res>;
  approveAuthorization: (id: string) => Promise<Res>;
  denyAuthorization: (id: string) => Promise<Res>;
};
const oauth = () => (supabase.auth as unknown as { oauth: OAuthApi }).oauth;

const SCOPE_LABEL: Record<string, string> = { openid: "Confirm who you are", email: "Share your email address", profile: "Share your basic profile" };

export const Route = createFileRoute("/.lovable/oauth/consent")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({ authorization_id: typeof s["authorization_id"] === "string" ? s["authorization_id"] : "" }),
  head: () => ({ meta: [
    { title: "Connect an assistant — Builder88" },
    { name: "description", content: "Approve or deny an AI assistant's access to your Builder88 account." },
    { property: "og:title", content: "Connect an assistant to Builder88" },
    { property: "og:description", content: "Approve access to your Builder88 apps." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("This link is missing its authorization request.");
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth", search: { redirect: location.pathname + location.searchStr } });
  },
  loader: async ({ location }) => {
    const id = new URLSearchParams(location.search).get("authorization_id") ?? "";
    const { data, error } = await oauth().getAuthorizationDetails(id);
    if (error) throw new Error(error.message);
    const immediate = data?.redirect_url ?? data?.redirect_to;
    if (immediate && !data?.client) throw redirect({ href: immediate });
    const { data: u } = await supabase.auth.getUser();
    return { details: data, email: u.user?.email ?? "" };
  },
  component: Consent,
  pendingComponent: () => <Shell><p className="text-muted-foreground">Loading request…</p></Shell>,
  errorComponent: ({ error }) => (
    <Shell><h1 className="text-2xl font-bold">This request can't be opened</h1>
      <p className="mt-2 text-muted-foreground">{error instanceof Error ? error.message : String(error)}. It may have expired — start connecting again from your assistant.</p></Shell>
  ),
});

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-background px-6"><div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 shadow-glow"><Logo /><div className="mt-6">{children}</div></div></main>;
}

function Consent() {
  const { details, email } = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const client = details?.client?.name ?? "An assistant";
  const scopes = (details?.scope ?? "openid email profile").split(/\s+/).filter(Boolean);
  let host = "";
  try { host = details?.client?.redirect_uri ? new URL(details.client.redirect_uri).host : ""; } catch { host = ""; }

  async function decide(approve: boolean) {
    setBusy(true); setError(null);
    const { data, error } = approve ? await oauth().approveAuthorization(authorization_id) : await oauth().denyAuthorization(authorization_id);
    const target = data?.redirect_url ?? data?.redirect_to;
    if (error || !target) { setBusy(false); setError(error?.message ?? "No response from sign-in service. Try again."); return; }
    window.location.href = target;
  }

  return (
    <Shell>
      <h1 className="text-2xl font-bold">Connect {client} to Builder88</h1>
      <p className="mt-2 text-muted-foreground">{client} will be able to use your Builder88 apps as you: list them, read their details and start new ones.</p>
      <div className="mt-5 space-y-2 rounded-xl border border-border p-4 text-sm">
        {email && <p>Signed in as <span className="font-medium">{email}</span></p>}
        {host && <p className="text-muted-foreground">Returns to {host}</p>}
        <ul className="mt-2 space-y-1">{scopes.map((s) => <li key={s} className="flex gap-2"><ShieldCheck className="size-4 text-primary" />{SCOPE_LABEL[s] ?? `Additional permission requested: ${s}`}</li>)}</ul>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">This does not bypass your app permissions; it only reaches apps you can already open.</p>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <div className="mt-6 flex gap-3">
        <Button variant="hero" className="flex-1" disabled={busy} onClick={() => decide(true)}>Approve</Button>
        <Button variant="outline" className="flex-1" disabled={busy} onClick={() => decide(false)}>Cancel connection</Button>
      </div>
    </Shell>
  );
}
