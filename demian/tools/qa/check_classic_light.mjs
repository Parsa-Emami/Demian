import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const resources = resolve(import.meta.dirname, '../../resources/js/game/rendering2d');
const assets = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../public'), 'assets/classic');
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
try {
    const page = await browser.newPage();
    await page.route('http://classic.test/**', route => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
        if (path === '/light.js') return route.fulfill({ path: resolve(resources, 'ClassicHairLight.js') });
        const slug = /^\/(helia|hannaneh)\.webp$/.exec(path)?.[1];
        if (!slug) return route.abort();
        return route.fulfill({ path: resolve(assets, slug, '17.0/turnaround.webp') });
    });
    await page.goto('http://classic.test/');
    const results = await page.evaluate(async () => {
        const { paintHairLight } = await import('/light.js');
        const frames = [];
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        ctx.canvas.width = 384;
        ctx.canvas.height = 276;
        const pixels = () => ctx.getImageData(0, 0, 384, 276).data;
        for (const [slug, views] of [['helia', ['s', 'se', 'e', 'n', 'ne']], ['hannaneh', ['s', 'se', 'e', 'ne', 'n']]]) {
            const image = new Image();
            image.src = '/' + slug + '.webp';
            await image.decode();
            if (image.naturalWidth !== 1920 || image.naturalHeight !== 800) throw Error(slug + ' sheet changed');
            for (const [slot, view] of views.entries()) {
                ctx.resetTransform();
                ctx.clearRect(0, 0, 384, 276);
                ctx.drawImage(image, -slot * 384, 0);
                const base = pixels();
                ctx.scale(2, 2);
                for (const reverse of [false, true]) {
                    ctx.clearRect(0, 0, 192, 138);
                    paintHairLight(ctx, slug, view, reverse, 1);
                    const ink = pixels();
                    let area = 0, bleed = 0;
                    for (let i = 3; i < ink.length; i += 4) {
                        if (ink[i] < 8) continue;
                        area++;
                        if (base[i] < 192) bleed++;
                    }
                    frames.push({ slug, view, reverse, area, bleed });
                }
            }
        }
        return frames;
    });
    assert.equal(results.length, 20);
    for (const frame of results) {
        assert.equal(frame.bleed, 0, JSON.stringify(frame));
        assert.ok(frame.area > 0 && frame.area < 384 * 276 * .05, JSON.stringify(frame));
    }
    console.log('Classic light passed', results.length, 'sheet views and facing combinations');
} finally {
    await browser.close();
}
