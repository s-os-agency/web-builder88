import { Link } from "@tanstack/react-router";
import logo from "@/assets/builder88-logo.png.asset.json";

export function LogoMark({ className = "size-8" }: { className?: string }) {
  return <img src={logo.url} alt="" aria-hidden="true" width={256} height={256} decoding="async" className={`${className} object-contain`} />;
}

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
      <LogoMark />
      <span>Builder<span className="text-primary">88</span></span>
    </Link>
  );
}
