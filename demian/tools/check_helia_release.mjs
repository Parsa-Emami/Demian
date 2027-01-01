import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { readFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
import { releaseCastForMarkup, releasedAsset } from '../resources/js/game/characters/ReleaseCast.js';

const site = resolve(process.env.DEMIAN_QA_SITE ?? '_site');
const out = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? 'storage/app/qa/helia-solo');
const json = async path => JSON.parse(await readFile(resolve(site, path), 'utf8'));
const cast = releaseCastForMarkup(await readFile(resolve(site, 'index.html'), 'utf8'));
const clean = path => {
    const name = path.replace(/^\/?assets\//, '');
    return releasedAsset(name, cast) && !/world-faces|resident-faces|(?:^|\/)pishi[./-]/i.test(name);
};
assert.deepEqual((await json('characters.json')).data.map(r => [r.slug, r.is_active]), cast.map(slug => [slug, slug === 'helia']));
for (const manifest of ['character-manifest-v4.json', 'master-motion-v1.json']) {
    const data = await json('assets/characters/' + manifest);
    assert.deepEqual(data.characters.map(c => c.slug), cast);
}
for (const path of await readdir(resolve(site, 'assets'), { recursive: true, withFileTypes: true })) {
    if (path.isDirectory()) continue;
    const relative = resolve(path.parentPath, path.name).slice(site.length + 1).split(sep).join('/');
    assert.ok(clean(relative), relative);
}
for (const match of JSON.stringify(await json('offline-packs.json')).matchAll(/"path":"([^"]+)"/g)) {
    assert.ok(clean(match[1]), match[1]);
}
await mkdir(out, { recursive: true });
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json',
    '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const path = resolve(site, pathname.slice(1) || 'index.html');
    if (!path.startsWith(site + sep)) return res.writeHead(403).end();
    res.setHeader('Content-Type', mime[extname(path)] ?? 'application/octet-stream');
    createReadStream(path).on('error', () => res.writeHead(404).end()).pipe(res);
});
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-webgl'],
    ...(process.env.DEMIAN_BROWSER_EXECUTABLE ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {}) });
