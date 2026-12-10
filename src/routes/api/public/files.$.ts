import { createFileRoute } from "@tanstack/react-router";

// Serves uploaded files by their unguessable path (<project>/<folder>/<uuid>-<name>).
// Only harmless types render inline; everything else downloads, and responses are
// sandboxed so an uploaded file can never run script on the Builder88 origin.
export const Route = createFileRoute("/api/public/files/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { isValidStoragePath, inlineSafe } = await import("@/lib/files");
        const path = params._splat ?? "";
        if (!isValidStoragePath(path)) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from("build88-files").download(path);
        if (error || !data) return new Response("Not found", { status: 404 });
        const type = data.type || "application/octet-stream";
        const name = path.split("/").pop()!.replace(/^[0-9a-f-]{36}-/, "");
        const inline = inlineSafe(type);
        const headers: Record<string, string> = {
          "content-type": inline ? type : "application/octet-stream",
          "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name.replace(/"/g, "")}"`,
          "cache-control": "public, max-age=31536000, immutable",
          "x-content-type-options": "nosniff",
          "access-control-allow-origin": "*",
          "cross-origin-resource-policy": "cross-origin",
        };
        if (type !== "application/pdf") headers["content-security-policy"] = "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox";
        return new Response(data, { headers });
      },
    },
  },
});
