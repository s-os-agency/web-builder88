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
  plugins?: unknown;
  projectSkills?: unknown;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATH_RE = /^[0-9a-f-]{36}\/assets\/[0-9a-f-]{36}-[A-Za-z0-9._-]+$/;

function toBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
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
        if (!user) return new Response("Sign in before generating.", { status: 401 });
        const neon = user.neon;

        const body = (await request.json()) as Body;
        if (!UUID.test(body.projectId ?? "")) return new Response("Bad request", { status: 400 });
        const { data: canEdit, error: accessError } = await neon.rpc("can_edit_project", { _pid: body.projectId });
        if (accessError || canEdit !== true) return new Response("You do not have permission to build this app.", { status: 403 });
        const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 20) : []);
        const project = { plugins: strings(body.plugins), skills: strings(body.projectSkills) };
        const plugins = project.plugins;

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
          const { data: rows } = await neon.from("skills").select("id, title, instructions, visibility").in("id", ids);
          for (const s of rows ?? []) skills.push({ title: s.title, instructions: s.instructions.slice(0, 4000) });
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
          const { getFile } = await import("@/lib/neon-object-storage.server");
          const data = await getFile(path);
          if (!data || data.metadata.size > 5 * 1024 * 1024) return null;
          const bytes = await data.body.transformToByteArray();
          return `data:${data.metadata.content_type || "image/png"};base64,${toBase64(bytes)}`;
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

        const { streamQwen, asOllamaImage, QwenError } = await import("@/lib/qwen.server");
        try {
          const attachedImages = [...(referenceImage ? [referenceImage] : []), ...images.slice(0, 4)].map(asOllamaImage);
          return await streamQwen([
            { role: "system", content: instructions },
            ...(mode === "goal" ? [] : (body.history ?? []).slice(-8).filter(m => m.role === "user" || m.role === "assistant").map(m => ({ role: m.role, content: String(m.content).slice(0, 4000) }))),
            { role: "user", content: userText, ...(attachedImages.length ? { images: attachedImages } : {}) },
          ], request.signal, {request, userId: user.userId, projectId: body.projectId});
        } catch (err) {
          return new Response(err instanceof QwenError ? err.message : "Could not reach Qwen.", { status: err instanceof QwenError ? err.status : 503 });
        }
      },
    },
  },
});
