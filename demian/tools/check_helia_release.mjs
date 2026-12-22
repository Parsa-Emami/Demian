import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { readFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
import { RELEASE_CAST, releasedAsset } from '../resources/js/game/characters/ReleaseCast.js';

const site = resolve(process.env.DEMIAN_QA_SITE ?? '_site');
const out = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? 'storage/app/qa/helia-solo');
const json = async path => JSON.parse(await readFile(resolve(site, path), 'utf8'));
const clean = path => {
    const name = path.replace(/^\/?assets\//, '');
    return releasedAsset(name) && !/world-faces|resident-faces|(?:^|\/)pishi[./-]/i.test(name);
};
assert.deepEqual(RELEASE_CAST, ['helia']);
assert.deepEqual((await json('characters.json')).data.map(r => [r.slug, r.is_active]), [['helia', true]]);
for (const manifest of ['character-manifest-v4.json', 'master-motion-v1.json']) {
    const data = await json('assets/characters/' + manifest);
    assert.deepEqual(data.characters.map(c => c.slug), RELEASE_CAST);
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
const browser = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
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
        });
        await page.addInitScript(slug => localStorage.setItem('demian.character.slug.v1', slug), retired);
        await page.goto('http://127.0.0.1:' + server.address().port + '/');
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(async () => {
            const app = window.demianGameApplication;
            app.settings.update({ worldCharacters: 'on', heliaTravel: 'auto', quality: 'high' });
            await app.launchGame('open-world');
        });
        await page.waitForFunction(() => window.demianGameApplication.activeGame?.pixelRenderer?.flight?.status === 'ready');
        const state = await page.evaluate(async slug => {
            const app = window.demianGameApplication, game = app.activeGame, manager = game.characterManager;
            const rejected = await manager.select('builtin-' + slug).then(() => false, () => true);
            return { rejected, roster: app.characterVisuals.rosterSlugs(), visual: app.characterVisuals.setActiveSlug(slug),
                actor: manager.activeRecord.slug, count: manager.entities.size, grounded: game.pixelRenderer.flight.pose.grounded,
                saved: localStorage.getItem('demian.character.slug.v1') };
        }, retired);
        assert.deepEqual(state, { rejected: true, roster: ['helia'], visual: 'helia', actor: 'helia', count: 1,
            grounded: true, saved: 'helia' });
        await page.screenshot({ path: resolve(out, 'world-3d-' + width + '.png') });
        await page.evaluate(() => window.demianGameApplication.settings.update({ worldCharacters: 'classic' }));
        await page.waitForFunction(() => {
            const game = window.demianGameApplication.activeGame;
            return game.pixelRenderer.flight.status === 'idle' && game.characterManager.activeEntity?.atlas?.meta?.slug === 'helia';
        });
        await page.screenshot({ path: resolve(out, 'world-2d-' + width + '.png') });
        assert.deepEqual(issues, []);
        report.views.push({ width, height, state });
        await page.close();
    }
    await writeFile(resolve(out, 'helia-release.json'), JSON.stringify(report, null, 2));
    console.log('PASS Helia roster, recovery, requests and world modes');
} finally {
    await browser.close();
    server.close();
}
