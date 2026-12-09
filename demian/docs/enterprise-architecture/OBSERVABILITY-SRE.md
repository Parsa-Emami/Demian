# DEA-59 — Enterprise observability and SRE

## Scope and privacy

Preserve Step 33 private structured JSON logs, sampled legacy metrics, server request IDs, super-admin dashboard, cron heartbeat and existing alert dispatcher. DEA-59 adds an independent opt-in HTTP request boundary instrumenter. Default off; no public metrics endpoint, tenant-facing monitoring API, new database table or production configuration change.

The instrumenter creates fresh random root trace/span IDs, bounded duration, status, fixed method and route-group labels. No incoming traceparent, baggage, host, IP, URI, query, body, credentials, tenant/customer/player identifier, exception message, SQL or response body is exported. Native/legacy/platform classification is a bounded route category, not an authenticated tenant identity. Only fixed native audience categories are recognized; no individual tenant SLO or tenant dashboard is claimed. Existing authorization is unchanged. Global instrumentation observes resolved route templates after request processing; unmatched routes map to other. Framework-handled responses are measured as returned; escaped exceptions are classified conservatively.

OTLP JSON is posted only to the explicitly approved private collector DNS name. No redirect, retry or external destination; connect timeout 50ms, total timeout 150ms, exceptions swallowed. Synchronous best-effort export can add latency, drop telemetry and exhaust resources during a collector outage; measure overhead before enablement. No SDK auto-instrumentation, cross-service propagation, span storage, trace search or DB/queue spans yet. The trace receiver reduces root spans to RED metrics; raw traces are not persisted in this lab. Private production TLS/mTLS, authenticated ingest, bounded async export and independent coverage monitoring remain required. Do not expose collector, Prometheus or Grafana on public interfaces. Never use arbitrary per-tenant metric labels or raw payloads.

## Lab topology

PHP encoder -> OTLP HTTP -> OpenTelemetry Collector contrib -> filter + bounded spanmetrics -> Prometheus -> Grafana. Prometheus derives counters and cumulative duration histogram in seconds. Collector filters unknown services/groups and bounds memory; no production collector cluster or alert receiver is configured. Local Compose exposes loopback-only ports 14318, 19059 and 13059, generates a disposable Grafana admin secret and disables anonymous access/sign-up. Images are version-tagged candidate images, not approved immutable digests. Retain lab metrics for one day with 128MB retention target; real retention requires privacy/hold policy and storage sizing. Lab network is separate from DEA-58; a production deployment must place the collector on the same approved private app network and provide DNS. cPanel keeps the existing Step 33 mechanism without requiring Docker.

## Proposed reliability objectives

- Availability SLI: received eligible HTTP responses excluding 5xx / all received HTTP responses, with explicit no-data state. Proposed 99.9% over rolling 30 days, 0.1% error budget (43.2 minutes equivalent for a time-based objective, not the measured request-based budget). Include 4xx in denominator; distinguish customer journey availability and tenant-specific outcomes as future work.
- Latency: observed p95 <= 1 second; histogram approximation, not a full-population guarantee. Use separate critical workflow targets after load testing.
- Budget burn: observed 5-minute AND 1-hour 5xx ratio > 1.44%, minimum 0.1 requests/s, page candidate after 2m; 14.4x burn against 0.1% budget. High latency and scrape loss/no telemetry alerts included. No-data may mean zero traffic or broken export; investigate rather than report success. These are proposed thresholds, not calibrated SLA or production measurements.
- No error budget release automation until completeness, scrape coverage, clock synchronization, external synthetic availability, alert receiver delivery and approved SLO are demonstrated. Span-derived metrics count successfully ingested spans only; drops may bias results. Do not use for financial reconciliation or contractual availability.

## Incident runbook

Detect -> verify external reachability and scope -> assign incident commander -> stop unsafe financial writes if required -> preserve private evidence -> correlate exact release and changes -> rollback compatible code or execute approved recovery -> verify readiness, tenant isolation and ledger/queue reconciliation -> communicate and postmortem. Never expose identifiers in incident notifications. Route pages to an approved on-call receiver, test delivery and deduplication, agree escalation and ownership. Existing cPanel mail alerts are unchanged. No pager or production contact was activated.

## Acceptance

Run on a dedicated disposable default local Docker context with PHP, Docker Compose v2, Python, curl and OpenSSL:

    DEMIAN_ALLOW_LOCAL_LAB=yes bash demian/ops/observability/ci_observability.sh

CI validates config/rules with promtool, sends successful and failing spans encoded by the actual PHP payload builder, checks received counters and latency bucket, and confirms dashboard provisioning via authenticated API. Aggregate evidence only, no secret values. The application feature suite tests opt-in, bounded attributes, failure isolation and unapproved destination. Lab fixture export bypasses HTTP middleware; full application-to-collector network acceptance, alert firing/delivery and performance overhead remain to be tested. No production monitoring, SLA, distributed tracing or incident response certification claimed. DEA-57 security audit and Chromium gates remain blocking; no acceptance override.
