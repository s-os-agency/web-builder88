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


## Credit packs, payment links, Ziina/PayPal checkout and invitation cards

- **Packs** (defined in `src/lib/credit-packs.ts`): Starter `spark` ($10 / 36 AED, 1,000 credits), Pro `pro` ($25 / 92 AED, 3,000 credits), Studio `studio` ($60 / 220 AED, 8,000 credits), and a giftable Invitation Gift Card `gift-card` ($10 / 36 AED, 1,000 credits). Credit rates: DeepSeek Build 5 credits (Discuss 1), Kimi K3.1 Pro Build 25 (Discuss 5), GPT-6 Astra Build 10. Empty AI responses are refunded automatically via Postgres RPC.
- **Shareable payment links**: `/pay/<packId>` (for example `/pay/pro` or `/pay/spark`) — clean checkout pages you can paste into WhatsApp, Slack, X or an AI chat.
- **Checkout security**: prices come only from the server catalog; Ziina amounts are in base units (fils) and verified with Ziina `GET /payment_intent/{id}` (`status: "completed"` + exact amount/currency + settled amount when present). PayPal uses Orders v2 `CAPTURE` and fulfills only on `COMPLETED` capture at the exact price — never on `APPROVED`. Fulfillment is atomic and idempotent in Postgres RPC `b88_fulfill_credit_order`.
- **Webhooks**: `/api/public/webhooks/ziina` (HMAC-SHA256 `X-Hmac-Signature` verified when `ZIINA_WEBHOOK_SECRET` is set, and always re-verifies with Ziina API before crediting) and `/api/public/webhooks/paypal` (verifies signature via PayPal API when `PAYPAL_WEBHOOK_ID` is set and re-checks order with PayPal). Credits also verify on the `/credits-return` polling page even if webhooks are not configured.
- **Invitation cards & gift cards** (Kimi Moon Companion model):
  - Every wallet gets a personal invitation code `B88-XXXXXX` and poster page `/invite/<code>`. A friend who accepts binds once (first inviter only, no self-invites). When that friend's **first paid pack** clears within **24 hours**, both receive **+300 bonus credits** (enforced atomically in Postgres).
  - Paid gift cards (`gift-card` pack) or owner-minted gift codes (`GIFT-XXXX-XXXX`) redeem once into a wallet via `/invite/<code>` or `/credits`.
  - Owner tools live at the bottom of `/credits` and require the `B88_ADMIN_KEY` server secret: mint gift cards and register the Ziina webhook with one click (returns `ZIINA_WEBHOOK_SECRET` to save in secrets).
- **MCP integration**:
  - Builder88's `/mcp` server now exposes `list_credit_packs` and `create_payment_link` (creates a real Ziina/PayPal checkout URL for the OAuth-signed-in user).
  - `.mcp.json` links coding agents to Ziina's official documentation MCP (`https://docs.ziina.com/mcp`). Note: Ziina's MCP is a read-only docs server; money movement uses Ziina's official Payment Intents API.

### Database migration (required before selling packs)
Run/apply `supabase/migrations/20270102120000_builder88_credits.sql` (also mirrored at `drizzle/migrations/0004_builder88_credits.sql`). It is fully idempotent (`IF NOT EXISTS` / `CREATE OR REPLACE`), enables RLS with no public/anon policies, and grants all billing RPCs only to `service_role`. Until applied, Builder88 generation keeps working normally.

### Server secrets to add in Lovable Cloud (Project Settings → Secrets)
- Models: `DEEPSEEK_API_KEY`, `MOONSHOT_API_KEY` (or `TOGETHER_API_KEY` for both)
- Ziina: `ZIINA_API_KEY` (scope `write_payment_intents`; add `write_webhooks` for webhook registration); optional `ZIINA_TEST_MODE` (`"true"` for test cards only), `ZIINA_WEBHOOK_SECRET` (recommended)
- PayPal: `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`; optional `PAYPAL_SANDBOX` (`"true"` for sandbox) and `PAYPAL_WEBHOOK_ID`
- Owner / wallet controls: `B88_ADMIN_KEY` (long random passphrase for owner tools), `PUBLIC_APP_ORIGIN` (`https://builder88.io` recommended), optional `B88_BILLING_ENFORCEMENT` (`"false"` disables credit spending checks if you ever want free unlimited mode) and `B88_MAX_DAILY_FREE_CREDITS` (default `15000` = 500 starter wallets/day max).

**Security warning:** `.env` in this public repository is tracked by Git. Put secret API keys ONLY in Lovable Cloud Secrets — never in `.env`.
