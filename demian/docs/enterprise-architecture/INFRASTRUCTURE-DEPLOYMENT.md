# DEA-58 — Enterprise infrastructure and deployment architecture

## Scope and topology

Provider-neutral infrastructure candidate, no account, region, provider or cluster provisioned. The supported cPanel API package and independent static Pages pipeline remain canonical; this phase does not redirect traffic or remove either path. The container image uses the same backend-only archive allowlist, PHP 8.4 and MySQL 8.4. Native tenant runtime and gameplay release approvals remain separate. It is not yet a production-certified image.

Target topology:

    Internet -> TLS/WAF/rate limits -> redundant L7 load balancer
        -> private stateless API replicas -> private primary database
        -> bounded workers / one scheduler -> shared durable queue and cache
        -> approved durable tenant media/object storage
    Control plane: secret manager, restricted deployment identity, telemetry,
        independent backups and immutable signed release evidence

Only a two-service local/CI Compose laboratory is implemented: loopback-only HTTP ingress, private internal database network, no published database port, ephemeral per-project database volume, no worker, scheduler or financial issuance. Compose is declarative IaC for that lab, not a cloud/cluster provisioning module. No provider cost, infrastructure SLA or production HA claim.

## Build and isolation

Multi-stage PHP/Apache image, locked Composer install with plugins/scripts disabled, explicit source SHA, canonical cPanel package validation, only backend runtime in final image (no Composer CLI or frontend toolchain). Root-owned application source; UID/GID 10001; port 8080; Compose enforces read-only root filesystem, dropped Linux capabilities, no-new-privileges, tmpfs for application writable paths, explicit public document root and denied dotfiles. The canonical candidate now uses Alpine 3.23 with packaged PHP 8.4 and Apache modules; build-only tools remain in the build stage. Base images, APK repositories and Dockerfile frontend still use mutable versions; independently approve and pin digests, scan image/OS SBOM and attest the OCI digest before production. Build uses no external account secrets.

## Configuration and secret handling

Entrypoint requires staging or production profile, false debug, MySQL with non-root DB username, shared database cache/session/queue, API-only profile, explicit disabled financial flags, valid mounted 32-byte application key and nonempty database password; direct APP_KEY/DB_PASSWORD environment inputs rejected. Production profile additionally requires HTTPS URL and secure cookies but is not deployment approval. Secret files become process environment for Laravel; process isolation and access policy remain required. No secret values printed, no secrets baked into image, no automatic migrations/seeding/key generation. Lab files randomly generated under a private temporary parent; local Compose uses readable bind-mounted files, not a production secret manager. Production must use separately scoped workload identities, secret versioning, access audit, encryption, rotation, key recovery and approved secret mounts. Never regenerate APP_KEY per replica; all replicas share approved key version. Do not enable financial flags by bypassing candidate policy.

## Health and scaling

Liveness: existing Laravel /up, independent of database availability. Readiness: existing /api/v1/arcade/health, checks schema/cache read path, redacted JSON with exact release SHA, HTTP 503 on dependency failure and no-store. Lab explicitly tests liveness during DB outage and readiness recovery. Configure production probes with bounded timeout and correct Host; existing legacy host authorization must remain intact. Readiness checks are not an exhaustive native-tenant or payment certification. Avoid restart storms from dependency outages; route only to ready replicas. Shared database-backed cache, session and queue avoid local replica state; tenant uploads, durable logs and object storage are not implemented in this profile. No load balancing or replica throughput has been measured.

## Safe deployment and rollback

1. Require exact-head DEA-56/57/58 plus cumulative backend, security, financial, mobile and release gates. Pin signed image digest and independently verify SBOM/provenance; retain previous approved digest.
2. Preflight capacity, compatibility, environment approvals, verified DEA-55 backup/restore receipt and financial reconciliation; do not deploy on unresolved CVEs.
3. Use a single authorized migration job with least necessary schema privileges. Expand/contract migrations must support old and new versions concurrently. Verify backup and migration rehearsal; no automatic database rollback.
4. Start candidate replicas in a private network; verify liveness/readiness and release identity; validate tenant boundaries and shared state. Drain old replicas gradually after approved canary checks. Set minimum capacity, max unavailable zero where supported, graceful connection drain and rollback thresholds from observed baseline.
5. Stop promotion if error rate, latency, queue age, readiness, isolation or settlement regress. Roll back application to previous approved digest only if schema/data compatibility is verified; otherwise stop unsafe writes and execute reviewed roll-forward/recovery. Reconcile external effects before replay.
6. Workers: separate process profile, graceful termination, retry/visibility budget longer than job timeout, queue lag alarms and idempotent handlers. Scheduler: single elected active instance or shared distributed lock. Do not start either against live data during lab.
7. Record observed deployment duration, availability, readiness, rollback and recovery evidence. Zero downtime is a target, not demonstrated by the lab; actual reverse proxy/TLS, redundant replicas, load balancer, worker/scheduler, managed datastore, persistent media, load/failover tests and operational approval remain outstanding.

## Run the acceptance lab

From the repository, use a clean dedicated local Docker host (Linux recommended), Docker Engine/Compose v2, git, openssl, curl and Python 3. Port 18058 must be unused.

    DEMIAN_ALLOW_LOCAL_LAB=yes bash demian/ops/containers/ci_infrastructure.sh

The script refuses nondefault/remote Docker contexts, creates an isolated project and disposable secrets/volume, validates Compose, builds the image, starts MySQL, migrates twice explicitly, tests rejection of unsafe settings, boots the non-root container and checks filesystem, private URL, dependency outage and recovery. Cleanup targets only the generated project; never use a production host. Aggregate JSON is generated only after all checks pass. CI uses read-only repository credentials and the DEA-56 policy; no production deployment or host secrets. Exact-head CI result required.

## Known blockers

DEA-57 PR06 package rehearsal passed, but Composer audit reported 15 advisories affecting two dependencies (pki-framework and jwt-framework). Resolve and re-audit without suppressing findings. Container lab is deliberately independent of advisory acceptance so diagnostic build/lifecycle evidence can be obtained; this never authorizes promotion. Prior Chromium failure and cumulative main integration remain open. Signed production image, independent build reproducibility, real TLS/load balancing, Redis or other cache/queue topology, orchestration IaC, multi-replica tests, production secrets and zero-downtime acceptance are not completed in this phase.

## DEA-62 runtime remediation (2026-12-08)

The prior Debian Trixie image reported 66 High/Critical findings with no published fixed versions. The isolated Alpine candidate at ac73f6e69368c9a9074238d80ac991d203b1b274 passed the complete infrastructure lab and Trivy gate in [run 48115957784](https://github.com/Parsa-Emami/Demian/actions/runs/48115957784), reporting zero High/Critical findings on its checked-out PR merge source 1fb647dde36822c273ec1cc0b1e52a005d338b5e. The tested implementation replaces the canonical candidate Dockerfile; the retired Debian variant is not a selectable fallback. DEA-62 now verifies the same image ID tested in its lab before scanning, preserving infrastructure and image evidence together. Fresh exact-source acceptance, base-digest approval, independent review and actual operational acceptance remain required. This is not a production deployment or a guarantee of zero vulnerabilities.
