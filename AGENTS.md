<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Build88 architecture
- App emails use the managed `sendTemplateEmail` helper from feature-specific server code, with event-derived idempotency keys; why: delivery, suppression and unsubscribe handling belong to the managed service, not a local queue or generic send endpoint.
- Initial Build/Plan/Goal selections use `firstPrompt` and the builder's existing command handler; why: first-page requests must follow the same plan-only and goal execution paths as chat commands.
- AI generation streams from the server route `/api/generate`, which verifies the bearer token and project edit rights itself; why: server routes skip server-fn middleware.
- Custom open-weight model streaming (DeepSeek V4.1 Flash 1214 and Kimi K3.1 Pro) lives in `src/lib/builder-models.server.ts` with client-safe labels/choices in `src/lib/builder-models.ts`; when a custom choice is unavailable `/api/generate` falls back to the Lovable gateway (`gpt-6-astra`) and reports the serving engine via `x-builder88-model-used`.
- Generated apps render only through `sandboxHtml()` in iframes without `allow-same-origin`; why: srcdoc would otherwise inherit the app origin and its login session.
- Project access goes through the `project_role` / `can_view_project` / `can_edit_project` SQL helpers; why: one place for owner + teammate rules.
- Public apps are read via the `get_public_app` and `log_app_view` functions only; why: no anonymous read access to the projects table.
- Generated apps reach Build88 only through `window.Build88` (injected by `sandboxHtml`) → parent `attachBridge` → `/api/public/bridge` and `/api/public/upload`; why: the opaque-origin iframe holds no session, so the parent forwards calls and the server checks the app's enabled plugins per action.
- Live bridge calls resolve the app by slug (published + public only); preview calls need a teammate's bearer token; why: anonymous visitors must only reach public apps.
- Keep the parent iframe bridge in an SSR-importable module, with browser operations called only from effects; why: TanStack rejects SSR-reachable `*.client.*` filenames during publishing.
- Slack/Google use per-user App User Connectors with encrypted connection keys in `app_user_connections` (server-only, service role); integrations run as `integrations.connected_by`; why: each maker authorizes their own account and keys never reach browsers.
- `integrations` rows are written only by server functions; why: `connected_by` must be pinned to the verified caller.
- Uploaded files live in the private `build88-files` bucket at `<project>/<assets|uploads>/<uuid>-<name>` and are served by `/api/public/files/$` with nosniff + CSP sandbox, inline only for safe types; why: public buckets are blocked and uploads must never run script on the Build88 origin.
- Slash commands, goal plans and built-in skills/plugins are plain data in `src/lib/commands.ts`, `skills.ts`, `plugins.ts`; AI instructions are assembled in `src/lib/prompt.ts`; why: one testable place for what the AI and the chat understand.
- Scheduled automations run from an hourly backend schedule calling `/api/public/cron/automations` (cron secret); why: no in-process timers on workers.
- Assistants (MCP) reach Build88 at /mcp with tools in src/lib/mcp/ and OAuth consent at /.lovable/oauth/consent; why: outside AI clients act as the signed-in user under RLS.
- Template availability is decided by `src/lib/publishing.ts` and all gallery paths use it; why: only free remixes have a real fulfillment path until payment checkout exists.
- Apply `PUBLISHING_CHECKLIST.md` before declaring release readiness, recording runtime evidence separately from source inspection; why: successful compilation alone does not verify real feature fulfillment.
- Builder apps, chats and versions are stored per visitor in browser storage via `src/lib/local-db.ts` (Supabase-like API), and `/api/generate` takes plugins/skills from the request without sign-in; why: the owner chose no sign-in with browser-only apps.
