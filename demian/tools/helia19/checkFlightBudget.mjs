import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { enter } from '../d2d/enter-world.mjs';

const [, , url, out] = process.argv;
assert(url && out, 'Pass the practice URL and output JSON file');
const observations = [];
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'] });
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await enter(page, false, url);
    await page.waitForFunction(() => window.demianGameApplication.activeGame.characterManager
        .activeEntity.atlas.contours?.turnaround?.complete);
    for (const quality of ['high','balanced']) {
        await page.evaluate(quality => {
            const app = window.demianGameApplication;
            app.settings.update({ quality, heliaTravel: 'float', frameRate: '60' });
            app.activeGame.render(1, 1 / 60);
        }, quality);
        await page.waitForFunction(quality => {
            const f = window.demianGameApplication.activeGame.pixelRenderer.flight;
            return f.status === 'ready' && f.surface.detail === (quality === 'high'
                && f.context.services.performanceProfile.tier !== 'performance');
        }, quality);
        const metrics = await page.evaluate(() => {
            const game = window.demianGameApplication.activeGame;
            const actor = game.characterManager.activeEntity, flight = game.pixelRenderer.flight;
            const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
            canvas.width = canvas.height = 400;
            actor.state = 'run';
            const rows = [];
            for (const [state, dt, reduced] of [['glide', 1/60, false], ['turn', 1/60, false],
                ['late', 1/30, false], ['reduce', 1/60, true], ['recovered', 1/60, false]]) {
                const ticks = 120;
                for (let i = 0; i < 78; i++) flight.pose.advance(actor, 0, dt, reduced, 60);
                const before = flight.surface.frames;
                for (let i = 0; i < ticks; i++) {
                    const yaw = state === 'turn' ? i * Math.PI / 60 : 0;
                    actor.moveDirection.set(Math.sin(yaw), Math.cos(yaw));
                    const metrics = { bodyHeight: 160, anchorX: 200, anchorY: 300, labelY: 40,
                        jumpHeight: 0, screen: { x: 200, y: 300 } };
                    flight.attach(actor, { metrics }, dt, reduced);
                    flight.paint(ctx, metrics);
                }
                rows.push({ state, ticks, redraws: flight.surface.frames - before, slow: flight.pose.slow });
            }
            const { canvas: model, count, detail, gl } = flight.surface;
            const debug = gl.getExtension('WEBGL_debug_renderer_info');
            return { size: [model.width, model.height], triangles: count / 3, drawsPerRedraw: detail ? 2 : 1,
                glError: gl.getError(), software: debug ? /swiftshader|llvmpipe/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null, rows };
        });
        const [steady, turning, late, reduced, recovered] = metrics.rows;
        assert.equal(metrics.glError, 0);
        assert(steady.redraws <= 61 && steady.redraws > 55);
        assert(turning.redraws >= 118);
        assert(late.slow && late.redraws <= 61);
        assert.equal(reduced.redraws, 0);
        assert(!recovered.slow && recovered.redraws === steady.redraws);
        observations.push({ quality, ...metrics });
    }
    assert.deepEqual(errors, []);
    await writeFile(out, JSON.stringify({ browser: browser.version(), observations }, null, 2) + '\n');
} finally {
    await browser.close();
}
