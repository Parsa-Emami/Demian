# Demian Enterprise Architecture (DEA) V1

DEA-01 is a design and governance foundation, not a deployed SaaS. Baseline: `a730783d7048e13a366c77390c114626a108733b`. Start with [audit](CURRENT-STATE-AUDIT.md), [target](TARGET-ARCHITECTURE.md), [migration](MIGRATION-STRATEGY.md), [security](SECURITY-ARCHITECTURE.md), [acceptance](ACCEPTANCE-POLICY.md), [roadmap](MASTER-ROADMAP.md) and [machine contracts](roadmap.json). Existing DCS, DCU and Phase 11 gates are normative and never overridden by DEA.

Next phase DEA-02 after exact-head CI and review. No runtime, DB, payment, static playable or deployment policy changes in DEA-01. Run `node --test tests/js/architecture/EnterpriseArchitectureContract.test.js` from demian. All future phases require evidence linked to exact reviewed SHA; no fabricated acceptance.

[Baseline reconciliation](BASELINE-RECONCILIATION.md) records concurrent DCU-18 changes and supersedes historical descriptions of the Practice catalog.

[Unified architecture fitness](ARCHITECTURE-FITNESS.md) defines DEA-06 strict and local execution. Prior acceptance policy and release gates remain normative.

[Continuation protocol](CONTINUATION-PROTOCOL.md) and [70-phase execution checklist](EXECUTION-CHECKLIST.md) are the restart reference; live evidence overrides historical status.
