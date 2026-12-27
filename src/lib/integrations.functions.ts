import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CONNECTORS, connectorMeta, isConnectorId, parseSpreadsheetId, type ConnectorId, type IntegrationConfig } from "@/lib/connectors";
import { SAMPLE_EVENT_DATA } from "@/lib/automation-shared";
import {
  canConfigureIntegration,
  canEditProjectWithVerifiedEmail,
  canTestIntegration,
  canViewIntegrationConfig,
} from "@/lib/integration-config-access";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function pid(d: { projectId: string }) {
  if (typeof d?.projectId !== "string" || !UUID.test(d.projectId)) throw new Error("Unknown app.");
  return d.projectId;
}

function friendly(err: unknown): Error {
  return new Error(err instanceof Error ? err.message : "Something went wrong");
}

export type ProjectIntegration = {
  id: ConnectorId;
  available: boolean;
  mine: { connected: boolean; reconnectRequired: boolean; accountLabel: string | null };
  integration: { config: IntegrationConfig; connectedByMe: boolean; canManage: boolean; connectedByName: string | null; updatedAt: string } | null;
};

export const getProjectIntegrations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => ({ projectId: pid(d) }))
  .handler(async ({ data, context }): Promise<ProjectIntegration[]> => {
    const { data: canView } = await context.supabase.rpc("can_view_project", { _pid: data.projectId });
    if (!canView) throw new Error("You don't have access to this app.");
    const { data: projectRole } = await context.supabase.rpc("project_role", { _pid: data.projectId });
    const isOwner = projectRole === "owner";
    const { data: rows } = await context.supabase.from("integrations").select("provider, config, connected_by, updated_at").eq("project_id", data.projectId);
    const visibleRows = (rows ?? []).filter((r) => canViewIntegrationConfig(projectRole, context.userId, r.connected_by));
    const ids = [...new Set(visibleRows.map((r) => r.connected_by).filter((x): x is string => !!x))];
    const { data: people } = ids.length ? await context.supabase.from("profiles").select("id, display_name").in("id", ids) : { data: [] };
    const { listConnectionsForUser } = await import("@/lib/appUserConnections.server");
    const mine = await listConnectionsForUser(context.userId);
    return CONNECTORS.map((c) => {
      const r = visibleRows.find((x) => x.provider === c.id);
      const m = mine.find((x) => x.connector_id === c.id);
      return {
        id: c.id,
        available: !!process.env[c.clientEnv],
        mine: { connected: !!m, reconnectRequired: m?.reconnect_required ?? false, accountLabel: m?.account_label ?? null },
        integration: r
          ? {
              config: (r.config ?? {}) as IntegrationConfig,
              connectedByMe: r.connected_by === context.userId,
              canManage: isOwner || r.connected_by === context.userId,
              connectedByName: people?.find((p) => p.id === r.connected_by)?.display_name ?? null,
              updatedAt: r.updated_at,
            }
          : null,
      };
    });
  });

export const saveIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; connectorId: string; config: IntegrationConfig }) => {
    if (!isConnectorId(d?.connectorId)) throw new Error("Unknown integration.");
    return { projectId: pid(d), connectorId: d.connectorId, config: (d.config ?? {}) as IntegrationConfig };
  })
  .handler(async ({ data, context }) => {
    const { data: projectRole, error: roleError } = await context.supabase.rpc("project_role", {
      _pid: data.projectId,
    });
    if (roleError || !canEditProjectWithVerifiedEmail(projectRole, context.claims["emailVerified"])) {
      throw new Error("Only project owners and verified editors can set up integrations.");
    }
    const { data: canEdit, error: canEditError } = await context.supabase.rpc("can_edit_project", {
      _pid: data.projectId,
    });
    if (canEditError || !canEdit)
      throw new Error("Only project owners and verified editors can set up integrations.");
    const { data: existingIntegration, error: existingIntegrationError } = await context.supabase
      .from("integrations")
      .select("connected_by")
      .eq("project_id", data.projectId)
      .eq("provider", data.connectorId)
      .maybeSingle();
    if (existingIntegrationError) throw new Error("Couldn't verify integration access.");
    if (
      !canConfigureIntegration(
        projectRole,
        context.claims["emailVerified"],
        context.userId,
        existingIntegration?.connected_by ?? null,
      )
    ) {
      throw new Error(
        "Only the project owner or the teammate who connected this integration can change it.",
      );
    }
    const meta = connectorMeta(data.connectorId)!;
    const { getConnectionKeyForUser } = await import("@/lib/appUserConnections.server");
    if (!(await getConnectionKeyForUser(context.userId, data.connectorId))) throw new Error(`Connect your ${meta.name} account first.`);
    const c = data.config;
    const config: IntegrationConfig = {};
    try {
      if (data.connectorId === "slack") {
        if (typeof c.channelId !== "string" || !/^[CG][A-Z0-9]{6,}$/.test(c.channelId)) throw new Error("Pick a Slack channel.");
        config.channelId = c.channelId;
        config.channelName = String(c.channelName ?? "").replace(/^#/, "").slice(0, 80);
      } else if (data.connectorId === "google_sheets") {
        const id = parseSpreadsheetId(String(c.spreadsheetId ?? ""));
        if (!id) throw new Error("Paste a Google Sheets link or create a new sheet.");
        const { sheetsInfo } = await import("@/lib/providers.server");
        const info = await sheetsInfo(context.userId, id);
        config.spreadsheetId = id;
        config.spreadsheetTitle = info.title;
        config.sheetName = typeof c.sheetName === "string" && c.sheetName.trim() ? c.sheetName.trim().slice(0, 100) : info.firstSheet;
        config.allowRead = c.allowRead === true;
      } else if (data.connectorId === "google_mail") {
        const email = String(c.notifyEmail ?? "").trim();
        if (!EMAIL.test(email) || email.length > 200) throw new Error("Enter the email address that should get notifications.");
        config.notifyEmail = email;
      } else {
        const cal = String(c.calendarId ?? "primary").trim() || "primary";
        if (cal.length > 200 || /\s/.test(cal)) throw new Error("That calendar ID isn't valid.");
        config.calendarId = cal;
        config.allowRead = c.allowRead === true;
      }
    } catch (err) {
      throw friendly(err);
    }
    const now = new Date().toISOString();
    const { error } = await context.supabase.from("integrations").upsert(
      { project_id: data.projectId, provider: data.connectorId, connected_by: context.userId, config: config as never, updated_at: now, connected_at: now },
      { onConflict: "project_id,provider" },
    );
    if (error) throw new Error("Couldn't save the integration.");
    const { data: proj } = await context.supabase.from("projects").select("plugins").eq("id", data.projectId).single();
    const plugins = proj?.plugins ?? [];
    if (!plugins.includes(data.connectorId)) await context.supabase.from("projects").update({ plugins: [...plugins, data.connectorId] }).eq("id", data.projectId);
    const { logEvent } = await import("@/lib/integrations.server");
    await logEvent(data.projectId, data.connectorId, "setup", "ok", "test", `${meta.name} set up`);
    return { ok: true as const, config };
  });

export const listMySlackChannels = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { slackChannels } = await import("@/lib/providers.server");
    try {
      return await slackChannels(context.userId);
    } catch (err) {
      throw friendly(err);
    }
  });

