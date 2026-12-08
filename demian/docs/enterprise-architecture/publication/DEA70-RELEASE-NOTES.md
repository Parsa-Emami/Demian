# Demian Enterprise 1.0.0-rc.1 — internal candidate

This is a candidate for Enterprise V1, distinct from the existing product version 14.0.0. It is not a public release or a production certification. The precise checked-out source and file digests are recorded in dea70-candidate.json.

## Scope

- Candidate tenant architecture, native test-only runtime, organization and branch administration, subscription/entitlements, financial evidence and commercial planning.
- Scope-bound PWA, analytics, governance, backup/recovery, operational readiness, source integrity, release documentation and migration history/rollback controls.
- Internal candidate includes the canonical API-only backend archive and lock-derived backend and full-application CycloneDX inventories. The frontend is not included in this archive; use the existing independent Pages pipeline and Phase 11 PWA acceptance.

## Known release blockers

The previous Closure head 1404b3005a36e8aa8912ce6199553c988797120d had failing DEA-61 Chromium, DEA-62 image security and Arcade backend verification. The image scan reported 65 high and one critical finding with no published fixed version in the scanner report. The Chromium diagnostic still observed an obsolete cache after activation. All historical scope gaps, phase acceptance, independent review, exact-main integration, actual staging/restore, physical devices, verified art, financial/payment rollout and signed publication remain subject to evidence.

No tag, GitHub Release, deployment, customer activation or financial flags are authorized. Do not redistribute this internal CI artifact as an approved release. No claim of security certification.
