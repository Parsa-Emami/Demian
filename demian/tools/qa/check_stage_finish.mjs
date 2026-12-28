import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const root = resolve(process.env.DEMIAN_QA_SITE || '_site');
const output = process.env.DEMIAN_QA_REPORT_DIR;
if (output) mkdirSync(output, { recursive:true });
const start = {
    'dino-run': '.runner-ready [data-input-press="jump"]',
    'after-hours': '[data-shift-action="confirm"]',
    'cafe-rush': '[data-rush-action="confirm"]',
    'cafe-critters': '[data-critters-dialog-action="confirm"]',
    'coffee-crash': '[data-coffee-dialog-action="start"]',
    'cafe-drift': '[data-drift-start]',
    'boss-arena': '[data-boss-start]',
};
const packs = JSON.parse(readFileSync(resolve(root, 'offline-packs.json')));
const server = serveLoadingSite(root);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-rasterization','--disable-accelerated-2d-canvas'] });

function compare(watchFirstFrame = false) {
    const { canvas, container, finish } = window.demianGameApplication.rendererService;
    if (watchFirstFrame) {
        window.firstStageFrame = null;
        const observer = new MutationObserver(() => {
            if (container.dataset.stageFinish !== 'three') return;
            observer.disconnect();
            window.firstStageFrame = { id:finish.id, sample:compare() };
        });
        observer.observe(container, { attributes:true, attributeFilter:['data-stage-finish'] });
        return;
    }
    finish.draw();
    const stage = finish.layer;
    if (!stage || stage.width !== canvas.width || stage.height !== canvas.height
        || getComputedStyle(stage).pointerEvents !== 'none') throw Error('Stage alignment or input');
    const small = document.createElement('canvas');
    small.width = 120;
    small.height = 96;
    const c = small.getContext('2d', { willReadFrequently:true });
    function sample(surface) {
        c.drawImage(surface, 0, 0, 120, 96);
        return c.getImageData(0, 0, 120, 96).data;
    }
    const a = sample(canvas), b = sample(stage);
    let sum = 0, changed = 0;
    for (let i=0; i<a.length; i+=4) {
        const d = Math.abs(a[i]-b[i]) + Math.abs(a[i+1]-b[i+1]) + Math.abs(a[i+2]-b[i+2]);
        sum += d;
        if (d >= 3) changed++;
    }
    return { width:canvas.width, height:canvas.height, mean:sum / (120*96*3), changed:changed/(120*96),
        error:finish.context.getError() };
}

