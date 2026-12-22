import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
import { requestWorkerFromPage } from '../tests/js/helpers/PwaWorkerClient.js';
import { CLASSIC_LOBBY } from './release_asset_policy.mjs';
import { HELIA_CLASSIC_PRESENTATION, HELIA_CLASSIC_TURNAROUND, HELIA_TURNAROUND } from '../resources/js/game/characters/HeliaStarlight.js';
import { trackHeliaCrops } from './qa/track_helia_crops.mjs';

const character = process.argv[2] ?? 'helia';
assert.ok(['helia', 'arsal', 'darya'].includes(character));
const base = resolve(process.env.DEMIAN_QA_BASE_SITE ?? resolve(import.meta.dirname, '../_site'));
const candidate = resolve(process.env.DEMIAN_QA_SITE ?? '');
const output = process.env.DEMIAN_QA_ROLLOVER_REPORT;
const worldMotion = ['darya', 'helia'].includes(character) && process.argv.includes('--world-motion');
const runnerMotion = process.argv.includes('--runner-motion');
const retained = process.argv.includes('--retain-turnaround');
const classic = process.argv.includes('--classic');
const turnaround = classic || retained || process.argv.includes('--turnaround');
const detailOnly = turnaround || process.argv.includes('--contours-only');
if (detailOnly) assert(character === 'helia' && worldMotion && !runnerMotion);
assert.ok(process.env.DEMIAN_QA_SITE && candidate !== base, 'Provide a separate candidate preview with DEMIAN_QA_SITE');
async function revisionAt(site, baseline) {
    const html = await readFile(resolve(site, 'index.html'), 'utf8');
    const selectedDaryaPreview = /<meta name="demian-darya-preview" content="16\.\d+">/.test(html);
    const relative = baseline && character === 'arsal' ? 'arsal-atlas-v15-lite.json'
        : character === 'darya' && !selectedDaryaPreview ? 'dino-run-v15/atlas.json' : 'dino-run-v16/atlas.json';
    const { meta } = JSON.parse(await readFile(resolve(site, 'assets/characters', character, relative), 'utf8'));
    return meta.artRevision ?? String(meta.version);
}
const [baseRevision, candidateRevision] = await Promise.all([revisionAt(base, true), revisionAt(candidate, false)]);
if (worldMotion && !runnerMotion) assert.equal(baseRevision, candidateRevision);
else assert.notEqual(baseRevision, candidateRevision);
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
    '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png',
    '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let site = base;
