import { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export type AppStyle = { primary?: string; background?: string; font?: string; layout?: string; referenceImage?: string };

const FONTS = ["Inter", "Space Grotesk", "Playfair Display", "DM Sans", "Fraunces", "IBM Plex Sans", "Outfit", "JetBrains Mono"];
const LAYOUTS = ["Sidebar dashboard", "Top navigation", "Single page", "Card grid", "Mobile-first tabs"];
const SWATCHES = ["#38e1c4", "#ff5a1f", "#4f7cff", "#ffcc33", "#e2367a", "#22c55e", "#111827"];

async function toDataUrl(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 768 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}

export function StylePanel({ value, onSave, onApply }: { value: AppStyle; onSave: (s: AppStyle) => void; onApply: (s: AppStyle) => void }) {
  const [s, setS] = useState<AppStyle>(value);
  const set = (k: keyof AppStyle, v: string | undefined) => setS((p) => ({ ...p, [k]: v }));
  return (
    <div className="space-y-7">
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
        {s.referenceImage ? (
          <div className="relative mt-3 overflow-hidden rounded-xl border border-border">
            <img src={s.referenceImage} alt="Reference" className="max-h-48 w-full object-cover" />
            <button onClick={() => set("referenceImage", undefined)} aria-label="Remove image" className="absolute right-2 top-2 rounded-full bg-background/80 p-1"><X className="size-4" /></button>
          </div>
        ) : (
          <label className="mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground hover:border-primary">
            <ImagePlus className="size-6" /> Upload a screenshot or moodboard
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) set("referenceImage", await toDataUrl(f)); }} />
          </label>
        )}
      </div>
      <div className="flex gap-2">
        <Button variant="glass" className="flex-1" onClick={() => onSave(s)}>Save</Button>
        <Button variant="hero" className="flex-1" onClick={() => onApply(s)}>Apply to app</Button>
      </div>
    </div>
  );
}
