import { useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Composer } from "@/components/b88/composer";
import { firstPrompt, type StartMode } from "@/lib/commands";
import { nameFromPrompt } from "@/lib/html";
import { localDb } from "@/lib/local-db";
import { stashStartAttachments, type ChatAttachment } from "@/lib/uploads";

const IDEAS = [
  "a CRM for my yoga studio with class bookings",
  "a habit tracker with streaks and weekly charts",
  "an inventory app for my coffee shop",
  "a client portal to share invoices and files",
  "a recipe planner that builds my grocery list",
];
const START_COMMANDS = ["AI"];

/** The builder's chat box on the start pages: the first message creates the app and opens the builder. */
export function PromptBox({ autoFocus = false, glow = true }: { autoFocus?: boolean; glow?: boolean }) {
  const [value, setValue] = useState("");
  const [mode, setMode] = useState<StartMode>("build");
  const projectId = useRef<Promise<string> | null>(null);
  const sending = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();

  function ensureProject(): Promise<string> {
    projectId.current ??= (async () => {
      const { data, error } = await localDb.from("projects").insert({ name: "Untitled app", description: null }).select("id").single();
      if (error || !data) { projectId.current = null; throw new Error("Could not create the app"); }
      return data.id;
    })();
    return projectId.current;
  }

  async function submit(text: string, attachments: ChatAttachment[]) {
    const prompt = firstPrompt(text, mode);
    if (!prompt || sending.current) return;
    sending.current = true;
    try {
      const id = await ensureProject();
      await localDb.from("projects").update({ name: nameFromPrompt(prompt), description: prompt }).eq("id", id);
      stashStartAttachments(id, attachments);
      setValue("");
      await navigate({ to: "/build/$id", params: { id }, search: { prompt } });
    } catch (e) {
      sending.current = false;
      toast.error(e instanceof Error ? e.message : "Could not create the app");
    }
  }

  return (
    <div className="relative w-full text-left">
      {glow && <div className="absolute -inset-px rounded-2xl bg-gradient-primary opacity-40 blur-xl" aria-hidden />}
      <div className="relative">
        <Composer
          projectId={ensureProject}
          autoFocus={autoFocus}
          ideas={IDEAS}
          commandGroups={START_COMMANDS}
          value={value}
          onChange={setValue}
          mode={mode}
          onModeChange={setMode}
          busy={false}
          onStop={() => {}}
          onSubmit={(t, a) => void submit(t, a)}
          menuExtras={[]}
          textareaRef={textareaRef}
        />
      </div>
    </div>
  );
}
