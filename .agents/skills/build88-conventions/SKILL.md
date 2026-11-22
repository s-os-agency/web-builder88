---
name: build88-conventions
description: Conventions for extending the Build88 AI app builder (TanStack Start + Lovable Cloud). Use when changing the builder, AI generation, publishing, dashboard tabs, templates, sandboxed previews or the deep-ocean design system.
---

# Build88 conventions

## Architecture
- AI generation streams from the server route `src/routes/api/generate.ts` (Lovable AI Gateway SDK, `streamResponse`). The client sends the Supabase bearer token manually; the route verifies the user and calls the `can_edit_project` RPC before streaming.
- Build mode must return one short sentence, a full ```html document, then `SUGGESTIONS:` with 3 `- ` lines. Discuss mode never returns code. Parsing lives in `src/lib/html.ts` (covered by `src/test/html.test.ts`) — update the test when the reply format changes.
- The client (not the server) persists chat messages, project html and a `project_versions` row after each successful build. Every build = a restorable version.

## Security rules
- Generated apps ALWAYS render via `sandboxHtml()` from `src/lib/sandbox.ts` in iframes with `sandbox="allow-scripts ..."` and NEVER `allow-same-origin` (srcdoc would inherit the Build88 origin and read the auth session). The shim replaces localStorage and mirrors data to the parent via postMessage; call `listenSandboxStorage()` on pages that host previews.
- Access is per project via SQL helpers `project_role`, `can_view_project`, `can_edit_project` (owner or `project_members` row matched by JWT email). Reuse them in new RLS policies.
- Public apps are read only through `get_public_app(slug)` and views logged via `log_app_view` (security definer); never add anon SELECT on `projects`.

## Design
- Deep ocean palette tokens in `src/styles.css` (oklch); fonts Space Grotesk (display) + DM Sans (body). Use semantic classes (`bg-surface`, `bg-ocean`, `text-gradient`, `shadow-glow`) and Button variants `hero` / `glass`; no raw color classes.
- Dashboard tabs live in `src/routes/_authenticated/dashboard.$id.tsx` as a `TABS` array + one component per tab wrapped in `Card`.

## Simulated features (v1)
Integrations, automation runs, custom-domain DNS and template payments only store state; say so if the user asks whether they really run.
