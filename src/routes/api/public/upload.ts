import { createFileRoute } from "@tanstack/react-router";

const MAX = 10 * 1024 * 1024;

// File uploads from generated apps (File uploads plugin). Public by design; the
// handler resolves the app the same way as the runtime bridge.
export const Route = createFileRoute("/api/public/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { json } = await import("@/lib/request-auth.server");
        const { BridgeError, resolveBridgeTarget, assertPluginEnabled } = await import("@/lib/bridge.server");
        const { storedContentType, storagePath } = await import("@/lib/files");
        const len = Number(request.headers.get("content-length") ?? 0);
        if (len > MAX + 64 * 1024) return json({ error: "Files can be up to 10 MB." }, 413);
        let form: FormData;
        try { form = await request.formData(); } catch { return json({ error: "Invalid upload." }, 400); }
        const file = form.get("file");
        let target: unknown = null;
        try { target = JSON.parse(String(form.get("target") ?? "null")); } catch { /* handled below */ }
        if (!(file instanceof File)) return json({ error: "Pick a file first." }, 400);
        if (file.size === 0) return json({ error: "That file is empty." }, 400);
        if (file.size > MAX) return json({ error: "Files can be up to 10 MB." }, 413);
        try {
          const { project } = await resolveBridgeTarget(request, target);
          assertPluginEnabled(project, "files.upload");
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const path = storagePath(project.id, "uploads", file.name);
          const { error } = await supabaseAdmin.storage.from("build88-files").upload(path, file, { contentType: storedContentType(file.type), upsert: false });
          if (error) { console.error("upload failed", error); return json({ error: "The upload failed. Please try again." }, 500); }
          return json({ url: `/api/public/files/${path}`, name: file.name, size: file.size, type: file.type });
        } catch (err) {
          if (err instanceof BridgeError) return json({ error: err.message }, err.status);
          console.error("upload error", err);
          return json({ error: "The upload failed. Please try again." }, 500);
        }
      },
    },
  },
});
