import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { heliaFamily } from '../cast/motion-family.mjs';
import marks from '../cast/heads/layout.json' with { type: 'json' };
import { cuts, sheetUnit } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { DIRECTIONS } from '../../resources/js/game/characters/DirectionResolver.js';
import { replayFamilyMotion } from './family_motion_replay.mjs';

const site = resolve(process.env.DEMIAN_QA_SITE || '_site');
const output = resolve(process.env.DEMIAN_QA_REPORT_DIR || 'storage/app/qa', 'helia-family');
const build = JSON.parse(readFileSync(join(site, 'release-version.json'), 'utf8'));
const engine = process.argv.includes('--webkit') ? webkit : chromium;
const selected = process.env.DEMIAN_LOOKS?.split(',') ?? heliaFamily;
const views = process.env.DEMIAN_VIEWS?.split(',') ?? ['normal', 'save'];
const games = ['open-world', 'cafe-rush', 'after-hours'];
const slugs = JSON.parse(readFileSync(join(site,'ensemble.json'), 'utf8')).skins.map(row => row.slug);
assert.deepEqual([...heliaFamily].sort(), ['helia', 'hannaneh', ...slugs].sort());
assert.ok(selected.every(s => heliaFamily.includes(s)));
assert.ok(views.every(v => ['normal','save','desktop'].includes(v)));
const server = serveLoadingSite(site);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const host = 'http://127.0.0.1:' + server.address().port;
mkdirSync(output, { recursive: true });

async function run(browser, view, slug, reference) {
    const mobile = view !== 'desktop';
    const save = view === 'save';
    const page = await browser.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
        isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, serviceWorkers: 'block',
        reducedMotion: save ? 'reduce' : 'no-preference',
    });
    const errors = [], routes = {};
    let maxPitchDelta = 0, maxCollarDelta = 0, maxScaleDelta = 0;
    page.on('pageerror', error => errors.push(error.message));
    try {
        if (save) await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
        await page.goto(host + '/play.html?measure=1&look=' + slug);
        await page.waitForFunction(s => document.documentElement.dataset.lookReady === s &&
            window.demianGameApplication?.sessionState === 'menu', slug);
        for (const id of games) {
            await page.evaluate(async game => {
                const app = window.demianGameApplication;
                await app.launchGame(game, { seed: 127 });
                app.runtime.pause({ notifyGame: false });
                if (game !== 'open-world') app.activeGame.handleDialog('confirm');
            }, id);
            await page.waitForFunction(game => {
                const app = window.demianGameApplication, g = app.activeGame;
                const a = g.characterManager?.activeEntity ?? g.avatar ?? g.avatars?.player;
                return app.activeGameId === game && a?.atlas?.contours?.turnaround?.naturalWidth === 1920;
            }, id);
            const rows = await page.evaluate(replayFamilyMotion, {
                slug, save, directions: DIRECTIONS, chin: marks[slug]?.chin, cuts, sheetUnit,
            });
            assert.deepEqual(errors, []);
            if (reference) {
                assert.equal(rows.length, reference[id].length);
                for (const [i, row] of rows.entries()) {
                    const label = [engine.name(), view, slug, id, row.stage].join(' ');
                    const { draws, ...trace } = row;
                    const { draws: expected, ...baseline } = reference[id][i];
                    assert.deepEqual(trace, baseline, label);
                    assert.equal(draws.length, expected.length, label);
                    for (const [j, shot] of draws.entries()) {
                        const ref = expected[j];
                        assert.equal(shot.tick, ref.tick, label);
                        assert.equal(shot.heading, ref.heading, label);
                        assert.deepEqual(shot.buffer, ref.buffer, label);
                        const pitch = Math.abs(shot.pitch - ref.pitch);
                        const scale = Math.max(Math.abs(shot.scaleX - ref.scaleX), Math.abs(shot.scaleY - ref.scaleY));
                        const dx = shot.x - ref.x, dy = shot.y - ref.y;
                        const compact = save && slug === 'hannaneh' && ref.cell === 50;
                        const xQuantization = compact ? .016 * ref.scaleX : 0;
                        const yQuantization = compact && row.stage === 'jump-spin' ? .024 * ref.scaleY : 0;
                        const residual = Math.hypot(dx - Math.min(0, Math.max(-xQuantization, dx)), Math.max(0, Math.abs(dy) - yQuantization));
                        assert.ok(pitch < 1e-5, label + ' pitch delta ' + pitch);
                        assert.ok(scale < 1e-5, label + ' scale delta ' + scale);
                        assert.ok(residual < 1e-3, label + ' collar delta ' + dx + ',' + dy);
                        maxPitchDelta = Math.max(maxPitchDelta, pitch);
                        maxCollarDelta = Math.max(maxCollarDelta, Math.hypot(dx, dy));
                        maxScaleDelta = Math.max(maxScaleDelta, scale);
                    }
                }
            }
            routes[id] = rows;
            console.log(engine.name(), view, slug, id, rows.reduce((n, r) => n + r.ticks, 0), 'ticks', rows.length, 'routes');
        }
        return { routes, maxPitchDelta, maxCollarDelta, maxScaleDelta };
    } finally {
        await page.close();
    }
}

let browser;
try {
    browser = await engine.launch(engine === chromium ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE, args: ['--disable-gpu'] } : {});
    for (const view of views) {
        const tested = [], pitchDeltas = {}, collarDeltas = {}, scaleDeltas = {};
        let reference;
        for (const slug of new Set(['helia', ...selected])) {
            const result = await run(browser, view, slug, reference);
            reference ??= result.routes;
            pitchDeltas[slug] = result.maxPitchDelta;
            collarDeltas[slug] = result.maxCollarDelta;
            scaleDeltas[slug] = result.maxScaleDelta;
            tested.push(slug);
        }
        writeFileSync(join(output, engine.name() + '-' + view + '.json'), JSON.stringify({
            slug: 'helia', tested, engine: engine.name(), browser: browser.version(), view, physical: false,
            source: build.sourceCommit, release: build.releaseId, pitchDeltas, collarDeltas, scaleDeltas, routes: reference,
        }, null, 2));
    }
} finally {
    await browser?.close();
    server.close();
}
