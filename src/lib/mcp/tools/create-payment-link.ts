import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";

export default defineTool({
  name: "create_payment_link",
  title: "Create payment link",
  description: "Get a ready-to-share Builder88 payment link for a credit pack or gift invitation card. The buyer opens it and pays with Ziina (AED) or PayPal (USD) on their own device; credits are added only after verified payment.",
  inputSchema: {
    packId: z.enum(["spark", "pro", "studio", "gift-card"]).describe("Credit pack ID from list_credit_packs."),
    provider: z.enum(["ziina", "paypal"]).optional().describe("Preferred checkout method to highlight (ziina in AED, paypal in USD). Buyer still sees both."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  handler: async ({ packId, provider }) => {
    try {
      const { packPaymentPageUrl, providerFlags } = await import("../../credits.server");
      const flags = providerFlags();
      if (provider === "ziina" && !flags.ziina) throw new ToolError("Ziina isn't enabled on the server yet (set ZIINA_API_KEY).");
      if (provider === "paypal" && !flags.paypal) throw new ToolError("PayPal isn't enabled on the server yet (set PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET).");
      const origin = process.env["PUBLIC_APP_ORIGIN"]?.trim() || "https://builder88.io";
      const url = packPaymentPageUrl(packId, origin);
      return {
        content: [{ type: "text", text: `Shareable payment link: ${url}\nBuyer can pay with Ziina (AED) or PayPal (USD) on any device. Credits are added only after verified payment.` }],
        structuredContent: { payment_url: url, checkout_url: url, pack_id: packId, provider: provider ?? "both" },
      };
    } catch (e) {
      if (e instanceof ToolError) throw e;
      throw new ToolError(e instanceof Error ? e.message : "Could not create payment link.");
    }
  },
});
