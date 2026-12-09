# Risk and technical debt register

| ID | Severity | Finding/risk | Mitigation and closure |
|---|---|---|---|
| R01 | Critical release blocker | tenant boundaries not established; branch scope insufficient | DEA-07–16; cross-tenant test matrix |
| R02 | High | global historical uniqueness / migration ownership ambiguity | DEA-09,15; owner mapping and reconciled constraints |
| R03 | High | reward and subscription domains could be conflated | DEA-23,25–34; separate ledgers and gates |
| R04 | High | existing direct service/DB coupling may violate intended boundaries | DEA-02–06; actual dependency graph and expiring exceptions |
| R05 | High | physical device, art, cPanel and financial evidence pending | existing Phase 11 and DCS; DEA-61,67,69 |
| R06 | High | third-party image rights and trademark unclear | rights register before tenant artwork or commercial promises; legal owner |
| R07 | High | CI PHP 8.3 vs production contract 8.4 | DEA-02/56 verify locks and test target PHP |
| R08 | Medium | pilot/BI data may be incomplete or mistaken for causal results | DEA-43–50, real pilot evidence |
| R09 | High | PWA cache and custom domain tenant leakage | DEA-37,41; origin and cache negative tests |
| R10 | High | backup restore scope and shared hosting capacity not verified | DEA-55,60; authorized staging and recovery receipts |
| R11 | Medium | DCU preview mistaken for shipped ranked game | independent DCU roadmap and gates |
| R12 | Medium | Phase 16 exclusive cafe events remain outstanding | independent backlog; do not relabel analytics as events |

Severity is prospective design risk, not an exploit finding. Each later phase assigns actual accountable owner and due date. No unknown risk is silently accepted.

DEA-52: all historical R01–R12 remain traceable to the new [machine-readable risk register](threat-model-v1.json). Owner roles and target review phases are proposed; named human ownership, residual acceptance and independent review remain outstanding.
