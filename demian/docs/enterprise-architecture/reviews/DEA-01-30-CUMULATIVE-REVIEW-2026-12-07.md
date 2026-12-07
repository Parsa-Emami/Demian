# DEA-01–30 cumulative acceptance review — 2026-12-07

Scope: automated assistant review of phase contracts, all 30 existing review manifests, stacked PR metadata and exact-head CI, selected security/financial source paths and regression tests. Not an independent human approval, exhaustive line-by-line review of every file, operational acceptance, or release certificate. No new DEA-31 candidate authorized by this review. Preserve all gates.

## Integration baseline and observed CI

PR #188: a55a29b996c4cafa7f70444cfb9fe61e9edf935d; main at a0aa053fbca654fa9de7f820d9906f3e8dfda98f; compare ahead 36, behind 0, 264 files. Five completed successful workflows: 47781862357, 47781862296, 47781862458, 47781862284, 47781862270. Backend MySQL disposable restore and DEA-16 contention succeeded; mobile PR07 lab succeeded, explicitly NOT real phone and release QA labels physical/commercial NO-GO. Deployment skipped. PR #188 still open. No review submissions found on #188–202 at initial read.

Historical successful exact-head backend runs: DEA-17 #189 47782034730; DEA-18 #190 47783302007; DEA-19 #191 47785212078; DEA-20 #192 47787398745; DEA-21 #193 47789232653; DEA-22 #194 47793190026; DEA-23 #195 47794298049; DEA-24 #196 47795926395; DEA-25 #197 47797248694; DEA-26 #198 47799748502. DEA-25/26 successes precede this review's code changes, not evidence for new heads. PR #199 original run 47800991749 failed on report GET body; bodyless GET correction recorded earlier. PR #200 run 47803229172 failed on DomainException raised by correct platform-scope denial in TenantFeatureEntitlementsTest. PHP 8.4 563 tests, 1 error; MySQL also 563 tests, 1 error. Explicit expected exception assertion now committed across #199–202. New exact-head workflows required.

## Findings and remediation

| ID | Priority | Phase | Finding | Status |
| --- | --- | --- | --- | --- |
| CR-01 | Release blocker | 01–16 | ISO-10, ISO-11, ISO-13, ISO-15 require real mapping/finance, broker, independent approval and production recovery evidence; ISO-12 public legacy QR/reward/leaderboard/player authentication not tenant-aware | Open |
| CR-02 | Release blocker | 17–24 | Operational operator enrollment/key custody, public route design and staff delivery, actual ownership and reward settlement not accepted; fixture CI is not production acceptance | Open |
| CR-03 | High integrity | 25 | Structurally valid subscription projection can diverge from its command history | Code and regression correction committed on #197–202; CI pending |
| CR-04 | High integrity | 26 | Plan assignment used raw subscription projection instead of validated domain read | Reconciled subscription read, worker fixture and regression committed on #198–202; CI pending |
| CR-05 | Test blocker | 27–30 | Platform scope rejection throws DomainException, not ContextDenied; previous test expected wrong subtype | Exact message asserted without altering security behavior; CI pending |
| CR-06 | Policy blocker | 27–28 | Fixture-only entitlements; legacy isolated fixture mode, finite feature list, per-assignment quota reset and no live event provenance | Open for explicit commercial/production policy |
| CR-07 | High integrity | 29 | Replay/reversal checked journal lines but did not re-reconcile rated usage source | Corrected on #201–202; regression for usage drift; CI pending |
| CR-08 | High integrity | 30 | Existing reversal adoption did not revalidate source buckets; reconciliation only checked existence of uncredited reversal | Corrected on #202; regression for source drift and invalid reversal; CI pending |
| CR-09 | Release blocker | 29–30 | Tax only document calculation, no tax liability journal; provisional rating/rounding, no real billing or legal approval | Open |
| CR-10 | Integration blocker | 01–30 | Stacked branches include identical fixes independently committed to preserve phase candidates; diverged ancestry must be reconciled before main integration, not blindly squash all | Open |
| CR-11 | Operational risk | 11–24 | Session/identity/host/tenant lock acquisition and external file/cache/queue effects need deadlock and real recovery review; no distributed atomicity guarantee | Open |

Selected source paths reviewed: DatabaseStaffSessionService, DatabaseLegacyMigration, TenantReportRunner, DatabaseStaffInvitations, DatabaseSubscriptions, DatabaseCommercialPlans, DatabaseFeatureEntitlements, DatabaseUsageMetering, DatabaseBillingLedger, DatabaseInvoices, Scope, and related unit/feature fixtures. Original phase review manifests remain authoritative for their unresolved detailed findings; this report does not claim complete source inspection of every earlier phase. SHA-256 consistency digests detect unintended drift but do not prove integrity against an attacker able to rewrite both records and digests.

## Closure sequence

1. Complete DEA-01–16 review and ISO-12 design/implementation with owner-approved mappings, broker tests and operational evidence; record independent review and current main-target exact-head CI. No fabricated receipts or implicit migration.
2. Merge PR #188 only after required gates, verify main ancestry and merge receipt. Integrate DEA-17–30 in dependency order, reconciling base changes and preserving exact reviewed source; require new head CI and independent approvals. Do not use successful historical heads to certify changed heads.
3. Resolve remaining operational and commercial policy findings, including explicit approved trial/grace, plan/quota, invoice, tax, currency and reversal rules.
4. DEA-31 stays PLANNED until the owner's explicit prerequisite condition is met. No live tenant onboarding, public routes, payment or production activation.
