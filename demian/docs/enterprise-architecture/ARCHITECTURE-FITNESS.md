# DEA-06 — Architecture Fitness Baseline

One strict runner executes 13 blocking architecture checks and emits an exact candidate, comparison base, pinned anchor, per-check status and detailed output files. A separate CI job executes PHP 8.4 Composer platform validation and full SQLite tests; the existing PHP 8.3 SQLite/MySQL jobs, load/restore tests and frontend/mobile workflows remain enabled. The runner does not infer physical, production, ranked or tenant authorization.

Fixed source anchor: 9e8359992f5ce6200b62475643c88fd2c038cea8. Compare new lexical cyclic edges against this anchor AND actual PR/push base. Verify historical DEA-01 audit blobs against their original Git commit, not the moving current source. Preserve the anchor contract/ADR/dependency/debt histories and actual base histories. No exception can suppress the existing protected module check. Phase receipts must exist for claimed VERIFIED/MERGED states, including exact candidate, workflow references and independent reviewer reference; this structural validation is not proof of actual approval. Review must verify receipts externally.

Commands from demian after Composer install and fetching anchor, historical audit and base commits:
```sh
node tools/architecture/fitness.mjs --mode=strict --base=<actual-base-sha>
node tools/architecture/fitness.mjs --mode=local
```
Local mode without a base is explicitly LOCAL_ONLY, not strict acceptance. CI uses actual event base; a new branch or event with no base uses the fixed anchor as explicit fallback. No missing baseline object is silently accepted. Reports live in CI artifacts or storage/app/qa/dea-fitness, not checked-in invented outputs.

Limits: lexer-based data and source inventory cannot prove dynamic calls, raw SQL or tenant isolation. PHP 8.4 SQLite is compatibility evidence only, not cPanel deployment proof. Independent review of legacy graph candidates, table scope and debt ownership remains required. No user-visible, schema or production changes. Prior Mobile Step 20 catalog count failure remains a separate release blocker.