import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type User = NonNullable<Awaited<ReturnType<typeof supabase.auth.getUser>>["data"]["user"]>;

export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return { user, ready };
}

export const PENDING_PROMPT_KEY = "b88_pending_prompt";
