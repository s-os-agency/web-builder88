import { Link } from "@tanstack/react-router";
import { Logo } from "./logo";

export function AppTopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-5">
        <Logo />
        <nav className="ml-4 hidden gap-1 text-sm sm:flex">
          <Link to="/projects" className="rounded-full px-3 py-1.5 text-muted-foreground hover:text-foreground" activeProps={{ className: "bg-surface text-foreground" }}>My apps</Link>
          <Link to="/templates" className="rounded-full px-3 py-1.5 text-muted-foreground hover:text-foreground">Templates</Link>
        </nav>
        <div className="ml-auto flex items-center gap-3">{children}</div>
      </div>
    </header>
  );
}
