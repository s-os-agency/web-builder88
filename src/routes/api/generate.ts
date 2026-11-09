import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Body = {
  projectId: string;
  mode: "build" | "discuss";
  prompt: string;
  history: { role: "user" | "assistant"; content: string }[];
  currentHtml: string | null;
  style: { primary?: string; background?: string; font?: string; layout?: string; referenceImage?: string };
};

const BUILD_SYSTEM = `You are Build88, an expert product engineer and designer. You turn plain-language ideas into complete, polished, working single-file web apps.
Rules for BUILD mode:
- Reply with ONE short friendly sentence describing what you built or changed.
- Then output the COMPLETE app as a single \`\`\`html fenced block: a full <!doctype html> document with inline <style> and <script>. No external build steps. You may load Google Fonts and CDN libraries (e.g. Chart.js) via <script src> / <link>.
- The app must be fully functional: real interactions, forms, state, validation, empty states. Persist data in localStorage so it survives reloads. If accounts are needed, implement a local sign-up/sign-in flow stored in localStorage.
- Design must be pixel-perfect, modern, responsive (mobile first), accessible, with thoughtful spacing, typography and micro-interactions. Never use lorem ipsum; use realistic sample content.
- When editing an existing app, keep everything that works and apply the requested changes, then output the full updated document.
- End with a line "SUGGESTIONS:" followed by exactly 3 short next-step ideas, each on its own line starting with "- ".`;

const DISCUSS_SYSTEM = `You are Build88 in DISCUSS mode: a sharp product thinking partner. Brainstorm, ask clarifying questions, compare options and propose a plan. NEVER output code or HTML. Keep replies concise with short bullet lists.
End with a line "SUGGESTIONS:" followed by exactly 3 short follow-up prompts the user could send to Build mode, each on its own line starting with "- ".`;

export const Route = createFileRoute("/api/generate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization");
        if (!auth?.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
        const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
        const sb = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: auth, apikey: key } },
        });
        const { data: u } = await sb.auth.getUser(auth.slice(7));
        if (!u.user) return new Response("Unauthorized", { status: 401 });

        const body = (await request.json()) as Body;
        const { data: canEdit } = await sb.rpc("can_edit_project", { _pid: body.projectId });
        if (!canEdit) return new Response("Forbidden", { status: 403 });

        const s = body.style ?? {};
        const styleNotes = [
          s.primary && `Primary/brand color: ${s.primary}`,
          s.background && `Background color: ${s.background}`,
          s.font && `Font family: ${s.font} (load it from Google Fonts)`,
          s.layout && `Layout preference: ${s.layout}`,
        ].filter(Boolean).join("\n");

        const userText = [
          body.mode === "build" && body.currentHtml ? `CURRENT APP HTML:\n\`\`\`html\n${body.currentHtml.slice(0, 60000)}\n\`\`\`` : "",
          styleNotes ? `STYLE SETTINGS (apply them):\n${styleNotes}` : "",
          s.referenceImage ? "A reference image is attached: match its look and feel." : "",
          `REQUEST: ${body.prompt}`,
        ].filter(Boolean).join("\n\n");

        const content: Array<{ type: "input_text"; text: string } | { type: "input_image"; image_url: string; detail: "auto" }> = [
          { type: "input_text", text: userText },
        ];
        if (s.referenceImage?.startsWith("data:image")) {
          content.push({ type: "input_image", image_url: s.referenceImage, detail: "auto" });
        }

        const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
        try {
          const stream = await streamResponse(
            {
              model: "openai/gpt-6-astra",
              instructions: body.mode === "build" ? BUILD_SYSTEM : DISCUSS_SYSTEM,
              input: [
                ...body.history.slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 4000) })),
                { role: "user" as const, content },
              ],
            },
            { signal: request.signal },
          );
          const enc = new TextEncoder();
          const out = new ReadableStream<Uint8Array>({
            async start(controller) {
              try {
                for await (const ev of stream) {
                  const e = ev as { type?: string; delta?: string };
                  if (e.type === "response.output_text.delta" && e.delta) controller.enqueue(enc.encode(e.delta));
                }
              } catch (err) {
                const msg = err instanceof GatewayError && err.httpStatus === 402
                  ? "AI credits are exhausted for this workspace."
                  : "The AI stopped unexpectedly. Please try again.";
                controller.enqueue(enc.encode(`\n\n[[ERROR:${msg}]]`));
              }
              controller.close();
            },
          });
          return new Response(out, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-cache" } });
        } catch (err) {
          const status = err instanceof GatewayError ? err.httpStatus ?? 500 : 500;
          const msg = status === 429 ? "Too many requests right now, please wait a moment." : status === 402 ? "AI credits are exhausted for this workspace." : "Could not reach the AI. Please try again.";
          return new Response(msg, { status });
        }
      },
    },
  },
});
