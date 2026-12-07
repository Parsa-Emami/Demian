# DEA-CLOSURE-03 — Security, Financial & Operational Certification

Status: stacked implementation candidate; laboratory CI and operational acceptance are separate. Owner requested continued development without blocking on minor outstanding issues. No weakened assertions, independent approval or production release.

## Prior evidence observed 2026-12-07
PRs 188–207: latest observed PR workflow runs completed successfully (DEA-01–30 and CLOSURE-01/02 through 02E). All remain unmerged. PR 208 originally failed at PHPUnit class loading: test helper session() collided with Laravel TestCase. Renamed to nativePlayerSession; head 333b0b98297f22fd504d5efeeb075e1702b5557b, run 47871751334: SQLite, MySQL and PHP 8.4 jobs passed, final same-source evidence job in progress at recording. Recheck exact head before accepting.

## Scope
- Internal, default-off, testing-only OperationalCertification service. Authenticated organization owner only, verified host and active tenant/revision, transaction-scoped reads. No public API, live credentials, repairs, migrations or payments.
- Reconcile each usage bucket against rated ledger charges and reversals; independently inspect each journal and its two lines; reconcile invoice history, contiguous sequence and source links; surface unposted usage, unlinked journals and uncredited reversals rather than suppress them.
- Aggregate invoice net/tax/total and native reward budget/issuance/redemption/expiry/outstanding by separate currency and subsystem. Decimal string aggregation prevents floating-point rounding; no currency conversion or mixing of liabilities with revenue.
- Bounded inspection (1000 records per inspected table, per tenant); oversized or corrupt fixtures fail closed. No tenant or credential IDs in output.
- Combined PHPUnit test exercises two tenants, EUR/JPY billing, IRR native reward, cross-tenant/cashier denial, reversal and credit lifecycle, sequence and ledger tampering. Test-only flags do not authorize deployment.
- Same-source SQLite/MySQL JUnit-derived evidence and aggregate job. Reports identify skipped historical cases separately and require actual certification test assertions; missing/stale/overclaiming reports fail.

## Operational acceptance checklist
| Gate | Owner | Required evidence | Blocking for live |
|---|---|---|---|
| Security | Independent reviewer | source-bound review, role and host isolation, secrets handling, auth/session/QR, all game paths | yes |
| Accounting | Finance/legal | approved actual ownership, currency-by-currency source/reversal/invoice/reward totals, tax/legal treatment | yes |
| Migration | Data owner + operator | actual frozen source, independent backup restoration, approved native conversion, rollback decision | yes |
| Infrastructure | Operator | actual least-privilege grants, write fence, real broker, monitored load and recovery | yes |
| Client | QA | exact-release physical iOS/Android, PWA update, full lobby and game runtime | yes |
| Integration | Maintainer | accepted predecessors, conflict-free main-target CI, merge receipts | yes |

## Operational runbook
1. Keep production flags disabled. Review redacted evidence on the same candidate SHA; record nonblocking cosmetic/documentation issues without claiming they passed.
2. Before any authorized deployment, inventory actual data and identities without guessing ownership; validate backups in an isolated restoration; separately obtain accounting and security reviews.
3. Only in an authorized maintenance window, freeze every writer and verify deployed DB privileges; compare source/target counts, digests and per-currency balances. Never copy bearer credentials through chat or evidence artifacts.
4. Any authorization escape, duplicate financial effect, discrepancy, lost data, failed restore or unknown ownership is NO-GO. Stop writes, preserve logs and snapshots, restore only under the approved operator recovery plan. Do not silently drop history or rewind invoice numbering.
5. CLOSURE-04 is main integration and final verification, not production activation. No live onboarding or commercial release follows merely from this candidate.

Independent review, legal approval, physical tests and operational evidence are still open. No merge or deployment occurred.
