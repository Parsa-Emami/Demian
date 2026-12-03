import assert from 'node:assert/strict';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { characterRosterSlugs } from '../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { HANNANEH_ART_PREVIEW, HANNANEH_PRACTICE } from '../resources/js/game/characters/manifests/HannanehPractice.js';

const root = resolve(import.meta.dirname, '../_site');
const output = resolve(import.meta.dirname, '../docs/phase6-step31');
const index = resolve(root, 'index.html');
if (!existsSync(index)) throw Error('Build the static release before Step 31 QA');
const hannanehPreview = readFileSync(index, 'utf8').includes(HANNANEH_ART_PREVIEW);
const expectedCards = characterRosterSlugs(hannanehPreview).map(slug => `builtin-${slug}`);
mkdirSync(output, { recursive: true });
const mime = {
    '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp',
    '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
    '.svg': 'image/svg+xml',
};
const server = createServer((req, res) => {
    try {
        const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        if (pathname.includes('\\') || pathname.split('/').includes('..')) throw Error('Invalid path');
        const file = resolve(root, pathname.replace(/^\/+/, '') || 'index.html');
        if (!file.startsWith(root + sep) || !statSync(file).isFile()) throw Error('Not found');
        res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
        createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch {
        res.writeHead(404);
        res.end('Not found');
    }
});
const report = {
    schema: 1,
    status: 'pending',
    emulatedDevices: true,
    physicalDeviceVerified: false,
    serverAuthVerifiedHere: false,
    realBackendAndPrizesVerifiedHere: false,
    entries: [],
    errors: [],
    limitations: [
        'Chromium emulation is not a physical Android or iOS acceptance run.',
        'This UI check runs on the statically exported practice build and never issues prizes.',
        'All-six-game browser tests and PHP SQLite/MySQL auth/replay/coupon tests are independent CI gates.',
        'A real production host, 50-user concurrency and independent red-team review remain release gates.',
    ],
};
let browser;
try {
    await new Promise(ready => server.listen(0, '127.0.0.1', ready));
    const { chromium } = await import('playwright');
    browser = await chromium.launch({
        headless: true,
        ...(process.env.DEMIAN_BROWSER_EXECUTABLE ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {}),
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    });
    const url = `http://127.0.0.1:${server.address().port}/`;
    for (const view of [
        { name: 'phone-320-portrait', width: 320, height: 568 },
        { name: 'phone-390-portrait', width: 390, height: 844 },
        { name: 'phone-844-landscape', width: 844, height: 390 },
        { name: 'desktop-1360', width: 1360, height: 900 },
    ]) {
        const mobile = view.name.startsWith('phone-');
        const context = await browser.newContext({
            viewport: { width: view.width, height: view.height },
            deviceScaleFactor: mobile ? 2 : 1,
            isMobile: mobile,
            hasTouch: mobile,
            serviceWorkers: 'block',
        });
        try {
            const page = await context.newPage();
            const pageErrors = [];
            page.on('pageerror', err => pageErrors.push(err.message));
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
            await page.waitForFunction(
                () => window.demianGameApplication?.sessionState === 'menu',
                null,
                { timeout: 35000 }
            );
            const menu = page.locator('[data-screen="cafe-menu"]');
            assert.equal(await menu.isVisible(), true);
            const characterButton = menu.locator('.menu-character-button[data-sidebar-toggle]');
            assert.equal(await characterButton.count(), 1);
            await characterButton.waitFor({ state: 'visible' });
            assert.equal(await characterButton.locator('img').count(), 3);
            await page.waitForFunction(() => [...document.querySelectorAll('.lobby-tile__portraits img')]
                .every(image => image.complete && image.naturalWidth > 0), null, { timeout: 12000 });
            const geometry = await page.evaluate(() => {
                const screen = document.querySelector('[data-screen="cafe-menu"]');
                const content = screen.querySelector('.lobby');
                return {
                    viewport: innerWidth,
                    documentWidth: document.documentElement.scrollWidth,
                    menuWidth: screen.clientWidth,
                    contentWidth: content.scrollWidth,
                    scrollable: screen.scrollHeight > screen.clientHeight,
                    actions: [...screen.querySelectorAll('button')]
                        .map(button => ({ action: button.dataset.shellAction ??
                            (button.hasAttribute('data-sidebar-toggle') ? 'character' : 'unknown'),
                            width: button.getBoundingClientRect().width,
                            height: button.getBoundingClientRect().height,
                            enabled: !button.disabled && button.getAttribute('aria-disabled') !== 'true' })),
                };
            });
            assert.ok(geometry.documentWidth <= view.width + 2, JSON.stringify(geometry));
            assert.ok(geometry.contentWidth <= geometry.menuWidth + 2, JSON.stringify(geometry));
            const expectedActions = ['settings', 'play', 'continue', 'character', 'leaderboard', 'rewards'];
            assert.deepEqual(geometry.actions.map(item => item.action), expectedActions,
                'Six distinct welcome controls must be present in the authored order');
            assert.ok(geometry.actions.every(action => action.width >= 44 && action.height >= 44 && action.enabled),
                JSON.stringify(geometry.actions));
            const actionResults = {};
            const navigationGeometry = {};
            // Use real browser clicks and verify the destination, then close it.
            for (const [action, screen] of [
                ['play', 'game-selection'], ['settings', 'settings'],
                ['leaderboard', 'leaderboard'], ['rewards', 'coupon-wallet'],
            ]) {
                await menu.locator(`[data-shell-action="${action}"]`).click();
                const destination = page.locator(`[data-screen="${screen}"]`);
                await destination.waitFor({ state: 'visible', timeout: 15000 });
                assert.equal(await destination.getAttribute('aria-hidden'), 'false');
                const back = destination.locator(action === 'play'
                    ? '[data-shell-action="back-cafe"]' : '[data-shell-action="close-modal"]');
                await destination.waitFor({ state: 'visible' });
                await page.waitForFunction(id => document.querySelector(`[data-screen="${id}"]`)?.dataset.screenState === 'active', screen, { timeout: 15000 });
                assert.equal(await back.count(), 1);
                // Inject a representative notch on the actual landscape profile.
                // This is a CSS safe-area simulation, not physical device proof.
                if (view.width === 844) {
                    await destination.evaluate(node => {
                        for (const [edge, value] of Object.entries({top:20,right:32,bottom:20,left:32})) {
                            node.style.setProperty('--demian-nav-safe-' + edge, value + 'px');
                        }
                    });
                }
                const panel = destination.locator(':scope > :is(.shell-page,.shell-modal)');
                const measure = () => back.evaluate(button => {
                    const screen = button.closest('[data-screen]');
                    const panel = button.closest('.shell-page,.shell-modal');
                    const r = button.getBoundingClientRect(), s = screen.getBoundingClientRect();
                    const p = panel.getBoundingClientRect(), css = getComputedStyle(screen);
                    const safe = {left:s.left+parseFloat(css.paddingLeft), right:s.right-parseFloat(css.paddingRight),
                        top:s.top+parseFloat(css.paddingTop), bottom:s.bottom-parseFloat(css.paddingBottom)};
                    const hit = document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
                    return { width:r.width,height:r.height, left:r.left,right:r.right,top:r.top,bottom:r.bottom,
                        viewport:{width:innerWidth,height:innerHeight}, safe, panel:{left:p.left,right:p.right,top:p.top,bottom:p.bottom},
                        scrollTop:panel.scrollTop, scrollHeight:panel.scrollHeight, clientHeight:panel.clientHeight,
                        outerScroll:screen.scrollTop, hit:hit===button||button.contains(hit) };
                });
                const check = data => {
                    assert.ok(data.width >= 43.95 && data.height >= 43.95, JSON.stringify(data));
                    assert.ok(data.left >= Math.max(0,data.safe.left)-1 && data.right <= Math.min(data.viewport.width,data.safe.right)+1
                        && data.top >= Math.max(0,data.safe.top)-1 && data.bottom <= Math.min(data.viewport.height,data.safe.bottom)+1, JSON.stringify(data));
                    assert.ok(data.panel.top >= data.safe.top-1 && data.panel.bottom <= data.safe.bottom+1
                        && data.panel.left >= data.safe.left-1 && data.panel.right <= data.safe.right+1, JSON.stringify(data));
                    assert.equal(data.outerScroll, 0, 'Only the inner panel may scroll');
                    assert.equal(data.hit,true, 'Back/close must receive actual pointer input: '+JSON.stringify(data));
                };
                await panel.evaluate(node => { node.scrollTop=0; });
                const before = await measure(); check(before);
                await panel.evaluate(node => { node.scrollTop=node.scrollHeight; });
                const after = await measure(); check(after);
                if (before.scrollHeight > before.clientHeight + 2) assert.ok(after.scrollTop > 0);
                assert.ok(Math.abs(after.top-before.top)<=2, 'Header moved during scrolling: '+JSON.stringify({before,after}));
                navigationGeometry[screen]={before,after};
                await back.click({ timeout: 10000 });
                await destination.evaluate(node => {
                    for (const edge of ['top','right','bottom','left']) node.style.removeProperty('--demian-nav-safe-'+edge);
                });
                await destination.waitFor({ state: 'hidden', timeout: 15000 });
                await menu.waitFor({ state: 'visible', timeout: 15000 });
                actionResults[action] = 'passed';
            }
            // A full Open World launch is relatively costly. Exercise it once
            // on a fresh phone context; geometry is still checked on every view.
            if (view.width === 390) {
                assert.equal(await page.evaluate(() => window.demianGameApplication.activeGameId), null);
                await menu.locator('[data-shell-action="continue"]').click();
                await page.waitForFunction(() => {
                    const app = window.demianGameApplication;
                    return app?.activeGameId === 'open-world' && app.sessionState === 'playing';
                }, null, { timeout: 45000 });
                await page.evaluate(() => window.demianGameApplication.showMenu());
                await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu',
                    null, { timeout: 15000 });
                await menu.waitFor({ state: 'visible', timeout: 15000 });
                actionResults.continue = 'passed';
            }
            await page.screenshot({
                path: resolve(output, `mobile-home-${view.name}.png`),
                fullPage: false,
            });
            await characterButton.click();
            await page.waitForFunction(
                () => document.querySelector('[data-manager-shell]')?.dataset.sidebarState === 'expanded',
                null,
                { timeout: 10000 }
            );
            await page.locator('.manager-sidebar').evaluate(async sidebar => {
                const elements = [sidebar, sidebar.querySelector('.manager-sidebar__scroll'),
                    sidebar.querySelector('.sidebar-expanded-content')];
                const transitions = elements.flatMap(element => element.getAnimations())
                    .filter(animation => animation instanceof CSSTransition);
                await Promise.allSettled(transitions.map(transition => transition.finished));
            });
            actionResults.character = 'passed';
            const cards = page.locator('[data-character-card]');
            assert.deepEqual(await cards.evaluateAll(elements => elements.map(card => card.dataset.characterCard)),
                expectedCards, `${view.name}: the card order must match the release roster`);
            const portraitGrid = await page.locator('[data-character-list]').evaluate(element => ({
                columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
                rows: new Set([...element.children].map(card => Math.round(card.offsetTop))).size,
                portraitCount: element.querySelectorAll('.character-card--portrait').length,
                width: element.clientWidth,
                scrollWidth: element.scrollWidth,
                framesFit: [...element.children].every(card => {
                    const bounds = card.getBoundingClientRect();
                    const frame = card.querySelector('.character-card__preview').getBoundingClientRect();
                    return frame.width > 0 && frame.height > 0 &&
                        frame.left >= bounds.left - 1 && frame.right <= bounds.right + 1 &&
                        frame.top >= bounds.top - 1 && frame.bottom <= bounds.bottom + 1;
                }),
            }));
            assert.equal(portraitGrid.portraitCount, expectedCards.length);
            assert.equal(portraitGrid.columns, view.width <= 365 ? 3 : 4);
            const { columns } = portraitGrid;
            let usedSlots = expectedCards.length;
            if (hannanehPreview) {
                const mohanaIndex = expectedCards.indexOf(`builtin-${HANNANEH_PRACTICE.rosterAfter}`);
                const sameRow = await cards.nth(mohanaIndex).evaluate((card, nextId) => {
                    const next = card.nextElementSibling;
                    return next?.dataset.characterCard === nextId && next.offsetTop === card.offsetTop;
                }, `builtin-${HANNANEH_PRACTICE.slug}`);
                assert.equal(sameRow, true, `${view.name}: Hannaneh and Mohana must share a row`);
                if (columns === 4) {
                    const mohanaRowStart = Math.ceil(mohanaIndex / columns) * columns;
                    usedSlots += mohanaRowStart - mohanaIndex;
                }
            }
            assert.equal(portraitGrid.rows, Math.ceil(usedSlots / columns), `${view.name}: unexpected grid packing`);
            assert.ok(portraitGrid.scrollWidth <= portraitGrid.width + 2, `${view.name}: ${JSON.stringify(portraitGrid)}`);
            assert.ok(portraitGrid.framesFit, `${view.name}: portrait frames must fit within their cards`);
            const limit = expectedCards.length;
            for (let i = 0; i < limit; i++) {
                const canvas = cards.nth(i).locator('[data-character-preview]');
                await canvas.scrollIntoViewIfNeeded();
                await page.waitForFunction(
                    index => document.querySelectorAll('[data-character-preview]')[index]?.dataset.previewState === 'ready',
                    i,
                    { timeout: 15000 }
                );
                assert.equal(await canvas.getAttribute('data-portrait-standard'), 'v2', `${view.name}/${i}: expected calibrated portrait, not atlas fallback`);
                const painted = await canvas.evaluate(element => {
                    const ctx = element.getContext('2d', { willReadFrequently: true });
                    const pixels = ctx.getImageData(0, 0, element.width, element.height).data;
                    let visible = 0;
                    for (let j = 3; j < pixels.length; j += 4) if (pixels[j] > 20) visible++;
                    return visible > element.width * element.height * 0.01;
                });
                assert.equal(painted, true, `Portrait ${i} must include visible pixels`);
            }
            await page.screenshot({ path: resolve(output, `character-grid-${view.name}.png`), fullPage: false });
            if (view.width === 390) {
                await page.locator('[data-character-card="builtin-negar"] [data-select-character]').click();
                await page.waitForFunction(
                    () => window.demianGameApplication?.characterVisuals.activeSlug === 'negar',
                    null,
                    { timeout: 10000 }
                );
                await page.reload({ waitUntil: 'domcontentloaded' });
                await page.waitForFunction(
                    () => window.demianGameApplication?.sessionState === 'menu',
                    null,
                    { timeout: 35000 }
                );
                assert.equal(await page.evaluate(
                    () => window.demianGameApplication.characterVisuals.activeSlug
                ), 'negar');
            }
            assert.deepEqual(pageErrors, [], `Browser exceptions on ${view.name}`);
            report.entries.push({
                ...view,
                status: 'passed',
                rosterCards: await cards.count(),
                checkedPortraits: limit,
                portraitGrid,
                geometry,
                actionResults,
                navigationGeometry,
                javascriptErrors: pageErrors,
            });
        } finally {
            await context.close();
        }
    }
    report.status = 'passed';
} catch (error) {
    report.status = 'failed';
    report.errors.push(String(error.stack ?? error));
    throw error;
} finally {
    writeFileSync(resolve(output, 'mobile-characters-browser.json'), JSON.stringify(report, null, 2) + '\n');
    await browser?.close();
    await new Promise(resolveClose => server.close(resolveClose));
    console.log(JSON.stringify(report, null, 2));
}
