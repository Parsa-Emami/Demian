# DEA continuation protocol — 70 phases

Canonical ordered phase contracts: [roadmap.json](roadmap.json). Human-readable [execution checklist](EXECUTION-CHECKLIST.md). Begin every new session by reading current main, all open DEA PR heads, current phase evidence/review, exact-head workflows and dependency graph. Do not use old conversation status as acceptance. Never claim a phase verified unless source implementation, required exact-head CI (including main-target mobile and backend), negative tests, independent review and dependency acceptance actually complete. Record commands, results, source SHA and URLs, unresolved blockers and rollback; then merge using expected head, verify main ancestry and record merge receipt. No force push, no relaxed thresholds, no synthetic approvals, no automatic production activation. Stop advancement at the first unaccepted prerequisite; a separately stacked candidate is only implementation, not completed phase. Reconcile concurrent main changes verbatim and review diff; fix independent mobile failures on #175, then close #171–174, #176–180 in dependency order. No new DEA-10 until acceptance or explicit owner instruction to create an unmerged candidate. No real tenant onboarding before DEA-16, live financial activation before financial gates, or production before Phase 11 and DEA-70. Review technical debt and DCS/DCU gates independently. If CI still running report actual status rather than promise background completion.

Latest observed at authoring: DEA-08 exact-head Backend CI 47764572359 success; mobile remediation #175 Step 20 success but full run 47764001214 still running. Main not merged. Recheck live; this note is not a receipt.

DEA-10 candidate prepared on explicit owner request; DEA-09 exact-head Backend run 47766583958 succeeded. Prior phases remain unmerged, and mobile remediation run 47766722471 was still running at authoring. Do not proceed to DEA-11 until acceptance or separate explicit instruction. No external identity or production activation.

DEA-13 candidate prepared on explicit owner request. DEA-12 exact-head backend run 47770645332 passed all three jobs. Recheck live main and all open PRs; no new phase acceptance inferred from stacked CI. DEA-14 requires prior acceptance or separately authorized candidate; no live tenant onboarding before DEA-16.

DEA-14 candidate prepared on explicit owner request. DEA-13 exact-head run 47771681992 passed. Recheck live CI and all prior acceptance; no live onboarding before DEA-16 and no authenticated platform administration until DEA-17. DEA-15 requires owner-approved legacy mapping, never infer real customer ownership.

DEA-15 candidate on explicit owner request. DEA-14 exact-head backend run 47772503072 succeeded. Legacy source sidecar is not a cutover or evidence of owner-approved real migration. Restore, ownership, identity/branch mapping and finance evidence remain required. No live migration or onboarding. Recheck PR #175 PR07 laboratory failure and earlier acceptance before DEA-16.

DEA-16 candidate prepared on explicit owner request. DEA-15 exact-head backend 47773841020 passed all three environments including disposable restore. PR07 fix c790e3eb11200ee2a873932a1519b60a98428d0a requires full rerun. See tenant-isolation-acceptance.json for explicit unimplemented/externally blocked surfaces. No onboarding or production activation. Do not call DEA-16 verified until these blockers and prior merge receipts close.

DEA-17 candidate on explicit owner request. DEA-16 47775192839 and mobile 47774577899 passed on separate heads. Integration #188 combines exact main and remediation blobs with DEA-01–16; combined CI and tracked playable refresh still required. No original phase is accepted or merged; no tenant onboarding or live platform access. DEA-17 internal read-only support candidate, independent review required.

DEA-18 candidate on explicit owner request. PR #188 advanced to a55a29b996c4cafa7f70444cfb9fe61e9edf935d after exact-source playable rebuild df765ffa5f877fbdf469547672036f887a6f93ed and migration resume guard. PR #189 retargeted to integration candidate; no main merge or independent acceptance. DEA-18 remains internal and subscription unavailable; browser and independent acceptance still required.

DEA-19 candidate on explicit owner request; DEA-18 exact-head run 47783302007 completed successfully. PR #188 full mobile still running at start; prior integration/independent acceptance remains open. Fixed role-delegated admin-only fixture, no public routes, legacy player/campaign access or billing. Do not treat role tests as operational tenant certification.

DEA-20 candidate on explicit owner request. DEA-19 exact-head CI 47785212078 passed all three jobs and seven admin browser cases. PR #188 full combined mobile 47781862357 passed all five workflows; no independent or main merge receipt yet. Branch manager scope is internal only and does not touch legacy CafeAccess or redemption. DEA-21 must preserve old receipts and prove exactly-once concurrent redemption with actual tenant/branch validation.

DEA-21 candidate on explicit owner request. Testing-only legacy bridge, no public registration or operational activation. Verify latest DEA-20 CI, DEA-21 exact-head tests and contention, then complete browser and predecessor/independent acceptance. Do not infer real coupon or staff ownership.

DEA-22 candidate on explicit owner request. Managed invitations require recipient confirmation; session revocation is membership-scoped. Exact-head CI, browser, concurrent acceptance and prior phase merge remain required. No real delivery or production activation.

DEA-23 stacked candidate on explicit owner request. Isolated competition calendar, imported verified replay ranking and accounting-only reservation; no real awards, public registration, legacy cutover or production authorization. Exact-head CI and prior acceptance required.

DEA-24 stacked candidate: owner settings compatibility, immutable revision history and owner-only rollback; non-authorizing preview flags default off. Prior DEA-22/23 exact-head CI and independent acceptance still required. No public/financial activation.

DEA-25 stacked candidate on explicit owner request. Pure subscription lifecycle, scoped immutable request receipts, UTC trial/grace expiry and contention gate. DEA-23 exact-head backend run 47794298049 succeeded; DEA-24 and prior independent acceptance still pending. No plans, billing, entitlements, public subscription API or production activation.

DEA-26 stacked candidate on explicit owner request: immutable commercial plan terms, explicit currency/period validation, historical tenant assignment and contention acceptance. No real billing, public catalog, financial activation or entitlement authority. DEA-25 exact-head acceptance and predecessor merge remain required.

DEA-27 stacked candidate on explicit owner request. Exact version feature policy, fresh server-side decision with transaction-scoped operation, audit and default-off fixture-only enforcement. Trial/grace report-only. No public or financial activation, no cached allow grants. DEA-26 CI and prior independent acceptance required before merge.

DEA-28 stacked candidate on explicit owner request. Tenant-scoped immutable usage events and atomic aggregate, bounded calendar windows, fresh entitlement, duplicate/quota contention and read-only reconciliation. No live billing, public ingestion or production activation. Exact-head CI and prior independent acceptance required before merge.

DEA-29 stacked candidate on explicit owner request. Immutable balanced usage journals and lines, integer rational rating, scoped request/source uniqueness, one compensating reversal, currency-separated reconciliation and MySQL contention gate. No live billing or financial activation. DEA-27/28 CI and prerequisite independent acceptance must close before merge.

DEA-30 stacked candidate on explicit owner request. Finalized immutable invoice snapshots, legal/tax profile revisions, tenant-scoped monotonic numbering, unique ledger source, full credit note with atomic reversals, integer totals and contention gate. No real invoice issuance, tax remittance or payment. Exact-head CI, independent legal/accounting review and prior acceptance must close before merge.
