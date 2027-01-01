import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const cast = [['helia', 'هلیا'], ['hannaneh', 'حنانه'], ['arsal', 'ارسل']];
const directions = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
const remote = process.env.DEMIAN_QA_URL;
const server = remote ? null : serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE || '_site'));
if (server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
}
const home = remote || 'http://127.0.0.1:' + server.address().port + '/';

async function verify(page, phone) {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(remote ? 90000 : 15000);
    let loadingState;
    if (!remote) await page.route('**/ClassicCharacterViewer-*.js', async route => {
        loadingState = await page.locator('[data-helia-orbit]').evaluate(dialog => ({
            visible: dialog.open,
            close: !dialog.querySelector('[data-orbit-close]').disabled,
            controls: dialog.querySelectorAll('button:enabled:not([data-orbit-close])').length,
            stalePose: dialog.querySelector('[data-orbit-canvas]').hasAttribute('data-pose'),
        }));
        await route.continue();
    }, { times: 1 });
    const item = selector => page.locator(selector);
    const press = selector => phone ? item(selector).tap() : item(selector).click();
    const lobby = (slug, name) => page.waitForFunction(([slug, name]) => {
        const face = document.querySelector('[data-lobby-active-avatar]');
        const figure = document.querySelector('[data-lobby-figure]');
        const arsal = slug === 'arsal';
        const prefix = arsal ? 'ensemble/cards/arsal-' : 'assets/classic/' + slug + '/17.0/';
        return window.demianGameApplication?.sessionState === 'menu'
            && document.querySelector('[data-lobby-active-name]')?.textContent === name
            && face?.dataset.lobbyActiveSlug === slug && face.naturalWidth === 688
            && face.src.endsWith(prefix + (arsal ? 'face.webp' : 'portrait.webp')) && face.clientWidth > 0
            && figure?.src.endsWith(prefix + (arsal ? 'figure.webp' : 'nocturne.webp'))
            && figure.naturalHeight === 1230 && figure.clientHeight > 0;
    }, [slug, name]);
    const open = async () => {
        if (await item('.menu-character-button').getAttribute('aria-expanded') !== 'true') await press('.menu-character-button');
        await item('[data-character-manager][data-sidebar-state="expanded"]').waitFor();
    };
    const orbit = async slug => {
        await page.waitForFunction(name =>
            document.querySelector('[data-helia-orbit][open] h2 small')?.textContent === name
            && document.querySelector('[data-orbit-jump]:enabled') !== null, slug.toUpperCase());
    };
    const checkSheet = async slug => {
        await press('[data-character-sheet]');
        const sheet = item('[data-sheet-dialog][open] img');
        await sheet.waitFor();
        assert.ok(await sheet.evaluate((image, slug) => image.src.endsWith('ensemble/' + slug + '-sheet.webp')
            && image.naturalWidth > 1000 && image.clientWidth > 0, slug));
        assert.equal(await item('[data-sheet-motion]').getAttribute('href'), 'cast.html#' + slug);
        assert.equal(await item('[data-sheet-slide]').isVisible(), slug === 'arsal');
        if (slug === 'arsal') {
            assert.equal(await item('[data-sheet-slide]').getAttribute('href'), 'cast.html?pose=slide#arsal');
            await press('[data-sheet-zoom]');
            assert.equal(await item('[data-sheet-zoom]').getAttribute('aria-pressed'), 'true');
            await page.keyboard.press('Escape');
        } else await press('[data-sheet-close]');
        await sheet.waitFor({ state: 'hidden' });
    };
    await page.goto(home);
    await lobby(...cast[0]);
    assert.equal(await page.evaluate(() => window.demianGameApplication.leaderboards.connected), false);
    const tiles = new Set();
    for (const [slug, name] of cast) {
        await open();
        const choice = '[data-select-character="builtin-' + slug + '"]';
        if (slug !== 'helia') {
            assert.equal(await item(choice).count(), 1, 'Missing root character ' + slug);
            await press(choice);
            if (phone) await item('[data-character-manager][data-sidebar-state="collapsed"]').waitFor();
            await lobby(slug, name);
            await open();
        }
        await item(choice + '[aria-pressed=true]').waitFor();
        const preview = item(choice + ' [data-preview-state=ready]');
        await preview.waitFor();
        tiles.add(await preview.evaluate(canvas => canvas.toDataURL()));
        await page.waitForFunction(([slug, name]) => {
            const hero = document.querySelector('[data-selection-hero]');
            const art = hero.querySelector('[data-selection-art]');
            return hero.dataset.selectedSlug === slug && art.naturalWidth === 688 && art.clientHeight > 130
                && art.src === document.querySelector('[data-lobby-active-avatar]').src
                && hero.querySelector('[data-selection-name]').textContent === name
                && hero.querySelector('[data-selection-latin]').textContent === slug.toUpperCase();
        }, [slug, name]);
        assert.equal(new URL(page.url()).pathname, new URL(home).pathname);
        await checkSheet(slug);
        await press('[data-helia-view]');
        await orbit(slug);
        if (!remote && slug === 'helia') {
            assert.deepEqual(loadingState, { visible: true, close: true, controls: 0, stalePose: false });
        }
        await press('[data-orbit-motion=run]');
        for (const dir of directions) {
            if (dir !== 's') await page.keyboard.press('ArrowRight');
            await item('[data-orbit-canvas][data-direction="' + dir + '"][data-pose*="_run"]').waitFor();
        }
        await press('[data-orbit-jump]');
        await item('[data-orbit-canvas][data-grounded=false]').waitFor();
        await item('[data-orbit-canvas][data-grounded=true]').waitFor();
        await press('[data-orbit-close]');
        await press('.character-sheet-close');
    }
    assert.equal(tiles.size, cast.length);
    await page.reload();
    await lobby(...cast[2]);
    const measured = new URL(home);
    measured.searchParams.set('measure', '1');
    await page.goto(measured.href);
    await lobby(...cast[2]);
    await press('[data-shell-action=play]');
    await press('[data-game-launch=dino-run]');
    await item('.runner-ready [data-input-press=jump]').waitFor();
    await press('.runner-ready [data-input-press=jump]');
    await page.waitForFunction(() => window.demianGameApplication.activeGame?.model?.tick > 5
        && window.demianPreview?.look === 'arsal' && window.demianPreview.metrics.runner > 0);
    await page.keyboard.press('KeyP');
    await item('[data-character-manager][data-sidebar-state="expanded"]').waitFor();
    await press('[data-select-character="helia"], [data-select-character="builtin-helia"]');
    await page.waitForFunction(() => document.querySelector('[data-select-character=builtin-arsal]')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await page.evaluate(() => localStorage.getItem('demian.practice.lobby.look')), 'arsal');
    if (phone) await item('[data-character-manager][data-sidebar-state="collapsed"]').waitFor();
    else await press('.character-sheet-close');
    await page.keyboard.press('Escape');
    await press('[data-pause-orbit]');
    await orbit('arsal');
    await press('[data-orbit-close]');
    await press('[data-screen=pause] [data-shell-action=exit-game]');
    await lobby(...cast[2]);
    await open();
    await press('[data-select-character=builtin-helia]');
    await lobby(...cast[0]);
    await page.goto(home);
    await lobby(...cast[0]);
    const link = new URL(home);
    link.searchParams.set('look', 'arsal');
    await page.goto(link.href);
    await lobby(...cast[2]);
    assert.deepEqual(errors, []);
    console.log(phone ? 'touch' : 'desktop', 'Arsal, Helia and Hannaneh cards, lobby, orbit, jump and Dino Run return passed');
}

let browser;
try {
    browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
    for (const phone of [false, true]) {
        const page = await browser.newPage({ isMobile: phone, hasTouch: phone, serviceWorkers: 'block',
            viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 } });
        try { await verify(page, phone); } finally { await page.close(); }
    }
} finally {
    await browser?.close();
    server?.close();
}
