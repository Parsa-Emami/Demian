# DEA-REMEDIATION-01 — Lobby recovery candidate

Baseline: f6ab0fd993c2fb73be7fff5707d2d88a50e08301. Main mobile release run 47754378814 and DEA-01 run 47754976219 both failed the same assertion in tools/check_lobby_layout.mjs:94: viewport content area 464px, scrollHeight 810px, overflow 346px, allowed <260px. The failure followed addition of the eighth Practice game (Boss Arena). The narrow two-column grid requires four regular rows after the featured card; the desktop five-column grid also lacks capacity for seven regular cards beside the two-by-two featured card.

## Source change
- Use compact art height and row gaps only when at least eight cards are present on narrow/short viewports. Keep two-column portrait and three-column mid-width grids, featured card hierarchy, 52px caption track, 44px guide controls, normal scrolling, safe area and PWA update behavior.
- Use six desktop columns when eight cards are present; the two-by-two featured tile remains intact. Seven-card layout remains unchanged.
- Browser regression derives expected games from the actual Vite manifest and checks exact available launch IDs, image decode, launch/guide target size, existing modals, PWA update, horizontal overflow and unchanged vertical geometry thresholds. The Node-imported catalog alone omitted Boss Arena because import.meta.env is absent outside Vite.
- Applied project router and game-ui-ux principles (responsive containers, safe area, focus, actionability). Existing three.js 0.185.1 and Playwright 1.62.1 unchanged.
- No gameplay, assets, DB, backend, rewards, ranked or production flags changed. No test threshold relaxed.

## Acceptance and sequence
Full main-target mobile release plus backend, operations and load CI on exact candidate. Browser tests must pass all existing profiles; no physical device acceptance inferred. Generated playable output must be rebuilt and checked before final acceptance; source commit alone does not claim a refreshed tracked playable snapshot or a deployment. Current connector can commit source, but does not provide a full local repository checkout. PR review and CI are pending.

Once accepted into main, update DEA-01 against new main and run full required CI, then sequentially retarget and accept DEA-02 (#172), DEA-03 (#173), DEA-04 (#174). Keep independent review and existing production gates intact. Record each exact-head test and merge receipt; no merge before prerequisites. Rollback is revert of this isolated source change; no migration involved.
