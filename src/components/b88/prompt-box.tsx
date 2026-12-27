import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Composer } from "@/components/b88/composer";
import { firstPrompt, type StartMode } from "@/lib/commands";
import { nameFromPrompt } from "@/lib/html";
import { neonClient } from "@/integrations/supabase/client";
import { createMyProject } from "@/lib/neon-projects";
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
  const projectOwnerId = useRef<string | null>(null);
  const sending = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const draft = sessionStorage.getItem("b88_pending_prompt");
    if (!draft) return;
    try {
      const parsed = JSON.parse(draft);
      if (typeof parsed.text === "string") setValue(parsed.text);
      if (["build", "discuss", "goal"].includes(parsed.mode)) setMode(parsed.mode);
    } catch {
      // The form can still start a new app if the stored draft is malformed.
    }
    sessionStorage.removeItem("b88_pending_prompt");
  }, []);

  async function ensureProject(): Promise<string> {
    const { data: { user } } = await neonClient.auth.getUser();
    if (!user) throw new Error("Sign in to attach files or create a project.");
    if (projectOwnerId.current !== user.id) {
      projectOwnerId.current = user.id;
      projectId.current = null;
    }
    if (!projectId.current) {
      const ownerId = user.id;
      projectId.current = (async () => {
        try {
          const project = await createMyProject({ name: "Untitled app", description: null });
          return project.id;
        } catch {
          if (projectOwnerId.current === ownerId) projectId.current = null;
          throw new Error("Could not save the app to your account.");
        }
      })();
    }
    return projectId.current;
  }

  async function submit(text: string, attachments: ChatAttachment[]) {
    const prompt = firstPrompt(text, mode);
    if (!prompt || sending.current) return;
    sending.current = true;
    try {
      const { data: { user } } = await neonClient.auth.getUser();
      if (!user) {
        sessionStorage.setItem("b88_pending_prompt", JSON.stringify({ text, mode }));
        if (attachments.length) toast("Sign in and reattach your files to continue.");
        await navigate({ to: "/auth", search: { redirect: window.location.pathname } });
        return;
      }
      const id = await ensureProject();
      const { data: updated, error } = await neonClient.from("projects").update({ name: nameFromPrompt(prompt), description: prompt, updated_at: new Date().toISOString() }).eq("id", id).eq("owner_id", user.id).select("id").single();
      if (error || !updated) toast.error("Your app was created, but its name did not save.");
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
