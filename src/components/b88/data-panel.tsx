import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Database, Download, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { fileUrl, formatBytes } from "@/lib/files";
import { uploadAsset } from "@/lib/uploads";

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataPanel({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const { data = [], refetch, isLoading } = useQuery({
    queryKey: ["app-records", projectId],
    queryFn: async () => (await supabase.from("app_records").select("id, collection, data, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(1000)).data ?? [],
  });
  const collections = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of data) m.set(r.collection, (m.get(r.collection) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [data]);
  const [active, setActive] = useState<string | null>(null);
  const current = active ?? collections[0]?.[0] ?? null;
  const rows = data.filter((r) => r.collection === current);
  const columns = useMemo(() => {
    const keys = new Set<string>();
    for (const r of rows.slice(0, 50)) if (r.data && typeof r.data === "object" && !Array.isArray(r.data)) Object.keys(r.data).forEach((k) => keys.add(k));
    return [...keys].slice(0, 6);
  }, [rows]);

  function exportCsv() {
    const all = new Set<string>();
    rows.forEach((r) => Object.keys((r.data as Record<string, unknown>) ?? {}).forEach((k) => all.add(k)));
    const cols = ["id", "created_at", ...all];
    const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const lines = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(c === "id" ? r.id : c === "created_at" ? r.created_at : cellText((r.data as Record<string, unknown>)?.[c]))).join(","))];
    download(`${current}.csv`, lines.join("\n"), "text/csv");
  }

  return (
    <section className="rounded-2xl border border-border bg-surface/60 p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Cloud data</h2>
          <p className="mt-1 text-sm text-muted-foreground">Records your app saved with the Cloud database plugin. Shared by everyone using the app.</p>
        </div>
        {rows.length > 0 && (
          <div className="flex gap-2">
            <Button size="sm" variant="glass" onClick={exportCsv}><Download />CSV</Button>
            <Button size="sm" variant="ghost" onClick={() => download(`${current}.json`, JSON.stringify(rows.map((r) => ({ id: r.id, createdAt: r.created_at, ...(r.data as object) })), null, 2), "application/json")}><Download />JSON</Button>
          </div>
        )}
      </div>
      {isLoading ? <div className="mt-5 h-24 animate-pulse rounded-xl bg-surface-2/50" /> : collections.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-border p-8 text-center">
          <Database className="size-7 text-muted-foreground" />
          <p className="mt-3 font-medium">No data yet</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Turn on the Cloud database plugin in the builder and ask Builder88 to save things like sign-ups, orders or tasks.</p>
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap gap-2">
            {collections.map(([c, n]) => (
              <button key={c} onClick={() => setActive(c)} className={`rounded-full border px-3 py-1 text-xs ${c === current ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground"}`}>
                <span className="font-mono">{c}</span> · {n}
              </button>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2/50 text-xs text-muted-foreground">
                <tr>{columns.map((c) => <th key={c} className="px-3 py-2 font-medium">{c}</th>)}<th className="px-3 py-2 font-medium">Added</th>{canEdit && <th className="w-10" />}</tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.slice(0, 200).map((r) => (
                  <tr key={r.id}>
                    {columns.map((c) => <td key={c} className="max-w-[220px] truncate px-3 py-2">{cellText((r.data as Record<string, unknown>)?.[c])}</td>)}
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</td>
                    {canEdit && (
                      <td className="px-2">
                        <button aria-label="Delete record" onClick={async () => { const { error } = await supabase.from("app_records").delete().eq("id", r.id); if (error) toast.error("Couldn't delete"); refetch(); }}><Trash2 className="size-4 text-muted-foreground hover:text-destructive" /></button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 200 && <p className="mt-2 text-xs text-muted-foreground">Showing the newest 200 of {rows.length}. Export to see everything.</p>}
        </>
      )}
    </section>
  );
}

type StoredFile = { name: string; path: string; size: number; type: string; created: string };

export function FilesPanel({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const { data = [], refetch, isLoading } = useQuery({
    queryKey: ["app-files", projectId],
    queryFn: async () => {
      const out: (StoredFile & { folder: string })[] = [];
      for (const folder of ["uploads", "assets"] as const) {
        const { data: list } = await supabase.storage.from("build88-files").list(`${projectId}/${folder}`, { limit: 200, sortBy: { column: "created_at", order: "desc" } });
        for (const f of list ?? []) {
          if (!f.id) continue;
          const meta = (f.metadata ?? {}) as { size?: number; mimetype?: string };
          out.push({ folder, name: f.name.replace(/^[0-9a-f-]{36}-/, ""), path: `${projectId}/${folder}/${f.name}`, size: meta.size ?? 0, type: meta.mimetype ?? "", created: f.created_at ?? "" });
        }
      }
      return out;
    },
  });

  async function onFiles(files: FileList) {
    setUploading(true);
    for (const f of Array.from(files).slice(0, 10)) {
      try { await uploadAsset(projectId, f); } catch (e) { toast.error((e as Error).message); }
    }
    setUploading(false);
    refetch();
    toast.success("Uploaded — mention the file in the builder chat to use it in your app");
  }

  const groups = [
    { k: "uploads", title: "Uploaded by your app's users" },
    { k: "assets", title: "Your assets (chat attachments, logos, reference images)" },
  ];

  return (
    <section className="rounded-2xl border border-border bg-surface/60 p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Files</h2>
          <p className="mt-1 text-sm text-muted-foreground">Images and documents stored securely in the cloud for this app.</p>
        </div>
        {canEdit && (
          <>
            <Button size="sm" variant="hero" disabled={uploading} onClick={() => inputRef.current?.click()}>{uploading ? <Loader2 className="animate-spin" /> : <Upload />}Upload</Button>
            <input ref={inputRef} type="file" multiple className="hidden" onChange={(e) => { if (e.target.files?.length) void onFiles(e.target.files); e.target.value = ""; }} />
          </>
        )}
      </div>
      {isLoading ? <div className="mt-5 h-24 animate-pulse rounded-xl bg-surface-2/50" /> : groups.map((g) => {
        const files = data.filter((f) => f.folder === g.k);
        return (
          <div key={g.k} className="mt-6">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.title}</h3>
            {files.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No files yet.</p> : (
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {files.map((f) => (
                  <li key={f.path} className="flex items-center gap-3 rounded-xl border border-border p-2.5">
                    {f.type.startsWith("image/") && f.type !== "image/svg+xml" ? (
                      <img src={fileUrl(f.path)} alt="" loading="lazy" className="size-11 rounded-lg object-cover" />
                    ) : (
                      <span className="flex size-11 items-center justify-center rounded-lg bg-surface-2"><FileText className="size-5 text-muted-foreground" /></span>
                    )}
                    <a href={fileUrl(f.path)} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{f.name}</span>
                      <span className="text-xs text-muted-foreground">{formatBytes(f.size)}{f.created && ` · ${new Date(f.created).toLocaleDateString()}`}</span>
                    </a>
                    <button aria-label="Copy link" onClick={() => { navigator.clipboard.writeText(new URL(fileUrl(f.path), window.location.origin).toString()); toast.success("Link copied"); }} className="rounded p-1 text-muted-foreground hover:text-foreground"><Copy className="size-4" /></button>
                    {canEdit && <button aria-label="Delete file" onClick={async () => { const { error } = await supabase.storage.from("build88-files").remove([f.path]); if (error) toast.error("Couldn't delete"); refetch(); }} className="rounded p-1 text-muted-foreground hover:text-destructive"><Trash2 className="size-4" /></button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}
