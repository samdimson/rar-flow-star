# RAR Flow — Phase 1 repair and verification report

Date: 3 December 2026. Source: Sam's uploaded eight-phase repair brief.

## Delivery boundary

This is the **Phase 1 transactional workflow foundation**, not completion of all 43 issues or the 30-step final checklist. The brief requests phase-by-phase changes and diff review before acceptance. Phases 2–8 remain unimplemented. Nothing continues in the background after this delivery.

## Verified results

- Signed-in admin Test Runner: **40 PASS / 0 FAIL** — 22 existing checks and 18 new catalog, workflow and intake checks.
- Vitest: **9 PASS / 0 FAIL**.
- Preview compilation: **build OK**.
- Desktop UI: moved **RAR-T001 from 1.1 to 1.2**, then reloaded and confirmed the persisted green current-task pill.
- At Sam's 604 × 1062 viewport: selecting 2.0 / real 1.3 on RAR-T002 showed the missing inspection-date message and a gray disabled Confirm move button.
- Actual authenticated browser requests: direct lead task/stage update, audit insert and history insert were denied; RAR-T002 remained at 1.1.
- All temporary RAR-TQA workflow/intake fixtures are rolled back by the regression functions. A post-test check found zero workflow fixtures left behind.

### Per-role verification status

| Role | What was tested | Status |
|---|---|---|
| admin | Live signed-in Test Runner; actual client write denials; desktop/mobile lead dialog; persisted test-lead move | Verified within Phase 1 scope |
| sales_rep | Database guard called with an existing rep-only JWT identity inside a rollback-only test | Partial: not a full role-switched RLS or signed-in REST session |
| owner_manager | Authorization uses can_manage; no separate browser session | Not independently verified |
| production_manager | PM assignment and matching notification; production-only transition restriction implemented | Assignment verified; separate PM session not verified |
| office_admin | Office follow-up selection in catalog; no independent browser session | Not independently verified |
| viewer | Existing can_edit gate excludes viewers; no independent browser session | Not independently verified |

**The green Test Runner is not a claim of six-role security coverage.** Full role simulation remains Phase 8.

## Migrations added

All migrations are new files under `drizzle/migrations/`; previous migrations were not edited.

1. `0000_transactional_workflow_foundation.sql`
   - Extends pipeline_tasks with authoritative next codes, record ensures, status/close flags, display codes, hidden state, follow-ups and appointment metadata.
   - Reuses existing required_fields; keeps compatibility is_terminal aligned with terminal.
   - Adds tasks.workflow_task_code and an index for prior automatic tasks.
   - Adds invoices.is_primary and one-primary-per-lead uniqueness; historical real invoices are not backfilled in this phase.
   - Adds uniqueness for managed inspection/adjuster/production/walkthrough appointments.
   - Adds advance_lead, workflow_missing_requirements, create_lead, log_audit, log_activity, workflow guards and appointment date synchronization.
   - Revokes direct authenticated audit/history/activity inserts.
2. `0001_workflow_rollback_regression_checks.sql`
   - Manager-only regression harness with fault injection and rollback of temporary fixtures.
3. `0002_workflow_catalog_and_identifier_correction.sql`
   - Fixes a PL/pgSQL variable-name collision discovered by the regression harness.
   - Aligns names/descriptions for tasks 1.2, 1.4 and 2.1 with the current UI.
4. `0003_workflow_intake_regression_checks.sql`
   - Restricts newly selected reps to active sales_rep, owner_manager or admin users.
   - Verifies intake parents, actor attribution, first-task notification and rollback on invalid property input.
5. `0004_transactional_audited_delete.sql`
   - Adds a caller-RLS-scoped deletion transaction that writes audit before deleting and rolls back both together on failure.
   - Adds a rollback-only deletion regression.

The migration tool regenerated database types and created its migration configuration/dependencies. No generated client or type file was manually authored.

## Changed application files

### Workflow and data access

- `src/lib/crm/workflow.ts`: 7.3 closes the deal without being terminal; 8.x keeps won; no legacy commission ensures; catalog serializer with follow-up ownership.
- `src/lib/crm/api.ts`: workflow moves and lead intake now use RPCs; audit/activity helpers use caller-stamped RPCs; generic updates no longer use insert-upsert on existing rows; deletes use an audited transaction.
- `src/lib/crm/workflow-rpc.ts`: maps server-provided missing-field detail lists into useful error messages.
- `src/components/crm/advance-dialog.tsx`: authoritative requirement query controls disabled/actionable state; meeting save refreshes the server requirement query.
- `src/components/crm/documents-panel.tsx`: uses the activity RPC after upload.
- `src/components/crm/inspection-form.tsx`: uses the activity RPC after inspection save.
- `src/routes/_authenticated/settings.tsx`: uses the audit RPC for role-change logging.

### Tests and data protection

- `src/lib/crm/test-runner.functions.ts`: adds transactional workflow/intake checks and complete catalog parity; recognizes all RAR-T test prefixes; preserves the 22 legacy checks.
- `src/lib/crm/workflow.test.ts`: nine concrete rule regressions.
- `src/routes/_authenticated/dev.test-runner.tsx`: manager-only page, Phase 1 results section, test-only inspection picker, bulk seeding disabled.
- `src/lib/crm/seed-test-data.functions.ts`: bulk seeder paused rather than silently partially failing against new guards; inspection seeding validates UUID and test-lead prefix.
- `src/lib/crm/seed-test-data.server.ts`: rejects inspection seeding on non-RAR-T business leads.

### Metadata and project configuration

