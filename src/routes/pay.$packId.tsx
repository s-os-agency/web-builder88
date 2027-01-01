import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, CreditCard, Loader2, Lock, Share2 } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { Button } from "@/components/ui/button";
import { packById } from "@/lib/credit-packs";
import { fetchWalletSummary, startPackCheckout, type ProviderFlags } from "@/lib/billing-client";

export const Route = createFileRoute("/pay/$packId")({
  head: () => ({
    meta: [
      { title: "Secure Checkout — Builder88" },
      { name: "description", content: "Complete your Builder88 credit pack purchase securely with Ziina or PayPal." },
      { property: "og:title", content: "Builder88 Secure Credit Checkout" },
      { property: "og:description", content: "Pay with Ziina (AED) or PayPal (USD). Credits verified by provider confirmation." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: PayPage,
});

function PayPage() {
  const { packId } = Route.useParams();
  const pack = packById(packId);
  const [providers, setProviders] = useState<ProviderFlags>({ ziina: false, paypal: false, ziinaTest: false, paypalSandbox: false });
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    void fetchWalletSummary().then((w) => setProviders(w.providers)).catch(() => undefined);
  }, []);

  async function buy(provider: "ziina" | "paypal") {
    if (!pack) return;
    setBusy(provider);
    try {
      window.location.href = await startPackCheckout(pack.id, provider);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start checkout.");
      setBusy(null);
    }
  }

  if (!pack) {
    return (
      <div className="min-h-screen"><SiteHeader />
        <div className="mx-auto max-w-md px-5 py-24 text-center">
          <h1 className="text-2xl font-bold">Pack not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">This payment link doesn't match an active Builder88 credit pack.</p>
          <Button variant="hero" className="mt-6" asChild><Link to="/pricing">Browse credit packs</Link></Button>
        </div><SiteFooter />
      </div>
    );
  }

  const priceLabel = providers.ziina && providers.paypal ? `${(pack.priceAedFils / 100).toFixed(0)} AED (Ziina) or $${(pack.priceUsdCents / 100).toFixed(2)} (PayPal)` : "Choose an available payment method below";

  return (
    <div className="min-h-screen bg-ocean"><SiteHeader />
      <section className="mx-auto max-w-lg px-5 py-16">
        <div className="rounded-3xl border border-border bg-surface p-7 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-primary"><Lock className="size-3.5" /> Shareable payment link</div>
          <h1 className="mt-3 text-3xl font-bold">{pack.name}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{pack.tagline}</p>
          <div className="mt-5 rounded-2xl border border-border bg-background p-4">
            <div className="text-3xl font-bold">{pack.credits.toLocaleString()} <span className="text-base font-normal text-muted-foreground">credits</span></div>
            <div className="mt-1 text-xs text-primary">{pack.approx}</div>
            <div className="mt-3 text-sm font-semibold">{priceLabel}</div>
          </div>

          <div className="mt-6 space-y-3">
            <Button variant="hero" size="lg" className="w-full justify-between" disabled={busy !== null || !providers.ziina} onClick={() => void buy("ziina")}>
              <span className="flex items-center gap-2">{busy === "ziina" ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />} Pay with Ziina</span>
              <span>{providers.ziina ? `${(pack.priceAedFils / 100).toFixed(2)} AED` : "Not configured"}</span>
            </Button>
            <Button variant="outline" size="lg" className="w-full justify-between" disabled={busy !== null || !providers.paypal} onClick={() => void buy("paypal")}>
              <span className="flex items-center gap-2">{busy === "paypal" ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />} Pay with PayPal</span>
              <span>{providers.paypal ? `$${(pack.priceUsdCents / 100).toFixed(2)} USD` : "Not configured"}</span>
            </Button>
            {providers.ziinaTest && <p className="text-center text-xs text-primary">Ziina test mode is ON — test cards only, no real charge.</p>}
            {(!providers.ziina || !providers.paypal) && <p className="text-center text-xs text-muted-foreground">A method marked "Not configured" needs its API key added to the server environment variables.</p>}
          </div>

          <ul className="mt-6 space-y-2 text-xs text-muted-foreground">
            <li className="flex gap-2"><Check className="size-3.5 shrink-0 text-primary" /> One-time payment — no automatic renewals.</li>
            <li className="flex gap-2"><Check className="size-3.5 shrink-0 text-primary" /> Credits are applied only after server-side confirmation with {pack.kind === "gift" ? "your payment provider, then your gift card is issued" : "Ziina or PayPal"}.</li>
            <li className="flex gap-2"><Check className="size-3.5 shrink-0 text-primary" /> Keep this browser open after returning from checkout so we can link your wallet.</li>
          </ul>

          <button type="button" onClick={() => { void navigator.clipboard.writeText(window.location.href).then(() => toast.success("Payment link copied")); }} className="mt-6 flex w-full items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <Share2 className="size-3" /> Copy this payment link
          </button>
        </div>
      </section>
    <SiteFooter /></div>
  );
}
