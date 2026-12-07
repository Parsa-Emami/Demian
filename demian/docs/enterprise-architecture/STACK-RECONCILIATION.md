# DEA-REMEDIATION-01 — stack reconciliation

2026-12-07. The historical architecture baseline remains unchanged. Synchronize the DEA stack with main 0423b8b30dff73df5e61f19b6d856d9cd301cb9c and the isolated lobby recovery candidate 5cd0e0b3558416367f6888e3cb8ea138f7c183b7 (PR #175). Compared both deltas against the original stack base f6ab0fd993c2fb73be7fff5707d2d88a50e08301: 4 main paths and 3 remediation paths, no overlaps with the 64 unique DEA changed paths. Carry original blobs verbatim; retain original commits via merge parents. No forced ref updates.

Main's Helia RC1 owner-product acceptance remains exactly as recorded: owner product approval is not technical, independent art, physical-device or production approval. No ranked/production activation implied. Lobby candidate retains original layout test thresholds and covers built catalog; acceptance still depends on full CI and regenerated playable output. Backend CI on the old DEA-02/03/04 heads was successful; those results are historical, not exact-head evidence for the synchronized stack.

PR #175 must complete acceptance before closing DEA-01; then accept #171, #172, #173, #174 in order. Fresh full main-target checks and review required for each. Do not bypass gates or mark verified while blocked. No DEA-05 work introduced.
