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
- Outbound email goes only through `src/lib/crm/mail.server.ts` (`sendMail`), which reads `EMAIL_FROM` and logs every attempt to `email_log`; one sender keeps deliverability and auditing consistent.
- Server functions authorize with `src/lib/crm/authz.server.ts` (`assertCanEditLead`, `assertFinanceForLead`, `assertManager`) before touching a lead; a signed-in session alone is not enough.
- Business dates and times use America/Chicago via `src/lib/crm/tz.ts`; UTC dates mislabel evening events.
- Invoice amounts, balances and milestone payouts are computed in the database (`invoice_compute`, payout snapshots), never trusted from the client.
- New sign-ups get a profile only; roles come from manager invites in `user_roles`, so self sign-up cannot grant access.
- Test data is created only through `advance_lead`/`create_lead` (transactional seeder); `purge_test_data` runs only on Sam's explicit "purge test data now".
- PL/pgSQL functions must not declare variables named like columns they query (e.g. `kind`); ambiguity errors break transitions at runtime only.
- Private files open only via `getFileUrl` (`src/lib/crm/files.functions.ts`, hook `useFileUrl`): lead-access check, then a 120 s signed URL; never authenticated object URLs or `download()` in the client, and uploads use `cacheControl: "0"`, so the storage CDN cannot serve one user's cached file to another.
- Test-account passwords are set only by Admins via `setTestUserPassword` and only for `app_metadata.test_user=true` accounts (audited, never logged); this lets QA sign in without email delivery or publishing.
- Invite links use `app_settings` key `site` (`{url}`) when set, else the caller's origin, so invites can point at the live address instead of the editor preview.
