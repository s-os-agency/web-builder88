import { Link } from "@tanstack/react-router";

export function LogoMark({ className = "size-8" }: { className?: string }) {
  return <span aria-hidden="true" className={`${className} inline-flex shrink-0 items-center justify-center rounded-lg border border-primary/35 bg-primary/10 font-display text-sm font-bold leading-none tracking-[-0.09em] text-primary`}>88</span>;
}

export function Logo() {
  return (
    <Link to="/" aria-label="Builder88 home" className="inline-flex items-center whitespace-nowrap font-display text-[1.4rem] font-bold leading-none tracking-[-0.055em] text-foreground">
      <span>Builder<span className="text-primary">88</span></span>
    </Link>
  );
}