try {
    const page = await browser.newPage({ serviceWorkers:'block', viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true });
    const requested = [], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => {
        if (/GL_INVALID|WebGL: INVALID|THREE.WebGL|Shader Error/.test(m.text())) errors.push(m.text());
    });
    page.on('request', r => {
        if (/\/(PostProcessingPipeline|three\.module)-/.test(r.url())) requested.push(r.url());
    });
    const menu = () => page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    const ready = id => page.waitForFunction(game => window.firstStageFrame?.id === game, id, { timeout:12000 });
    const exit = async () => {
        await page.evaluate(() => window.demianGameApplication.showMenu());
        await menu();
        assert.equal(await page.locator('canvas[data-stage-finish]').count(), 0);
    };
    await page.goto(origin);
    await menu();
    assert.equal(await page.locator('[data-manager-shell]').getAttribute('data-finish'), 'cinema');
    assert.equal(await page.evaluate(() => window.demianGameApplication.settings.snapshot().finish), 'cinema');
    await page.evaluate(() => {
        const original = WebGL2RenderingContext.prototype.getExtension;
        WebGL2RenderingContext.prototype.getExtension = function(name) {
            if (name === 'WEBGL_debug_renderer_info') return null;
            return original.call(this, name);
        };
        const app = window.demianGameApplication;
        window.firstLights = [];
        for (const event of ['game:session-started', 'game:first-playable-frame']) {
            app.eventBus.on(event, ({ gameId }) => {
                const { container, finish } = app.rendererService;
                const layer = getComputedStyle(container, '::before');
                window.firstLights.push({ gameId, event, stage:container.dataset.stageFinish,
                    pointer:layer.pointerEvents, colour:layer.backgroundImage, gpu:Boolean(finish.context) });
            });
        }
    });
    assert.deepEqual(requested, []);
    for (const { id } of packs.games) {
        await page.evaluate(compare, true);
        await page.evaluate(id => window.demianGameApplication.launchGame(id, { seed:271 }), id);
        try {
            await ready(id);
        } catch (error) {
            console.error(id, errors, await page.evaluate(() => {
                const app = window.demianGameApplication;
                const f = app.rendererService.finish;
                return { lights:window.firstLights, playing:app.sessionState, id:f.id, mode:f.mode, upgrade:f.upgrade,
                    connection:navigator.connection?.effectiveType, adapter:f.software, playable:f.playable,
                    context:Boolean(f.context), session:Boolean(f.session), hidden:document.hidden };
            }));
            throw error;
        }
        const lights = await page.evaluate(() => window.firstLights.splice(0));
        assert.deepEqual(lights.map(l => l.event), ['game:session-started', 'game:first-playable-frame']);
        for (const light of lights) {
            assert.equal(light.gameId, id);
            assert.equal(light.stage, 'cinema');
            assert.equal(light.pointer, 'none');
            assert.match(light.colour, /radial-gradient/);
            assert.equal(light.gpu, false);
        }
        const sample = await page.evaluate(() => window.firstStageFrame.sample);
        console.log(id, sample);
        assert.equal(sample.error, 0);
        assert.ok(sample.mean > .25 && sample.mean < 15 && sample.changed > .18, id + ' colour or orientation');
        if (start[id]) await page.locator(start[id]).first().tap();
        if (output) await page.screenshot({path:resolve(output,id + '.png')});
        if (id === 'open-world') {
            await page.setViewportSize({ width:960, height:540 });
            await page.waitForFunction(() => window.demianGameApplication.rendererService.finish.layer.width > 800);
            const wide = await page.evaluate(compare);
            assert.ok(wide.mean > .25 && wide.mean < 15 && wide.error === 0);
            await page.evaluate(() => window.demianGameApplication.rendererService.finish.context.getExtension('WEBGL_lose_context').loseContext());
            await page.waitForFunction(() => !window.demianGameApplication.rendererService.finish.layer);
            assert.equal(await page.locator('.demian-scene').getAttribute('data-stage-finish'), 'cinema');
            await page.waitForFunction(n => window.demianGameApplication.rendererService.presentedFrames > n,
                await page.evaluate(() => window.demianGameApplication.rendererService.presentedFrames));
        }
        await exit();
    }
    assert.ok(requested.length >= 2);
    await page.evaluate(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
            if (kind === 'webgl2') {
                window.stageRefused = true;
                return null;
            }
            return original.call(this, kind, ...args);
        };
        const app = window.demianGameApplication;
        Object.defineProperty(navigator,'connection',{ configurable:true, value:{saveData:true} });
        return app.launchGame('open-world', {seed:271});
    });
    await page.waitForFunction(() => window.demianGameApplication.rendererService.finish.mode === 'classic');
    assert.equal(await page.evaluate(() => window.stageRefused), undefined);
    await page.evaluate(() => {
        Object.defineProperty(navigator,'connection',{ configurable:true, value:{effectiveType:'3g'} });
        window.demianGameApplication.settings.update({ quality:'high', finish:'cinema', hudScale:'large' });
    });
    await page.waitForFunction(() => window.demianGameApplication.rendererService.finish.playable);
    assert.deepEqual(await page.evaluate(() => {
        const { finish, container } = window.demianGameApplication.rendererService;
        return [container.dataset.stageFinish, finish.upgrade, Boolean(window.stageRefused)];
    }), ['cinema', false, false]);
    await page.evaluate(() => {
        delete navigator.connection;
        window.demianGameApplication.settings.update({ quality:'balanced' });
    });
    await page.waitForFunction(() => window.stageRefused);
    assert.equal(await page.locator('canvas[data-stage-finish]').count(), 0);
    assert.equal(await page.evaluate(() => window.demianGameApplication.rendererService.isAvailable()), true);
    assert.equal(await page.locator('.demian-scene').getAttribute('data-stage-finish'), 'cinema');
    await exit();
    await page.reload();
    await menu();
    const before = requested.length;
    await page.evaluate(() => window.demianGameApplication.launchGame('open-world', {seed:271}));
    await page.waitForFunction(() => window.demianGameApplication.rendererService.finish.software);
    assert.equal(await page.locator('.demian-scene').getAttribute('data-stage-finish'), 'cinema');
    assert.equal(await page.locator('canvas[data-stage-finish]').count(), 0);
    assert.equal(requested.length, before);
    await page.emulateMedia({forcedColors:'active'});
    await page.waitForFunction(() => window.demianGameApplication.rendererService.finish.mode === 'classic');
    await page.emulateMedia({forcedColors:'none'});
    await page.waitForFunction(() => window.demianGameApplication.rendererService.finish.mode === 'cinema');
    await exit();
    await page.locator('.lobby__settings').tap();
    assert.equal(await page.inputValue('[name="finish"]'), 'cinema');
    await page.locator('[data-rally-effect="grade"]').evaluate(field => field.click());
    assert.equal(await page.locator('[data-manager-shell]').getAttribute('data-grade'), 'false');
    await page.selectOption('[name="finish"]', 'classic');
    await page.locator('[data-settings-form] button[type="submit"]').tap();
    await page.waitForFunction(() => window.demianGameApplication.root.dataset.finish === 'classic');
    await page.reload();
    await menu();
    assert.equal(await page.evaluate(() => window.demianGameApplication.settings.snapshot().finish), 'classic');
    await page.locator('.lobby__settings').tap();
    await page.locator('[data-shell-action="reset-settings"]').tap();
    await page.waitForFunction(() => window.demianGameApplication.root.dataset.finish === 'cinema');
    assert.equal(await page.locator('[data-manager-shell]').getAttribute('data-grade'), 'true');
    await page.reload();
    await menu();
    assert.equal(await page.evaluate(() => window.demianGameApplication.settings.snapshot().finish), 'cinema');
    assert.deepEqual(errors, []);
    console.log('Verified WebGL2 stage, menu disposal, resize, context loss and Canvas fallback.');
} finally {
    await browser.close();
    server.close();
}
