# Builder88 — Qwen portability branch

This branch changes the **generation route only** from Lovable AI Gateway to an owner-configured canonical S-Omni gateway (or explicitly configured Ollama Qwen endpoint). It preserves the existing modes, prompt, skills, reference images, and text streaming. No fallback to Lovable.

## Runtime configuration
- Preferred canonical runtime: [s-omni-model](https://github.com/s-os-agency/s-omni-model/tree/13a3997722c93f9f0a25607406a28c95bb8be67c/s-agency/model-assets/runtime). Set `S_OMNI_BASE_URL` to the existing approved HTTPS gateway and `S_OMNI_BEARER_TOKEN` to its existing scoped token in the server secret store. The adapter verifies model `Qwen/Qwen2.5-Omni-7B` and its pinned revision; it does not fall back if the gateway rejects a request.
- The current canonical worker has a 512-token output limit, 16,000-character input limit, PNG/JPEG only, and returns a single response. Chat can use this bounded contract; full HTML generation is not validated and may require a longer-output inference worker. GPU loading and end-to-end runtime are not yet verified. Do not expose the raw loopback worker.
- Alternative explicitly configured Ollama route (only if no S-Omni gateway is configured):
- `OLLAMA_BASE_URL`: existing private/reachable Ollama service base URL (not /api/chat).
- `OLLAMA_MODEL`: exact installed Qwen model tag with required capabilities. For image workflows it must support vision.
- `OLLAMA_API_KEY`: optional secret if the existing gateway requires a bearer token. Never put in client code or repo.
- Existing Supabase auth/storage endpoints remain required until the Neon-backed data API and authentication are reconciled. Neon database existence alone does not replace these APIs.
- Configure Google OAuth on the existing authentication service and register the actual production redirect URL. No new credentials or domains created here.

## Experience changes
Public previews remain accessible; first generation requires authenticated account. Draft text is retained in this browser for sign-in. Browser app records are namespaced by account identity, with legacy guest storage left intact; these are **not** yet server-synced user spaces. Visitors see a limited template gallery and a sign-in link to see more. Existing signed-in publishing workflow remains.

## Deployment gate
Run the original project build/test commands on the target host. Verify Google sign-in and sign-out, distinct account spaces, public browse and template access, authenticated generate round trip against exact Qwen model, stop/abort, error handling, and actual database/storage migration. Do not publish before these pass. No live endpoint or production data tested in this branch. 
