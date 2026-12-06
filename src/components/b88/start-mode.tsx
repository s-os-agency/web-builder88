import { Hammer, ListChecks, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StartMode } from "@/lib/commands";

const MODES = [
  { value: "build", label: "Build", icon: Hammer },
  { value: "plan", label: "Plan", icon: ListChecks },
  { value: "goal", label: "Goal", icon: Target },
] as const;

export function StartModeSelector({ mode, onChange }: { mode: StartMode; onChange: (mode: StartMode) => void }) {
  return (
    <div role="group" aria-label="Starting mode" className="inline-flex max-w-full gap-1 rounded-full bg-background p-1">
      {MODES.map(({ value, label, icon: Icon }) => (
        <Button key={value} type="button" size="sm" variant={mode === value ? "default" : "ghost"} aria-pressed={mode === value} onClick={() => onChange(value)} className="gap-1.5 rounded-full px-3">
          <Icon />{label}
        </Button>
      ))}
    </div>
  );
}