import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowUp, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StartModeSelector } from "@/components/b88/start-mode";
import { firstPrompt, type StartMode } from "@/lib/commands";

const IDEAS = [
  "a CRM for my yoga studio with class bookings",
  "a habit tracker with streaks and weekly charts",
  "an inventory app for my coffee shop",
  "a client portal to share invoices and files",
  "a recipe planner that builds my grocery list",
];

export function PromptBox({ autoFocus = false }: { autoFocus?: boolean }) {
  const [value, setValue] = useState("");
  const [mode, setMode] = useState<StartMode>("build");
  const [idea, setIdea] = useState(0);
  const [typed, setTyped] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const target = IDEAS[idea] ?? "";
    if (typed.length < target.length) {
      const t = setTimeout(() => setTyped(target.slice(0, typed.length + 1)), 40);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => { setTyped(""); setIdea((idea + 1) % IDEAS.length); }, 2200);
    return () => clearTimeout(t);
  }, [typed, idea]);

  function submit() {
    const prompt = firstPrompt(value, mode);
    if (!prompt) return;
    navigate({ to: "/projects", search: { prompt } });
  }

  return (
    <div className="relative mx-auto w-full max-w-2xl">
      <div className="absolute -inset-px rounded-3xl bg-gradient-primary opacity-40 blur-xl" aria-hidden />
      <div className="relative rounded-3xl border border-border bg-surface/90 p-3 text-left shadow-card backdrop-blur">
        <StartModeSelector mode={mode} onChange={setMode} />
        <div className="relative">
          <textarea
            autoFocus={autoFocus}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            rows={3}
            aria-label="Describe your app"
            className="w-full resize-none bg-transparent px-3 pt-2 text-base text-foreground outline-none placeholder:text-transparent md:text-lg"
            placeholder="Describe your app"
          />
          {!value && (
            <div className="pointer-events-none absolute left-3 top-2 text-base text-muted-foreground md:text-lg">
              {mode === "plan" ? "Plan " : mode === "goal" ? "My goal: " : "Build me "}{typed}<span className="animate-caret text-primary">|</span>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between px-1 pt-1">
          <span className="flex min-w-0 items-center gap-1.5 pr-2 text-xs text-muted-foreground"><Paperclip className="size-3.5 shrink-0" /> Add reference images in the builder</span>
          <Button onClick={submit} disabled={!value.trim()} aria-label={mode === "plan" ? "Create plan" : mode === "goal" ? "Start goal" : "Build"} variant="hero" size="icon" className="size-10 shrink-0 rounded-full">
            <ArrowUp className="size-5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
