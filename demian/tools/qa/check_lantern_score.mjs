import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { scorePath } from '../../resources/js/game/services/LanternScore.js';

const root = resolve(process.env.DEMIAN_QA_SITE || '_site');
const packs = JSON.parse(readFileSync(resolve(root, 'offline-packs.json')));
const server = serveLoadingSite(root);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
try {
    const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const requested = [], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => {
        if (r.url().includes('/assets/score/')) requested.push(new URL(r.url()).pathname.slice(1));
    });
    await page.goto(origin);
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    assert.deepEqual(requested, []);
    await page.locator('[data-menu-music]').tap();
    await page.waitForFunction(() => window.demianGameApplication.feedback.menuMusic.track?.currentTime > .1);
    assert.deepEqual([...new Set(requested)], [scorePath('lobby')]);
    assert.ok(packs.core.some(r => r.path === scorePath('lobby') && r.sha256));
    for (const { id, files } of packs.games) {
        const scores = files.filter(r => r.path.startsWith('assets/score/'));
        assert.equal(scores.length, 1);
        assert.equal(scores[0].path, scorePath(id));
        assert.ok(scores[0].sha256);
        await page.evaluate(id => window.demianGameApplication.launchGame(id, { seed: 271 }), id);
        if (id === 'boss-arena') await page.locator('[data-boss-start]').first().tap();
        await page.waitForFunction(id => {
            const app = window.demianGameApplication;
            const audio = id === 'boss-arena' ? app.activeGame.audio : app.feedback.audio;
            return audio.score?.source?.loop && audio.context.currentTime > audio.score.started + .2;
        }, id, { timeout: 12000 });
        const seconds = await page.evaluate(id => {
            const app = window.demianGameApplication;
            const audio = id === 'boss-arena' ? app.activeGame.audio : app.feedback.audio;
            if (!app.feedback.menuMusic.track?.paused || audio.musicNodes.length) throw Error('Overlapping score');
            const buffer = audio.score.buffer;
            audio.setPaused(true);
            if (audio.score.source) throw Error('Pause failed');
            audio.setPaused(false);
            if (!audio.score.source || audio.score.offset <= 0) throw Error('Lost position');
            app.settings.update({ musicEnabled: false });
            if (audio.score.source) throw Error('Mute failed');
            app.settings.update({ musicEnabled: true });
            if (audio.score.source?.buffer !== buffer) throw Error('Redundant decode');
            return buffer.duration;
        }, id);
        assert.ok(seconds > 36 && seconds < 46);
        assert.equal(requested.filter(path => path === scorePath(id)).length, 1);
        console.log(id, seconds, 'seconds');
        await page.evaluate(() => window.demianGameApplication.showMenu());
        await page.waitForFunction(() => window.demianGameApplication.sessionState === 'menu');
    }
    assert.deepEqual(errors, []);
    console.log('Lobby and ' + packs.games.length + ' games passed');
} finally {
    await browser.close();
    server.close();
}
