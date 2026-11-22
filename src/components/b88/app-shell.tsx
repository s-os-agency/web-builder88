import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { Logo } from "./logo";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/lib/session";

export function AppTopBar({ children }: { children?: React.ReactNode }) {
  const { user } = useUser();
  const navigate = useNavigate();
  const qc = useQueryClient();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-5">
        <Logo />
        <nav className="ml-4 hidden gap-1 text-sm sm:flex">
          <Link to="/projects" className="rounded-full px-3 py-1.5 text-muted-foreground hover:text-foreground" activeProps={{ className: "bg-surface text-foreground" }}>My apps</Link>
          <Link to="/templates" className="rounded-full px-3 py-1.5 text-muted-foreground hover:text-foreground">Templates</Link>
          <Link to="/skills" className="rounded-full px-3 py-1.5 text-muted-foreground hover:text-foreground" activeProps={{ className: "bg-surface text-foreground" }}>Skills</Link>
          <Link to="/connections" className="rounded-full px-3 py-1.5 text-muted-foreground hover:text-foreground" activeProps={{ className: "bg-surface text-foreground" }}>Connections</Link>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {children}
          <span className="hidden max-w-40 truncate text-sm text-muted-foreground md:block">{user?.email}</span>
          <button onClick={signOut} aria-label="Sign out" className="rounded-full p-2 text-muted-foreground hover:bg-surface hover:text-foreground"><LogOut className="size-4" /></button>
        </div>
      </div>
    </header>
  );
}
