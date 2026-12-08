# DEA-CLOSURE-04 — Main Integration & Final Enterprise Verification

Status: main-target integration candidate; no merge, operational acceptance, deployment or payment authorization.

The candidate starts at PR 209 head 692c38828c40a6d8453bfdddfa9531e0001f4bb1; main at a0aa053fbca654fa9de7f820d9906f3e8dfda98f is an ancestor (453 commits ahead, zero behind at inspection). PRs 188–209 are the consolidated dependency chain; original phase PRs 171–187 remain traceable through the 01–16 integration candidate. Do not close or mark those PRs merged without real receipts.

## Reconciliation procedure

1. Freeze the manifest snapshot of each PR tip; compare live branch refs on every run. If any changed, re-audit and update the snapshot explicitly.
2. On the checked-out source (including synthetic PR merge source), compare main baseline and target ancestry. Run the full backend, isolation, financial and existing browser, migration, restore and load gates.
3. For each pinned predecessor, classify Git ancestry, read-only three-way merge equivalence, unresolved content, conflict, missing object or changed head. The gate never writes a merge commit or changes remote refs. Content equivalence is not ancestry and not a PR merge receipt.
4. Resolve divergent PR tips in dependency order using explicit review of differences, preserving current security controls and regression tests. Re-run exact-source CI. Do not force push, blanket ours/theirs merge, skip a gate or rewrite published history. The final CI fails until all 22 exact predecessor snapshots are ancestors.
5. Target main only after independent reviewer/maintainer approval and review of automatic Pages deployment implications. Post-merge main CI is a distinct result, not inferred from a PR run. Main deployment and payment integration remain separate decisions.

Known divergence at inspection: PRs 188, 197, 198, 199, 200, 201, 203, 206 and 207 have commits outside the PR 209 ancestry. This is not proof their changes are missing: several were mirrored, but three-way comparison and explicit reconciliation are required. Do not treat a clean main comparison as proof all intermediate branches are integrated.

## Evidence boundaries

The aggregate job consumes the same run's 02F and 03 reports, checks the exact source SHA, full expected isolation evidence and both financial backends (at least the observed 603 tests, 13 certification assertions, zero skips per backend). Existing browser evidence exercises the diagnostic native runner, not all seven games. Production credentials, full native renderer/lobby, physical iOS/Android/PWA, independent security/finance reviews, live migration and write freeze, legal approval and actual infrastructure recovery are not certified. No feature flags or release permissions are changed. DEA-31 remains blocked until the relevant acceptance gates are actually satisfied.
