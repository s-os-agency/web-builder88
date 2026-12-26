import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { completeConnection, startConnect } from "@/lib/connections.functions";
import { connectorMeta, type ConnectorId } from "@/lib/connectors";

function waitForOAuthCompletion(popup: Window, connectorId: string) {
  return new Promise<string | null>((resolve, reject) => {
    let poll: number | undefined;
    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      if (poll !== undefined) window.clearInterval(poll);
    };
    const onMessage = (event: MessageEvent) => {
      const type = event.data?.type;
      if (
        event.origin !== window.location.origin ||
        event.source !== popup ||
        event.data?.connectorId !== connectorId ||
        (type !== "appUserConnectorOAuthComplete" && type !== "appUserConnectorOAuthFailed")
      ) return;
      cleanup();
      if (type === "appUserConnectorOAuthComplete") {
        resolve(typeof event.data?.code === "string" ? event.data.code : null);
        return;
      }
      popup.close();
      reject(new Error(typeof event.data?.error === "string" && event.data.error ? `Couldn't connect: ${event.data.error}` : "The connection was not completed."));
    };
    window.addEventListener("message", onMessage);
    poll = window.setInterval(() => {
      if (!popup.closed) return;
      cleanup();
      reject(new Error("The sign-in window was closed before finishing."));
    }, 500);
  });
}

/** Per-user OAuth popup flow for Slack / Google. Resolves true once the connection is saved. */
export function useConnect(onDone?: () => void) {
  const start = useServerFn(startConnect);
  const complete = useServerFn(completeConnection);
  const [connecting, setConnecting] = useState<ConnectorId | null>(null);

  async function connect(connectorId: ConnectorId, reconnect = false): Promise<boolean> {
    const name = connectorMeta(connectorId)?.name ?? connectorId;
    // Open during the click so the browser doesn't block it.
    const popup = window.open("", "b88-oauth", "width=600,height=720");
    if (!popup) { toast.error("Your browser blocked the sign-in window. Allow pop-ups and try again."); return false; }
    try {
      popup.document.title = `Connect ${name}`;
      const status = popup.document.createElement("p");
      status.style.cssText = "font-family:system-ui;padding:24px";
      status.textContent = `Opening ${name}…`;
      popup.document.body.replaceChildren(status);
    } catch { /* cross-origin later */ }
    setConnecting(connectorId);
    try {
      const { authorizationUrl } = await start({ data: { connectorId } });
      const completion = waitForOAuthCompletion(popup, connectorId);
      popup.location.href = authorizationUrl;
      const code = await completion;
      // Exchange here, never in the popup: the popup has no Builder88 session.
      if (!code) throw new Error(`${name} connected, but Builder88 can't keep using it in the background. A workspace admin needs to allow offline access for ${name}.`);
      await complete({ data: { connectorId, code } });
      toast.success(reconnect ? `Reconnected to ${name}` : `Connected to ${name}`);
      onDone?.();
      return true;
    } catch (e) {
      try { popup.close(); } catch { /* already closed */ }
      toast.error((e as Error).message || `Couldn't connect ${name}`);
      return false;
    } finally {
      setConnecting(null);
    }
  }

  return { connect, connecting };
}
