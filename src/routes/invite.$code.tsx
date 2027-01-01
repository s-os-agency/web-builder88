import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Clock, Copy, Gift, Loader2, Sparkles } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/b88/site-header";
import { Button } from "@/components/ui/button";
import { InviteCardArt } from "@/components/b88/invite-card-art";
import { billingAction, fetchWalletSummary, type WalletSummary } from "@/lib/billing-client";

type CardInfo = { ok: boolean; kind?: "gift" | "referral"; code?: string; credits?: number; label?: string; available?: boolean; rewardCredits?: number; windowHours?: number; error?: string };

export const Route = createFileRoute("/invite/$code")({
  head: () => ({
    meta: [
      { title: "You're invited to Builder88" },
      { name: "description", content: "Accept a Builder88 invitation card or redeem a Builder88 Gift Invitation Card." },
      { property: "og:title", content: "A Builder88 Invitation Card for you" },
      { property: "og:description", content: "Claim your invitation and unlock bonus credits on your first pack." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { code } = Route.useParams();
  const [info, setInfo] = useState<CardInfo | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [claimedBalance, setClaimedBalance] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    void fetch(`/api/billing/invite-card?code=${encodeURIComponent(code)}`)
      .then((r) => r.json() as Promise<CardInfo>)
      .then(setInfo)
      .catch(() => setInfo({ ok: false, error: "Couldn't load this invitation card." }));
    void fetchWalletSummary().then(setWallet).catch(() => undefined);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [code]);

  async function acceptInvite() {
    setBusy(true);
    try {
      await billingAction({ action: "bind_invite", code });
      const w = await fetchWalletSummary();
      setWallet(w);
      toast.success("Invitation accepted! Your 24-hour bonus window has started.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't accept invitation.");
    } finally { setBusy(false); }
  }

  async function redeemGift() {
    setBusy(true);
    try {
      const r = await billingAction({ action: "redeem_gift", code });
      setClaimedBalance(Number(r["balance"]));
      toast.success(`+${r["credits"]} credits added to your wallet!`);
      setInfo((prev) => (prev ? { ...prev, available: false } : prev));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't redeem gift card.");
    } finally { setBusy(false); }
  }

  const shareUrl = `${typeof window !== "undefined" ? window.location.origin : "https://builder88.io"}/invite/${encodeURIComponent(code)}`;
  const remainingMs = wallet?.referralExpiresAt ? new Date(wallet.referralExpiresAt).getTime() - now : 0;
  const remainText = remainingMs > 0 ? `${Math.floor(remainingMs / 3600000)}h ${Math.floor((remainingMs % 3600000) / 60000)}m ${Math.floor((remainingMs % 60000) / 1000)}s` : "window ended";
  const boundToThis = wallet?.boundInviterCode?.toUpperCase() === code.toUpperCase();
  const isOwn = wallet?.invitationCode?.toUpperCase() === code.toUpperCase();

  return (
    <div className="min-h-screen"><SiteHeader />
      <section className="bg-ocean px-5 py-14 text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-medium text-primary"><Sparkles className="size-3.5" /> A personal invitation from Builder88</div>
        <h1 className="mt-5 text-4xl font-bold md:text-5xl">{info?.kind === "gift" ? "A Gift Invitation Card" : "Your invitation card"}</h1>
      </section>

      <section className="mx-auto max-w-2xl space-y-6 px-5 py-10">
        {!info ? (
          <div className="flex justify-center py-16"><Loader2 className="size-8 animate-spin text-primary" /></div>
        ) : !info.ok ? (
          <div className="rounded-3xl border border-border bg-surface p-8 text-center">
            <h2 className="text-xl font-semibold">Card not found</h2>
            <p className="mt-2 text-sm text-muted-foreground">{info.error ?? "Double-check the link you were given."}</p>
            <Button variant="glass" className="mt-6" asChild><Link to="/credits">Redeem a code manually</Link></Button>
          </div>
        ) : info.kind === "gift" ? (
          <>
            <InviteCardArt kind="gift" code={info.code ?? code} highlight={`${(info.credits ?? 0).toLocaleString()} credits`} subtitle={info.label} footerNote="Single claim · Valid 12 months" />
            <div className="rounded-3xl border border-border bg-surface p-6 text-center">
              {claimedBalance !== null ? (
                <>
                  <h3 className="text-2xl font-bold">Redeemed into your wallet!</h3>
                  <p className="mt-2 text-muted-foreground">New balance: <strong className="text-primary">{claimedBalance.toLocaleString()}</strong> credits</p>
                  <Button variant="hero" className="mt-6" asChild><Link to="/projects">Start building</Link></Button>
                </>
              ) : info.available ? (
                <>
                  <p className="text-sm text-muted-foreground">Click below to claim this card into the wallet of this browser. Once claimed, the card code can't be used by anyone else.</p>
                  <Button variant="hero" size="lg" className="mt-5" disabled={busy} onClick={() => void redeemGift()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Gift className="size-4" />} Redeem {(info.credits ?? 0).toLocaleString()} credits</Button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">This gift card has already been claimed. If you just claimed it, check <Link to="/credits" className="text-primary underline">your wallet</Link>.</p>
              )}
            </div>
          </>
        ) : (
          <>
            <InviteCardArt kind="referral" code={info.code ?? code} highlight={`+${info.rewardCredits ?? 300} bonus credits for each of you`} subtitle="Accept the invitation and buy your first credit pack within the window to unlock both rewards." />
            <div className="rounded-3xl border border-border bg-surface p-6">
              {isOwn ? (
                <div className="text-center">
                  <h3 className="font-semibold">This is your own invitation card</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Share it with friends — when they buy their first pack within 24 hours, you both get +300 bonus credits.</p>
                </div>
              ) : boundToThis ? (
                <div className="text-center">
                  <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-1.5 text-xs font-medium text-primary"><Clock className="size-3.5" /> {wallet?.referralRewardClaimed ? "Bonus unlocked!" : `Time left: ${remainText}`}</div>
                  <p className="mt-3 text-sm text-muted-foreground">{wallet?.referralRewardClaimed ? "You and your inviter both received +300 credits." : "You're bound to this invitation. Buy any pack before the timer ends to get +300 bonus credits (and send +300 to your inviter)."}</p>
                  {!wallet?.referralRewardClaimed && <Button variant="hero" className="mt-5" asChild><Link to="/pricing">Choose a credit pack</Link></Button>}
                </div>
              ) : wallet?.boundInviterCode ? (
                <p className="text-center text-sm text-muted-foreground">This wallet is already linked to another invitation card ({wallet.boundInviterCode}). You can still redeem any Gift Invitation Card below.</p>
              ) : (
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">Accepting links this invitation card to this browser's wallet — free and instant.</p>
                  <Button variant="hero" size="lg" className="mt-4" disabled={busy} onClick={() => void acceptInvite()}>{busy ? "Accepting…" : "Accept invitation"}</Button>
                </div>
              )}
              <div className="mt-4 flex justify-center gap-3">
                <Button variant="glass" size="sm" onClick={() => { void navigator.clipboard.writeText(shareUrl); toast.success("Invitation link copied"); }}><Copy className="size-3.5" /> Copy link</Button>
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-surface/50 p-5 text-xs leading-relaxed text-muted-foreground">
              <strong className="text-foreground">Clear rules (no surprises):</strong>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>First inviter only: the first invitation card you bind stays linked to your wallet and can't be changed later. Self-invitations are not eligible.</li>
                <li>24-hour window: bonuses apply when the friend's first credit pack payment clears within 24 hours of accepting the invitation.</li>
                <li>First paid pack only: later packs, upgrades or repeat purchases don't generate extra referral bonuses.</li>
                <li>Credits only: rewards are added as Builder88 build credits and cannot be withdrawn, sold or exchanged for cash.</li>
              </ul>
            </div>
          </>
        )}
      </section>
    <SiteFooter /></div>
  );
}
