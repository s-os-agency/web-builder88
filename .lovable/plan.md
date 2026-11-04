# Build88 — AI app builder

A polished, working platform where people describe an app in words and Build88 generates a live single-page HTML/JS app they can preview, refine via chat, style, publish to a shareable link, and manage from a dashboard. Deep ocean look (#071a24 / #0e3445 / teal #38e1c4 / #e8f4f2).

## Pages

1. **Home (/)** — marketing landing: big prompt box ("If you can describe it, you can build it"), feature sections, template strip, sign-up call to action. Typing a prompt and pressing Build takes you to sign-in, then straight into the builder with that idea.
2. **Features, Templates, Pricing** — separate public pages describing chat modes, integrations, automations, analytics; templates gallery.
3. **Sign in / Sign up** — email + Google.
4. **Projects (/projects)** — your apps as cards with thumbnail, status (draft/live), New app button.
5. **Builder (/build/:id)** — the core:
   - Left: AI chat with **Build mode** (applies changes, streams code) and **Discuss mode** (brainstorm only, no changes). Suggested next steps chips after each reply.
   - Right: live preview frame of the generated app, device toggle (desktop/tablet/phone), code view, version history (restore previous versions).
   - Top bar: Style panel (colors, fonts, layout preset, reference image upload that the AI uses), Publish button.
6. **Public app page (/a/:slug)** — the published generated app, fullscreen, shareable.
7. **App dashboard (/projects/:id/settings)** with tabs:
   - Overview + **Analytics** (views, visitors, chart) with AI-written insights.
   - **Team** — invite teammates by email, roles (owner/editor/viewer).
   - **Access** — public/private toggle.
   - **Domain** — custom domain field with setup instructions (saved, not live-wired).
   - **Integrations** — Google Workspace, Slack, etc. as connect cards (simulated connection state).
   - **Automations** — create scheduled or on-change rules (stored and listed; simulated runs log).
8. **Templates marketplace (/templates)** — community templates, "Use template" clones into your projects, "Publish as template" from your own app (with optional price label; no real payments).

## What's real vs simulated
- Real: AI generation and chat, saved projects/versions, accounts, publishing to share links, visibility, team invites (stored), view analytics, AI insights, templates cloning.
- Simulated in v1: third-party integration connections, automation execution, custom domain DNS, template sales payments.

## Technical details
- Lovable Cloud: auth (email + Google), tables: profiles, projects (html, style settings, visibility, slug), project_versions, chat_messages (one conversation per project), project_members, invites, page_views, automations, integrations, templates. RLS per owner/member; public read for live public projects and templates.
- AI via Lovable AI Gateway SDK in server functions, streaming responses; Build mode returns full HTML document wrapped in markers, saved as new version; Discuss mode text only.
- Preview rendered in sandboxed iframe (srcdoc); public page logs a view via server function.
- Reference image uploads in Cloud storage, sent to the model as image input.
- Fonts: Space Grotesk + DM Sans; tokens in styles.css; mobile-friendly layouts throughout.
