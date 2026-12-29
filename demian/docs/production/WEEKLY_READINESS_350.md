# Demian 3.50.0 weekly standings and private rewards

The shared board reads the current Tehran week from the existing public leaderboard. It requests the public schedule only for the live shared view. The extra countdown shows when new starts close. It uses server timestamps and monotonic elapsed time. If the schedule is missing or disagrees with the board’s week or reset, the extra countdown stays hidden.

The server supplies the cohort threshold and qualification flag. A player below the threshold sees how many more participants that game needs. Live standings remain provisional. Archived personal results must match both the selected week and the public snapshot hash. A failed private lookup leaves the public board readable and does not claim that the player has no record.

When the authenticated response includes the weekly rows, the screen uses a single server calculation for both the board and the personal rank. The shared view excludes the two personal fields. If the private response is absent, partial or for a different week, the screen requests the public board separately.

Practice stays local. In the online wallet the owner can view issued and reserved codes, purchase conditions and expiry in Tehran time. Only coupons with server-enabled support expose receipt and case controls. Receipt confirmation records delivery only. A case sends a category, an empty description and a request key. Retrying the same category after an uncertain response reuses that key while the card remains open. An open case displays its tracking number and suppresses a second submission.

If a coupon expires, is redeemed or is revoked while its case is being handled, the owner can still see the case number, case status and coupon state. This history is read-only. Even if a stale response includes an inactive code, the wallet omits that code and its copy, receipt and dispute controls.

The wallet clears code fields and case history on close, page hiding or detection of an owner change. Pending owner reads discard stale responses. An old unauthorized response cannot clear a newer session. No coupon code is added to browser storage. Prize selection, settlement, issuance, eligibility and redemption remain server decisions.

## Reproduce the checks

Run from `demian/` with the project dependencies installed. The browser check requires the release candidate in `_site/` and a Chromium executable. Set `DEMIAN_BROWSER_EXECUTABLE` if Chromium is installed outside Playwright.

```sh
npm run validate:skills
npm run validate:ui-layers
node --test tests/js/arcade/*.test.js tests/js/coupons/*.test.js tests/js/mobile/Mobile08WeeklyLeaderboard.test.js
APP_ENV=testing APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')" \
  DB_CONNECTION=sqlite DB_DATABASE=:memory: DB_URL= \
  php vendor/bin/phpunit --do-not-cache-result \
  --filter='WeeklyLeaderboardStep13Test|WeeklyCompetitionManagementTest|CouponDeliveryStep16Test|CouponIssuanceTest'
npm run test:weekly13:browser
```

The skill and UI layer validators passed. The focused run passed 60 JavaScript tests and 41 PHP tests with 451 assertions on in-memory SQLite. Headless Chromium with mock API fixtures verified the Practice wallet, private display, session change, receipt, retry after a simulated 503, case refresh and live-to-archive switch. The wallet checks include open and rejected cases on expired and redeemed coupons, and a resolved case after revocation with no active codes left. Layout checks covered 320, 390 and 1366 CSS pixels, including the complete coupon text.

The [weekly read lab](../mobile-06/weekly-read-lab.md) covers the real local HTTP routes separately. The `weekly-read-lab.yml` workflow runs `node tools/load/weekly_read_lab.mjs` against a temporary fixture with 200 accounts. It checks public rankings, the owner’s rank beyond the public top 20 and private empty wallets. The browser test covers populated wallets through local fixtures and blocks external network requests.

## Release boundary

These checks use synthetic accounts and codes. Physical phones, production configuration, real prize issuance and cashier acceptance remain separate release checks. No feature flag, database schema or production credential changes are required for these UI changes.

For rollback, restore the previous complete static release including its matching asset manifest and service worker. Keep the existing backend and its delivery history intact. Recheck the public board, a private fixture wallet and Practice after a fresh load.
