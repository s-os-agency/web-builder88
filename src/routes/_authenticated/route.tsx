import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { neonClient } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: Authenticated,
});
function Authenticated() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    const bounce = () => { setReady(false); void navigate({ to: "/auth", search: { redirect: window.location.pathname + window.location.search }, replace: true }); };
    void neonClient.auth.getUser().then(({ data }) => {
      if (!active) return;
      if (!data.user) return bounce();
      setReady(true);
    }).catch(() => { if (active) bounce(); });
    const { data } = neonClient.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT" || !session) bounce();
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [navigate]);
  return ready ? <Outlet /> : <p className="p-8 text-muted-foreground" role="status">Opening your workspace…</p>;
}
