import { beforeEach, describe, expect, it, vi } from "vitest";

const { neonClient } = vi.hoisted(() => ({ neonClient: { from: vi.fn() } }));

vi.mock("@/integrations/supabase/client", () => ({ neonClient }));

import {
  insertProjectChatMessage,
  loadProjectChat,
  loadProjectVersions,
  saveProjectHtml,
  saveProjectVersion,
  updateProjectChatMessage,
} from "@/lib/neon-project-persistence";

type QueryMock = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
  then: (
    resolve: (value: unknown) => unknown,
    reject: (reason: unknown) => unknown,
  ) => Promise<unknown>;
};

function query(result: { data: unknown; error: unknown }) {
  const q = {} as QueryMock;
  const chain = vi.fn(() => q);
  q.select = chain;
  q.eq = chain;
  q.order = chain;
  q.insert = chain;
  q.update = chain;
  q.limit = chain;
  q.single = vi.fn().mockResolvedValue(result);
  q.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return q;
}

beforeEach(() => vi.clearAllMocks());

describe("Neon builder project persistence", () => {
  it("reloads chat for the selected project in creation order", async () => {
    const messages = [{ id: "m-1", role: "user", content: "Build a booking app" }];
    const q = query({ data: messages, error: null });
    neonClient.from.mockReturnValue(q);

    await expect(loadProjectChat("p-1")).resolves.toEqual(messages);
    expect(neonClient.from).toHaveBeenCalledWith("chat_messages");
    expect(q.select).toHaveBeenCalledWith("id,role,content,mode,suggestions,attachments");
    expect(q.eq).toHaveBeenCalledWith("project_id", "p-1");
    expect(q.order).toHaveBeenCalledWith("created_at");
  });

  it("surfaces chat reload and message-write errors", async () => {
    const failure = new Error("Neon unavailable");
    neonClient.from.mockReturnValue(query({ data: null, error: failure }));

    await expect(loadProjectChat("p-2")).rejects.toBe(failure);
    await expect(
      insertProjectChatMessage({ project_id: "p-2", role: "user", content: "Save me" }),
    ).rejects.toBe(failure);
  });

  it("writes generated HTML back to the requested project", async () => {
    const q = query({ data: { id: "p-3" }, error: null });
    neonClient.from.mockReturnValue(q);

    await expect(saveProjectHtml("p-3", "<html>new</html>")).resolves.toBeUndefined();
    expect(neonClient.from).toHaveBeenCalledWith("projects");
    expect(q.update).toHaveBeenCalledWith(expect.objectContaining({ html: "<html>new</html>" }));
    expect(q.eq).toHaveBeenCalledWith("id", "p-3");
  });

  it("writes each generated HTML version and rejects a failed history save", async () => {
    const q = query({ data: { id: "v-1" }, error: null });
    neonClient.from.mockReturnValue(q);

    await expect(
      saveProjectVersion("p-4", "<html>v1</html>", "Create the home page"),
    ).resolves.toBeUndefined();
    expect(neonClient.from).toHaveBeenCalledWith("project_versions");
    expect(q.insert).toHaveBeenCalledWith({
      project_id: "p-4",
      html: "<html>v1</html>",
      prompt: "Create the home page",
    });

    const failure = new Error("Version write denied");
    neonClient.from.mockReturnValue(query({ data: null, error: failure }));
    await expect(saveProjectVersion("p-4", "<html>v2</html>", "Add search")).rejects.toBe(failure);
  });

  it("does not report success when a Neon write returns no row", async () => {
    neonClient.from.mockReturnValue(query({ data: null, error: null }));

    await expect(
      insertProjectChatMessage({ project_id: "p-6", role: "user", content: "Save me" }),
    ).rejects.toThrow("Neon did not return the saved chat message.");
    await expect(updateProjectChatMessage("m-6", "updated goal")).rejects.toThrow(
      "Neon did not confirm the chat update.",
    );
    await expect(saveProjectHtml("p-6", "<html>no row</html>")).rejects.toThrow(
      "Neon did not confirm the app save.",
    );
    await expect(saveProjectVersion("p-6", "<html>no row</html>", "Build")).rejects.toThrow(
      "Neon did not return the saved history version.",
    );
  });

  it("reloads version history newest-first and surfaces query failures", async () => {
    const versions = [
      { id: "v-2", html: "<html>v2</html>", prompt: "Add search", created_at: "2026-01-02" },
    ];
    const q = query({ data: versions, error: null });
    neonClient.from.mockReturnValue(q);

    await expect(loadProjectVersions("p-5")).resolves.toEqual(versions);
    expect(neonClient.from).toHaveBeenCalledWith("project_versions");
    expect(q.eq).toHaveBeenCalledWith("project_id", "p-5");
    expect(q.order).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(q.limit).toHaveBeenCalledWith(50);

    const failure = new Error("History reload failed");
    neonClient.from.mockReturnValue(query({ data: null, error: failure }));
    await expect(loadProjectVersions("p-5")).rejects.toBe(failure);
  });

  it("surfaces goal progress update failures", async () => {
    const failure = new Error("Chat update denied");
    const q = query({ data: null, error: failure });
    neonClient.from.mockReturnValue(q);

    await expect(updateProjectChatMessage("m-6", "updated goal")).rejects.toBe(failure);
    expect(q.update).toHaveBeenCalledWith({ content: "updated goal" });
    expect(q.eq).toHaveBeenCalledWith("id", "m-6");
  });
});
