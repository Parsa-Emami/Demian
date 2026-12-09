# DEA-52 — Threat model refresh

Version 1; source baseline `18bd434061835341661aec066314208a2623f3ae` (DEA-51). Global, region-independent security model. Deployment locale, monetary display, tax, time zone and provider protocols are explicit versioned adapter/configuration concerns; no country assumptions in core authorization, ledger or trust boundaries. The Iran operating profile remains one deployment profile, not the global architecture.

The canonical machine-readable model is [threat-model-v1.json](threat-model-v1.json): 24 components/trust zones, 13 asset classes, 25 directed flows, 43 prospective STRIDE risks, 130 route entries and 31 dispatch entries. Each flow has an owner role, assets, boundary and referenced existing laboratory test files where applicable. References identify candidate evidence, not passing tests. The earlier T01–T14 and R01–R12 registers remain historical; all map to new risks without claiming closure.

```mermaid
flowchart LR
    Client --> Edge
    Staff --> Edge
    Operator --> Platform
    Edge --> Legacy
    Edge --> Identity
    Edge --> Native
    Edge --> Reports
    Native --> Data[(Tenant data)]
    Native --> Ledger[(Financial evidence)]
    Native --> Cache[(Scoped cache)]
    Provider --> Payment
    Provider --> POS
    Payment --> Ledger
    POS -. receipt match only .-> Ledger
    Data --> Reports
    Ledger --> Reports
    Staff --> Media[(Scoped media)]
    Operator --> Worker
    Worker --> Data
    Platform --> Audit[(Audit)]
    Data --> Backup[(Recovery)]
    CI --> Release
    Release --> PWA
    RegionAdapter --> Payment
    Client --> Practice
```

## Method and governance

STRIDE is applied per explicit data flow, not just HTTP route. S spoofing; T tampering; R repudiation; I information disclosure; D denial of service; E elevation of privilege. Review threats as plausible failure or misuse, not findings of exploitation. Impact and likelihood 1–5 are qualitative design estimates; product 20–25 critical, 12–19 high, 6–11 medium, 1–5 low. Critical/high unresolved risks block production authorization; risk acceptance requires a named accountable human, documented residual assessment, explicit expiry and independent approval outside this baseline. Every entry is open; owner roles are proposed responsibilities, not assigned humans. Target phases are review milestones, not promises of closure. Existing CI evidence must be matched to exact source SHA and test scope; a reference file is not evidence of passing. No automatic status promotion. Revisit on auth/route/flow/data/provider/tenant changes, incidents, deployment change or before releases. For independent review, document missing flow coverage and risk owner acceptance rather than silently deleting threats.

## Standards references (pinned baselines, not certification)

- [OWASP ASVS 5.0.0](https://asvs.owasp.org/), with authorization V8 and related authentication/API/data-protection themes. Target L2 review; financial and platform operations warrant deeper review. No full requirement mapping or certification.
- [NIST SSDF 1.1, SP 800-218](https://csrc.nist.gov/pubs/sp/800/218/final), risk modeling and secure design practices.
- [OWASP API Security Top 10 (2023)](https://api-security.owasp.org/editions/2023/en/0x11-t10/): object/property/function authorization, authentication, resource limits, inventory and provider trust.
- [CIS Controls v8.1](https://www.cisecurity.org/controls/v8-1), inventory/access/logging/recovery/supply-chain themes. [ISO/IEC 27001:2022](https://www.iso.org/standard/27001) remains a governance reference, not a control-by-control mapping or certified ISMS.

## Evidence gate

The dependency-free Node validator checks schema, known trust zones and asset references, STRIDE enumeration, risk arithmetic, owner roles, review phases, open status, historical coverage, complete route/action and dispatch mapping and existence of referenced test files. CI runs the validator and negative tests as a blocking step. This is inventory consistency, not runtime enforcement or proof of security. It consumes DEA-51 inventory, whose runtime route comparison is separately required. No production flag, dependency, database or API changes. No guarantee of completeness: runtime provider delivery, edge, infrastructure, static asset hosting, independent penetration testing, privacy review, human ownership and residual acceptance remain open.

Next: DEA-53 audit integrity, DEA-54 privacy/governance, DEA-55 recovery, DEA-56 supply chain, DEA-60 reliability, DEA-66 regression and DEA-67 independent security acceptance.

## Observed predecessor CI findings

DEA-51 run 48027377713 failed the route inventory assertion on Laravel's invokable controller action name: the runtime returns the class without `@__invoke`. Normalize only an existing invokable class and retain exact class/method comparison. This is a test compatibility repair, not a change to permissions. PR #231 run 48027355159 failed the PWA previous-cache-removal assertion after update; risk F18/T08 remains open and requires diagnosis, exact active-release confirmation and regression evidence. No waiver or runtime PWA change in DEA-52.
