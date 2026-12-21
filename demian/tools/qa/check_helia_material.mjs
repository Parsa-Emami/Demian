import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { trackHeliaCrops } from './track_helia_crops.mjs';

const site = resolve(process.argv[2] ?? '_site');
const release = JSON.parse(await readFile(join(site, 'release-version.json'), 'utf8'));
const assets = join(site, 'assets/characters/helia');
const variants = ['lite', 'compact', 'runtime', 'mobile', 'detail'];
const modules = resolve(import.meta.dirname, '../../resources/js/game');
const sources = new Map([
    ['/rendering2d/HeliaNocturne.js', join(modules, 'rendering2d/HeliaNocturne.js')],
    ['/characters/CharacterFrame.js', join(modules, 'characters/CharacterFrame.js')],
]);
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
const results = [];
try {
    for (const variant of variants) {
        const page = await browser.newPage({ serviceWorkers: 'block' });
        const atlas = JSON.parse(await readFile(join(assets, 'helia-atlas-v16-' + variant + '.json'), 'utf8'));
        assert.equal(atlas.meta.variant, variant);
        assert.equal(atlas.meta.artRevision, '16.18');
        await page.route('**/*', route => {
            const path = new URL(route.request().url()).pathname;
            if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><canvas></canvas>' });
            if (path === '/sprites.png') return route.fulfill({ path: join(assets, 'helia-spritesheet-v16-' + variant + '.png') });
            return sources.has(path) ? route.fulfill({ path: sources.get(path) }) : route.abort();
        });
        await page.addInitScript(trackHeliaCrops);
        await page.goto('http://127.0.0.1/');
        const result = await page.evaluate(async atlas => {
            const { drawActorFrame } = await import('/rendering2d/HeliaNocturne.js');
            const image = new Image();
            image.src = '/sprites.png';
            await image.decode();
            const ctx = document.querySelector('canvas').getContext('2d');
            let samples = 0, pixels = 0;
            const draw = ctx.drawImage.bind(ctx);
            let current;
            ctx.drawImage = (source, ...args) => {
                const crop = window.heliaCrops.get(source);
                if (crop?.source !== image || crop.box.some((v, i) => v !== current[i])) throw Error('Wrong material crop');
                pixels += source.width * source.height;
                samples++;
                draw(source, ...args);
            };
            for (const gait of ['idle', 'walk', 'run', 'sprint']) {
                const directions = atlas.animations[gait].framesByDirection;
                for (const direction of ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']) {
                    for (const name of directions[direction]) {
                        const frame = atlas.frames[name];
                        current = [frame.x, frame.y, frame.w, frame.h];
                        drawActorFrame(ctx, { atlas }, image, frame, 0, 0, 128, 128);
                    }
                }
            }
            return { variant: atlas.meta.variant, samples, pixels };
        }, atlas);
        assert.equal(result.samples, 8 * (8 + 3 * 32));
        assert(result.pixels > 0);
        results.push(result);
        await page.close();
    }
} finally {
    await browser.close();
}
const report = { releaseId: release.releaseId, browser: browser.version(), results };
if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify(report, null, 2) + '\n');
console.log(report);
