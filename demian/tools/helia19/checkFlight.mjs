import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [, , url, out] = process.argv;
assert(url && out, 'Pass the practice URL and output directory');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const report = [], errors = [];
try {
    for (const [width, height] of [[1400, 860], [390, 844]]) {
        const mobile = width === 390;
        const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile,
            isMobile: mobile, serviceWorkers: 'block' });
        page.on('pageerror', e => errors.push(e.message));
        const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
        const menu = () => page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        const capture = name => page.screenshot({ path: join(out, width + '-' + name + '.png') });
        await page.goto(url);
        await menu();
        await press('.menu-character-button');
        await press('[data-helia-view]');
        await page.waitForFunction(() => document.querySelector('[data-orbit-angle]').value === '000°');
        await capture('front');
        assert.equal(await page.locator('[data-orbit-use]').isDisabled(), false);
        const box = await page.locator('[data-orbit-canvas]').boundingBox();
        const x = box.x + box.width * .2, y = box.y + box.height * .45;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + box.width * .5, y, { steps: 6 });
        await page.mouse.up();
        await page.waitForFunction(() => Math.abs(parseInt(document.querySelector('[data-orbit-angle]').value) - 180) <= 2);
        await capture('back');
        await press('[data-orbit-reset]');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(() => document.querySelector('[data-orbit-angle]').value === '015°');
        await press('[data-orbit-use]');
        await press('[data-orbit-close]');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.querySelector('[data-character-manager]').dataset.sidebarState === 'collapsed');
        await page.reload();
        await menu();
        assert.equal(await page.evaluate(() => window.demianGameApplication.settings.snapshot().heliaTravel), 'float');
        for (const [id, start] of [['open-world'], ['after-hours','shift'], ['cafe-rush','rush']]) {
            if (await page.locator('[data-character-manager]').getAttribute('data-sidebar-state') === 'expanded') {
                await page.keyboard.press('Escape');
            }
            await press('[data-shell-action="play"]');
            await press('[data-game-launch="' + id + '"]');
            await page.waitForFunction(id => window.demianGameApplication.firstPlayableFrame.last?.gameId === id, id);
            if (start) await press('[data-' + start + '-action="confirm"]');
            await page.waitForFunction(() => {
                const g = window.demianGameApplication.activeGame;
                const f = g.pixelRenderer?.flight ?? g.renderer?.scene?.flight;
                return f?.surface?.frames >= 5 && f.height > 0;
            });
            await capture(id);
            const row = await page.evaluate(full => {
                const g = window.demianGameApplication.activeGame;
                const flight = g.pixelRenderer?.flight ?? g.renderer.scene.flight;
                const { surface, height } = flight;
                const { gl, canvas: { width: w, height: h } } = surface;
                const pixels = new Uint8Array(w * h * 4);
                const views = [];
                if (full) {
                    for (let i = 0; i < 24; i++) {
                        const t = i * Math.PI / 12;
                        surface.render(t, .048, t, i % 2, Math.sin(t));
                        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
                        let count = 0, top = 0, bottom = h;
                        const rows = new Set();
                        for (let j = 0; j < w * h; j++) {
                            if (pixels[4 * j + 3] < 128) continue;
                            const x = j % w, y = Math.floor(j / w);
                            if (x === 0 || x === w - 1 || !y || y === h - 1) throw Error('Clipped at view ' + i);
                            top = Math.max(top, y);
                            bottom = Math.min(bottom, y);
                            rows.add(y);
                            count++;
                        }
                        if (rows.size !== top - bottom + 1) throw Error('Separated silhouette at view ' + i);
                        views.push({ angle: i * 15, pixels: count, height: rows.size });
                    }
                }
                return { altitude: height, glError: gl.getError(), rabbit: !!g.rabbit?.position,
                    triangles: surface.count / 3, w, h, views };
            }, !start);
            assert.equal(row.glError, 0);
            if (!start) {
                assert(row.rabbit);
                assert(row.views.every(v => v.height > row.h * .69 && v.pixels > row.w * row.h * .08));
                const from = await page.evaluate(() => window.demianGameApplication.activeGame.rabbit.position);
                await page.keyboard.down('ArrowUp');
                await page.waitForFunction(from => {
                    const { x, z } = window.demianGameApplication.activeGame.rabbit.position;
                    return Math.hypot(x - from.x, z - from.z) > .3;
                }, from);
                await page.keyboard.up('ArrowUp');
                await page.evaluate(() => window.demianGameApplication.activeGame.pixelRenderer.flight.surface.gl
                    .getExtension('WEBGL_lose_context').loseContext());
                await page.waitForFunction(() => window.demianGameApplication.activeGame.pixelRenderer.flight.status === 'fallback');
                await capture('fallback');
            }
            report.push({ width, id, ...row });
            console.log(width, id, row.triangles, row.views.length);
            await page.evaluate(() => window.demianGameApplication.exitGame());
            await menu();
        }
        await page.close();
    }
    assert.deepEqual(errors, []);
    await writeFile(join(out, 'flight.json'), JSON.stringify({ report, errors }, null, 2) + '\n');
} finally {
    await browser.close();
}
