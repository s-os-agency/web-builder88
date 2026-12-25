import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/files/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const { isValidStoragePath, inlineSafe } = await import("@/lib/files");
        const path = params._splat ?? "";
        if (!isValidStoragePath(path)) return new Response("Not found", { status: 404 });

        const { isPublicFileAllowed, getFile } = await import("@/lib/neon-object-storage.server");
        const isPublic = await isPublicFileAllowed(path);
        if (!isPublic) {
          const { userFromRequest } = await import("@/lib/request-auth.server");
          const user = await userFromRequest(request);
          const projectId = path.split("/")[0]!;
          if (!user) return new Response("Not found", { status: 404 });
          const { data } = await user.neon.rpc("can_view_project", { _pid: projectId });
          if (!data) return new Response("Not found", { status: 404 });
        }

        const file = await getFile(path);
        if (!file) return new Response("Not found", { status: 404 });
        const type = file.metadata.content_type || "application/octet-stream";
        const inline = inlineSafe(type);
        const name = file.metadata.name.replace(/[\r\n"\\/]/g, "_");
        const bytes = await file.body.transformToByteArray();
        const body = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(body).set(bytes);
        const headers: Record<string, string> = {
          "content-type": inline ? type : "application/octet-stream",
          "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
          "cache-control": isPublic ? "public, max-age=300" : "private, no-store",
          "x-content-type-options": "nosniff",
          "access-control-allow-origin": isPublic ? "*" : "null",
          "cross-origin-resource-policy": isPublic ? "cross-origin" : "same-origin",
        };
        if (type !== "application/pdf") {
          headers["content-security-policy"] = "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox";
        }
        return new Response(body, { headers });
      },
    },
  },
});
