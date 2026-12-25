import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type TemplateCheckoutResult =
  | { ok: true; url: string }
  | { ok: false; error: string };
export type TemplateClaimResult =
  | { ok: true; name: string; description: string; html: string }
  | { ok: false; error: string };

/** Paid fulfillment remains unavailable until a verified Neon-backed checkout exists. */
export const startTemplateCheckout = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ templateId: z.string().uuid(), origin: z.string().url() }).parse(d))
  .handler(async (): Promise<TemplateCheckoutResult> => ({
    ok: false,
    error: "Paid template checkout is temporarily unavailable. Free templates can still be remixed.",
  }));

/** Never release paid source without an implemented, verified checkout record. */
export const claimTemplatePurchase = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ intentId: z.string().min(4).max(100) }).parse(d))
  .handler(async (): Promise<TemplateClaimResult> => ({
    ok: false,
    error: "Paid template fulfillment is temporarily unavailable.",
  }));
