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

- Workflow state and side effects are owned by the `advance_lead` database transaction; client gate queries are advisory so direct writes cannot bypass validation.
- `pipeline_tasks` is authoritative for transition metadata; `workflowCatalog()` must match it in regression tests so UI labels cannot silently drift.
- New lead intake uses `create_lead` to create parent and child records atomically; this prevents orphan records under rep-scoped access.
- Workflow integrity tests use rolled-back RAR-T fixtures and never mutate persisted business records.