export const createSpreadsheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { title: string }) => ({ title: String(d?.title ?? "").trim().slice(0, 100) || "Builder88 data" }))
  .handler(async ({ data, context }) => {
    const { sheetsCreate } = await import("@/lib/providers.server");
    try {
      return await sheetsCreate(context.userId, data.title);
    } catch (err) {
      throw friendly(err);
    }
  });

export const testIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; connectorId: string }) => {
    if (!isConnectorId(d?.connectorId)) throw new Error("Unknown integration.");
    return { projectId: pid(d), connectorId: d.connectorId };
  })
  .handler(async ({ data, context }) => {
    const { data: projectRole, error: roleError } = await context.supabase.rpc("project_role", {
      _pid: data.projectId,
    });
    if (roleError || !canEditProjectWithVerifiedEmail(projectRole, context.claims["emailVerified"])) {
      throw new Error("Only project owners and verified editors can test integrations.");
    }
    const { data: canEdit, error: canEditError } = await context.supabase.rpc("can_edit_project", {
      _pid: data.projectId,
    });
    if (canEditError || !canEdit)
      throw new Error("Only project owners and verified editors can test integrations.");
    const { data: integration, error: integrationError } = await context.supabase
      .from("integrations")
      .select("connected_by")
      .eq("project_id", data.projectId)
      .eq("provider", data.connectorId)
      .maybeSingle();
    if (
      integrationError ||
      !integration ||
      !canTestIntegration(
        projectRole,
        context.claims["emailVerified"],
        context.userId,
        integration.connected_by,
      )
    ) {
      throw new Error(
        "Only the project owner or the teammate who connected this integration can run a test.",
      );
    }
    const { data: proj } = await context.supabase.from("projects").select("name").eq("id", data.projectId).single();
    const app = proj?.name ?? "your app";
    const { performIntegration } = await import("@/lib/integrations.server");
    try {
      switch (data.connectorId) {
        case "slack":
          await performIntegration(data.projectId, "slack.send", { text: `:white_check_mark: Test from *${app}* on Builder88 — your app can post here now.` }, "test");
          return { message: "Test message posted to Slack." };
        case "google_sheets":
          await performIntegration(data.projectId, "sheets.append", { row: { Event: "Builder88 test", App: app, Time: new Date().toISOString() } }, "test");
          return { message: "Test row added to your sheet." };
        case "google_mail":
          await performIntegration(data.projectId, "gmail.notify", { subject: `Test from ${app}`, text: `Your Builder88 app “${app}” can now email you notifications.` }, "test");
          return { message: "Test email sent." };
        default: {
          const events = (await performIntegration(data.projectId, "calendar.upcoming", {}, "test")) as unknown[];
          return { message: `Calendar reachable — ${events.length} upcoming event${events.length === 1 ? "" : "s"} found.` };
        }
      }
    } catch (err) {
      throw friendly(err);
    }
  });

export const runAutomationNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { automationId: string }) => {
    if (typeof d?.automationId !== "string" || !UUID.test(d.automationId)) throw new Error("Unknown automation.");
    return { automationId: d.automationId };
  })
  .handler(async ({ data, context }) => {
    const { data: a } = await context.supabase.from("automations").select("*").eq("id", data.automationId).maybeSingle();
    if (!a) throw new Error("Automation not found.");
    const { data: projectRole, error: roleError } = await context.supabase.rpc("project_role", {
      _pid: a.project_id,
    });
    if (roleError || !canEditProjectWithVerifiedEmail(projectRole, context.claims["emailVerified"])) {
      throw new Error("Only project owners and verified editors can run automations.");
    }
    const { data: canEdit, error: canEditError } = await context.supabase.rpc("can_edit_project", {
      _pid: a.project_id,
    });
    if (canEditError || !canEdit)
      throw new Error("Only project owners and verified editors can run automations.");
    const { executeAutomation } = await import("@/lib/automations.server");
    return executeAutomation(a, { ...SAMPLE_EVENT_DATA, app: "Test run" }, "test");
  });
