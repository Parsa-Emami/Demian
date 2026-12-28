import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { loadingBudgetMs, loadingNetwork, loadingSession, serveLoadingSite, timeGameLaunch } from '../check_loading_budget.mjs';

const [previous, candidate, repeat = '2'] = process.argv.slice(2);
const rounds = Number(repeat);
assert.ok(previous && candidate && Number.isSafeInteger(rounds) && rounds > 0,
    'Usage: node tools/qa/compare_practice_entry.mjs <previous-site> <candidate-site> [rounds]');
const profiles = [{ name: 'phone', width: 390, height: 844, mobile: true },
    { name: 'desktop', width: 1366, height: 768, mobile: false }];
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--disable-dev-shm-usage', '--disable-gpu'] });
const servers = [];
try {
    for (const [index, path] of [previous, candidate].entries()) {
        const { version, sourceCommit } = JSON.parse(readFileSync(resolve(path, 'release-version.json')));
        const server = serveLoadingSite(resolve(path));
        servers.push({ index, version, sourceCommit, server });
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
    }
    const rows = [];
    for (let round = 0; round < rounds; round++) {
        let order = round;
        for (const profile of profiles) for (const slug of ['helia', 'hannaneh']) {
            for (const game of ['open-world', 'dino-run']) {
                // Invert the order on alternate rounds to distribute warm host caches.
                for (const build of order++ % 2 ? [...servers].reverse() : servers) {
                    const origin = 'http://127.0.0.1:' + build.server.address().port;
                    const sample = await loadingSession(browser, origin, profile, slug, async page => {
                        const cold = await timeGameLaunch(page, game, profile, 'cold');
                        const actual = await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug);
                        assert.equal(actual, slug);
                        await page.evaluate(() => window.demianGameApplication.showMenu());
                        const warm = await timeGameLaunch(page, game, profile, 'warm');
                        assert.ok(cold.backdropAtEntry && warm.backdropAtEntry, game + ' missing scenery');
                        return { coldMs: cold.firstMs, warmMs: warm.firstMs };
                    });
                    const row = { round, version: build.version, sourceCommit: build.sourceCommit,
                        build: build.index ? 'candidate' : 'previous', profile: profile.name, slug, game, ...sample };
                    row.withinBudget = row.coldMs < loadingBudgetMs && row.warmMs < loadingBudgetMs;
                    rows.push(row);
                    console.error(row.build, profile.name, slug, game, Math.round(row.coldMs), Math.round(row.warmMs));
                }
            }
        }
    }
    console.log(JSON.stringify({ browser: browser.version(), physicalDevice: false, loadingNetwork, loadingBudgetMs, rows }, null, 2));
} finally {
    await browser.close();
    for (const { server } of servers) server.close();
}
