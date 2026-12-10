import { useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { fileUrl, uploadAsset } from "@/lib/uploads";
import { THEMES } from "@/lib/themes";

/** referencePath = uploaded image in cloud storage; referenceImage = legacy inline image. */
export type AppStyle = { theme?: string; primary?: string; background?: string; font?: string; layout?: string; referenceImage?: string; referencePath?: string };

const FONTS = ["Inter", "Space Grotesk", "Playfair Display", "DM Sans", "Fraunces", "IBM Plex Sans", "Outfit", "JetBrains Mono", "Unbounded", "Chakra Petch"];
const LAYOUTS = ["Sidebar dashboard", "Top navigation", "Single page", "Card grid", "Mobile-first tabs", "Immersive scroll portal"];
const SWATCHES = ["#38e1c4", "#ff5a1f", "#4f7cff", "#ffcc33", "#e2367a", "#22c55e", "#111827"];

export function StylePanel({ projectId, value, onSave, onApply }: { projectId: string; value: AppStyle; onSave: (s: AppStyle) => void; onApply: (s: AppStyle) => void }) {
  const [s, setS] = useState<AppStyle>(value);
  const [uploading, setUploading] = useState(false);
  const set = (k: keyof AppStyle, v: string | undefined) => setS((p) => ({ ...p, [k]: v }));
  const refSrc = s.referencePath ? fileUrl(s.referencePath) : s.referenceImage;

  async function upload(f: File) {
    if (!f.type.startsWith("image/")) { toast.error("Pick an image (PNG, JPG or WebP)."); return; }
    setUploading(true);
    try {
      const a = await uploadAsset(projectId, f);
      setS((p) => {
        const { referenceImage: _old, ...rest } = p;
        return { ...rest, referencePath: a.path };
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
    setUploading(false);
  }

  return (
    <div className="space-y-7">
      <div>
        <Label>Theme</Label>
        <div className="mt-3 space-y-2">
          {THEMES.map((t) => {
            const on = s.theme === t.key;
            return (
              <button
                key={t.key}
                aria-pressed={on}
                onClick={() => setS((p) => (on ? (({ theme: _t, ...rest }) => rest)(p) : { ...p, theme: t.key, ...t.defaults }))}
                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${on ? "border-primary bg-primary/10" : "border-border hover:border-primary/60"}`}
              >
                <span className="flex h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-border">
                  {t.swatch.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{t.name}{on && <span className="ml-2 text-xs text-primary">On</span>}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{t.description}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">A theme sets colors, fonts and layout, and teaches the AI that style. Click again to turn it off.</p>
      </div>
      <div>
        <Label>Brand color</Label>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {SWATCHES.map((c) => (
            <button key={c} aria-label={c} onClick={() => set("primary", c)} className={`size-8 rounded-full border-2 ${s.primary === c ? "border-foreground" : "border-transparent"}`} style={{ background: c }} />
          ))}
          <input type="color" value={s.primary ?? "#38e1c4"} onChange={(e) => set("primary", e.target.value)} className="size-8 cursor-pointer rounded-full border-0 bg-transparent" aria-label="Custom color" />
        </div>
      </div>
      <div>
        <Label>Background</Label>
        <div className="mt-3 flex gap-2">
          {[["Light", "#ffffff"], ["Soft", "#f5f3ee"], ["Dark", "#0b1220"], ["Ocean", "#071a24"]].map(([n, c]) => (
            <button key={c} onClick={() => set("background", c)} className={`flex-1 rounded-lg border px-2 py-2 text-xs ${s.background === c ? "border-primary" : "border-border"}`}>
              <span className="mx-auto mb-1 block size-5 rounded-full border border-border" style={{ background: c }} />{n}
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>Font</Label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {FONTS.map((f) => (
            <button key={f} onClick={() => set("font", f)} className={`rounded-lg border px-3 py-2 text-left text-sm ${s.font === f ? "border-primary bg-surface-2" : "border-border"}`}>{f}</button>
          ))}
        </div>
      </div>
      <div>
        <Label>Layout</Label>
        <div className="mt-3 flex flex-wrap gap-2">
          {LAYOUTS.map((l) => (
            <button key={l} onClick={() => set("layout", l)} className={`rounded-full border px-3 py-1.5 text-xs ${s.layout === l ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{l}</button>
          ))}
        </div>
      </div>
      <div>
        <Label>Reference image</Label>
        {refSrc ? (
          <div className="relative mt-3 overflow-hidden rounded-xl border border-border">
            <img src={refSrc} alt="Reference" className="max-h-48 w-full object-cover" />
            <button onClick={() => setS(({ referenceImage: _a, referencePath: _b, ...rest }) => rest)} aria-label="Remove image" className="absolute right-2 top-2 rounded-full bg-background/80 p-1"><X className="size-4" /></button>
          </div>
        ) : (
          <label
            className="mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground hover:border-primary"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void upload(f); }}
          >
            {uploading ? <Loader2 className="size-6 animate-spin text-primary" /> : <ImagePlus className="size-6" />}
            {uploading ? "Uploading…" : "Upload or drop a screenshot or moodboard"}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
          </label>
        )}
        <p className="mt-2 text-xs text-muted-foreground">Builder88's AI looks at this image to match its colors, spacing and mood.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="glass" className="flex-1" disabled={uploading} onClick={() => onSave(s)}>Save</Button>
        <Button variant="hero" className="flex-1" disabled={uploading} onClick={() => onApply(s)}>Apply to app</Button>
      </div>
    </div>
  );
}
