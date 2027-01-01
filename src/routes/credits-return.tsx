import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Copy, Loader2, XCircle } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { Button } from "@/components/ui/button";
import { InviteCardArt } from "@/components/b88/invite-card-art";
import { fetchOrderStatus, type OrderStatus } from "@/lib/billing-client";

type Search = { provider?: string; order?: string; cancelled?: string; failed?: string; intent?: string };

export const Route = createFileRoute("/credits-return")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    ...(typeof s["provider"] === "string" ? { provider: s["provider"] } : {}),
    ...(typeof s["order"] === "string" ? { order: s["order"] } : {}),
    ...(typeof s["cancelled"] === "string" ? { cancelled: s["cancelled"] } : {}),
    ...(typeof s["failed"] === "string" ? { failed: s["failed"] } : {}),
    ...(typeof s["intent"] === "string" ? { intent: s["intent"] } : {}),
  }),
  head: () => ({ meta: [{ title: "Payment confirmation — Builder88" }, { name: "robots", content: "noindex" }] }),
  component: CreditReturn,
});

function CreditReturn() {
  const s = Route.useSearch();
  const [order, setOrder] = useState<OrderStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  async function checkOnce() {
    if (!s.order) return;
    try {
      const o = await fetchOrderStatus(s.order);
      setOrder(o);
      setError(null);
      if (o.status === "paid") setChecking(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check payment status.");
    }
  }

  useEffect(() => {
    if (s.cancelled || s.failed || !s.order) { setChecking(false); return; }
    let stopped = false;
    let attempts = 0;
    const tick = async () => {
      if (stopped) return;
      await checkOnce();
      attempts++;
      if (attempts >= 30) { setChecking(false); return; }
      setTimeout(() => { if (!stopped) void tick(); }, 4000);
    };
    void tick();
    return () => { stopped = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.order, s.cancelled, s.failed]);

  async function copy(text: string, msg: string) {
    try { await navigator.clipboard.writeText(text); toast.success(msg); } catch { toast.error("Couldn't copy — select and copy manually."); }
  }

  return (
    <div className="min-h-screen"><SiteHeader />
      <section className="mx-auto max-w-xl px-5 py-16">
        {s.cancelled || s.failed ? (
          <div className="rounded-3xl border border-border bg-surface p-8 text-center">
            <XCircle className="mx-auto size-12 text-muted-foreground" />
            <h1 className="mt-4 text-2xl font-bold">{s.cancelled ? "Checkout cancelled" : "Payment didn't complete"}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{s.cancelled ? "No charge was made and no credits were added." : "Your payment provider reported a failure. You were not charged."}</p>
            <Button variant="hero" className="mt-6" asChild><Link to="/pricing">Back to credit packs</Link></Button>
          </div>
        ) : order?.status === "paid" ? (
          order.kind === "gift" && order.giftCode ? (
            <div className="space-y-6">
              <div className="rounded-3xl border border-primary/30 bg-surface p-6 text-center">
                <CheckCircle2 className="mx-auto size-11 text-primary" />
                <h1 className="mt-3 text-2xl font-bold">Your Gift Invitation Card is ready!</h1>
                <p className="mt-1 text-sm text-muted-foreground">Payment verified by {order.provider === "ziina" ? "Ziina" : "PayPal"}. Send the card link below to someone — they redeem it once into their own wallet.</p>
              </div>
              <InviteCardArt kind="gift" code={order.giftCode} highlight={`${order.credits.toLocaleString()} credits`} subtitle="Redeem at builder88.io — one claim per card. Valid 12 months." />
              <div className="flex flex-col gap-2.5">
                <Button variant="hero" onClick={() => void copy(order.giftLink ? `${window.location.origin}${order.giftLink}` : "", "Gift card link copied! Send it to your friend.")}><Copy className="size-4" /> Copy shareable gift link</Button>
                <div className="flex gap-2.5">
                  <Button variant="glass" className="flex-1" onClick={() => void copy(order.giftCode!, "Code copied")}>Copy code</Button>
                  <Button variant="outline" className="flex-1" asChild><Link to="/invite/$code" params={{ code: order.giftCode }}>Open poster</Link></Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-primary/35 bg-surface p-8 text-center shadow-glow">
              <CheckCircle2 className="mx-auto size-12 text-primary" />
              <h1 className="mt-4 text-3xl font-bold">Payment confirmed</h1>
              <p className="mt-2 text-muted-foreground">+{order.credits.toLocaleString()} credits added for {order.packName}.</p>
              {order.bonusCredits ? <p className="mt-2 inline-flex rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">+{order.bonusCredits} invitation bonus unlocked — your inviter got a bonus too!</p> : null}
              <div className="mt-5 text-lg">New balance: <strong className="text-primary">{order.balance.toLocaleString()} credits</strong></div>
              <div className="mt-6 flex justify-center gap-3">
                <Button variant="hero" asChild><Link to="/projects">Start building</Link></Button>
                <Button variant="glass" asChild><Link to="/credits">View wallet</Link></Button>
              </div>
            </div>
          )
        ) : (
          <div className="rounded-3xl border border-border bg-surface p-8 text-center">
            <Loader2 className={`mx-auto size-11 ${checking ? "animate-spin text-primary" : "text-muted-foreground"}`} />
            <h1 className="mt-4 text-2xl font-bold">{checking ? `Confirming payment with ${s.provider === "paypal" ? "PayPal" : "Ziina"}…` : "Still waiting for confirmation"}</h1>
            <p className="mt-2 text-sm text-muted-foreground">We check directly with the payment provider before adding a single credit. This page updates automatically.</p>
            {error && <p className="mt-3 text-xs text-destructive">{error}</p>}
            <div className="mt-6 flex justify-center gap-3">
              <Button variant="hero" onClick={() => { setChecking(true); void checkOnce(); }}>Check payment now</Button>
              <Button variant="glass" asChild><Link to="/credits">Go to wallet</Link></Button>
            </div>
          </div>
        )}
      </section>
    <SiteFooter /></div>
  );
}
