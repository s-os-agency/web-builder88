export type CreditPack = {
  id: string;
  name: string;
  credits: number;
  priceUsdCents: number;
  priceAedFils: number;
  kind: "topup" | "gift";
  tagline: string;
  approx: string;
  badge?: string;
  featured?: boolean;
};

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: "spark",
    name: "Starter Pack",
    credits: 1000,
    priceUsdCents: 1000,
    priceAedFils: 3600,
    kind: "topup",
    tagline: "Try Builder88 on DeepSeek Flash — great for first apps and daily edits.",
    approx: "≈ 200 DeepSeek builds or 1,000 Discuss chats",
  },
  {
    id: "pro",
    name: "Pro Pack",
    credits: 3000,
    priceUsdCents: 2500,
    priceAedFils: 9200,
    kind: "topup",
    tagline: "For regular builders mixing DeepSeek speed with Kimi K3.1 Pro power.",
    approx: "≈ 600 DeepSeek builds or 120 Kimi Pro builds",
    badge: "Most popular",
    featured: true,
  },
  {
    id: "studio",
    name: "Studio Pack",
    credits: 8000,
    priceUsdCents: 6000,
    priceAedFils: 22000,
    kind: "topup",
    tagline: "High-volume building, Motion Sites and heavy /goal projects.",
    approx: "≈ 1,600 DeepSeek builds or 320 Kimi Pro builds",
    badge: "Best value",
  },
  {
    id: "gift-card",
    name: "Invitation Gift Card",
    credits: 1000,
    priceUsdCents: 1000,
    priceAedFils: 3600,
    kind: "gift",
    tagline: "You receive a gift card code and a beautiful shareable invitation link for someone else (or yourself).",
    approx: "1,000 gift credits · redeemable within 12 months",
    badge: "Giftable",
  },
];

export const REFERRAL_BONUS_CREDITS = 300;
export const STARTER_FREE_CREDITS = 30;
export const REFERRAL_WINDOW_HOURS = 24;

export function packById(id: string): CreditPack | undefined {
  return CREDIT_PACKS.find((p) => p.id === id);
}

/** Credit cost preview used before generation starts. */
export function estimateGenerationCredits(choice: string, mode: "build" | "discuss" | "goal"): number {
  if (choice === "kimi-k3.1-pro") return mode === "discuss" ? 5 : 25;
  if (choice === "gpt-6-astra") return mode === "discuss" ? 3 : 10;
  if (mode === "discuss") return 1;
  return 5;
}
