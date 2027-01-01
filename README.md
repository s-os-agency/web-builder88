> **Project showcase:** [Open the HTML front door](./showcase.html) — standalone source preview with Dubai clock.

# Builder88

build a fully AI-powered app builder that lets you create fully functional apps using just your words in minutes. No code required.

Build an app at the speed of thought: Type your idea in plain language and watch it transform into a working app, generating the frontend, backend, data models, and logic in real time. Build88 securely stores your app’s data, manages accounts and logins if you need them, and keeps everything running smoothly. No setup or infrastructure required - we handle the technology so you can focus on your ideas.

Manage your app anytime from the built-in dashboard. Invite teammates, track analytics and user activity, control access, set your app public or private, add a custom domain, and more.

From idea to live app, instantly: Go from concept to live app in seconds with one-click publishing. No complex deploy steps and without pipelines to manage. Your app is instantly shareable and ready for users. Share it with your community or customers and start getting users right away.

Design your app, your way: Shape the look and feel of your product with simple styling tools for colors, fonts, layouts, and reference images. 

Build smarter with the Build88 AI chat: Use chat modes to fine-tune your app as you build. The chat intelligent assistant understands your goal, uses the right tools automatically, and suggests useful next steps, from smart automation to pulling in data when needed.

Switch to Discuss Mode to brainstorm, clarify, and refine ideas before applying changes.

Powerful integrations with one click: Connect your app to the tools you already use (like Google Workspace, Slack, and more), without managing APIs or credentials.

Automations & workflows that run in the background: Schedule tasks or trigger actions when data changes. Our powerful automation turns your app into a living workflow, not just an interface.

Understand how your app is used: Track what matters with built-in analytics and get AI-powered suggestions and insights into user activity, so you can understand your audience and improve your app.

Browse ready-to-use developer templates and animated Motion Sites designs, then customize them for your app. Publish free templates for others to remix.

If you can describe it, you can build it

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://web-builder88.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/6b82c6d1-a786-4aaa-9e43-fa078d75df2b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## AI model routing (Builder88)

Chat generation (`/api/generate`) can run on open-weight Hugging Face models through standard OpenAI-compatible APIs, or on the built-in Lovable AI Gateway.

- **DeepSeek V4.1 Flash 1214** (`deepseek-ai/DeepSeek-V4.1-Flash-1214` on HF, Model Passport `S-MODEL-002` in `s-os-agency/s-models`): default workhorse for Build/Discuss/Goal.
  - Official DeepSeek API: set `DEEPSEEK_API_KEY` (uses model `deepseek-flash`, base `https://api.deepseek.com`).
- **Kimi K3.1 Pro** (`moonshotai/Kimi-K3.1-Pro` on HF, Model Passport `S-MODEL-003` in `s-os-agency/s-models`): pro/heavy-build lane and automatic backup.
  - Official Moonshot API: set `MOONSHOT_API_KEY` (or `KIMI_API_KEY`) (uses model `kimi-k3.1-pro`, base `https://api.moonshot.ai/v1`).
- **One-key option (Together AI)**: set `TOGETHER_API_KEY` instead of the direct keys above to route both models through Together AI. Direct keys take priority when present.
- **GPT-6 Astra (Lovable)**: existing default gateway. Used when the user selects it in the composer, or automatically when custom model keys are not set or all configured custom providers fail before streaming starts.

Reasoning settings by mode:
- Discuss: DeepSeek non-thinking for fast answers (on Together: `low` effort); Kimi `low` effort. Chain-of-thought (`reasoning_content`) is never forwarded to chat.
- Build: `low` effort for small tweaks and `/fix`; `high` effort for new apps. `/goal` planning uses `high` effort (never `max` by default).
- Optional overrides (server env): `BUILDER_DEFAULT_ENGINE` (`deepseek-flash` or `kimi-k3.1-pro`), `BUILDER_DEEPSEEK_EFFORT` (`low`/`high`/`max`), `BUILDER_KIMI_EFFORT` (`low`/`high`/`max`), `BUILDER_FALLBACK_TO_LOVABLE` (`false` to disable fallback to Lovable credits when custom providers fail).

**Where to put API keys (important):** this repository is public and has a tracked `.env` file. **Never paste secret model API keys into `.env` or any client file.** Add `DEEPSEEK_API_KEY` and `MOONSHOT_API_KEY` (or `TOGETHER_API_KEY`) as server-side secrets in the Lovable editor (Project Settings → Secrets / Cloud secrets) so they apply to `builder88.io` on publish. Commits to `main` sync to Lovable; publishing `builder88.io` still uses the Lovable Publish button.


## Credit packs, payment links, Ziina/PayPal checkout and invitation cards (Neon Postgres · no Supabase · no Cloudflare required)

