import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listApps from "./tools/list-apps";
import getApp from "./tools/get-app";
import createApp from "./tools/create-app";

// Vite inlines the isolated preview's Neon Auth issuer.
const authIssuer = import.meta.env["VITE_NEON_AUTH_URL"] ?? "https://neon-auth-unset.invalid";

export default defineMcp({
  name: "sketch-to-launch-studio",
  title: "Sketch To Launch Studio",
  version: "0.1.0",
  instructions: "Tools for Builder88: list your apps, see an app's status and history, and start new apps.",
  auth: auth.oauth.issuer({ issuer: authIssuer, acceptedAudiences: "authenticated" }),
  tools: [listApps, getApp, createApp],
});
