# Iran operating profile — closure-05

Engineering profile, not legal, banking, tax or operational certification. Existing stored currency amounts and digests must never be rescaled silently. IranMoneyBoundary is an explicit integer-only adapter primitive for new localized input boundaries: Persian, Arabic-Indic or ASCII digits; unit rial/toman and historically pinned scale 0 or 2 must be selected by trusted configuration, not inferred. Ten rial per display toman is a versioned display convention, not a statement of future legal redenomination. Existing commercial-plan IRR minor scale 2 is preserved; native competition and legacy amounts lack a universally certified denomination migration. Do not connect this primitive to payment or receipt ingestion until each historical source is mapped and approved. Reject ambiguity, fractional conversions, grouping, overflow and silent rounding. A future monetary redenomination requires separate versioned currency/scale, frozen contracts, audited conversion and independent reconciliation.

## Mandatory acceptance matrix

| ID | Scenario | Required behavior | Current evidence |
|---|---|---|---|
| IR-01 | Persian/Arabic digits, rial/toman mismatch | Explicit unit and pinned scale; exact conversion; reject ambiguity | New unit tests; CI pending |
| IR-02 | Tehran clock, midnight, leap year, Nowruz | UTC authority, Asia/Tehran IANA, frozen bounds; Jalali display only, never parse ambiguous dates | DEA-42 contracts; Jalali UI and calendar acceptance open |
| IR-03 | Persian RTL, mixed Latin identifiers and local font | Correct direction, readable digits, no remote font dependency | Existing fixture; complete product UI review open |
| IR-04 | Domestic network only or international egress unavailable | Self-host immutable artifacts, no runtime CDN dependency, explicit provider health; never bypass TLS | Deployment rehearsal open |
| IR-05 | Offline/slow/intermittent mobile network | Local practice may continue; ranked, coupon, authentication and money fail closed; bounded same-key retry; never trust client score | Native client/settlement contracts; physical network tests open |
| IR-06 | Timeout after payment initiation or callback | Unknown/quarantined until verified inquiry; no second charge, no automatic subscription activation | DEA-31–34 sandbox only; Iranian provider integration open |
| IR-07 | Duplicate, delayed or forged webhook/POS | Signed scoped idempotent ingestion; reject conflicting/out-of-order data; reconcile before posting | DEA-32/49 fixtures; real provider open |
| IR-08 | Cashier double spend, device crash, concurrent requests | Atomic server redemption, same request ID, deny offline redemption | Native settlement fixture; operational contention open |
| IR-09 | SMS delay, delivery failure, SIM replacement | No account takeover; bounded recovery; explicit identity verification; no secrets in logs | Actual Iranian SMS and recovery open |
| IR-10 | Power loss, DB crash, disk full, interrupted migration | Durable transactions; encrypted verified backups; restore on disposable DB; no destructive rollback of financial history | Existing MySQL restore gate; target infrastructure drill open |
| IR-11 | DNS/TLS renewal, bad clock, regional hosting outage | Verified host routing, monitored certificate expiry, no insecure fallback; documented recovery | Real hosting/clock monitoring open |
| IR-12 | Local gateways, refunds, accounting and fiscal evidence | Provider-specific currency contract, independent inquiry, reconciliation, accountant/authorized compliance review | No real Iranian gateway or fiscal certification |
| IR-13 | Tenant deletion, operator misuse, leaked credential | Scoped authorization, revoke/rotate, audit, retention and lawful preservation | Existing fixtures; independent review open |
| IR-14 | Traffic peak, queue backlog, interrupted deploy | Backpressure, health checks, staged immutable release, recovery rehearsal | CI fixtures; target load and availability open |

No production flags or real payment providers enabled. Do not claim every possible scenario is covered. Before production, choose infrastructure and provider contracts, record source currency conventions and local legal/accounting requirements with qualified reviewers, run physical devices and outage drills, and approve release independently. Merge of laboratory code is separate from activation.