try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const report = { browser: browser.version(), physicalPhoneMeasured: false, release: (await json('release-version.json')).sourceCommit, views: [] };
    for (const [width, height, retired] of [[390, 844, 'negar'], [1440, 900, 'darya']]) {
        const mobile = width < 500;
        const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
        const issues = [];
        page.on('pageerror', error => issues.push(error.message));
        page.on('request', req => {
            const path = new URL(req.url()).pathname;
            if (path.startsWith('/assets/') && !clean(path)) issues.push(path);
            if (/\/(HeliaSurface|HeliaViewer|WorldFaces|WorldCast|HeliaTravel|PostProcessingPipeline|three\.module)-/.test(path)) issues.push(path);
        });
        await page.addInitScript(({slug, mobile}) => {
            if (localStorage.getItem('demian.character.slug.v1') == null) {
                localStorage.setItem('demian.character.slug.v1', slug);
            }
            localStorage.setItem('demian.platform.settings.v1', JSON.stringify({
                worldCharacters: 'on', heliaTravel: 'float', quality: 'high', motion: mobile ? 'reduced' : 'full',
                finish: mobile ? 'auto' : 'classic',
            }));
            if (mobile) Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
            window.glRequests = [];
            for (const canvas of [HTMLCanvasElement, globalThis.OffscreenCanvas].filter(Boolean)) {
                const original = canvas.prototype.getContext;
                canvas.prototype.getContext = function(type, ...rest) {
                    const context = original.call(this,type,...rest);
                    if (/webgl|webgpu/i.test(type)) {
                        window.glRequests.push({ type, stage:this.dataset?.stageFinish, created:Boolean(context),
                            auto:rest[0]?.failIfMajorPerformanceCaveat });
                    }
                    return context;
                };
            }
        }, { slug: retired, mobile });
        await page.goto('http://127.0.0.1:' + server.address().port + '/');
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
        assert.equal(await page.locator('[name=worldCharacters],[name=heliaTravel],[data-orbit-use]').count(), 0);
        const inspectPlayer = async slug => {
            await press('.menu-character-button');
            await page.locator('[data-selection-hero][data-selected-slug="' + slug + '"]').waitFor();
            assert.equal(await page.locator('[data-selection-hero] button, .character-selection dialog').count(), 0);
            await press('.character-sheet-close');
            await page.locator('[data-character-manager][data-sidebar-state=collapsed]').waitFor();
            await page.evaluate(async () => {
                const app = window.demianGameApplication;
                app.settings.update({ worldCharacters: 'on', heliaTravel: 'float' });
                await app.launchGame('open-world');
            });
            await page.waitForFunction(expected => {
                const game = window.demianGameApplication.activeGame;
                return game?.firstFrameRendered && game.characterManager.activeEntity?.atlas?.meta?.slug === expected;
            }, slug);
            await page.keyboard.press('Escape');
            await press('[data-pause-orbit]');
        };
        await inspectPlayer('helia');
        const viewer = page.locator('[data-orbit-canvas]');
        const revision = await page.evaluate(() => document.querySelector('meta[name="demian-helia-classic"]')?.content);
        if (revision) {
            await page.waitForFunction(expected => document.querySelector('[data-orbit-canvas]').dataset.revision === expected, revision);
        }
        const poses = [];
        for (const direction of ['s','se','e','ne','n','nw','w','sw']) {
            if (poses.length) await page.keyboard.press('ArrowRight');
            await page.waitForFunction(expected => document.querySelector('[data-orbit-canvas]').dataset.direction === expected, direction);
            poses.push(await viewer.getAttribute('data-pose'));
        }
        assert.equal(new Set(poses).size,8);
        await press('[data-orbit-reset]');
        await press('[data-orbit-focus]');
        assert.equal(await page.locator('[data-orbit-focus]').getAttribute('aria-pressed'),'true');
        await page.screenshot({path: resolve(out, 'portrait-' + width + '.png')});
        await press('[data-orbit-focus]');
        for (const mode of ['walk','run','sprint','idle']) {
            await press('[data-orbit-motion="' + mode + '"]');
            await page.waitForFunction(name => document.querySelector('[data-orbit-canvas]').dataset.pose?.includes(name), mode);
        }
        await page.screenshot({path: resolve(out, 'viewer-' + width + '.png')});
        await press('[data-orbit-close]');
        await press('[data-screen=pause] [data-shell-action=resume]');
        await page.waitForFunction(() => window.demianGameApplication.sessionState === 'playing');
        if (revision) {
            await page.waitForFunction(expected => window.demianGameApplication.activeGame.characterManager
                .activeEntity.atlas.meta.classicRevision === expected, revision);
        }
        const expectedActors = mobile ? 1 : cast.length;
        await page.waitForFunction(count =>
            window.demianGameApplication.activeGame.characterManager.entities.size === count, expectedActors);
        await page.waitForFunction(() => window.demianGameApplication.rendererService.finish.mode === 'classic');
        const state = await page.evaluate(async slug => {
            const app = window.demianGameApplication, game = app.activeGame, manager = game.characterManager;
            const rejected = await manager.select('builtin-' + slug).then(() => false, () => true);
            return { rejected, roster: app.characterVisuals.rosterSlugs(), visual: app.characterVisuals.setActiveSlug(slug),
                actor: manager.activeRecord.slug, count: manager.entities.size,
                world: app.settings.snapshot().worldCharacters, travel: app.settings.snapshot().heliaTravel,
                quality: app.settings.snapshot().quality, webgl: window.glRequests, renderErrors: game.renderFailureCount,
                classic: !game.pixelRenderer.flight && !game.pixelRenderer.cast && !game.context.services.loadHeliaSurface,
                hasFrame: Boolean(manager.activeEntity.atlas.frames[manager.activeEntity.animator.currentFrameName()]),
                saved: localStorage.getItem('demian.character.slug.v1') };
        }, retired);
        assert.deepEqual(state, { rejected: true, roster: cast, visual: 'helia', actor: 'helia', count: expectedActors,
            classic: true, hasFrame: true, world: 'classic', travel: 'classic', quality: 'high', webgl: [],
            renderErrors: 0, saved: 'helia' });
        await page.screenshot({ path: resolve(out, 'world-2d-' + width + '.png') });
        if (!mobile) {
            await page.evaluate(() => window.demianGameApplication.settings.update({ finish:'auto' }));
            await page.waitForFunction(() => window.glRequests.length > 0);
            const frames = await page.evaluate(() => window.demianGameApplication.rendererService.presentedFrames);
            await page.waitForFunction(n => window.demianGameApplication.rendererService.presentedFrames > n, frames);
            assert.deepEqual(await page.evaluate(() => window.glRequests),
                [{ type:'webgl2', stage:'prism', created:false, auto:true }]);
            assert.equal(await page.locator('canvas[data-stage-finish]').count(), 0);
            assert.equal(await page.evaluate(() => window.demianGameApplication.rendererService.container.dataset.stageFinish), 'classic');
            await page.evaluate(() => window.demianGameApplication.settings.update({ finish:'classic' }));
        }
        if (cast.includes('hannaneh')) {
            await page.evaluate(async () => {
                const manager = window.demianGameApplication.activeGame.characterManager;
                await manager.select('builtin-hannaneh');
            });
            await page.waitForFunction(() => localStorage.getItem('demian.character.slug.v1') === 'hannaneh');
            await page.reload();
            await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
            await page.waitForFunction(() => document.querySelector('[data-lobby-active-avatar]').src.endsWith('/hannaneh/17.0/portrait.webp'));
            await inspectPlayer('hannaneh');
            await page.waitForFunction(expected => document.querySelector('[data-orbit-canvas]').dataset.revision === expected, revision);
            assert.equal(await page.locator('#helia-orbit-title small').textContent(), 'HANNANEH');
            for (const direction of ['s','se','e','ne','n','nw','w','sw']) {
                if (direction !== 's') await page.keyboard.press('ArrowRight');
                await page.waitForFunction(expected => document.querySelector('[data-orbit-canvas]').dataset.direction === expected, direction);
            }
            await page.screenshot({path: resolve(out, 'hannaneh-viewer-' + width + '.png')});
            await press('[data-orbit-close]');
            await press('[data-screen=pause] [data-shell-action=exit-game]');
            await page.waitForFunction(() => window.demianGameApplication.sessionState === 'menu');
            await page.evaluate(async () => window.demianGameApplication.launchGame('dino-run'));
            await page.waitForFunction(() => {
                const avatar = window.demianGameApplication.activeGame?.avatar;
                return avatar?.slug === 'hannaneh' && avatar.atlas?.meta?.variant === 'runner';
            });
        }
        assert.deepEqual(issues, []);
        report.views.push({ width, height, state, poses, revision, saveData: mobile });
        await page.close();
    }
    await writeFile(resolve(out, 'helia-release.json'), JSON.stringify(report, null, 2));
    console.log('PASS Helia roster, recovery, classic viewer and 2D world without WebGL');
} finally {
    await browser.close();
    server.close();
}
