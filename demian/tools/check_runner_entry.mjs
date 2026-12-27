import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HELIA_RUNNER_HEAD } from '../resources/js/game/characters/runtime/StartupTransfer.js';
import { HELIA_CLASSIC_TURNAROUND } from '../resources/js/game/characters/HeliaStarlight.js';

const { chromium } = await import(process.env.DEMIAN_PLAYWRIGHT_MODULE
    ? pathToFileURL(process.env.DEMIAN_PLAYWRIGHT_MODULE).href : 'playwright');
const load = path => readFileSync(new URL('../public/' + path, import.meta.url));
const images = [HELIA_CLASSIC_TURNAROUND, HELIA_RUNNER_HEAD]
    .map(path => 'data:image/webp;base64,' + load(path).toString('base64'));
const browser = await chromium.launch({
    headless: true,
    ...(process.env.DEMIAN_BROWSER_EXECUTABLE ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {}),
});
try {
    const page = await browser.newPage();
    const results = await page.evaluate(async sources => {
        const images = await Promise.all(sources.map(async src => {
            const image = new Image();
            image.src = src;
            await image.decode();
            return image;
        }));
        const checks = [];
        for (const [width, height] of [[384, 276], [123, 81], [246, 162]]) {
            for (const mirrored of [true, false]) {
                const [a, b] = images.map(image => {
                    const surface = document.createElement('canvas');
                    surface.width = width;
                    surface.height = height;
                    const ctx = surface.getContext('2d');
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                    if (mirrored) {
                        ctx.translate(width, 0);
                        ctx.scale(-1, 1);
                    }
                    ctx.drawImage(image, 384, 10, 384, 276, 0, 0, width, height);
                    return ctx.getImageData(0, 0, width, height).data;
                });
                checks.push({ width, height, mirrored, visible: a.some(value => value > 0),
                    differences: a.reduce((n, value, i) => n + Number(value !== b[i]), 0) });
            }
        }
        return checks;
    }, images);
    assert.equal(results.length, 6);
    for (const result of results) {
        assert.ok(result.visible);
        assert.equal(result.differences, 0, JSON.stringify(result));
    }
    console.log('Six runner crops matched the original RGBA samples in both directions.');
} finally {
    await browser.close();
}
