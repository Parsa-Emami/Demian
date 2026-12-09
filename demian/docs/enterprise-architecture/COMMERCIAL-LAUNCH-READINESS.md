# DEA-67 — Commercial launch and go-to-market readiness

Status: commercial planning candidate; release remains blocked. No actual pricing approval, customer acquisition, subscription activation, invoice generation, settlement, payment, contract, SLA or production readiness is asserted.

## Product packaging and architecture boundary

The draft package catalog deliberately uses the existing DEA-25/26/27/34/50 boundaries. `CommercialPlanTerms` supplies code/version, supported fixture currency and exact minor-unit amount; `DatabaseCommercialPlans` versions terms and preserves historical assignments; subscription lifecycle and feature entitlements remain fixture-only; `PlatformSaasRevenueController` is the existing analytics boundary. The ten tracked source anchors are hashed by the commercial report. A hash proves source identity, not live billing behavior. There are no new production routes, migrations, permissions, payment credentials, or parallel billing engine.

| Illustrative package | Monthly USD | Annual USD | Proposed feature flags |
| --- | ---: | ---: | --- |
| starter | 100 | 1,080 | reports_read |
| growth | 250 | 2,700 | reports_read, competition_manage, staff_invite |

The amounts are synthetic examples selected for testing arithmetic, not commercial recommendations or customer-facing prices. A package with two billing intervals must map to distinct stable plan codes (e.g. starter-month and starter-year) when actual approved plans are published: the existing plan identity has immutable currency and cadence. Entitlements never override staff scope, subscription state or tenant authorization. The current fixture states are trial, active, grace, suspended and cancelled. Real billing, taxes, proration, refunds, collections, grace, cancellation, invoice retention, currency scale and jurisdiction-specific terms require independent product/finance/legal review and existing financial acceptance. Do not copy illustrative numbers into production.

## Commercial planning engine

The CLI accepts only a strictly shaped synthetic aggregate scenario with one currency and the declared scale. Count and monetary inputs must be bounded integers (booleans and floating-point values are rejected). No customer identities, payment data, external requests or writes to business state. Package codes are unique; higher-price tiers cannot remove a lower tier entitlement; monthly and annual prices must be ordered consistently. Annual revenue is normalized over 12 months using exact rational arithmetic, represented as numerator/denominator in minor units. No rounding is used for model calculations.

- Projected MRR = monthly subscriptions × monthly price + annual subscriptions × annual price / 12; trials contribute zero. ARR = 12 × projected MRR. These are modeled recurring values, not cash receipts, recognized revenue or verified billing.
- Modeled monthly cost = fixed monthly cost + variable cost × paid tenants. Contribution = projected MRR less variable cost. The model excludes taxes, finance fees, refunds, trial delivery cost, churn forecasts and other unmodeled expenses; monthly result is not accounting profit.
- CAC = modeled acquisition spend / converted members of one acquisition cohort. Payback = CAC / monthly contribution per paid tenant, if positive and defined. Break-even = ceiling(fixed costs / monthly contribution per paid tenant), assuming the same package mix and cost structure. Undefined ratios are null, not zero.
- Funnel requires a single cohort with qualified >= demo >= trial >= converted; conversion = converted / qualified. Logo churn = churned / opening paid for a separate opening cohort. Neither funnel nor retention counts establish actual customer numbers.

## Acquisition and customer success

Proposed journey: qualification (scope, eligibility and documented customer permission), demo on synthetic data, isolated pilot/training (DEA-65), signed scope and independent legal/finance/security review, approved subscription and invoicing through existing lifecycle, operational handover, agreed success criteria, periodic review, renewal or cancellation/export. No automated marketing or external outreach. Record real consent and customer communications only in an authorized business system; no personal data in Git or CI artifacts. Customer success reviews should track verified onboarding completion, customer feedback, unresolved incidents, usage/adoption, training and retention without mixing tenant audiences.

## Support and service management

The model routes a bounded signal to proposed P1–P4 priority, owner role and existing runbook. Security, cross-tenant exposure, financial drift and critical outages are P1 candidates. Degraded service and PWA update issues are P2. Billing questions and training are P3/P4. Proposed response targets of 30/240/1440/2880 minutes are planning values; no staffed coverage or contractual SLA exists. Assign named roles, authorized support channels, service hours and escalation; define verified SLI/SLO, incident notices and contractual remedies separately. Triage performs no action and never handles raw customer tickets or secrets.

## Launch gate

Ten mandatory checks CL-01–CL-10 map to existing pilot and release certification evidence: packaging, pricing/contract, subscription and financial lifecycle, tenant isolation/security, operational support and capacity, customer UAT, privacy/exit, signed release/deployment/rollback, unit economics and independent final approval. All are unverified. The evaluator validates the complete mapping and rejects approval flags, but does not authenticate independent review or actual customer evidence. Existing source-exact workflow evidence remains required; DEA-64 through DEA-67 are added to the cumulative evaluator. No successful contract test may bypass a failing security, finance or release check.

## Reproduction

Run from the actual checked-out repository:

    PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/test_commercial_launch.py
    PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/commercial_launch.py --output /tmp/dea67-commercial.json
    PYTHONDONTWRITEBYTECODE=1 python3 demian/tools/architecture/commercial_launch.py --support-signal financial-integrity --output /tmp/dea67-triage.json

Use a clean checkout and keep output outside the working tree. CI validates predecessor suites, hashes tracked anchors, binds the report to the checked-out SHA and rejects missing predecessor workflow files. Independent review, actual pricing and customer approval, full security/audit, release signing, physical mobile acceptance and real operational validation remain prerequisites. The prior npm advisory failures, container image findings and PWA timeout are not waived.
