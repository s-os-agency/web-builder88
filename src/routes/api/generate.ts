import { createFileRoute } from "@tanstack/react-router";

type Attachment = { kind: "image" | "file" | "text"; name: string; path?: string; text?: string; type?: string };

type Body = {
  projectId: string;
  mode: "build" | "discuss" | "goal";
  prompt: string;
  history: { role: "user" | "assistant"; content: string }[];
  currentHtml: string | null;
  style: { theme?: string; primary?: string; background?: string; font?: string; layout?: string; referenceImage?: string; referencePath?: string };
  attachments?: Attachment[];
  /** One-off skills for this request (from /skill:name), on top of the app's skills. */
  skillRefs?: string[];
  /** Runtime errors captured from the preview (for /fix). */
  errors?: string[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATH_RE = /^[0-9a-f-]{36}\/assets\/[0-9a-f-]{36}-[A-Za-z0-9._-]+$/;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export const Route = createFileRoute("/api/generate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { userFromRequest } = await import("@/lib/request-auth.server");
        const user = await userFromRequest(request);
        if (!user) return new Response("Unauthorized", { status: 401 });
        const sb = user.sb;

        const body = (await request.json()) as Body;
        if (!UUID.test(body.projectId ?? "")) return new Response("Bad request", { status: 400 });
        const { data: canEdit } = await sb.rpc("can_edit_project", { _pid: body.projectId });
        if (!canEdit) return new Response("Forbidden", { status: 403 });

        const { data: project } = await sb.from("projects").select("plugins, skills").eq("id", body.projectId).single();
        const plugins = project?.plugins ?? [];

        // Skills: the app's skills, the design theme's skill and one-off /skill picks.
        const { BUILTIN_PREFIX, builtinSkill } = await import("@/lib/skills");
        const { themeByKey } = await import("@/lib/themes");
        const theme = themeByKey(body.style?.theme);
        const refs = [...new Set([...(theme ? [`${BUILTIN_PREFIX}${theme.skill}`] : []), ...(project?.skills ?? []), ...(body.skillRefs ?? [])])].slice(0, 12);
        const skills: { title: string; instructions: string }[] = [];
        const ids: string[] = [];
        for (const r of refs) {
          if (r.startsWith(BUILTIN_PREFIX)) {
            const s = builtinSkill(r.slice(BUILTIN_PREFIX.length));
            if (s) skills.push(s);
          } else if (UUID.test(r)) ids.push(r);
        }
        if (ids.length) {
          const { data: rows } = await sb.from("skills").select("id, title, instructions, visibility").in("id", ids);
          for (const s of rows ?? []) skills.push({ title: s.title, instructions: s.instructions.slice(0, 4000) });
          for (const id of (body.skillRefs ?? []).filter((x) => ids.includes(x))) await sb.rpc("bump_skill_uses", { _sid: id });
        }

        const { buildInstructions } = await import("@/lib/prompt");
        const mode = body.mode === "goal" || body.mode === "discuss" ? body.mode : "build";
        const instructions = buildInstructions({ mode, plugins, skills });

        const s = body.style ?? {};
        const styleNotes = [
          theme && `Design theme: ${theme.name} — follow its skill closely`,
          s.primary && `Primary/brand color: ${s.primary}`,
          s.background && `Background color: ${s.background}`,
          s.font && `Font family: ${s.font} (load it from Google Fonts)`,
          s.layout && `Layout preference: ${s.layout}`,
        ].filter(Boolean).join("\n");

        const origin = new URL(request.url).origin;
        const atts = (body.attachments ?? []).slice(0, 6);
        const images: string[] = [];
        const textBlocks: string[] = [];
        const assetLines: string[] = [];
        let textBudget = 60_000;

        const download = async (path: string): Promise<string | null> => {
          if (!PATH_RE.test(path) || !path.startsWith(body.projectId)) return null;
          const { data } = await sb.storage.from("build88-files").download(path);
          if (!data || data.size > 5 * 1024 * 1024) return null;
          return `data:${data.type || "image/png"};base64,${toBase64(await data.arrayBuffer())}`;
        };

        for (const a of atts) {
          const name = String(a.name ?? "file").slice(0, 120);
          if (a.kind === "text" && typeof a.text === "string" && textBudget > 0) {
            const t = a.text.slice(0, Math.min(30_000, textBudget));
            textBudget -= t.length;
            textBlocks.push(`ATTACHED FILE "${name}":\n\`\`\`\n${t}\n\`\`\``);
          } else if (a.path && PATH_RE.test(a.path) && a.path.startsWith(body.projectId)) {
            const url = `${origin}/api/public/files/${a.path}`;
            if (a.kind === "image") {
              const img = await download(a.path);
              if (img) images.push(img);
              assetLines.push(`- Image "${name}": ${url}`);
            } else {
              assetLines.push(`- File "${name}"${a.type ? ` (${a.type})` : ""}: ${url}`);
            }
          }
        }

        let referenceImage: string | null = null;
        if (s.referencePath) referenceImage = await download(s.referencePath);
        else if (s.referenceImage?.startsWith("data:image")) referenceImage = s.referenceImage;

        const errors = (body.errors ?? []).slice(0, 15).map((e) => String(e).slice(0, 500));

        const userText = [
          mode === "build" && body.currentHtml ? `CURRENT APP HTML:\n\`\`\`html\n${body.currentHtml.slice(0, 60000)}\n\`\`\`` : "",
          mode === "goal" && body.currentHtml ? `The app already exists (${Math.round(body.currentHtml.length / 1000)}k characters of HTML). Plan steps that extend it.` : "",
          styleNotes ? `STYLE SETTINGS (apply them):\n${styleNotes}` : "",
          referenceImage ? "A reference image is attached: match its look and feel." : "",
          assetLines.length ? `UPLOADED ASSETS (use these exact URLs in the app where relevant):\n${assetLines.join("\n")}` : "",
          ...textBlocks,
          errors.length ? `RUNTIME ERRORS FROM THE PREVIEW (fix all of them):\n${errors.map((e) => `- ${e}`).join("\n")}` : "",
          `REQUEST: ${String(body.prompt ?? "").slice(0, 8000)}`,
        ].filter(Boolean).join("\n\n");

        const content: Array<{ type: "input_text"; text: string } | { type: "input_image"; image_url: string; detail: "auto" }> = [
          { type: "input_text", text: userText },
        ];
        if (referenceImage) content.push({ type: "input_image", image_url: referenceImage, detail: "auto" });
        for (const img of images.slice(0, 4)) content.push({ type: "input_image", image_url: img, detail: "auto" });

        const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
        try {
          const stream = await streamResponse(
            {
              model: "openai/gpt-6-astra",
              instructions,
              input: [
                ...(mode === "goal" ? [] : (body.history ?? []).slice(-8).map((m) => ({ role: m.role, content: String(m.content).slice(0, 4000) }))),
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
