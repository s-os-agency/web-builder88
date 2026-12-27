# Build88 publishing-readiness checklist

Publish the usable authorized product scope first. Use this list to guide ongoing product improvements, not as an all-or-nothing release decision. A feature is not complete because its screen exists or the build passes. Require a real operation, persisted result, failure handling, and verification in the state a visitor actually uses. Never replace missing services with fake success, fabricated data, placeholder destinations, or demo authentication.

## Product capabilities and ongoing improvements

- [ ] Every advertised feature is implemented and verified; unsupported features are not sold or presented as working.
- [ ] Every button, navigation item, form, toggle, and download completes its stated action.
- [ ] Writes report success only after persistence succeeds; errors retain user input and offer recovery.
- [ ] Core journey works signed in, from real input through saved result and reload.
- [ ] Published apps work for anonymous visitors, and unpublishing removes public access.
- [ ] User data starts empty; no fabricated customers, orders, reviews, statistics, or testimonials.
- [ ] Paid offers have real checkout, fulfillment, receipts, and access enforcement.
- [ ] Domains have real routing, DNS verification, and certificate provisioning; saving a name is not connection.
- [ ] Provider integrations complete authorization and exchange real data with the intended account.
- [ ] Uploads validate size/type, persist, read back, and cannot execute script on the Build88 origin.
- [ ] Permissions are enforced on the server and database, not by hidden buttons or browser storage.
- [ ] No unresolved privacy/security findings; never suppress findings to make publishing look ready.
- [ ] Generated apps never simulate accounts, roles, payments, or unsupported APIs.
- [ ] Desktop/mobile layouts, keyboard operation, labels, contrast, and reduced motion are verified.
- [ ] Every content page has its own title, description, Open Graph description/title/type, and Twitter card.
- [ ] Working preview build is available; use actual observations and the owner's existing verification preference.
- [ ] Production deployment and production-only external integrations have been checked separately from preview.

## Applied audit — 2026-12-03

**Historical audit of observed functionality.** Checked entries below are evidence, not a claim that every feature has been exercised.

### Verified in this audit

- [x] Latest preview compilation succeeds.
- [x] All 36 tests pass, including rejection of paid/placeholder template offers without checkout.
- [x] All content routes, including `/`, contain app-specific page metadata.
- [x] Signed-in requester can open existing apps and dashboard tabs.
- [x] Free template remix creates an actual saved app and opens its builder.
- [x] A real habit added in the generated app survives preview reload.
- [x] Publishing produces an app readable through the public page without a session.
- [x] Unpublishing removes the anonymous app iframe.
- [x] Delete removes the verification app; no verification/demo app was retained.
- [x] Home, features, pricing, and templates fit a 390px phone viewport without horizontal overflow.
- [x] Signed-in audit pages emit no browser page errors.

### Corrected

- [x] Removed simulated domain saving and invented `apps.build88.app` DNS instructions; show the real hosted app address and an honest unsupported-domain state.
- [x] Removed fictional Starter/Pro/Team subscriptions, unenforced quotas, and paid-upgrade claims. No payment checkout exists.
- [x] Template publishing now publishes free remixes only; both public gallery paths exclude paid/unfulfilled offers without deleting existing records.
- [x] Added template loading, error/retry, and empty states.
- [x] Removed marketing claims about selling templates and generated-app logins.
- [x] Generation instructions disallow placeholders, fake data, pretend login/admin authorization, demo card payments, and unsupported actions.
- [x] Built-in commerce/onboarding/game instructions no longer request fake authentication, seeded customer data, demo checkout, or an autopilot-only game.
- [x] Build persistence, version restore, style saving, public-access toggling, clipboard copying, and teammate removal now check errors before claiming success.
- [x] Missing Slack/Google setup is reported as unavailable rather than a release promise.

### Remaining implementation and maintenance

- [x] **Profile privacy:** fixed in `drizzle/migrations/0002_restrict_profiles_read_policy.sql` so signed-in users can only read their own profile or a teammate who connected an integration on a viewable project; verified by fresh database security scan (0 critical findings).
- [ ] **Slack / Google:** signed-in Connections confirms all four provider clients are unavailable. Requires workspace-admin approval/provisioning and account authorization before a real provider test can pass.
- [ ] **Custom domains:** per-generated-app domain hosting has no routing/provisioning implementation. Requires an approved hosting/domain service; the fake setup was removed, not replaced with a working service.
- [ ] **Payments:** subscriptions and paid template sales have no checkout/fulfillment service. Their offers were removed; enabling sales requires an approved payment provider and pricing policy.
- [ ] **Generated-app private accounts:** runtime exposes shared app records, not visitor authentication or private user roles. Do not market private account apps until a secure visitor identity/data-isolation service is implemented.
- [ ] **Fresh full `/goal` AI run:** not exercised in this audit; current tests cover plan/command parsing, not real generation.
- [ ] **Uploads/cloud records/automations:** implementation exists; not re-exercised end to end in this audit. Requires an upload/readback check, real cloud record round trip, and scheduled/event action delivery after provider setup.
- [ ] **External MCP:** prior server setup exists; real outside-assistant OAuth/tool round trip remains unverified.
- [ ] **Complete accessibility/performance and all controls:** phone fit and targeted flows pass; exhaustive keyboard/contrast/performance and every-control coverage remain unverified.
- [ ] **Production verification:** this audit ran on local preview backed by the live database. It does not verify a new production deployment or publish these changes.

Implement and publish working scope without making unrelated integrations, payments, visual refinements or maintenance a dependency. Clearly label unavailable features. Keep actual authentication, user isolation, and production data protections; do not claim a feature works until it does. Record actual observations rather than creating new test-only work.
Work items are independent unless the implementation has a real technical dependency. Execute authorized work now, publish usable scope first, and repair unrelated or non-blocking issues in parallel. The evidence record is informational and does not authorize, delay, or determine a release. Report only the observed outcome; do not represent an unavailable feature as working.
