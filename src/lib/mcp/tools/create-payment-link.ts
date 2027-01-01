import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";

export default defineTool({
  name: "create_payment_link",
  title: "Create payment link",
  description: "Create a real Ziina (AED) or PayPal (USD) checkout payment link for a Builder88 credit pack or gift invitation card. Credits are added only after the provider confirms payment.",
  inputSchema: {
    packId: z.enum(["spark", "pro", "studio", "gift-card"]).describe("Credit pack ID from list_credit_packs."),
    provider: z.enum(["ziina", "paypal"]).describe("ziina charges in AED, paypal charges in USD."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  handler: async ({ packId, provider }, ctx) => {
    const uid = ctx.getUserId();
    if (!uid) throw new ToolError("Sign in with Builder88 OAuth to create a checkout link.");
    try {
      const { createPaymentLinkForUser } = await import("../../credits.server");
      const r = await createPaymentLinkForUser(uid, packId, provider);
      return {
        content: [{ type: "text", text: `Payment link (${provider}): ${r.checkoutUrl}\nOrder ID: ${r.orderId}\nCredits are added only after payment is verified with ${provider === "ziina" ? "Ziina" : "PayPal"}.` }],
        structuredContent: { checkout_url: r.checkoutUrl, order_id: r.orderId, provider },
      };
    } catch (e) {
      throw new ToolError(e instanceof Error ? e.message : "Could not create payment link.");
    }
  },
});
