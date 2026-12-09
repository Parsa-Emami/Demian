# DEA-55 — Enterprise backup and disaster recovery

Provider-neutral recovery design, independent of deployment region. Existing cPanel age encrypted backup/transfer/restore scripts and legacy CLOSURE-02D drill remain in place. This phase adds a disposable MySQL laboratory for a complete Native-containing database, not a production backup tool. No live credentials, production DB, deployed scheduler, object store, cloud provider or network transfer is touched.

## Recovery trust boundary

Source database -> consistent logical dump -> gzip stream -> AES-256-GCM envelope -> encrypted transfer simulation -> independently authenticated receipt + source evidence -> authenticate complete envelope before emitting compressed bytes -> isolated restore database -> full registered table row/column metadata comparison -> audit anchor verification -> fresh auth and financial/tenant verification -> redacted acceptance artifact. Source revision is authenticated as AAD; nonce is random 96 bits, tag 128 bits. Independent HMAC-SHA256 receipt binds encrypted byte count, ciphertext digest, source commit and private evidence digest. Separate random per-run archive, receipt, inventory, audit and analytics keys. No plaintext SQL file; 32 MiB compressed input cap, whole-envelope memory authentication before release. Private temporary source evidence/receipt separate from transferred ciphertext, cleaned on exit; not a real independent site or trust domain. No keys, raw records, per-row hashes, source report or archive published. Fixture key custody is process-local environment; not suitable for production.

## Tenant recovery and acceptance

Two disposable tenants, real Native replay/settlement/coupon and receipt, EUR and JPY subscription usage journals and invoices, active financial-dispute hold, tenant and platform audit checkpoints. Capture source evidence after reconciliation; inventory all ownership-registered tables (including Legacy and platform tables), bounded 1,000 rows per table, compare multiset keyed fingerprints and column metadata. Existing CLOSURE-02D DDL and legacy grants gate remains required; this comparison alone is not exhaustive DDL verification. Restore into a pre-created empty disposable schema using a database account granted access only to that schema. Probe denied read and mutation of source. Verify private authenticated checkpoint anchors before issuing fresh sessions. Reconcile actual application ledger/invoice and reward values separately by currency, deny cross-tenant report, preserve active hold and deny analytics purge. Recompare untouched source inventory after restore. No partial recovery pass or auto cutover. Test mutated ciphertext, wrong key and tampered receipt evidence. Local same-host copy does not establish offsite or WORM acceptance.

## Recovery objectives

| Service tier | Proposed RPO | Proposed RTO | Status |
|---|---|---|---|
| Financial ledger, identity and audit | 15 minutes | 2 hours | target only; requires binlog retention, replicated protected storage and verified replay |
| Core gameplay and rewards | 1 hour | 4 hours | target only; include in transactional snapshot |
| Analytics and derived reports | 24 hours | 24 hours | target only; validated rebuild and hold-aware retention |
| Public assets | last approved release | 1 hour | target only; immutable artifact and rollback |

Targets are proposed engineering planning values, not contractual SLAs. CI measures restore plus verification against 120-second local fixture budget, not full service recovery time or data-loss objective. Production RPO/RTO remain null. Assess business impact and approve targets per deployment.

## Operational runbook and decision gates

1. Declare incident, appoint incident commander and preserve timeline. Stop unsafe writes/queues, disable external callbacks and delivery on the isolated destination; never promote a restore automatically. Identify actual last known good checkpoint and immutable backup receipt.
2. Use isolated network, least-privilege backup and restore identities, independently controlled key vault, encrypted offsite versioned object storage with immutable retention and separate admin plane. Backup database, protected configuration, tenant media, deployment artifact and key references consistently. Do not mix key backups with archives. Do not include raw secrets in logs.
3. For PITR, pin engine/version, consistent base snapshot and authoritative binlog coordinates/GTID; verify continuity, integrity and encryption of all log segments, restore to an approved transaction boundary in isolated environment. No actual binlog capture/replay implemented by this phase.
4. Reconcile schema, tenant row ownership and FKs, Native settlement/replay, invoices/ledger and independent audit receipts. Check Legal Hold and deletion/restriction tombstones against an independently current registry before cutover; avoid resurrecting revoked identities, deleted profiles, expired credentials or pending payment effects. Rotate restored credentials, invalidate sessions, quarantine queue/outbox and reconcile externally delivered work; no blind replay.
5. A tenant-specific recovery is extraction/reconciliation from an isolated full restore only. Build a reviewed dependency manifest including shared identity/configuration, tenant-leading references, financial and privacy evidence; no cross-tenant copying or direct table overwrites. Native tenant-selective export/merge and conflict reconciliation are not implemented. Obtain approval before any production write.
6. Measure incident start to service restoration and last confirmed recoverable committed transaction; record observed RTO/RPO, compare with approved targets, verify physical access, provider outage, key loss, corrupted archive, failover and restore under realistic load. Require independent acceptance and dual approval before cutover. Rehearse regularly and after migration, provider, key or retention changes.
7. Retention and disposal: legally reviewed policies, immutable hold-compatible retention, no blind backup deletion or indefinite retention; record authorized hold/release, chain of custody, destruction verification and key lifecycle. DEA-54 hold protects native analytics purge, not external backup deletion. Offsite hold policy enforcement, backup expiry, data-subject deletion replay and legally approved retention remain open.

## CI evidence

The DEA-55 MySQL job runs actual dump/encrypt/transfer simulation/decrypt/restore/reconciliation and produces only aggregate JSON in docs/acceptance-lab/dea55-recovery.json. Source SHA must match. Unit test checks authenticated envelope, receipt, wrong key, modified ciphertext, truncation and context. All prior gates remain; exact-head CI pending. No production deployment, actual offsite proof, real PITR, tenant-selective restore, independent recovery or production RPO/RTO certification claimed. CLOSURE-05 PWA cache removal blocker remains unresolved; DEA-54 PHP 8.4 and MySQL passed, SQLite PHP 679 tests/17,453 assertions passed before browser failure.
