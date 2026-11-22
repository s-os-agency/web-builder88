<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Build88 architecture
- AI generation streams from the server route `/api/generate`, which verifies the bearer token and project edit rights itself; why: server routes skip server-fn middleware.
- Generated apps render only through `sandboxHtml()` in iframes without `allow-same-origin`; why: srcdoc would otherwise inherit the app origin and its login session.
- Project access goes through the `project_role` / `can_view_project` / `can_edit_project` SQL helpers; why: one place for owner + teammate rules.
- Public apps are read via the `get_public_app` and `log_app_view` functions only; why: no anonymous read access to the projects table.
