import { createFileRoute } from "@tanstack/react-router";
import {
  canEditProjectWithVerifiedEmail,
  canViewProjectWithVerifiedEmail,
} from "@/lib/integration-config-access";
import { canBulkDeleteProjectFiles } from "@/lib/project-file-access";

export const Route = createFileRoute("/api/files")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { userFromRequest, json } = await import("@/lib/request-auth.server");
        const user = await userFromRequest(request);
        if (!user) return json({ error: "Sign in required." }, 401);

        const projectId = new URL(request.url).searchParams.get("projectId") ?? "";
        if (!/^[0-9a-f-]{36}$/i.test(projectId)) return json({ error: "Invalid project." }, 400);
        const { data } = await user.neon.rpc("can_view_project", { _pid: projectId });
        if (!data) return json({ error: "Forbidden." }, 403);
        const { data: role, error: roleError } = await user.neon.rpc("project_role", {
          _pid: projectId,
        });
        if (roleError || !canViewProjectWithVerifiedEmail(role, user.emailVerified)) {
          return json({ error: "Forbidden." }, 403);
        }

        const { listFiles } = await import("@/lib/neon-object-storage.server");
        return json(await listFiles(projectId));
      },
      POST: async ({ request }) => {
        const { userFromRequest, json } = await import("@/lib/request-auth.server");
        const user = await userFromRequest(request);
        if (!user) return json({ error: "Sign in required." }, 401);

        const form = await request.formData();
        const projectId = String(form.get("projectId") ?? "");
        const file = form.get("file");
        const folder = String(form.get("folder") ?? "assets");
        if (!/^[0-9a-f-]{36}$/i.test(projectId) || !(file instanceof File) || !["assets", "uploads"].includes(folder)) {
          return json({ error: "Invalid upload." }, 400);
        }
        if (file.size < 1 || file.size > 20 * 1024 * 1024) return json({ error: "Files can be up to 20 MB." }, 413);
        const { data: role, error: roleError } = await user.neon.rpc("project_role", {
          _pid: projectId,
        });
        if (roleError || !canEditProjectWithVerifiedEmail(role, user.emailVerified)) {
          return json({ error: "Forbidden." }, 403);
        }
        const { data, error } = await user.neon.rpc("can_edit_project", { _pid: projectId });
        if (error || !data) return json({ error: "Forbidden." }, 403);

        const { putFile } = await import("@/lib/neon-object-storage.server");
        const path = await putFile(projectId, folder as "assets" | "uploads", file.name, file.type, new Uint8Array(await file.arrayBuffer()));
        return json({ path, name: file.name.slice(0, 120), size: file.size, type: file.type });
      },
      DELETE: async ({ request }) => {
        const { userFromRequest, json } = await import("@/lib/request-auth.server");
        const user = await userFromRequest(request);
        if (!user) return json({ error: "Sign in required." }, 401);

        const { projectId = "", path } = await request.json() as { projectId?: string; path?: string };
        if (!/^[0-9a-f-]{36}$/i.test(projectId) || (path !== undefined && (typeof path !== "string" || !path.startsWith(`${projectId}/`)))) {
          return json({ error: "Invalid file." }, 400);
        }
        if (path === undefined) {
          const { data: role, error } = await user.neon.rpc("project_role", { _pid: projectId });
          if (!canBulkDeleteProjectFiles(role, error)) return json({ error: "Forbidden." }, 403);
          const storage = await import("@/lib/neon-object-storage.server");
          await storage.removeProjectFiles(projectId);
          return json({ deleted: true });
        }
        const { data: role, error: roleError } = await user.neon.rpc("project_role", {
          _pid: projectId,
        });
        if (roleError || !canEditProjectWithVerifiedEmail(role, user.emailVerified)) {
          return json({ error: "Forbidden." }, 403);
        }
        const { data, error } = await user.neon.rpc("can_edit_project", { _pid: projectId });
        if (error || !data) return json({ error: "Forbidden." }, 403);
        const storage = await import("@/lib/neon-object-storage.server");
        return json({ deleted: await storage.removeFile(path, projectId) });
      },
    },
  },
});