- **Database: Neon Postgres only.** Set **one** environment variable — `DATABASE_URL` — to your Neon connection string (from Neon Dashboard → Connection Details, e.g. `postgresql://...neon.tech/neondb?sslmode=require`). Tables, indexes and atomic SQL functions live in `db/neon/001_credits.sql` and **create themselves automatically on first request** under a Postgres advisory lock (idempotent, safe to re-run). Billing uses direct SQL via `pg` (`src/lib/neon-db.server.ts`) — no Supabase client, no PostgREST, no `SUPABASE_SERVICE_ROLE_KEY`. Row Level Security is enabled and `PUBLIC` is revoked from all billing tables/functions; only the server's Neon database owner role can reach them.
- **Packs** (`src/lib/credit-packs.ts`): Spark `spark` ($10 / 36 AED, 1,000 credits), Pro `pro` ($25 / 92 AED, 3,000 credits), Studio `studio` ($60 / 220 AED, 8,000 credits), and Gift Invitation Card `gift-card` ($10 / 36 AED, 1,000 credits). Credit rates: DeepSeek Build 5 (Discuss 1), Kimi K3.1 Pro Build 25 (Discuss 5), GPT-6 Astra Build 10. Empty AI responses are auto-refunded.
- **Shareable payment links**: `/pay/<packId>` (e.g. `/pay/pro`, `/pay/spark`) — works on any device/browser and binds credits to the buyer's wallet. Pages: `/pricing`, `/credits` (wallet + invite card + owner tools), `/credits-return` (live payment confirmation), `/invite/<code>` (invitation/gift poster card).
- **Checkout security**: prices come only from the server catalog. Ziina verified via `GET /payment_intent/{id}` (`completed` + exact fils + currency). PayPal Orders v2 `CAPTURE` verified on `COMPLETED` capture + exact cents — never on `APPROVED`. Fulfillment is atomic and idempotent in Postgres (`b88_fulfill_credit_order`).
- **Webhooks**: `/api/public/webhooks/ziina` (HMAC `X-Hmac-Signature` when `ZIINA_WEBHOOK_SECRET` set + always re-verifies with Ziina API) and `/api/public/webhooks/paypal` (signature verified via PayPal API when `PAYPAL_WEBHOOK_ID` set + re-checks order). Even with no webhooks configured, `/credits-return` verifies directly with the provider.
- **Invitation cards**:
  - Personal `B88-XXXXXX` referral card per wallet: friend accepts once (first inviter, no self-invite); on friend's **first paid pack within 24h** both get **+300 bonus credits** atomically in Postgres.
  - Prepaid single-use `GIFT-XXXX-XXXX` cards (12-month validity) minted after verified payment or by the owner in `/credits` → **Owner tools** (protected by `B88_ADMIN_KEY`). Owner tools also register the Ziina webhook in 1 click.
- **MCP integration**:
  - Builder88 `/mcp` exposes `list_credit_packs` and `create_payment_link` (returns the shareable `/pay/<packId>` link — no Supabase OAuth required).
  - `.mcp.json` connects coding agents to Ziina's official docs MCP (`https://docs.ziina.com/mcp` — read-only docs; payments use Ziina's Payment Intents API) and Neon's official MCP (`https://mcp.neon.tech/mcp`).

### Running Builder88 without Cloudflare or Supabase (Neon + Node host)
`vite.config.ts` defaults to Nitro's `node-server` preset outside Lovable's sandbox, producing a standard Node server at `.output/server/index.mjs`. A root `Dockerfile`, `.dockerignore` and `railway.json` are included.

Deploy on **Railway** (or Render / Fly.io / any Docker VPS):
1. Create a project from the GitHub repo (`s-os-agency/web-builder88`) — Railway detects the `Dockerfile` automatically and runs `node .output/server/index.mjs` on `PORT`.
2. Set environment variables on the host (all secrets stay on the server — never in the public `.env` file):
   - `DATABASE_URL` = Neon pooled connection string
   - `PUBLIC_APP_ORIGIN` = `https://builder88.io` (once domain points to the new host)
   - Models: `DEEPSEEK_API_KEY`, `MOONSHOT_API_KEY` (or `TOGETHER_API_KEY`), and optionally Lovable gateway keys if you want GPT-6 Astra fallback (otherwise choose DeepSeek/Kimi)
   - Ziina: `ZIINA_API_KEY` (with `write_payment_intents` + `write_webhooks`), optional `ZIINA_TEST_MODE` (`"true"`), `ZIINA_WEBHOOK_SECRET`
   - PayPal: `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, optional `PAYPAL_SANDBOX` (`"true"`), `PAYPAL_WEBHOOK_ID`
   - Owner tools: `B88_ADMIN_KEY` (your private passphrase)
3. Point `builder88.io` DNS (registrar: Name.com) A/CNAME records to your new host, then click **Publish/Deploy**.
4. Open `https://builder88.io/credits` → **Owner tools** → **Register Ziina webhook** and save the returned `ZIINA_WEBHOOK_SECRET` in the host's environment variables.

Local Node run:
```sh
npm run build        # outputs Node server in .output/server/index.mjs
DATABASE_URL="postgresql://..." PORT=3000 npm start
```

**Security warning:** this repository is public and has a tracked `.env` file. Never put API keys or database passwords into `.env` — set them only in your host's environment variables.