- Added missing og:type and twitter:card metadata to auth/reset-password and existing CRM content routes, without changing their page layouts.
- Updated `AGENTS.md` with the transactional/catalog/intake/test architecture rules.
- Added `roadmap.md`, this report, Vitest, and migration-tool-managed Drizzle/Postgres development dependencies/configuration.
- Generated `src/integrations/supabase/types.ts` changed automatically.

## Phase 1 acceptance evidence by issue

| Issue | Evidence | Qualification |
|---|---|---|
| RAR-01 | Injected invalid appointment kind after lead update and task creation; compared lead, tasks, appointments, history, audit and payouts before/after; identical | PASS for transaction rollback |
| RAR-02 | Server missing-date and graph gates; rep-JWT guard probe creates no payout; actual authenticated client PATCH denied | PASS for implemented guard/gates; rep-only REST/RLS session pending |
| RAR-09 | Executed 7.3 → 8.1 → 8.2 → 8.3 in rollback fixture; all remain won with closed_at | PASS for won continuity; tier counting remains Phase 4 |
| RAR-17 | Prior auto task becomes completed with timestamp; 5.4 task assigned to PM with matching recipient notification | PASS for new transition follow-ups |
| RAR-25 | Repeated lead inspection/install date edits produce one appointment per kind at 9 AM America/Chicago | PASS for these date-edit paths; job-authoritative date/reschedule mirroring remains Phase 2 |
| RAR-28 | Engine stamps caller in history/audit; override without reason denied; actual client audit/history INSERT denied | PASS for implemented engine attribution and direct-write prevention; all-role verification pending |
| RAR-41 | 1.3 engine audit shows stage 2 and display_code 2.0; catalog parity passes | PASS for engine audit; global display helper remains Phase 7 |
| RAR-43 | All 32 catalog tasks match UI metadata; terminal iff next_codes empty; 7.3 has closes_deal with nonempty next | PASS |
| RAR-15 | Service agreement does not suppress roofing-contract ensure; 7.1/7.2 reuse a primary invoice | PASS for ensure behavior; existing generator and full invoice model remain Phase 5 |
| RAR-13 | Workflow no longer creates legacy commissions | PASS for workflow path; legacy management UI/history policy remains Phase 4 |

### Additional checks

Atomic intake was brought forward because removing client history INSERT would otherwise break lead creation. Its parents, caller attribution, assigned first task and notification pass; malformed input leaves no orphan rows. Audited deletion was brought forward to avoid audit failure after the target row has already disappeared.

## Persisted test-data changes

- Added two missing inspection appointments for **RAR-T040** and **RAR-T075**, using their existing inspection dates at 9 AM Central.
- Moved **RAR-T001** from 1.1 to 1.2 through the real UI for persistence verification; generated history, audit and next follow-up are intentional test-data changes.
- Regression fixtures, their children and injected catalog faults are rolled back. No test-data purge ran.
- No non-RAR-T lead, invoice, payment, document, customer or property was edited by repairs/tests.

## Deliberate implementation choices and limitations

1. The brief says automatic tasks should become `done`, but the actual task enum is open/completed/cancelled. The engine uses **completed**.
2. The direct workflow guard has **no blanket service-role exemption**. Bulk seeding is paused until Phase 8 replaces direct writes with the engine; this avoids a broad bypass and partial seed failures.
3. Rescission currently retains the existing three-weekday behavior. Holiday-aware timestamp calculation, recomputation and the gate are **not implemented yet**.
4. Primary invoice ensure still uses existing contract/estimated value in this phase. It does **not** yet use the Phase 5 insurance/supplement/deductible formula.
5. Historical real appointments/invoices were not normalized or backfilled. Existing managed appointment kinds had no duplicate rows at migration time; the new unique index prevents future duplicates of those kinds.
6. Browser gate queries do not supersede server validation. A stale dialog cannot authorize a move; the RPC checks current locked data again.
7. Auth settings, signup policy, social providers and sender/domain settings were left unchanged, as requested.
8. The database linter reported callable SECURITY DEFINER functions. New workflow/intake/log RPCs are intentionally callable by authenticated users and check caller roles and lead scope internally; test functions require managers. Existing functions' broader review remains Phase 3.

## Remaining work, not claimed complete

- **Phase 2:** contract signing at 4.1/4.2, Central signing dates, holidays/rescission, cancel RPC/UI, production-manager/install-date authority, internal-estimate and COC/invoice/payment gates.
- **Phase 3:** comprehensive parent-scoped RLS/storage, invitation flow and access-pending state, financial-column protections, centralized server authorization and Zod validation, finance-filtered dashboard. Atomic intake is implemented early but still needs rep-only end-to-end verification.
- **Phase 4:** stored commission snapshots, eligibility, retail/late-RCV M2 backfill, pending recalculation, capped/nonnegative payouts, voids and negative adjustment ledger, owner payout setting, payroll RPC/export, legacy UI retirement.
- **Phase 5:** computed invoice model, supplements/payment ledger, server-owned totals, generation upsert, balance/status/depreciation triggers, office-admin finance workflow.
- **Phase 6:** verified sender/shared email logger, automatic notices, COC issued/signed semantics, one COC option and data-health report.
- **Phase 7:** global Central-date helpers/display codes, estimator permissions, undefined-error root cause and published-session validation.
- **Phase 8:** transactional bulk seeder, six dedicated-role rollback harness, unexecuted purge utility and final 30-step checklist.

These phases remain at the requested review boundary; they are not failed tests or silently completed work. Sender verification may require Sam's verified-domain information later; no secret or auth-setting action is requested in this phase.