# Enterprise V1 candidate rollout and rollback

Do not deploy this candidate. This document is a rehearsal and operator checklist, not an authorization.

1. Reconcile all official DEA phases and original scope gaps, close actual release debt, verify current main SHA and latest required workflows. Obtain independently reviewed Phase 11 evidence through the existing protected workflow; verify the environment reviewer rules and prevent self-review. No substitute based only on PR status or locally supplied JSON.
2. Build exact-source canonical cPanel archive twice; compare bytes, verify manifest and SBOMs, independently verify signed artifact provenance and retain approved prior release. Use the existing cPanel protected workflow for actual signing and approved hosting operations; do not dispatch it just to sign an unapproved candidate. The candidate itself is unsigned.
3. Rehearse on isolated staging with approved backup restore, known prior/current SHA, real database compatibility, tenant and finance reconciliation, 50/100 representative load, physical mobile and art acceptance. Follow existing staging and migration guard documentation. An exact-pair migration acknowledgement must come from operator review; never synthesize one.
4. Production remains a separate owner decision after all acceptance. Preserve financial kill switches, isolation and protected deploy approval. Use separately approved rollout and monitoring windows. No production or real customer data during rehearsal.
5. On failure stop promotion and unsafe writes, preserve logs and ledger; use code-only rollback only when migration history and old/new schema compatibility are proven. Restore/forward repair requires independent approved recovery plan. Do not reverse migrations automatically or replay external financial effects.
6. Verify exact release health, actual reconciliation, private paths, mobile behavior and customer-impact metrics before closure; record observed evidence. No automatic release on success of candidate packaging alone.

References: FINAL-ENGINEERING-CLOSURE.md, STABILIZATION-AND-OPERATIONS.md, ENTERPRISE-RELEASE-AUDIT.md, RELEASE-CERTIFICATION.md, INFRASTRUCTURE-DEPLOYMENT.md and the protected Phase 11 workflow.
