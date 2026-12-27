import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { RALLY_KEYS } from '../../resources/js/game/rendering2d/RallySettings.js';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE || '_site'));

async function check(browser, width, height) {
    const mobile = width < 900;
    const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const dialog = page.locator('[data-screen="settings"][data-screen-state="active"]');
    const panel = dialog.locator('[data-rally-settings]');
    const all = panel.locator('[data-rally-all]');
    const enabled = panel.locator('[data-rally-effect]:checked');
    const open = async () => {
        await page.locator('[data-screen="cafe-menu"] [data-shell-action="settings"]').click();
        await dialog.waitFor();
        await panel.locator('summary').press('Enter');
        await all.waitFor();
    };
    try {
        await page.goto('http://127.0.0.1:' + server.address().port + '/');
        await open();
        assert.ok(await all.isChecked());
        assert.equal(await enabled.count(), RALLY_KEYS.length);
        const layout = await panel.evaluate(element => {
            const modal = element.closest('[role="dialog"]');
            const targets = Array.from(element.querySelectorAll('summary, label'));
            return {
                overflow: Math.max(modal.scrollWidth - modal.clientWidth, element.scrollWidth - element.clientWidth),
                minHeight: Math.min(...targets.map(node => node.getBoundingClientRect().height)),
            };
        });
        assert.ok(layout.overflow <= 1 && layout.minHeight >= 44, JSON.stringify(layout));
        for (const [i, key] of RALLY_KEYS.entries()) {
            await panel.locator(`[data-rally-effect="${key}"]`).press('Space');
            assert.equal(await enabled.count(), RALLY_KEYS.length - i - 1);
            assert.equal(await all.evaluate(box => box.indeterminate), i < RALLY_KEYS.length - 1);
        }
        await all.focus();
        await page.evaluate(() => document.dispatchEvent(new CustomEvent('input:gamepad-ui', { detail: { action: 'confirm' } })));
        assert.equal(await enabled.count(), RALLY_KEYS.length);
        const motion = panel.locator('[data-rally-effect="motion"]');
        if (mobile) await motion.locator('..').tap();
        else await motion.click();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.reload();
        await open();
        assert.equal(await enabled.count(), RALLY_KEYS.length - 1);
        assert.equal(await motion.isChecked(), false);
        await dialog.locator('[data-shell-action="reset-settings"]').click();
        assert.ok(await all.isChecked());
        await dialog.locator('[data-settings-form] [type="submit"]').click();
        await dialog.waitFor({ state: 'hidden' });
        if (width === 390) {
            await page.evaluate(() => window.demianGameApplication.launchGame('open-world', { seed: 271 }));
            await page.waitForFunction(() => window.demianGameApplication.sessionState === 'playing');
            await page.evaluate(() => window.demianGameApplication.pauseGame());
            await page.locator('[data-screen="pause"] [data-shell-action="settings"]').click();
            await dialog.waitFor();
            if (!await panel.evaluate(element => element.open)) await panel.locator('summary').click();
            await panel.locator('[data-rally-effect="shadows"]').uncheck();
            await page.keyboard.press('Escape');
            await page.locator('[data-screen="pause"] [data-shell-action="resume"]').click();
            await page.waitForFunction(() => window.demianGameApplication.sessionState === 'playing');
        }
        assert.deepEqual(errors, []);
        console.log(browser.browserType().name(), width, height, 'effect controls passed');
    } finally {
        await page.close();
    }
}

try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    for (const engine of process.argv.includes('--webkit') ? [chromium, webkit] : [chromium]) {
        const browser = await engine.launch(engine === chromium ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {});
        try {
            for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) await check(browser, width, height);
        } finally {
            await browser.close();
        }
    }
} finally {
    server.close();
}
