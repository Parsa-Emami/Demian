# DEA-22 — Staff lifecycle

Testing-only, explicit flag, no production route. Managed invitations require an existing enabled staff identity, a permitted issuer, one-time 256-bit secret stored as digest, recipient password, and matching tenant, verified host, membership, issuer and branch revisions. Expire after 24 hours. Acceptance and membership transition are transactional, pending managed invites cannot be activated through older adapters, and revocation cancels pending invitations. Old trusted fixture paths remain compatible. No owner invitation or owner mutation through the HTTP adapter; existing owner transfer and last-owner safeguards remain. Membership transitions revoke only grants of the changed membership. Administrative revocation of active non-owner membership grants does not prevent a new legitimate sign-in. Audit records omit secrets and passwords.

No real delivery, public enrollment, production rate limiting, physical/browser or independent race acceptance. Keep invitation and audit history during rollback. Exact-head CI and independent review required; no production authorization.

Cumulative DEA-24 candidate adds a persisted per-invitation attempt window (5 attempts/60 seconds) and five Chromium HTTP cases. This is not a public edge rate limiter, email delivery, or production approval. Exact candidate CI required.
