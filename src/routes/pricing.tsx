import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Coins, Copy, CreditCard, Gift, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CREDIT_PACKS } from "@/lib/credit-packs";
import { billingAction, fetchWalletSummary, startPackCheckout, type WalletSummary } from "@/lib/billing-client";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Credit Packs & Invitation Cards — Builder88" },
      { name: "description", content: "One-time Builder88 credit packs and gift invitation cards. Pay securely with Ziina or PayPal — no subscription lock-in." },
      { property: "og:title", content: "Builder88 Credit Packs & Gift Cards" },
      { property: "og:description", content: "Build more with one-time credit packs or gift an invitation card. Powered by Ziina and PayPal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Pricing,
});

const INCLUDED = ["Build & Discuss chat", "App styling and version history", "Publishing to shareable links", "Free template remixes", "Cloud data plugins & skills", "Builder88 automation events"];

function Pricing() {
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [redeemCode, setRedeemCode] = useState("");
  const [redeemBusy, setRedeemBusy] = useState(false);

  async function refresh() {
    try { setWallet(await fetchWalletSummary()); } catch { setWallet(null); }
  }
  useEffect(() => { void refresh(); }, []);

  const providers = wallet?.providers ?? { ziina: false, paypal: false, ziinaTest: false, paypalSandbox: false };

  async function buy(packId: string, provider: "ziina" | "paypal") {
    const key = `${packId}:${provider}`;
    setBusyKey(key);
    try {
      const url = await startPackCheckout(packId, provider);
      window.location.href = url;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start checkout.");
      setBusyKey(null);
    }
  }

  async function copyPaymentLink(packId: string) {
    const url = `${window.location.origin}/pay/${packId}`;
    try { await navigator.clipboard.writeText(url); toast.success("Payment link copied"); } catch { window.prompt("Copy this payment link:", url); }
  }

  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    if (!redeemCode.trim()) return;
    setRedeemBusy(true);
    try {
      const r = await billingAction({ action: "redeem_gift", code: redeemCode.trim() });
      toast.success(`Redeemed! +${r["credits"]} credits added. New balance: ${r["balance"]}`);
      setRedeemCode("");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not redeem that code.");
    } finally {
      setRedeemBusy(false);
    }
  }

  const topups = CREDIT_PACKS.filter((p) => p.kind === "topup");
  const gift = CREDIT_PACKS.find((p) => p.kind === "gift")!;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="bg-ocean px-5 py-16 text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-medium text-primary"><Sparkles className="size-3.5" /> One-time packs · No auto-renewing subscriptions</div>
        <h1 className="mt-5 text-4xl font-bold md:text-6xl">Credit packs & invitation cards</h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground md:text-lg">Pay with <strong>Ziina</strong> in AED or <strong>PayPal</strong> in USD. Your credits land only after Ziina or PayPal confirms the payment to our server — never from a redirect alone.</p>
        {wallet?.billingReady && wallet.balance !== null && (
          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm">
            <Coins className="size-4 text-primary" /> Your balance: <strong className="text-primary">{wallet.balance.toLocaleString()}</strong> credits · <Link to="/credits" className="text-muted-foreground underline hover:text-foreground">Wallet & invites</Link>
          </div>
        )}
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="grid gap-6 md:grid-cols-3">
          {topups.map((p) => (
            <div key={p.id} className={`relative flex flex-col rounded-3xl border p-6 ${p.featured ? "border-primary bg-surface shadow-glow" : "border-border bg-surface/60"}`}>
              {p.badge && <span className="absolute -top-3 left-6 rounded-full bg-gradient-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground">{p.badge}</span>}
              <div className="text-lg font-semibold">{p.name}</div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-4xl font-bold tracking-tight">{p.credits.toLocaleString()}</span>
                <span className="text-sm text-muted-foreground">credits</span>
              </div>
              <p className="mt-2 text-xs font-medium text-primary">{p.approx}</p>
              <p className="mt-3 text-sm text-muted-foreground">{p.tagline}</p>

              <div className="mt-6 space-y-2.5 pt-2">
                <Button variant={p.featured ? "hero" : "glass"} className="w-full justify-between" disabled={busyKey !== null || !providers.ziina} onClick={() => void buy(p.id, "ziina")}>
                  <span className="flex items-center gap-2">{busyKey === `${p.id}:ziina` ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />} Ziina</span>
                  <span>{providers.ziina ? `${(p.priceAedFils / 100).toFixed(0)} AED` : "Setup pending"}</span>
                </Button>
                <Button variant="outline" className="w-full justify-between" disabled={busyKey !== null || !providers.paypal} onClick={() => void buy(p.id, "paypal")}>
                  <span className="flex items-center gap-2">{busyKey === `${p.id}:paypal` ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />} PayPal</span>
                  <span>{providers.paypal ? `$${(p.priceUsdCents / 100).toFixed(2)} USD` : "Setup pending"}</span>
                </Button>
                {providers.ziinaTest && providers.ziina && <p className="text-center text-[11px] text-primary">Ziina test mode is currently ON — no real card charges.</p>}
                <button type="button" onClick={() => void copyPaymentLink(p.id)} className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground hover:text-foreground">
                  <Copy className="size-3" /> Copy payment link (/pay/{p.id})
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Gift Invitation Card */}
        <div className="mt-12 grid items-center gap-8 rounded-3xl border border-primary/25 bg-ocean p-6 md:grid-cols-2 md:p-10">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary"><Gift className="size-4" /> Gift Invitation Card</div>
            <h2 className="mt-3 text-2xl font-bold md:text-3xl">Give someone {gift.credits.toLocaleString()} Builder88 credits</h2>
            <p className="mt-3 text-sm text-muted-foreground">{gift.tagline}</p>
            <ul className="mt-5 space-y-2 text-sm">
              <li className="flex gap-2"><Check className="size-4 shrink-0 text-primary" /> Delivered as a gorgeous invitation card page you can share on WhatsApp or X.</li>
              <li className="flex gap-2"><Check className="size-4 shrink-0 text-primary" /> Single-use code — the recipient clicks once to claim into their wallet.</li>
              <li className="flex gap-2"><Check className="size-4 shrink-0 text-primary" /> Valid for 12 months. Can only be minted after your payment clears.</li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button variant="hero" disabled={busyKey !== null || !providers.ziina} onClick={() => void buy(gift.id, "ziina")}>
                {busyKey === `${gift.id}:ziina` ? <Loader2 className="size-4 animate-spin" /> : null} Gift via Ziina · {providers.ziina ? `${(gift.priceAedFils / 100).toFixed(0)} AED` : "Setup pending"}
              </Button>
              <Button variant="glass" disabled={busyKey !== null || !providers.paypal} onClick={() => void buy(gift.id, "paypal")}>
                {busyKey === `${gift.id}:paypal` ? <Loader2 className="size-4 animate-spin" /> : null} Gift via PayPal · {providers.paypal ? `$${(gift.priceUsdCents / 100).toFixed(2)}` : "Setup pending"}
              </Button>
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6">
            <h3 className="font-semibold">Have a gift card code?</h3>
            <p className="mt-1 text-sm text-muted-foreground">Redeem a <code className="font-mono text-xs text-primary">GIFT-…</code> card into your wallet right here.</p>
            <form onSubmit={redeem} className="mt-4 space-y-3">
              <Input value={redeemCode} onChange={(e) => setRedeemCode(e.target.value.toUpperCase())} placeholder="GIFT-XXXX-XXXX" className="font-mono tracking-wider" aria-label="Gift card code" />
              <Button variant="hero" type="submit" className="w-full" disabled={redeemBusy || !redeemCode.trim()}>{redeemBusy ? "Redeeming…" : "Redeem into my wallet"}</Button>
            </form>
            <div className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
              <strong className="text-foreground">Kimi-style invitation bonus:</strong> share your own invitation card and when your friend buys their first pack within 24h, you both get <strong>+300 credits</strong>. <Link to="/credits" className="text-primary hover:underline">Find your invitation card →</Link>
            </div>
          </div>
        </div>

        <div className="mt-12 grid gap-6 rounded-2xl border border-border p-6 text-sm text-muted-foreground md:grid-cols-3">
          <div className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-primary" /><div><strong className="text-foreground">Real fulfillment, zero fakes.</strong><br />Credits are added by database transaction only after Ziina marks the intent <code className="text-xs">completed</code> or PayPal captures funds with <code className="text-xs">COMPLETED</code> status at the exact pack price.</div></div>
          <div><strong className="text-foreground">Clear credit rates.</strong><br />DeepSeek Flash: 5 credits per Build, 1 per Discuss/Plan. Kimi K3.1 Pro: 25 per Build, 5 per Discuss. Lovable GPT-6 Astra: 10 per Build. Builds that return nothing are automatically refunded.</div>
          <div><strong className="text-foreground">Terms & refunds.</strong><br />One-time purchases, not subscriptions. Paid pack credits never expire and have no cash value. Auto-refunded if the AI returns an empty response. Support via your workspace owner.</div>
        </div>

        <div className="mt-10 text-center text-sm text-muted-foreground">What's included in every app: <span className="inline-flex flex-wrap justify-center gap-x-4">{INCLUDED.map((i) => <span key={i} className="text-foreground">{i}</span>)}</span></div>
      </section>
      <SiteFooter />
    </div>
  );
}
