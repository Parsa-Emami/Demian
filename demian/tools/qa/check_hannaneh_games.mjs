import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const root = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../_site'));
const out = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? resolve(import.meta.dirname, '../../storage/app/qa/hannaneh'));
const release = JSON.parse(await readFile(resolve(root, 'release-version.json')));
const entry = new Map([
    ['open-world', null], ['dino-run', '.runner-ready [data-input-press="jump"]'],
    ['after-hours', '[data-shift-action="confirm"]'], ['cafe-rush', '[data-rush-action="confirm"]'],
    ['cafe-critters', '[data-critters-dialog-action="confirm"]'], ['coffee-crash', '[data-coffee-dialog-action="start"]'],
    ['cafe-drift', '[data-drift-start]'], ['boss-arena', '[data-boss-start]'],
]);
const portraits = new Set(['coffee-crash', 'cafe-drift', 'cafe-critters']);
const server = serveLoadingSite(root);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;

async function session(engine, saveData) {
    const name = engine.name() + (saveData ? '-save-data' : '-normal');
    const folder = resolve(out, name);
    await mkdir(folder, { recursive: true });
    const browser = await engine.launch(engine === chromium ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {});
    const profile = { version: release.version, release: release.releaseId, name, physicalDevice: false, results: [], errors: [] };
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
            isMobile: true, hasTouch: true, reducedMotion: saveData ? 'reduce' : 'no-preference' });
        page.on('pageerror', e => profile.errors.push(e.message));
        page.on('response', r => { if (r.status() >= 400 && r.url().includes('/hannaneh/')) profile.errors.push(r.url()); });
        await page.addInitScript(economy => {
            localStorage.setItem('demian.character.slug.v1', 'hannaneh');
            if (economy) Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
        }, saveData);
        await page.goto(origin);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.waitForFunction(() => document.querySelector('[data-lobby-active-avatar]')?.src.includes('/hannaneh/'));
        await page.screenshot({ path: resolve(folder, 'lobby.png') });
        for (const [game, button] of entry) {
            await page.evaluate(id => window.demianGameApplication.launchGame(id, { seed: 127 }), game);
            if (game === 'boss-arena') {
                assert.equal(await page.locator('[data-boss-entry] [name="character"]').inputValue(), 'hannaneh');
                assert.match(await page.locator('[data-boss-mode-help]').innerText(), /بینش/);
            }
            if (button) await page.locator(button).first().tap({ timeout: 10000 });
            if (portraits.has(game)) {
                await page.waitForFunction(() => {
                    const image = document.querySelector('[data-player-portrait="hannaneh"]');
                    return image && !image.hidden && image.naturalWidth === 688 && image.src.includes('/hannaneh/17.0/portrait.webp');
                });
            }
            if (game === 'open-world') {
                await page.keyboard.down('ArrowRight');
                await page.waitForFunction(() => window.demianGameApplication.activeGame.characterManager.activeEntity.state === 'walk'
                    || window.demianGameApplication.activeGame.characterManager.activeEntity.animator.animationName === 'walk');
                await page.keyboard.up('ArrowRight');
            }
            if (game === 'boss-arena') {
                await page.waitForFunction(() => window.demianGameApplication.activeGame.model?.tick > 5);
                await page.locator('[data-boss-touch] [data-input-press="light"]').tap();
            }
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const row = await page.evaluate(() => {
                const app = window.demianGameApplication, game = app.activeGame;
                const actor = game.avatar ?? game.avatars?.player ?? game.characterManager?.activeEntity;
                const meta = actor?.atlas?.meta;
                return { game: app.activeGameId, selected: app.characterVisuals.activeSlug, actor: meta?.slug,
                    variant: meta?.variant, revision: meta?.classicRevision, failures: game.renderFailureCount ?? 0,
                    texture: (actor?.atlas?.contours?.turnaround ?? actor?.atlas?.classicRunner)?.naturalWidth,
                    ability: actor?.abilityController?.primary?.id, fighter: game.referenceAnimation?.pack?.character,
                    portrait: document.querySelector('[data-player-portrait]')?.dataset.playerPortrait };
            });
            assert.equal(row.game, game);
            assert.equal(row.selected, 'hannaneh');
            assert.equal(row.failures, 0);
            if (portraits.has(game)) assert.equal(row.portrait, row.selected);
            else {
                assert.equal(row.actor, row.selected);
                assert.equal(row.revision, '17.0');
                assert.equal(row.texture, 1920);
            }
            if (game === 'open-world') assert.equal(row.ability, 'insight-boost');
            if (game === 'dino-run') assert.equal(row.variant, 'runner');
            if (game === 'boss-arena') assert.equal(row.fighter, row.selected);
            await page.screenshot({ path: resolve(folder, game + '.png') });
            profile.results.push(row);
            console.log(name, game, row.variant ?? row.portrait);
        }
        assert.deepEqual(profile.errors, []);
    } finally {
        await writeFile(resolve(folder, 'results.json'), JSON.stringify(profile, null, 2) + '\n');
        await browser.close();
    }
}

try {
    for (const engine of [chromium, webkit]) {
        if (process.env.DEMIAN_QA_ENGINE && process.env.DEMIAN_QA_ENGINE !== engine.name()) continue;
        for (const saveData of [false, true]) await session(engine, saveData);
    }
} finally {
    server.close();
}