let offline = false;
const digest = async (directory, path) => createHash('sha256').update(await readFile(resolve(directory, path))).digest('hex');
const server = createServer((request, response) => {
    if (offline) return request.socket.destroy();
    try {
        const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        assert.ok(path.startsWith('/Demian/'));
        const asset = resolve(site, path.slice('/Demian/'.length) + (path.endsWith('/') ? 'index.html' : ''));
        assert.ok(asset.startsWith(site + sep) && statSync(asset).isFile());
        response.setHeader('Content-Type', types[extname(asset)] ?? 'application/octet-stream');
        response.setHeader('Cache-Control', 'no-store');
        createReadStream(asset).on('error', () => response.destroy()).pipe(response);
    } catch { response.writeHead(404); response.end(); }
});
await new Promise(ready => server.listen(0, '127.0.0.1', ready));
const browser = await chromium.launch({ headless: true, executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--no-sandbox', '--disable-gpu'] });
try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    if (worldMotion && character === 'helia') await page.addInitScript(trackHeliaCrops);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const report = { browser: browser.version(), physicalDeviceMeasured: false, updates: [] };
    const menu = () => page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    const status = () => requestWorkerFromPage(page, 'DEMIAN_PACK_STATUS');
    async function runner(expected) {
        await page.evaluate(async () => { await window.demianGameApplication.launchGame('dino-run', { seed: 127 }); });
        await page.waitForFunction(() => window.demianGameApplication.activeGame?.avatar?.texture?.image.complete);
        const result = await page.evaluate(() => {
            const avatar = window.demianGameApplication.activeGame.avatar;
            return { slug: avatar.slug, revision: avatar.atlas.meta.artRevision ?? String(avatar.atlas.meta.version), imageSha256: avatar.atlas.meta.imageRevision,
                spriteRevision: new URL(avatar.texture.image.src).searchParams.get('sprite_rev') };
        });
        assert.equal(result.slug, character);
        assert.equal(result.revision, expected);
        assert.equal(result.imageSha256, result.spriteRevision);
        return result;
    }
    async function offlineRunner() {
        const ready = await requestWorkerFromPage(page, 'DEMIAN_PACK_DOWNLOAD', 'dino-run');
        assert.deepEqual(Object.keys(ready.games).filter(id => ready.games[id]), ['dino-run']);
        offline = true;
        await context.setOffline(true);
        try {
            await page.reload({ waitUntil: 'domcontentloaded' });
            await menu();
            assert.equal(await page.locator('meta[name="demian-helia-classic"]').getAttribute('content'), HELIA_CLASSIC_PRESENTATION);
            const run = await runner(candidateRevision);
            await page.waitForFunction(() => window.demianGameApplication.activeGame?.avatar?.atlas?.classicRunner?.naturalWidth === 1920);
            const loaded = await page.evaluate(() => window.heliaTextures.get(window.demianGameApplication.activeGame.avatar.atlas.classicRunner.src));
            assert.equal(loaded, await digest(candidate, HELIA_CLASSIC_TURNAROUND));
            const images = await page.evaluate(async paths => {
                const results = {};
                for (const path of paths) {
                    const response = await fetch(path, { cache: 'no-store', credentials: 'same-origin' });
                    if (!response.ok) throw Error('Offline image unavailable: ' + path);
                    const hash = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
                    results[path] = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
                }
                return results;
            }, [...CLASSIC_LOBBY, HELIA_CLASSIC_TURNAROUND, HELIA_TURNAROUND]);
            for (const [file, hash] of Object.entries(images)) assert.equal(hash, await digest(candidate, file));
            await page.locator('.runner-ready [data-input-press="jump"]').tap();
            await page.waitForFunction(() => window.demianGameApplication.activeGame.model.tick >= 4);
            await page.evaluate(() => window.demianGameApplication.showMenu());
            await menu();
            return { run, loaded, images, games: ready.games };
        } finally {
            offline = false;
            await context.setOffline(false);
        }
    }
    async function readWorldRevision(expected) {
        let presentation;
        if (character === 'helia') {
            const release = JSON.parse(await readFile(resolve(site, 'release-version.json'), 'utf8'));
            expected = release.characterRevisions.helia;
            presentation = (release.characterAtlasRevisions ?? release.characterPresentationRevisions)?.helia;
        }
        await page.evaluate(async () => { await window.demianGameApplication.launchGame('open-world'); });
        await page.waitForFunction(revision => {
            const entity = window.demianGameApplication.activeGame?.characterManager?.activeEntity;
            return entity?.atlas.meta.artRevision === revision && entity.texture.image.complete;
        }, expected);
        if (detailOnly) await page.waitForFunction(upgrade => {
            const atlas = window.demianGameApplication.activeGame?.characterManager?.activeEntity?.atlas;
            return atlas && atlas.meta.image !== 'entry.webp' && (!upgrade || atlas.contours?.data?.version === 1);
        }, turnaround || site === candidate);
        const snapshot = await page.evaluate(async () => {
            const { activeEntity: entity } = window.demianGameApplication.activeGame.characterManager;
            const { artRevision, imageRevision, motionImageRevision, presentationRevision, classicRevision, variant, slug } = entity.atlas.meta;
            const src = entity.texture.image.src;
            const face = presentationRevision && entity.atlas.frames[entity.atlas.animations.idle.frames[0]].face?.image;
            return { artRevision, imageRevision, motionImageRevision, presentationRevision, classicRevision, variant, slug,
                contourCount: entity.atlas.contours?.data.joints.length ?? 0,
                turnaroundRevision: await window.heliaTextures?.get(entity.atlas.contours?.turnaround?.src),
                startup: entity.atlas.meta.image === 'entry.webp',
                faceRevision: face?.complete ? await window.heliaTextures.get(face.src) : undefined,
                spriteRevision: presentationRevision ? await window.heliaTextures.get(src)
                    : new URL(src).searchParams.get('sprite_rev') };
        });
        assert.equal(snapshot.slug, character);
        assert.equal(snapshot.presentationRevision, presentation);
        assert.equal(snapshot.imageRevision, snapshot.spriteRevision);
        const file = `assets/characters/${character}/${character}-atlas-v16-${snapshot.variant}.json`;
        const atlas = JSON.parse(await readFile(resolve(site, file), 'utf8'));
        if (presentation) {
            const directory = resolve(site, 'assets/starlight/helia', presentation, 'world');
            const index = JSON.parse(await readFile(resolve(directory, snapshot.startup ? 'entry.json' : snapshot.variant + '.json'), 'utf8'));
            assert.equal(index.revision, presentation);
            assert.equal(index.rig, expected);
            assert.equal(index.variant, snapshot.variant);
            assert.equal(snapshot.motionImageRevision, atlas.meta.imageRevision);
            assert.equal(snapshot.imageRevision, index.image.sha256);
            assert.equal(snapshot.faceRevision, createHash('sha256').update(await readFile(resolve(directory, 'faces.webp'))).digest('hex'));
        } else {
            assert.equal(snapshot.imageRevision, atlas.meta.imageRevision);
        }
        assert.equal(snapshot.artRevision, expected);
        await page.evaluate(() => window.demianGameApplication.showMenu());
        await menu();
        return { ...snapshot, file };
    }
    await page.goto('http://127.0.0.1:' + server.address().port + '/Demian/');
    await menu();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.locator('.menu-character-button').tap();
    await page.locator(`[data-select-character="builtin-${character}"]`).tap();
    await page.waitForFunction(slug => window.demianGameApplication.characterVisuals.activeSlug === slug, character);
    const start = await status();
    const active = await runner(baseRevision);
    assert.equal((await requestWorkerFromPage(page, 'DEMIAN_PACK_DOWNLOAD', 'dino-run')).games['dino-run'], true);
    const baseline = { stage: 'baseline', release: start.release, ...active };
    report.updates.push(baseline);
    await page.evaluate(() => window.demianGameApplication.showMenu());
    await menu();
    if (worldMotion) baseline.world = await readWorldRevision(baseRevision);
    for (const [next, expected] of [[candidate, candidateRevision], [base, baseRevision]]) {
        site = next;
        const expectedRelease = JSON.parse(await readFile(resolve(next, 'offline-packs.json'), 'utf8')).release;
        await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
        if (!(await page.locator('[data-screen="game-selection"]').isVisible())) {
            await page.locator('[data-screen="cafe-menu"] [data-shell-action="play"]').tap();
        }
        await Promise.all([
            page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
            page.locator('[data-pwa-update-host] button').tap(),
        ]);
        await menu();
        await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
        const installed = await status();
        assert.equal(installed.release, expectedRelease);
        assert.equal(installed.games['dino-run'], false);
        assert.equal(await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug), character);
        const result = await runner(expected);
        if (next === candidate) {
            await page.waitForFunction(() => window.demianGameApplication.activeGame.run?.mode === 'ultimate'
                && !window.demianGameApplication.activeGame.starting);
            await page.locator('.runner-ready [data-input-press="jump"]').tap();
            await page.waitForFunction(() => window.demianGameApplication.activeGame.model.y > 8);
            await page.locator('[data-control-surface="dino-run"] [data-input-press="jump"]').tap();
            await page.waitForFunction(() => window.demianGameApplication.activeGame.model.body.jumps === 2);
            const facing = await page.evaluate(() => {
                const { avatar } = window.demianGameApplication.activeGame;
                return { direction: avatar.direction, facing: avatar.facing, artRevision: avatar.atlas.meta.artRevision };
            });
            assert.deepEqual(facing, { direction: 'e', facing: 1, artRevision: candidateRevision });
            report.ultimate = { ...facing, jumpCount: 2, input: 'touch emulation' };
        }
        const row = { stage: next === candidate ? 'upgrade' : 'rollback', release: installed.release, ...result };
        report.updates.push(row);
        await page.evaluate(() => window.demianGameApplication.showMenu());
        await menu();
        if (worldMotion) row.world = await readWorldRevision(expected);
        if (classic && next === candidate) report.offlineRunner = await offlineRunner();
    }
    assert.equal(report.updates[0].imageSha256, report.updates[2].imageSha256);
    if (detailOnly) {
        const [before, upgrade, restored] = report.updates;
        assert.notEqual(before.release, upgrade.release);
        assert.equal(before.release, restored.release);
        assert.equal(before.imageSha256, upgrade.imageSha256);
        assert.deepEqual(before.world, restored.world);
        assert.equal(before.world.contourCount, turnaround ? 4226 : 0);
        if (classic) {
            assert.equal(before.world.classicRevision, undefined);
            assert.equal(upgrade.world.classicRevision, HELIA_CLASSIC_PRESENTATION);
            assert.equal(before.world.turnaroundRevision, await digest(base, HELIA_TURNAROUND));
            assert.notEqual(before.world.turnaroundRevision, upgrade.world.turnaroundRevision);
            assert.equal(upgrade.world.turnaroundRevision, await digest(candidate, HELIA_CLASSIC_TURNAROUND));
            assert.equal(upgrade.world.turnaroundRevision, report.offlineRunner.loaded);
        } else if (turnaround) {
            assert.equal(before.world.turnaroundRevision, retained ? upgrade.world.turnaroundRevision : undefined);
            const file = resolve(candidate, 'assets/starlight/helia', upgrade.world.presentationRevision, 'world/turnaround.webp');
            assert.equal(upgrade.world.turnaroundRevision, createHash('sha256').update(await readFile(file)).digest('hex'));
        }
        assert.equal(upgrade.world.contourCount, 4226);
        assert.equal(before.world.faceRevision, upgrade.world.faceRevision);
        assert.equal(before.world.motionImageRevision, upgrade.world.motionImageRevision);
        assert.equal(before.world.imageRevision, upgrade.world.imageRevision);
    } else if (worldMotion) {
        const upgrade = report.updates[1];
        const former = JSON.parse(await readFile(resolve(base, upgrade.world.file), 'utf8'));
        assert.notEqual(former.meta.imageRevision, upgrade.world.imageRevision);
        if (character === 'helia') {
            assert.deepEqual(report.updates[0].world, report.updates[2].world);
            assert.notEqual(report.updates[0].world.imageRevision, upgrade.world.imageRevision);
        }
        assert.equal(report.updates[0].imageSha256 !== upgrade.imageSha256, runnerMotion);
    } else {
        assert.notEqual(report.updates[0].imageSha256, report.updates[1].imageSha256);
    }
    assert.deepEqual(errors, []);
    report.status = 'passed';
    if (output) await writeFile(resolve(output), JSON.stringify(report, null, 2) + '\n');
    const revisions = report.updates.map(row => row.world?.classicRevision ?? row.world?.presentationRevision ?? row.world?.artRevision ?? row.revision);
    console.log(`${character} ${revisions.join(' → ')}: PWA update, selection, sprites and Ultimate double-jump validated.`);
} finally {
    await browser.close();
    await new Promise(done => server.close(done));
}
