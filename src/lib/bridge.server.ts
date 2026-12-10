/**
 * Server side of the generated-app runtime (window.Builder88). Server-only.
 * Live calls are identified by a public app's slug; preview calls by the
 * maker's session. Each action is checked against the app's enabled plugins.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isValidEventName } from "@/lib/automation-shared";
import { runAutomationsForEvent } from "@/lib/automations.server";
import { isIntegrationOp, performIntegration, type Source } from "@/lib/integrations.server";
import { isActionAllowed, pluginForAction } from "@/lib/plugins";
import { IntegrationError } from "@/lib/providers.server";
import { userFromRequest } from "@/lib/request-auth.server";

export class BridgeError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type BridgeProject = { id: string; name: string; plugins: string[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveBridgeTarget(request: Request, target: unknown): Promise<{ project: BridgeProject; source: Source }> {
  const t = (target ?? {}) as { slug?: unknown; projectId?: unknown };
  if (typeof t.slug === "string" && t.slug.length > 0 && t.slug.length <= 80) {
    const { data } = await supabaseAdmin.from("projects").select("id, name, plugins, published, visibility").eq("slug", t.slug).maybeSingle();
    if (!data || !data.published || data.visibility !== "public") throw new BridgeError(404, "This app isn't available.");
    return { project: { id: data.id, name: data.name, plugins: data.plugins ?? [] }, source: "live" };
  }
  if (typeof t.projectId === "string" && UUID.test(t.projectId)) {
    const user = await userFromRequest(request);
    if (!user) throw new BridgeError(401, "Sign in to use the preview.");
    const { data: canView } = await user.sb.rpc("can_view_project", { _pid: t.projectId });
    if (!canView) throw new BridgeError(403, "You don't have access to this app.");
    const { data } = await supabaseAdmin.from("projects").select("id, name, plugins").eq("id", t.projectId).maybeSingle();
    if (!data) throw new BridgeError(404, "App not found.");
    return { project: { id: data.id, name: data.name, plugins: data.plugins ?? [] }, source: "preview" };
  }
  throw new BridgeError(400, "Unknown app.");
}

export function assertPluginEnabled(project: BridgeProject, action: string) {
  if (isActionAllowed(action, project.plugins)) return;
  const p = pluginForAction(action);
  throw new BridgeError(403, p ? `The ${p.name} plugin isn't turned on for this app. Turn it on in the builder → Skills & plugins.` : `Unknown action “${action}”.`);
}

const COLLECTION = /^[a-zA-Z0-9_-]{1,40}$/;
const MAX_RECORD = 50_000;
const MAX_RECORDS_PER_APP = 10_000;

type RecordRow = { id: string; data: unknown; created_at: string; updated_at: string };
function toRecord(r: RecordRow) {
  const d = r.data && typeof r.data === "object" && !Array.isArray(r.data) ? (r.data as Record<string, unknown>) : { value: r.data };
  return { ...d, id: r.id, createdAt: r.created_at, updatedAt: r.updated_at };
}

function plainObject(v: unknown, what: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new BridgeError(400, `${what} must be an object like { title: "…" }.`);
  const size = JSON.stringify(v).length;
  if (size > MAX_RECORD) throw new BridgeError(413, `${what} is too large (max 50 KB).`);
  const clean = { ...(v as Record<string, unknown>) };
  delete clean["id"]; delete clean["createdAt"]; delete clean["updatedAt"];
  return clean;
}

async function db(project: BridgeProject, action: string, p: Record<string, unknown>, source: Source): Promise<unknown> {
  const collection = p["collection"];
  if (typeof collection !== "string" || !COLLECTION.test(collection)) throw new BridgeError(400, "Collection names can use letters, numbers, - and _ (max 40).");
  const id = p["id"];
  const needId = () => {
    if (typeof id !== "string" || !UUID.test(id)) throw new BridgeError(400, "That record id isn't valid.");
    return id;
  };
  const base = () => supabaseAdmin.from("app_records").select("id, data, created_at, updated_at").eq("project_id", project.id).eq("collection", collection);
  switch (action) {
    case "db.list": {
      const lim = Math.min(Math.max(Number(p["limit"]) || 100, 1), 500);
      const { data, error } = await base().order("created_at", { ascending: false }).limit(lim);
      if (error) throw new BridgeError(500, "Couldn't load records.");
      return (data ?? []).map(toRecord);
    }
    case "db.get": {
      const { data } = await base().eq("id", needId()).maybeSingle();
      return data ? toRecord(data) : null;
    }
    case "db.add": {
      const rec = plainObject(p["data"], "The record");
      const { count } = await supabaseAdmin.from("app_records").select("id", { count: "exact", head: true }).eq("project_id", project.id);
      if ((count ?? 0) >= MAX_RECORDS_PER_APP) throw new BridgeError(429, "This app reached its 10,000 record limit.");
      const { data, error } = await supabaseAdmin.from("app_records").insert({ project_id: project.id, collection, data: rec as never }).select("id, data, created_at, updated_at").single();
      if (error || !data) throw new BridgeError(500, "Couldn't save the record.");
      const out = toRecord(data);
      await runAutomationsForEvent(project.id, `${collection}.added`, out, source === "test" ? "test" : "automation").catch((e) => console.error("automation failed", e));
      return out;
    }
    case "db.update": {
      const rid = needId();
      const patch = plainObject(p["data"], "The update");
      const { data: cur } = await base().eq("id", rid).maybeSingle();
      if (!cur) throw new BridgeError(404, "That record doesn't exist anymore.");
      const merged = { ...(cur.data as Record<string, unknown>), ...patch };
      if (JSON.stringify(merged).length > MAX_RECORD) throw new BridgeError(413, "The record is too large (max 50 KB).");
      const { data, error } = await supabaseAdmin.from("app_records").update({ data: merged as never, updated_at: new Date().toISOString() }).eq("id", rid).eq("project_id", project.id).select("id, data, created_at, updated_at").single();
      if (error || !data) throw new BridgeError(500, "Couldn't update the record.");
      return toRecord(data);
    }
    case "db.remove": {
      const { error } = await supabaseAdmin.from("app_records").delete().eq("id", needId()).eq("project_id", project.id).eq("collection", collection);
      if (error) throw new BridgeError(500, "Couldn't delete the record.");
      return true;
    }
  }
  throw new BridgeError(400, `Unknown action “${action}”.`);
}

export async function runBridgeAction(project: BridgeProject, action: string, payload: unknown, source: Source): Promise<unknown> {
  if (typeof action !== "string" || action.length > 40) throw new BridgeError(400, "Unknown action.");
  const p = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  assertPluginEnabled(project, action);
  if (action.startsWith("db.")) return db(project, action, p, source);
  if (action === "emit") {
    const event = p["event"];
    if (!isValidEventName(event)) throw new BridgeError(400, "Event names can use letters, numbers, dots, - and _.");
    const data = p["data"] && typeof p["data"] === "object" && !Array.isArray(p["data"]) ? (p["data"] as Record<string, unknown>) : {};
    if (JSON.stringify(data).length > 20_000) throw new BridgeError(413, "Event data is too large.");
    const ran = await runAutomationsForEvent(project.id, event, data, "automation");
    return { ok: true, ran };
  }
  if (isIntegrationOp(action)) {
    try {
      return await performIntegration(project.id, action, p, source);
    } catch (err) {
      if (err instanceof IntegrationError) throw new BridgeError(err.code === "provider" ? 502 : 409, err.message);
      throw err;
    }
  }
  throw new BridgeError(400, `Unknown action “${action}”.`);
}
