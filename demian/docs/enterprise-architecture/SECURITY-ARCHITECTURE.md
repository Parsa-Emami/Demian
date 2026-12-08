# Threat model and trust boundaries

Design controls, not security certification. STRIDE threats by boundary:

| ID | Threat / boundary | Required control | Acceptance owner/phase |
|---|---|---|---|
| T01 | Spoofed tenant host/header | verified host registry, membership, reject mismatch | Tenancy/10,16 |
| T02 | IDOR in CRUD/list/export | tenant-aware policies + scoped repository + composite FKs | Access/12,16 |
| T03 | Session/token replay | tenant-bound credential/session, rotation, expiration | Identity/11,16 |
| T04 | Worker context or cache bleed | scoped keys, clear context in finally, reject absent scope | Ops/13,16 |
| T05 | Reward/ledger double spend | transaction, unique idempotency, immutable receipt, reconciliation | Reward/23,34 |
| T06 | Webhook spoof/replay | provider-specific signature on raw body, freshness, deduplication | Billing/32,34 |
| T07 | Untrusted files/domain takeover | validated ownership, safe media type/size, CSP, scoped storage | Branding/36,37 |
| T08 | Public PWA secrets/stale cache | no privileged data in static output; origin/release isolation | PWA/41 |
| T09 | Abuse and denial of service | scoped rate limits, bounded replay/jobs/export; monitor resource saturation | Ops/51,60 |
| T10 | Audit repudiation or PII disclosure | redacted append-only records, access restriction, integrity checks | Audit/53,54 |
| T11 | Supply-chain compromise | reviewed locks, least privilege CI, SBOM, no secrets in PR jobs | Ops/56,57 |
| T12 | Failed migration or restore | backups, restore drill, reconciliation, cutover stop conditions | Ops/55,62,63 |
| T13 | Global support misuse | separate platform roles, step-up, time-bound audited tenant scope | Access/17,51 |
| T14 | Commercial false claims | real evidence, provenance, null for absent metrics, external approval | Analytics/48,69 |

Use OWASP ASVS/API Security, NIST SSDF, CIS and ISO 27001 as reference families; exact versions and control mapping in DEA-52/56. No certification asserted. No financial, ranked or production flag enabled by this plan. Security review must explicitly cover current direct queries and future bulk APIs.

## DEA-52 refresh

See [THREAT-MODEL.md](THREAT-MODEL.md) and [threat-model-v1.json](threat-model-v1.json) for the global, flow-based risk baseline. Original T01–T14 retained for traceability; no closure implied.
