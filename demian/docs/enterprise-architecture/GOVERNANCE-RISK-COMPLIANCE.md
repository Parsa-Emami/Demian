# DEA-63 — Enterprise governance, compliance and risk management

Status: engineering readiness candidate, all policies draft, no independent audit or production authorization. The governance register is versioned as code, not a public application endpoint or a store of customer records.

## Governance operating model

The proposed accountable roles are engineering, security, operations, privacy, finance, product and supplier-management. These are roles, not claims that specific staff have accepted appointments. The operator must assign named accountable persons, establish separation of duties and approve policies outside the code change. Risk owners document treatments and due dates; independent approvers validate closure against evidence. Changes to the risk register, evidence requirements or policy status need review and a tracked decision. No self-approved exceptions, retroactive attestations or automatic financial activation.

Four draft policy records cover risk/release approval, data classification/retention, supplier review/exit, and incident/recovery governance. Review target 2027-01-07 is a proposed initial 30-day review, not a legal deadline. Overdue reviews fail governance CI; do not simply advance dates without actual review. Release acceptance remains blocked until owner and independent review, evidence and predecessor gates are complete.

## Framework crosswalk and limits

- ISO/IEC 27001:2022: ISMS governance, scope, risk treatment, management review and improvement (https://www.iso.org/standard/27001). Thematic mapping only; full scope, Statement of Applicability, internal audit and management approval remain outstanding.
- ISO/IEC 27002:2022: access, change, incident, backup, supplier and privacy control themes (https://www.iso.org/standard/75652.html).
- ISO/IEC 25010:2023: product quality model (https://www.iso.org/standard/78176.html), including functional suitability, performance efficiency, compatibility, interaction capability, reliability, security, maintainability, flexibility and safety. Product quality evidence remains partial.
- SOC 2: 2017 Trust Services Criteria with revised points of focus 2022 (https://www.aicpa-cima.com/resources/download/2017-trust-services-criteria-with-revised-points-of-focus-2022). Security, availability, processing integrity, confidentiality and privacy themes; no SOC 2 report or independent auditor examination.
- GDPR: Regulation (EU) 2016/679 (https://eur-lex.europa.eu/eli/reg/2016/679/oj). Applicability, controller/processor roles, lawful bases, contracts, transfers, retention, data-subject request process and breach assessment require legal/operator review. Existing privacy draft and export/erasure code are evidence anchors, not proof of compliance. Do not claim consent or applicable deadlines without a legal assessment.

The JSON framework references are topical crosswalks, not individual normative control IDs or a reproduction of standards. Consult licensed standards and applicable law during independent review.

## Risk assessment engine

Likelihood and impact are proposed ordinal integers 1–5 (1 minimal/rare, 5 severe/near-certain). Score = impact × likelihood. Bands: low 1–5, medium 6–11, high 12–19, critical 20–25. Inherent and estimated residual scores are separate. Estimated residual score reflects proposed treatment, not observed effectiveness. No statistical loss probability or financial risk model claimed. All eight initial risks remain open; no automatic risk acceptance.

The validator rejects duplicate IDs, unknown owners, invalid risk dimensions, missing control links, unsupported effectiveness/approval claims, unreviewed legal bases, invalid data classification and missing evidence anchors. It hashes tracked source anchors and register files; hashes attest file identity only, not effectiveness. It emits a deterministic aggregate report for a given source and review date. No personal data or secret material in reports. An overdue review fails CI after writing the report. The gate proves inventory validity only; compliance_certified and production_authorized are always false; release_blocked remains true until a separately approved release governance process exists.

## Classification and supplier management

Public: approved published material. Internal: engineering and operational planning. Confidential: account and gameplay records requiring authorized access. Restricted: credential material, billing, sensitive logs and backups. Apply least privilege, encryption as appropriate, audit, disposal and retention policy. No changes to existing live retention schedules, data handling or tenant permissions. Inventory lists purposes and candidate retention boundaries; approved lawful bases and jurisdictional retention are not asserted. Complete record of processing activities and actual supplier contracts separately.

Supplier inventory covers GitHub, cPanel hosting, candidate payment provider and software registries/upstream. All are unassessed. Require named vendor identity, service scope, data access and locations, security/availability evidence, contractual terms, subcontractors, incident notification and exit/recovery tests before approval. Do not treat a public vendor claim as independent assurance.

## Predecessor remediation

DEA-62 exact-head run 48047061789 rejected the 38-character JWT 4.2.10 distribution reference. Public Packagist metadata returned the same malformed reference; no padding or policy weakening. Candidate replacement JWT 4.3.1 and its two required packages jwt-rsa15 and jwt-unsecured 4.3.1 use complete published 40-character references. PKI 1.6.4 retains its full reference and published metadata. Adding packages does not authorize legacy RSA1_5 or unsecured JWT algorithms in the application; verify Web Push behavior, algorithm selection, dependency audits and install before acceptance. The lock entries are reconstructed from registry metadata, not generated by a local Composer resolver; review actual CI install and regenerate through approved Composer environment if needed. No advisory waiver. Existing Chromium and security gates still required.

## Acceptance

Run from the repository:

    python3 demian/tools/architecture/test_governance.py
    python3 demian/tools/architecture/governance.py --as-of 2026-12-08 --output /tmp/dea63-governance.json

CI uses actual UTC review date and exact checked-out commit. The governance workflow is independent of the supply-chain gate so register diagnostics remain available when technical gates fail; cumulative quality includes both. Never use governance workflow success to override failed security, tenant, financial, privacy or release acceptance. Full historical review, named ownership, legal review, evidence effectiveness verification and independent certification remain outstanding.
