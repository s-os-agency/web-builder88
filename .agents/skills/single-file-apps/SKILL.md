---
name: single-file-apps
description: Rules for producing polished, fully working single-file HTML/JS apps from a plain-language prompt. Use when writing or tuning Build88's Build-mode prompt, creating seed templates, or generating any standalone HTML app.
---

# Generating single-file apps

## Output contract (Build88 Build mode)
1. One short friendly sentence on what was built or changed.
2. One ```html fenced block holding a COMPLETE `<!doctype html>` document (must end with `</html>`; truncated output is rejected).
3. A `SUGGESTIONS:` line followed by exactly 3 lines starting with `- `.
Discuss mode: no code, concise bullets, same SUGGESTIONS footer.

## Technical rules
- Everything inline: one `<style>`, one `<script>`. External assets only from CDNs (Google Fonts, Chart.js, etc.).
- Include `<meta name="viewport" content="width=device-width,initial-scale=1">`.
- Persist state with `localStorage` (Build88's sandbox shim backs it; never rely on cookies, IndexedDB or same-origin access). Wrap JSON.parse in safe defaults.
- Accounts when requested: local sign-up/sign-in stored in localStorage.
- No `fetch` to private APIs, no secrets, no `window.parent`/`top` access, no auto-opening popups.
- When editing: start from the CURRENT APP HTML, keep working features, return the full updated document — never a diff.

## Quality bar
- Real functionality: create/edit/delete, validation, empty states, confirmations, keyboard support (Enter to submit).
- Mobile-first responsive layout; test mentally at 390px and 1280px.
- Deliberate design: a distinct palette and font pairing per app (apply user STYLE SETTINGS and reference image when given), 8px spacing rhythm, clear hierarchy, hover/focus states, subtle transitions.
- Realistic sample content, never lorem ipsum. Accessible labels, contrast ≥ 4.5:1, semantic HTML.
- Escape user text before inserting into innerHTML.

## Checklist before returning
Document complete · works after reload · usable on phone · no console errors · 3 suggestions present.
