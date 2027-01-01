import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listApps from "./tools/list-apps";
import getApp from "./tools/get-app";
import createApp from "./tools/create-app";
import listCreditPacks from "./tools/list-credit-packs";
import createPaymentLink from "./tools/create-payment-link";

// Vite inlines the stable ref; the published SUPABASE_URL may be a proxy.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "sketch-to-launch-studio",
  title: "Sketch To Launch Studio",
  version: "0.1.0",
  instructions: "Tools for Builder88: list your apps, see an app's status and history, and start new apps.",
  auth: auth.oauth.issuer({ issuer: `https://${projectRef}.supabase.co/auth/v1`, acceptedAudiences: "authenticated" }),
  tools: [listApps, getApp, createApp, listCreditPacks, createPaymentLink],
});
