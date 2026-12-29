# Weekly read load rehearsal

From the Laravel project with Composer dependencies, Node 24, Unix PHP 8.4 CLI and SQLite installed, run

```sh
node --test tests/js/arcade/WeeklyReadLab.test.js
node tools/load/weekly_read_lab.mjs > weekly.json
```

The runner accepts no URL, player identity or server key. It creates a private temporary directory with an empty SQLite database, fresh application key and 200 synthetic players in the current competition period. The fixture verifies the temporary path and active connection before migration. Eight PHP CLI workers serve only loopback. The server group is stopped and the directory removed on normal completion or a caught failure.

Each of the three steps (50, 100, 200) submits a burst for each of the public leaderboard, authenticated leaderboard and empty coupon wallet. That is 1,050 GETs plus a period readiness probe. The client peak counts requests outstanding until the JSON body is consumed. It does not imply 200 PHP workers. The check fails for incomplete batches, redirects, timeouts, HTTP errors, wrong periods, cross-player rank/point errors, non-provisional data, leaked fields in the top 20, cacheable private responses or unexpected coupons. A weekly rollover during the run should fail the consistency check. Repeat on a single period.

The JSON records nearest-rank p50, p95, p99 and maximum elapsed milliseconds per batch. These include client queuing. Use comparable runner hardware and cache conditions when reviewing regressions. The weekly read workflow retains this anonymous report for 30 days.

This is a correctness and latency rehearsal with synthetic entries. No settlement, issuance, redemption or production traffic is involved. Keep the separate PR09 replay and concurrency suite on MySQL and the staging/production capacity and operational approval gates. A passing run does not authorize an official competition.
