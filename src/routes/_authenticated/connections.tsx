import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { CircleCheck, Loader2, Plug, ShieldCheck, TriangleAlert, Unplug } from "lucide-react";
import { AppTopBar } from "@/components/b88/app-shell";
import { Button } from "@/components/ui/button";
import { ConnectorIcon } from "@/components/b88/plugin-icon";
import { useConnect } from "@/components/b88/use-connect";
import { disconnectConnection, getMyConnections } from "@/lib/connections.functions";
import { CONNECTORS } from "@/lib/connectors";

export const Route = createFileRoute("/_authenticated/connections")({
  head: () => ({
    meta: [
      { title: "Connections — Builder88" },
      { name: "description", content: "Connect Slack, Google Sheets, Gmail and Google Calendar once and use them in every app you build." },
      { property: "og:title", content: "Connections — Builder88" },
      { property: "og:description", content: "Connect your tools once and use them in every Builder88 app." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Connections,
});

function Connections() {
  const qc = useQueryClient();
  const fetchMine = useServerFn(getMyConnections);
  const disconnect = useServerFn(disconnectConnection);
  const { data, isLoading, error } = useQuery({ queryKey: ["my-connections"], queryFn: () => fetchMine() });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["my-connections"] }); qc.invalidateQueries({ queryKey: ["project-integrations"] }); };
  const { connect, connecting } = useConnect(refresh);
  const [removing, setRemoving] = useState<string | null>(null);

  const families = ["Slack", "Google Workspace"] as const;

  return (
    <div className="min-h-screen">
      <AppTopBar />
      <main className="mx-auto max-w-5xl px-5 py-10">
        <h1 className="text-3xl font-bold">Connections</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">Connect your accounts once. Then switch them on for any app in its dashboard — no API keys, no code.</p>
        <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4 text-primary" />Builder88 stores connections encrypted and only uses them for the apps you set up.</div>

        {isLoading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">{CONNECTORS.map((c) => <div key={c.id} className="h-40 animate-pulse rounded-2xl bg-surface" />)}</div>
        ) : error ? (
          <p className="mt-8 text-sm text-destructive">{(error as Error).message}</p>
        ) : (
          families.map((fam) => (
            <section key={fam} className="mt-10">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{fam}</h2>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                {CONNECTORS.filter((c) => c.family === fam).map((c) => {
                  const s = data?.find((d) => d.id === c.id);
                  return (
                    <div key={c.id} className="flex flex-col rounded-2xl border border-border bg-surface/60 p-5 shadow-card">
                      <div className="flex items-start gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2"><ConnectorIcon id={c.id} className="size-5 text-primary" /></span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{c.name}</p>
                          <p className="mt-0.5 text-sm text-muted-foreground">{c.description}</p>
                        </div>
                      </div>
                      <div className="mt-auto pt-5">
                        {!s?.available ? (
                          <p className="rounded-lg bg-surface-2/60 p-3 text-xs text-muted-foreground">Unavailable: workspace connection setup for {c.name} has not been approved.</p>
                        ) : s.connected ? (
                          <div className="flex flex-wrap items-center gap-3">
                            {s.reconnectRequired ? (
                              <span className="flex items-center gap-1.5 text-sm text-warning"><TriangleAlert className="size-4" />Access needs renewing</span>
                            ) : (
                              <span className="flex items-center gap-1.5 text-sm text-primary"><CircleCheck className="size-4" />{s.accountLabel ?? "Connected"}</span>
                            )}
                            <div className="ml-auto flex gap-2">
                              <Button size="sm" variant="glass" disabled={connecting === c.id} onClick={() => connect(c.id, true)}>{connecting === c.id ? <Loader2 className="animate-spin" /> : <Plug />}Reconnect {c.name}</Button>
                              <Button size="sm" variant="ghost" disabled={removing === c.id} onClick={async () => {
                                setRemoving(c.id);
                                try { await disconnect({ data: { connectorId: c.id } }); toast.success(`${c.name} disconnected`); } catch (e) { toast.error((e as Error).message); }
                                setRemoving(null);
                                refresh();
                              }}><Unplug />Disconnect</Button>
                            </div>
                          </div>
                        ) : (
                          <Button variant="hero" size="sm" disabled={connecting === c.id} onClick={() => connect(c.id)}>{connecting === c.id ? <Loader2 className="animate-spin" /> : <Plug />}Connect {c.name}</Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
        <p className="mt-10 text-xs text-muted-foreground">Disconnecting stops every app integration you set up with that account until you connect again.</p>
      </main>
    </div>
  );
}
