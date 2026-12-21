import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { HELIA_ART_ROOT, HELIA_PRESENTATION } from '../../resources/js/game/characters/HeliaStarlight.js';

const [, , url, out] = process.argv;
assert.ok(url && out && ['127.0.0.1', 'localhost'].includes(new URL(url).hostname));

async function inspect({ root, group, profile, side, revision }) {
    const file = new URL(group + '/' + profile, root).href;
    const index = await (await fetch(file + '.json')).json();
    if (index.revision !== revision) throw Error('Wrong edition');
    const suffix = side ? '-' + side : '';
    const image = new Image();
    image.src = file + suffix + '.webp';
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const alpha = (x, y) => rgba[(y * width + x) * 4 + 3];
    if (profile === 'faces') {
        return index.anchors.map(([x, y, w, h]) => {
            let count = 0;
            for (let row = y; row < y + h; row++) {
                for (let col = x; col < x + w; col++) {
                    if (alpha(col, row) > 64) count++;
                }
            }
            return count;
        });
    }
    const boxes = side ? [index.frames, index.midpoints].flatMap(map => Object.values(map[side]).flat()).filter(Boolean)
        : Object.values(index.frames);
    const crops = new Map(boxes.map(box => [box.slice(0, 4).join(','), box]));
    let minimumPixels = Infinity;
    for (const [x, y, w, h] of crops.values()) {
        if (x < 1 || y < 1 || x + w >= width || y + h >= height) throw Error('No margin ' + file);
        let visible = 0;
        for (let row = y - 1; row <= y + h; row++) {
            for (let col = x - 1; col <= x + w; col++) {
                const a = alpha(col, row);
                if (row === y - 1 || row === y + h || col === x - 1 || col === x + w) {
                    if (a) throw Error('Occupied gutter ' + [file, side, col, row]);
                } else if (a > 64) visible++;
            }
        }
        if (visible < w * h * .06) throw Error('Sparse crop ' + [file, side, x, y]);
        minimumPixels = Math.min(minimumPixels, visible);
    }
    return { group, profile, side, width, height, exposures: boxes.length, crops: crops.size, minimumPixels };
}

const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
try {
    const page = await browser.newPage();
    await page.goto(new URL('robots.txt', url).href);
    const options = { root: new URL(HELIA_ART_ROOT, url).href, revision: HELIA_PRESENTATION };
    const heads = await page.evaluate(inspect, { ...options, group: 'world', profile: 'faces' });
    assert.equal(heads.length, 12);
    assert.ok(heads.every(count => count > 1000));
    const results = [];
    for (const profile of ['entry', 'lite', 'compact', 'runtime', 'mobile', 'desktop', 'detail']) {
        for (const group of ['world', 'combat', 'jump']) {
            if (profile === 'entry' && group !== 'world') continue;
            if (group === 'world' && profile === 'desktop') continue;
            for (const side of group === 'world' ? [null] : ['left', 'right']) {
                const result = await page.evaluate(inspect, { ...options, group, profile, side });
                assert.equal(result.exposures, { world: 4226, combat: 718, jump: 69 }[group]);
                assert.ok(result.minimumPixels > 0);
                results.push(result);
            }
        }
    }
    assert.equal(results.length, 30);
    const count = key => results.reduce((sum, item) => sum + item[key], 0);
    const summary = { browser: browser.version(), revision: HELIA_PRESENTATION,
        headDetails: heads.length, pages: results.length, exposures: count('exposures'), crops: count('crops') };
    await writeFile(out, JSON.stringify({ ...summary, heads, results }, null, 2) + '\n');
    console.log(summary);
} finally {
    await browser.close();
}
