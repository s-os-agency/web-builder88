import { Link } from "@tanstack/react-router";

export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="b88g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--primary-glow)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#b88g)" />
      <circle cx="12" cy="16" r="5" fill="none" stroke="var(--primary-foreground)" strokeWidth="2.4" />
      <circle cx="21" cy="16" r="5" fill="none" stroke="var(--primary-foreground)" strokeWidth="2.4" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
      <LogoMark />
      Build<span className="text-primary">88</span>
    </Link>
  );
}
