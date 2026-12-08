# DEA-35 — Tenant branding engine

Closed presentation-only tokens: name, bundled logo ID, surface, text, accent and onAccent. Hex colors are lowercase six-digit; reject arbitrary CSS, URLs, markup, unknown keys, and control/bidi characters. Text/surface and text/accent contrast >=4.5:1; accent/surface >=3:1. These checks apply only to the defined pairs, not the entire application or independent accessibility certification.

Tenant owner writes and rolls back under host-bound authenticated membership and active tenant lock; organization admin may read. Branch roles denied. Explicit revision, append-only hash-linked history, default revision zero, bounded 1000 revisions. Corrupt history denies reads/writes; never silently exposes another tenant. Default is the existing Demian identity. Rollback appends, not deletes. No custom uploads or tenant file URLs; only shared repository bundled logo IDs are allowlisted. Tenant-owned media and rights approval are DEA-36.

Backend is testing-only and default-off. Controller can be mounted in fixture tests, not a production endpoint. No new infrastructure dependency. Static publishing and the optional presentation adapter are described in deployment profiles; custom domains, dynamic production activation, PWA cache isolation and full accessibility acceptance remain separate phases.

Static profile defaults to null; optional checked-in public brand renders a scoped lobby identity panel, with relative shared assets and no network fetch. Existing game art, mechanics, CSS and brand remain unchanged when disabled. See DEPLOYMENT-PROFILES.md. The hosted tenant API remains fixture-only; live host-to-theme connection is not activated.

Hosted Blade loads the same single public profile via a fail-closed helper, without database lookup or tenant selection. A Chromium fixture checks root and Pages-like subpath rendering, relative logo requests, palette application and removal of invalid data. It is not a full mobile or deployed host certification.
