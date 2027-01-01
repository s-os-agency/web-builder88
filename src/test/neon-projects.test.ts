import { beforeEach, describe, expect, it, vi } from "vitest";

const { neonClient } = vi.hoisted(() => ({
  neonClient: {
    auth: { getUser: vi.fn() },
    from: vi.fn(),
  },
}));

vi.mock("@/integrations/supabase/client", () => ({ neonClient }));

import { createMyProject, deleteMyProject, listMyProjects } from "@/lib/neon-projects";

type QueryMock = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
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
  for (const method of ["select", "eq", "order", "insert", "delete", "update", "limit"] as const) {
    q[method] = vi.fn(() => q);
  }
  q.single = vi.fn().mockResolvedValue(result);
  q.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return q;
}

const signedInUser = { id: "user-88" };

beforeEach(() => {
  vi.clearAllMocks();
  neonClient.auth.getUser.mockResolvedValue({ data: { user: signedInUser }, error: null });
});

describe("owner-scoped Neon projects", () => {
  it("lists only the signed-in user's project rows", async () => {
    const rows = [{ id: "p-1", name: "My app" }];
    const q = query({ data: rows, error: null });
    neonClient.from.mockReturnValue(q);

    await expect(listMyProjects()).resolves.toEqual(rows);
    expect(neonClient.from).toHaveBeenCalledWith("projects");
    expect(q.select).toHaveBeenCalledWith(
      "id,name,description,html,published,visibility,slug,updated_at",
    );
    expect(q.eq).toHaveBeenCalledWith("owner_id", signedInUser.id);
    expect(q.order).toHaveBeenCalledWith("updated_at", { ascending: false });
  });

  it("requires authentication before listing or creating projects", async () => {
    neonClient.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(listMyProjects()).rejects.toThrow("Sign in to access your apps.");
    await expect(createMyProject({ name: "Untitled app", description: null })).rejects.toThrow(
      "Sign in to access your apps.",
    );
    expect(neonClient.from).not.toHaveBeenCalled();
  });

  it("creates a project with the verified owner id", async () => {
    const q = query({ data: { id: "p-2" }, error: null });
    neonClient.from.mockReturnValue(q);

    await expect(
      createMyProject({ name: "Dog groomer", description: "Booking app" }),
    ).resolves.toEqual({ id: "p-2" });
    expect(q.insert).toHaveBeenCalledWith({
      owner_id: signedInUser.id,
      name: "Dog groomer",
      description: "Booking app",
    });
    expect(q.select).toHaveBeenCalledWith("id");
    expect(q.single).toHaveBeenCalledOnce();
  });

  it("deletes only a project matching both the requested id and signed-in owner", async () => {
    const q = query({ data: { id: "p-3" }, error: null });
    neonClient.from.mockReturnValue(q);

    await expect(deleteMyProject("p-3")).resolves.toBeUndefined();
    expect(q.delete).toHaveBeenCalledOnce();
    expect(q.eq).toHaveBeenNthCalledWith(1, "id", "p-3");
    expect(q.eq).toHaveBeenNthCalledWith(2, "owner_id", signedInUser.id);
    expect(q.select).toHaveBeenCalledWith("id");
  });

  it("does not report create/delete success when Neon returns an error", async () => {
    const failure = new Error("Neon write denied");
    const q = query({ data: null, error: failure });
    neonClient.from.mockReturnValue(q);

    await expect(createMyProject({ name: "Untitled app", description: null })).rejects.toBe(
      failure,
    );
    await expect(deleteMyProject("p-4")).rejects.toBe(failure);
  });
});
