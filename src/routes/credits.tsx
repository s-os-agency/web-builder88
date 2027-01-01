import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Coins, Copy, ExternalLink, Gift, Loader2, Plus, Sparkles, Users } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InviteCardArt } from "@/components/b88/invite-card-art";
import { billingAction, fetchWalletSummary, type WalletSummary } from "@/lib/billing-client";

export const Route = createFileRoute("/credits")({
  validateSearch: (s: Record<string, unknown>): { gift?: string } => (typeof s["gift"] === "string" ? { gift: s["gift"] } : {}),
  head: () => ({
    meta: [
      { title: "My Credits & Invitations — Builder88" },
      { name: "description", content: "Check your Builder88 credit balance, redeem gift cards, and share your personal invitation card." },
      { property: "og:title", content: "Builder88 Wallet & Invitations" },
      { property: "og:description", content: "Your credits, activity ledger and personal invitation card." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CreditsPage,
});

function CreditsPage() {
  const { gift } = Route.useSearch();
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [redeemCode, setRedeemCode] = useState(gift ?? "");
  const [busy, setBusy] = useState<string | null>(null);

  const [adminKey, setAdminKey] = useState("");
  const [mintCredits, setMintCredits] = useState(1000);
  const [mintCount, setMintCount] = useState(5);
  const [minted, setMinted] = useState<Array<{ id: string; code: string; credits: number }>>([]);
  const [webhookSecret, setWebhookSecret] = useState<string | null>(null);

  async function refresh() {
    try { setWallet(await fetchWalletSummary()); } catch { /* toast on action errors */ }
  }
  useEffect(() => { void refresh(); }, []);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try { await fn(); } catch (e) { toast.error(e instanceof Error ? e.message : "Action failed."); } finally { setBusy(null); }
  }

  function copy(text: string, msg: string) {
    void navigator.clipboard.writeText(text).then(() => toast.success(msg)).catch(() => toast.error("Couldn't copy."));
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "https://builder88.io";
  const inviterBonuses = (wallet?.invites ?? []).filter((i) => i.rewardUnlocked).length;

  return (
    <div className="min-h-screen"><SiteHeader />
      <section className="bg-ocean px-5 py-12">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs font-medium uppercase tracking-widest text-primary">Builder88 wallet</div>
              <h1 className="mt-2 text-4xl font-bold">Credits & invitations</h1>
            </div>
            <div className="flex gap-2">
              <Button variant="hero" asChild><Link to="/pricing"><Plus className="size-4" /> Get credit packs</Link></Button>
              <Button variant="glass" asChild><Link to="/projects">My apps</Link></Button>
            </div>
          </div>
          {!wallet ? (
            <div className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading your wallet…</div>
          ) : !wallet.billingReady ? (
            <div className="mt-8 rounded-2xl border border-border bg-surface p-6 text-sm text-muted-foreground">Your wallet database isn't connected yet. Add DATABASE_URL from Neon to the server's environment variables and refresh — the tables create themselves automatically.</div>
          ) : (
            <div className="mt-8 grid gap-6 lg:grid-cols-5">
              <div className="space-y-6 lg:col-span-3">
                <div className="rounded-3xl border border-primary/30 bg-surface p-6 shadow-glow">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground"><Coins className="size-4 text-primary" /> Available balance</div>
                  <div className="mt-2 text-5xl font-bold tracking-tight">{(wallet.balance ?? 0).toLocaleString()} <span className="text-lg font-normal text-muted-foreground">credits</span></div>
                  <p className="mt-2 text-xs text-muted-foreground">DeepSeek Build = 5 credits · Kimi K3.1 Pro Build = 25 credits · Discuss = 1 credit. Failed empty builds are automatically refunded.</p>
                </div>

                <div className="rounded-3xl border border-border bg-surface p-6">
                  <h2 className="flex items-center gap-2 font-semibold"><Gift className="size-4 text-primary" /> Redeem a gift card</h2>
                  <form className="mt-4 flex flex-col gap-2.5 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void run("redeem", async () => {
                    const r = await billingAction({ action: "redeem_gift", code: redeemCode });
                    toast.success(`+${r["credits"]} credits added!`);
                    setRedeemCode("");
                    await refresh();
                  }); }}>
                    <Input value={redeemCode} onChange={(e) => setRedeemCode(e.target.value.toUpperCase())} placeholder="GIFT-XXXX-XXXX" className="font-mono" aria-label="Gift card code" />
                    <Button variant="hero" type="submit" disabled={busy !== null || !redeemCode.trim()}>{busy === "redeem" ? "…" : "Redeem"}</Button>
                  </form>
                </div>

                {wallet.invitationCode && (
                  <div className="space-y-4">
                    <InviteCardArt kind="referral" code={wallet.invitationCode} highlight="+300 bonus credits on a friend's first pack" />
                    <div className="rounded-3xl border border-border bg-surface p-6">
                      <h2 className="flex items-center gap-2 font-semibold"><Users className="size-4 text-primary" /> Share your invitation card</h2>
                      <p className="mt-1 text-sm text-muted-foreground">Friends accept your card and buy their first pack within 24 hours — you both get +300 bonus credits. Rules apply (first friend purchase only).</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button variant="hero" size="sm" onClick={() => copy(`${origin}/invite/${wallet.invitationCode}`, "Invitation link copied — send it to a friend!")}><Copy className="size-3.5" /> Copy invite link</Button>
                        <Button variant="glass" size="sm" onClick={() => copy(wallet.invitationCode!, "Code copied")}>Copy code</Button>
                        <Button variant="outline" size="sm" asChild><Link to="/invite/$code" params={{ code: wallet.invitationCode }}><ExternalLink className="size-3.5" /> Open poster</Link></Button>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-3 text-center text-xs">
                        <div className="rounded-xl border border-border bg-background p-3"><div className="text-xl font-bold">{wallet.invites?.length ?? 0}</div><div className="text-muted-foreground">Friends accepted</div></div>
                        <div className="rounded-xl border border-border bg-background p-3"><div className="text-xl font-bold text-primary">{inviterBonuses}</div><div className="text-muted-foreground">Bonuses unlocked</div></div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-6 lg:col-span-2">
                <div className="rounded-3xl border border-border bg-surface p-6">
                  <h2 className="font-semibold">Recent activity</h2>
                  {!wallet.ledger?.length ? <p className="mt-4 text-sm text-muted-foreground">No activity yet. Your starter credits or purchases will appear here.</p> : (
                    <ul className="mt-4 divide-y divide-border">
                      {wallet.ledger.map((l, i) => (
                        <li key={i} className="flex items-center justify-between gap-3 py-3 text-sm">
                          <div className="min-w-0"><div className="truncate font-medium">{l.reason}</div><div className="text-xs text-muted-foreground">{new Date(l.created_at).toLocaleString()}</div></div>
                          <div className={`shrink-0 font-mono font-semibold ${l.delta > 0 ? "text-primary" : "text-muted-foreground"}`}>{l.delta > 0 ? `+${l.delta}` : l.delta}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <details className="rounded-2xl border border-border bg-surface/50 p-5 text-sm">
                  <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">Owner tools (mint gift cards / Ziina webhook)</summary>
                  <div className="mt-4 space-y-4">
                    <Input type="password" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} placeholder="B88_ADMIN_KEY passphrase" aria-label="Owner key" />
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-xs text-muted-foreground">Credits<select value={mintCredits} onChange={(e) => setMintCredits(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-foreground"><option value={500}>500</option><option value={1000}>1000</option><option value={3000}>3000</option></select></label>
                      <label className="text-xs text-muted-foreground">Cards<Input type="number" min={1} max={50} value={mintCount} onChange={(e) => setMintCount(Number(e.target.value))} className="mt-1" /></label>
                      <Button variant="hero" size="sm" className="mt-5" disabled={busy !== null || !adminKey} onClick={() => void run("mint", async () => {
                        const r = await billingAction({ action: "mint_gift_cards", adminKey, credits: mintCredits, count: mintCount });
                        setMinted((r["cards"] as Array<{ id: string; code: string; credits: number }>) ?? []);
                        toast.success("Gift cards minted!");
                      })}><Sparkles className="size-3.5" /> Mint</Button>
                    </div>
                    {minted.length > 0 && (
                      <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-border p-3">
                        {minted.map((m) => (
                          <div key={m.id} className="flex items-center justify-between text-xs"><span className="font-mono">{m.code} · {m.credits}c</span><button type="button" className="text-primary underline" onClick={() => copy(`${origin}/invite/${m.code}`, `Link for ${m.code} copied`)}>Copy link</button></div>
                        ))}
                      </div>
                    )}
                    <div className="border-t border-border pt-4">
                      <Button variant="glass" size="sm" disabled={busy !== null || !adminKey} onClick={() => void run("wh", async () => {
                        const r = await billingAction({ action: "register_ziina_webhook", adminKey });
                        if (r["webhookSecret"]) setWebhookSecret(String(r["webhookSecret"]));
                        toast.success("Ziina webhook registered!");
                      })}>Register Ziina webhook</Button>
                      <p className="mt-2 text-[11px] text-muted-foreground">Points Ziina payment notifications to <code className="text-xs">/api/public/webhooks/ziina</code>. Requires <code className="text-xs">write_webhooks</code> scope.</p>
                      {webhookSecret && <div className="mt-3 rounded-xl border border-primary/30 bg-background p-3 text-xs"><strong className="text-primary">Save in server environment variables as ZIINA_WEBHOOK_SECRET:</strong><div className="mt-1 break-all font-mono">{webhookSecret}</div></div>}
                    </div>
                  </div>
                </details>
              </div>
            </div>
          )}
        </div>
      </section>
    <SiteFooter /></div>
  );
}
