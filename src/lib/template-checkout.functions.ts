import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Starts a Ziina checkout for a premium template; price always comes from the database. */
export const startTemplateCheckout = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ templateId: z.string().uuid(), origin: z.string().url() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createIntent } = await import("./ziina.server");
    const { data: t } = await supabaseAdmin.from("templates").select("id,name,price_fils,currency").eq("id", data.templateId).maybeSingle();
    if (!t || !t.price_fils) throw new Error("This template is not for sale.");
    const back = `${new URL(data.origin).origin}/templates`;
    const intent = await createIntent({
      amount: t.price_fils, currency: t.currency, message: `Builder88 template: ${t.name}`,
      successUrl: `${back}?paid={PAYMENT_INTENT_ID}`, cancelUrl: `${back}?checkout=cancelled`, failureUrl: `${back}?checkout=failed`,
    });
    const { error } = await supabaseAdmin.from("template_purchases").insert({ intent_id: intent.id, template_id: t.id });
    if (error || !intent.redirect_url) throw new Error("Could not start checkout. Please try again.");
    return { url: intent.redirect_url, intentId: intent.id };
  });

/** Returns the template's code only once Ziina confirms that exact checkout was paid. */
export const claimTemplatePurchase = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ intentId: z.string().min(4).max(100) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getIntent, isPaidFor } = await import("./ziina.server");
    const { data: p } = await supabaseAdmin.from("template_purchases").select("template_id").eq("intent_id", data.intentId).maybeSingle();
    if (!p) return { ok: false as const, error: "We couldn't find this checkout." };
    const { data: t } = await supabaseAdmin.from("templates").select("id,name,description,price_fils,currency").eq("id", p.template_id).maybeSingle();
    if (!t?.price_fils) return { ok: false as const, error: "This template is no longer available." };
    const intent = await getIntent(data.intentId);
    if (!isPaidFor(intent, { amount: t.price_fils, currency: t.currency })) return { ok: false as const, error: "Payment isn't complete yet." };
    const { data: src } = await supabaseAdmin.from("template_sources").select("html").eq("template_id", t.id).maybeSingle();
    if (!src) return { ok: false as const, error: "Template files are missing." };
    return { ok: true as const, name: t.name, description: t.description, html: src.html };
  });
