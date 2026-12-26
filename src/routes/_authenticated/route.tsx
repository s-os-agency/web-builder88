import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { setLocalUserScope } from "@/lib/local-db";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: Authenticated,
});
function Authenticated() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    const bounce = () => { setReady(false); setLocalUserScope(null); void navigate({ to: "/auth", search: { redirect: window.location.pathname + window.location.search }, replace: true }); };
    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      if (!data.user) return bounce();
      setLocalUserScope(data.user.id);
      setReady(true);
    }).catch(() => { if (active) bounce(); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT" || !session) bounce();
      else if (event === "SIGNED_IN") setLocalUserScope(session.user.id);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [navigate]);
  return ready ? <Outlet /> : <p className="p-8 text-muted-foreground" role="status">Opening your workspace…</p>;
}
