# RAR Flow repair roadmap

Source: Sam's uploaded eight-phase repair brief, 3 December 2026.
No real business records may be changed by repairs or tests. No purge or Auth setting changes.

- [x] Phase 1 foundation: transactional workflow, authoritative catalog, server gates, protected state/audit, appointments, rollback tests. Test Runner 40/40; unit tests 9/9. Full six-role REST verification remains in Phase 8. See phase-1-repair-report.md.
- [ ] Phase 2: signing, holiday-aware rescission, cancellation, production authority and closeout gates. Depends on verified Phase 1.
- [ ] Phase 3: atomic intake, parent-scoped access, storage, invitation-only UI and server authorization. Depends on Phase 1 authorization/gates.
- [ ] Phase 4: milestone snapshots, retail backfill, voids/adjustments, payroll. Depends on Phase 2 cancellation/rescission.
- [ ] Phase 5: primary invoices, server totals, payment reconciliation, supplement ledger. Depends on verified transactional workflow and finance access.
- [ ] Phase 6: unified sender, notices, COC signature semantics and data health. Verified sender/domain may require Sam.
- [ ] Phase 7: consistent Central time/display codes, error diagnosis and estimator permissions.
- [ ] Phase 8: transactional seeder, six-role rollback harness and unexecuted purge utility. Depends on preceding phases.
- [ ] Final: all 30 end-to-end checklist items, per-role results and issue-by-issue report.

Review boundary: the uploaded brief requests review of each phase's diff before acceptance. This delivery is the Phase 1 foundation only; Phases 2–8 and the final end-to-end run remain unimplemented, not implicitly passed.