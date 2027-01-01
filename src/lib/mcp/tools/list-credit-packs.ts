import { defineTool } from "@lovable.dev/mcp-js";
import { CREDIT_PACKS } from "../../credit-packs";

export default defineTool({
  name: "list_credit_packs",
  title: "List credit packs",
  description: "List Builder88 credit packs, gift invitation cards, credit rates and shareable payment page links.",
  inputSchema: {},
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async () => {
    const packs = CREDIT_PACKS.map((p) => ({
      id: p.id, name: p.name, credits: p.credits,
      price_usd: `$${(p.priceUsdCents / 100).toFixed(2)}`, price_aed: `${(p.priceAedFils / 100).toFixed(2)} AED`,
      kind: p.kind, approx: p.approx, payment_page_url: `https://builder88.io/pay/${p.id}`,
    }));
    const lines = packs.map((p) => `${p.name} (${p.id}): ${p.credits} credits — ${p.price_usd} or ${p.price_aed} — ${p.payment_page_url}`);
    return {
      content: [{ type: "text", text: lines.join("\n") + "\n\nRates: DeepSeek build 5 credits (discuss 1), Kimi K3.1 Pro build 25 credits (discuss 5). To create a direct checkout link for the signed-in user, call create_payment_link." }],
      structuredContent: { packs },
    };
  },
});
