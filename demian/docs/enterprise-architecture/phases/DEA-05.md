# DEA-05 — Technical Debt & Dependency Governance

Baseline 49bb168701a0181e9ab9e2d242a08dcdabfb90af. Implements 16-item debt registry, 29th ADR proposal, exact dependency inventory for four manifest/lock files, immutable history checks, overdue and exception validation, source SCC cycle regression guard, four Node test methods and three PHPUnit test methods. No existing package changed. No migration, gameplay, asset, financial or production changes.

Acceptance: Composer validation, npm ci in existing full frontend pipeline, lock registry and prior-base checks, protected boundary gate, SCC negative fixtures and new-edge comparison, full SQLite/MySQL and mobile regression, independent review. The new mobile Step 20 catalog count regression and concurrent main DCS updates remain separate stack integration blockers. No verified declaration or merge before prerequisite acceptance. Revert governance code/docs if necessary; no data rollback.
