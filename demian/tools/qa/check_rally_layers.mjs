import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import CafeDriftModel, { DRIFT, clamp, driftSeed } from '../../resources/js/game/games/cafe-drift/CafeDriftModel.js';
import { RALLY_KEYS } from '../../resources/js/game/rendering2d/RallySettings.js';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const root = resolve(process.env.DEMIAN_QA_SITE || '_site');
const output = resolve(process.env.DEMIAN_QA_REPORT_DIR || 'storage/app/qa', 'rally-layers');
const seed = driftSeed(Date.parse(DRIFT.weekEpoch));
const steering = Array.from({ length: 600 }, (_, tick) => tick % 80 < 40 ? 1 : -1);
const server = serveLoadingSite(root);

function reference() {
    const model = new CafeDriftModel(seed);
    let target = 0;
    return steering.map(x => {
        if (model.tick % DRIFT.sampleTicks === 0) {
            target = clamp(target + x * DRIFT.steerStep, -DRIFT.targetMax, DRIFT.targetMax);
        }
        model.step(target);
        return [model.tick, model.x, model.velocity, model.score, model.cups, model.index, model.combo];
    });
}

async function drive({ steering, keys, tick }) {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const model = game.model;
    if (!game.active || game.rankRun || model.tick || game.reduced) throw Error('Expected fresh full-motion Practice');
    const original = app.rendererService.canvas;
    const { width, height } = original;
    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    const ctx = copy.getContext('2d', { willReadFrequently: true });
    const trace = [], layers = [];
    function render() {
        game.render(1, 1 / 60);
        ctx.drawImage(original, 0, 0);
        return ctx.getImageData(0, 0, width, height).data;
    }
    function difference(a, b) {
        let changed = 0, peak = 0;
        for (let i = 0; i < a.length; i += 4) {
            const delta = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i+1] - b[i+1]), Math.abs(a[i+2] - b[i+2]));
            if (delta >= 3) changed++;
            peak = Math.max(peak, delta);
        }
        return { changed, peak };
    }
    const jpeg = () => copy.toDataURL('image/jpeg', .96).split(',')[1];
    for (const x of steering) {
        game.fixedUpdate(1 / 60, { x });
        game.render(1, 1 / 60);
        if (model.tick === tick) {
            const pose = JSON.stringify(model);
            const baseline = render();
            for (const key of keys) {
                const control = document.querySelector('[data-rally-effect="' + key + '"]');
                if (!control?.checked) throw Error('Expected enabled control ' + key);
                control.click();
                if (control.checked) throw Error('Cannot disable ' + key);
                const off = render();
                const before = jpeg();
                control.click();
                if (!control.checked) throw Error('Cannot restore ' + key);
                const on = render();
                const drift = difference(baseline, on);
                if (drift.changed || pose !== JSON.stringify(model)) throw Error('Unstable restored pose for ' + key);
                layers.push({ key, ...difference(off, on), before, after: jpeg() });
            }
        }
        trace.push([model.tick, model.x, model.velocity, model.score, model.cups, model.index, model.combo]);
        if (model.tick % 60 === 0) await new Promise(resolve => requestAnimationFrame(resolve));
    }
    return { width, height, layers, trace };
}

let browser;
try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
    const page = await browser.newPage({ viewport: { width: 1152, height: 720 }, serviceWorkers: 'block', reducedMotion: 'no-preference' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    await page.locator('[data-screen="cafe-menu"] [data-shell-action="settings"]').click();
    await page.locator('[data-screen="settings"][data-screen-state="active"]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('[data-screen="settings"]').waitFor({ state: 'hidden' });
    await page.evaluate(async () => {
        const app = window.demianGameApplication;
        if (app.leaderboards.connected) throw Error('Practice only');
        app.settings.update({ quality: 'high', motion: 'full', soundEnabled: false, musicEnabled: false });
        await app.launchGame('cafe-drift');
        app.runtime.pause({ notifyGame: false });
        await app.activeGame.openingBackdrop();
    });
    await page.clock.setFixedTime(new Date(DRIFT.weekEpoch));
    await page.locator('[data-drift-practice]').click();
    const tick = 112;
    const { width, height, layers, trace } = await page.evaluate(drive, { steering, keys: RALLY_KEYS, tick });
    assert.deepEqual(errors, []);
    assert.deepEqual(trace, reference());
    assert.equal(trace.at(-1)[0], steering.length);
    assert.deepEqual(layers.map(row => row.key), RALLY_KEYS);
    mkdirSync(output, { recursive: true });
    const results = layers.map(({ key, before, after, changed, peak }) => {
        assert.ok(changed >= width * height / 20000, key + ' changed only ' + changed + ' pixels');
        for (const [mode, image] of [['off', before], ['on', after]]) {
            writeFileSync(resolve(output, key + '-' + mode + '.jpg'), Buffer.from(image, 'base64'));
        }
        console.log(key, changed, peak);
        return { key, changed, peak };
    });
    const report = { seed, tick, width, height, replayTicks: trace.length, physicsMatched: true, minChannelDelta: 3, results };
    writeFileSync(resolve(output, 'layers.json'), JSON.stringify(report, null, 2) + '\n');
} finally {
    await browser?.close();
    server.close();
}
