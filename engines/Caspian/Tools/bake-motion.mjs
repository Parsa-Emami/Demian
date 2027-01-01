import { chromium } from '../../../demian/node_modules/playwright/index.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import roster from '../Roster.json' with { type: 'json' };

const project = resolve(import.meta.dirname, '..');
const game = resolve(project, '../../demian/resources/js/game');
const output = join(project, 'Saved/Directional');
const heliaOnly = process.argv.includes('--helia');
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
mkdirSync(output, { recursive: true });
const data = path => 'data:image/' + path.split('.').pop() + ';base64,' + readFileSync(path).toString('base64');

async function bake({ slug, atlas, sheet, texture, original, keys, size, columns, rows, supersample }) {
    const { drawClassicRunner } = await import('/rendering2d/MeshRunner.js');
    const { drawHannanehRunner } = await import('/rendering2d/HannanehClassic.js');
    const [image, art, approved] = await Promise.all([sheet, texture, original].map(async src => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image;
    }));
    if (art.naturalWidth !== 1920 || art.naturalHeight !== 800) throw Error('Invalid turnaround');
    const avatar = { slug, atlas: { classicRunner: art }, texture: { image } };
    const surface = document.createElement('canvas');
    surface.width = size * columns;
    surface.height = size * rows;
    const ctx = surface.getContext('2d');
    const cell = document.createElement('canvas');
    cell.width = cell.height = size;
    const brush = cell.getContext('2d', { willReadFrequently: true });
    const detail = supersample && document.createElement('canvas').getContext('2d');
    if (detail) detail.canvas.width = detail.canvas.height = 2 * size;
    const boxes = [];
    for (const [index, [name, clip]] of keys.entries()) {
        const frame = atlas.frames[name];
        brush.clearRect(0, 0, size, size);
        brush.imageSmoothingQuality = 'high';
        if (detail) {
            detail.clearRect(0, 0, size * 2, size * 2);
            drawClassicRunner(detail, avatar, frame, name, 0, 0, size * 2, size * 2, clip);
            brush.drawImage(detail.canvas, 0, 0, size, size);
        } else if (slug === 'helia') drawClassicRunner(brush, avatar, frame, name, 0, 0, size, size, clip);
        else drawHannanehRunner(brush, art, name, 0, 0, size, size, { state: clip });
        const x0 = index % columns * size, y0 = Math.floor(index / columns) * size;
        const painted = brush.getImageData(0, 0, size, size);
        const rgba = painted.data;
        brush.clearRect(0, 0, size, size);
        brush.drawImage(approved, x0, y0, size, size, 0, 0, size, size);
        const prior = brush.getImageData(0, 0, size, size).data;
        let last = prior.length - 1;
        while (last >= 0 && prior[last] < 128) last -= 4;
        const sole = Math.floor(last / (size * 4));
        if (sole < 11) throw Error('Missing ground reference ' + name);
        if (slug !== 'helia') {
            const start = (sole - 10) * size * 4;
            rgba.set(prior.subarray(start), start);
        }
        let l = size, t = size, r = -1, b = -1;
        for (let y = 0; y < size; ++y) for (let x = 0; x < size; ++x) {
            if (rgba[4 * (y * size + x) + 3] < 128) continue;
            l = Math.min(l,x); r = Math.max(r,x); t = Math.min(t,y); b = Math.max(b,y);
        }
        if (r <= l || b <= t || l === 0 || t === 0 || r >= size-1 || b >= size-1) throw Error('Empty or clipped frame ' + name);
        const correction = sole - b;
        if (Math.abs(correction) > 4 || t + correction < 1 || sole >= size-1) throw Error('Invalid sole registration ' + name);
        boxes.push([l, t + correction, r, sole]);
        ctx.putImageData(painted, x0, y0 + correction, 0, Math.max(0, -correction), size, size - Math.abs(correction));
    }
    return { boxes, png: surface.toDataURL().split(',')[1] };
}

try {
    const page = await browser.newPage();
    await page.route('http://caspian.test/**', route => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
        if (!/^\/(?:characters|rendering2d)\/[a-zA-Z0-9/]+\.js$/.test(path)) return route.abort();
        return route.fulfill({ contentType: 'text/javascript', path: join(game, path) });
    });
    await page.goto('http://caspian.test/');
    for (const { slug, atlas: name } of roster.characters) {
        const helia = slug === 'helia';
        if (heliaOnly && !helia) continue;
        const base = resolve(project, '../../playable/assets/characters', slug, 'dino-run-v16');
        const atlas = JSON.parse(readFileSync(join(base,'atlas.json')));
        const keys = roster.clips.flatMap(clip => atlas.animations[clip].framesByDirection.e.map(key => [key, clip]));
        assert.equal(new Set(keys.map(k => k[0])).size, 174);
        assert.deepEqual([atlas.pivot.x, atlas.pivot.y], roster.pivot);
        const classic = resolve(project, '../../demian/public/assets/classic/helia/17.0/turnaround.webp');
        const variants = helia ? [[name, classic], [name + 'Motion', classic]]
            : [[name + 'Motion', join(output, name + 'Views.webp')]];
        for (const [target, texture] of variants) {
            const result = await page.evaluate(bake, {
                slug, atlas, keys, sheet: data(join(base,atlas.meta.image)),
                texture: data(texture), supersample: helia && target !== name,
                original: data(join(project, 'Content/Run', (helia ? target : name) + '.png')),
                size: roster.frameSize, columns: roster.columns, rows: roster.rows,
            });
            execFileSync('convert', ['png:-', '-strip', 'PNG32:' + join(output, target + '.png')], {
                input: Buffer.from(result.png, 'base64'),
            });
            const bounds = helia ? target : name;
            writeFileSync(join(output, bounds + 'Bounds.json'), JSON.stringify(result.boxes) + '\n');
            console.log(target, result.boxes.length, 'exposures');
        }
    }
} finally {
    await browser.close();
}
