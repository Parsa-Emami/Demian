# Demian V7 operations: a green lab is not a production GO

**Status on 2026-12-12: Practice public; hosted API and real rewards not certified.** This record covers DEM-09 (staging load), DEM-10 (performance evidence), DEM-11 (delivery chain), and DEM-12 (backup and rollback). Evidence below is tied to main source [`c2a48958`](https://github.com/Parsa-Emami/Demian/commit/c2a48958be6d21ba3b27a2ee3d205308d4c4ac57), not to every later commit. This document does not enable any operational feature or authorize execution.

## Evidence and gaps

| Work | Verified in this review | Not verified |
| --- | --- | --- |
| DEM-09: capacity | [PR09 exact-source CI](https://github.com/Parsa-Emami/Demian/actions/runs/48955516867/job/150572463087) passed using disposable MySQL 8.4 and PHP CLI server with 16 workers. | A segregated and deployed staging API, written host-provider and owner approval, or capacity measured on real cPanel. |
| DEM-10: report | Exact CI timing and units recorded below. [Browser release build](https://github.com/Parsa-Emami/Demian/actions/runs/48955516875) passed the three-second CI loading budget, including its declared browser profile. | Real-device/network timing, real staging/API capacity, or a production SLO. |
| DEM-11: delivery | [Practice Pages](https://github.com/Parsa-Emami/Demian/actions/runs/48955516918) published; [PR06](https://github.com/Parsa-Emami/Demian/actions/runs/48955516951) passed package/runtime/contract checks in CI. | A real staging run, real production readiness, or independently enforced production review settings. |
| DEM-12: recovery | [Disposable MySQL job](https://github.com/Parsa-Emami/Demian/actions/runs/48955516875/job/150572897447) passed Mobile-11 restore and CLOSURE-02D migration rehearsal. | A real off-host encrypted copy, successful isolated restore off the hosting account, measured host RPO/RTO, and host rollback rehearsal. |

A read-only [GitHub environment inventory](https://api.github.com/repos/Parsa-Emami/Demian/environments) listed `cpanel-staging` and `github-pages`. GitHub's deployment list returned no entries for either `cpanel-staging` or `cpanel-production`. That does **not** establish whether a hostname, account, or non-GitHub deployment exists: it establishes that this review has **no verified deployment/authorization record**. The two open evidence gates are [hosting and operations #28](https://github.com/Parsa-Emami/Demian/issues/28) and [human release approval #117](https://github.com/Parsa-Emami/Demian/issues/117). Example hostnames in source are not permission to probe or test them.

### PR09 performance snapshot: disposable CI only

| Workload | Recorded requests | p95 ms | p99 ms |
| --- | ---: | ---: | ---: |
| Register | 100 | 511 | 548 |
| Run start | 100 | 1254 | 1286 |
| Run completion | 200 | 2241 | 2289 |
| Duplicate completion | 200 | 1169 | 1228 |
| Identity | 100 | 437 | 465 |
| Leaderboard | 100 | 445 | 468 |

Source: [same-SHA run log](https://github.com/Parsa-Emami/Demian/actions/runs/48955516867/job/150572463087). CI created 100 synthetic identities. A request count is neither a count of simultaneous players nor a worker count. Repeated calls are listed separately. Reported wall times are runner-and-workload measurements, not a comparison against a physical host or a prior release. Do not infer throughput, mobile UX, support for 200 players, or real rewards from this table.

## Operator acceptance: stage first, stop on the first broken assumption

**Preflight receipt required:** record the exact release SHA and static artifact ID; the private test target and its verified isolation; the approved scenario, time window and maximum volume; the provider's actual quotas and an operator who can stop the run. Verify PHP 8.4 web and CLI, isolated MySQL/InnoDB schema and least-privilege account, unique app key, HTTPS and pinned host keys, a private deployment root with only Laravel `public/` exposed, and functioning cron/alerts. Use synthetic users and test resources only. Confirm monitoring/telemetry is available before starting. Do not load GitHub Pages, any public/shared host without written scope, or production. Do not bypass rate limits or relax feature flags to improve the numbers.

| Gate | Meaningful observation | Hold or stop if |
| --- | --- | --- |
| Readiness first | One benign, reviewed staging smoke session; exact API health SHA; rules/games and read-only leaderboard; CORS and cron readback. | Wrong SHA or origin, missing isolation/approval, PWA/API mismatch, or failures in health, monitoring or cleanup. |
| Authorized 50-VU acceptance (one scenario at a time) | Separate documented read-only, account lifecycle/write and verified-replay tests. Report actual samples/concurrency, rate and duration; p50/p95/p99, timeouts, 429/5xx/508, PHP-FPM queue, CloudLinux LVE limits, MySQL connections/locks and post-run integrity. | Any tenant leak, incorrect score, duplicate effect or failed cleanup. Also stop on provider resource limits, 508, rising errors or breached agreed limits. Preserve the failed run; no immediate higher-tier retry. |
| Optional 100-profile research | Only after the 50-profile checks pass, with fresh written provider authorization for the 100-profile and operator-defined stop limits. | An earlier blocker, absent approval or unrepresentative telemetry. No 200-profile acceptance is implied or provided here. |
| Physical-device and rewards gate | Follow [Phase 11](../gameplay/PHASE_11_FINAL_QA_GO_NO_GO.fa.md) and #117; reconcile current release roster with the worksheet before playtesting. | Missing physical device or café workflows, unreviewed privacy impact, or missing distinct operation/security/engineering/café owner approvals. |

Keep raw receipts and logs in restricted storage. Attach only dated SHA-linked summaries and artifact digests to public issues. Do not place account IDs, credentials, host configuration, contact data or backups in GitHub.

## Delivery and recovery

1. **Public Practice:** a main push may publish static Pages. PR checks are not a deployment; static publication is not an API rollout or activation of Ranked.
2. **Backend staging:** the [cPanel deployment workflow](../../../.github/workflows/cpanel-api-deploy.yml) is manually dispatched on main. Follow the [cPanel runbook](../cpanel-production/README.md), including artifact/pinned-SSH and permission checks. Independently bind the run ID and response SHA to the permitted non-production host. The [Mobile-11 VPS workflow](../../../.github/workflows/mobile11-api-deploy.yml) is a separate manual path, not an alternative around cPanel requirements.
3. **Independent backup and restore:** encrypt the snapshot, record checksum and control totals, transfer it off the hosting account, and restore into a separate disposable DB with credentials that cannot modify the original. Confirm checksum before restore, application integrity, control totals and schema compatibility afterwards. Record recovery timing from the incident/rehearsal start to validation and recovered data age separately. A checksum or an encrypted file alone does not establish recovery; CI's synthetic restore does not establish host RPO/RTO. See [Phase 10 backup and rollback](../gameplay/PHASE_10_CPANEL_PRODUCTION_ARCHITECTURE.fa.md) and [Mobile-11 restore design](../mobile-11/README.md).
4. **Recovery decision:** on a serious problem, pause staging validation, preserve evidence and keep Ranked and real rewards off. A code-only rollback requires an authorized operator, verified previous immutable artifact, compatible current schema and post-switch smoke with the expected SHA. **It never reverts a DB migration.** Incompatible schemas need reviewed fix-forward or independent recovery, never a blind database rollback or restore over active players.
5. **Production remains NO-GO** until all authentic gates and the separately approved release decision pass. No workflow was dispatched for this review.

### Minimal private evidence record

Record: timestamp and scope approver references; source SHA / Pages artifact / API SHA; staging run ID and verified environment separation; test scenario, duration, sample size, error and resource observations; encrypted backup hash/off-host receipt; isolated restore integrity and measured RPO/RTO; rollback rehearsal and predecessor SHA; unresolved blockers; role-separated sign-offs. Mark unknown values as **not verified**.
