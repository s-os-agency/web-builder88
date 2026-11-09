/** Pulls a full HTML document out of an AI reply. Returns null when none is present. */
export function extractHtml(text: string): string | null {
  const fenced = text.match(/```html\s*([\s\S]*?)(```|$)/i);
  const body = (fenced ? fenced[1] : text) ?? "";
  const start = body.search(/<!doctype html|<html/i);
  if (start === -1) return null;
  const end = body.toLowerCase().lastIndexOf("</html>");
  return end === -1 ? body.slice(start) : body.slice(start, end + 7);
}

/** Splits the reply into the chat-facing text (without the code) and suggestion chips. */
export function splitReply(text: string): { message: string; suggestions: string[] } {
  let message = text.replace(/```html[\s\S]*?(```|$)/gi, "").trim();
  const sugMatch = message.match(/SUGGESTIONS:\s*([\s\S]*)$/i);
  let suggestions: string[] = [];
  if (sugMatch) {
    suggestions = (sugMatch[1] ?? "")
      .split("\n")
      .map((l) => l.replace(/^[-*\d.\s]+/, "").trim())
      .filter(Boolean)
      .slice(0, 3);
    message = message.slice(0, sugMatch.index).trim();
  }
  return { message, suggestions };
}

export function slugify(name: string) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "app";
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}
