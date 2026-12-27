import { chromium } from '../../../demian/node_modules/playwright/index.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import roster from '../Roster.json' with { type: 'json' };

const project = resolve(import.meta.dirname, '..');
const game = resolve(project, '../../demian/resources/js/game');
const output = join(project, 'Saved/Directional');
const rebuildHelia = process.argv.includes('--helia');
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
mkdirSync(output, { recursive: true });
const data = path => 'data:image/' + path.split('.').pop() + ';base64,' + readFileSync(path).toString('base64');

async function bake({ slug, atlas, sheet, texture, original, keys, size, columns, rows, alignProfile, rebuild }) {
    const { drawClassicRunner } = await import('/rendering2d/HeliaNocturne.js');
    const { drawHannanehRunner } = await import('/rendering2d/HannanehClassic.js');
    const [image, art, approved] = await Promise.all([sheet, texture, original].map(async src => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image;
    }));
    if (art.naturalWidth !== 1920 || art.naturalHeight !== 800) throw Error('Invalid turnaround');
    const avatar = { slug, atlas: { classicRunner: art }, texture: { image } };
    if (alignProfile) {
        const profile = document.createElement('canvas');
        profile.width = art.naturalWidth;
        profile.height = art.naturalHeight;
        profile.getContext('2d').drawImage(art, 384, 10, 384, 276, 375, 2, 384, 276);
        avatar.atlas.classicRunner = profile;
    }
    const surface = document.createElement('canvas');
    surface.width = size * columns;
    surface.height = size * rows;
    const ctx = surface.getContext('2d');
    const cell = document.createElement('canvas');
    cell.width = cell.height = size;
    const brush = cell.getContext('2d', { willReadFrequently: true });
    const boxes = [];
    for (const [index, [name, clip]] of keys.entries()) {
        const frame = atlas.frames[name];
        brush.clearRect(0, 0, size, size);
        brush.imageSmoothingQuality = 'high';
        if (slug === 'helia') drawClassicRunner(brush, avatar, frame, name, 0, 0, size, size, clip);
        else drawHannanehRunner(brush, art, name, 0, 0, size, size, { state: clip });
        const x0 = index % columns * size, y0 = Math.floor(index / columns) * size;
        const painted = brush.getImageData(0, 0, size, size);
        const rgba = painted.data;
        brush.clearRect(0, 0, size, size);
        brush.drawImage(approved, x0, y0, size, size, 0, 0, size, size);
        const prior = brush.getImageData(0, 0, size, size).data;
        let last = prior.length - 1;
        while (last >= 0 && prior[last] < 128) last -= 4;
        const sole = Math.floor(last / (size * 4)) - 10;
        if (sole < 1) throw Error('Missing ground reference ' + name);
        const start = sole * size * 4;
        if (rebuild) {
            if (['obstacle-hit','defeat','record-break'].includes(clip)) rgba.set(prior);
        } else if (slug !== 'helia' || !clip.startsWith('slide')) rgba.set(prior.subarray(start), start);
        brush.putImageData(painted, 0, 0);
        let l = size, t = size, r = -1, b = -1;
        for (let y = 0; y < size; ++y) for (let x = 0; x < size; ++x) {
            if (rgba[4 * (y * size + x) + 3] < 128) continue;
            l = Math.min(l,x); r = Math.max(r,x); t = Math.min(t,y); b = Math.max(b,y);
        }
        if (r <= l || b <= t) throw Error('Empty frame ' + name);
        boxes.push([l, t, r, b]);
        ctx.drawImage(cell, x0, y0);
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
        if (rebuildHelia && slug !== 'helia') continue;
        const base = resolve(project, '../../playable/assets/characters', slug, 'dino-run-v16');
        const atlas = JSON.parse(readFileSync(join(base,'atlas.json')));
        const keys = roster.clips.flatMap(clip => atlas.animations[clip].framesByDirection.e.map(key => [key, clip]));
        assert.equal(new Set(keys.map(k => k[0])).size, 174);
        assert.deepEqual([atlas.pivot.x, atlas.pivot.y], roster.pivot);
        const variants = rebuildHelia ? [
            [name, resolve(project, '../../demian/public/assets/classic/helia/17.0/turnaround.webp')],
            [name + 'Motion', join(project, 'Art/Compiled', name + 'Views.webp')],
        ] : [[name + 'Motion', join(output, name + 'Views.webp')]];
        for (const [target, texture] of variants) {
            const result = await page.evaluate(bake, {
                slug, atlas, keys, sheet: data(join(base,atlas.meta.image)),
                texture: data(texture), alignProfile: target !== name && slug === 'helia', rebuild: rebuildHelia,
                original: data(join(project, 'Content/Run', (rebuildHelia ? target : name) + '.png')),
                size: roster.frameSize, columns: roster.columns, rows: roster.rows,
            });
            execFileSync('convert', ['png:-', '-strip', 'PNG32:' + join(output, target + '.png')], {
                input: Buffer.from(result.png, 'base64'),
            });
            const bounds = rebuildHelia ? target : name;
            writeFileSync(join(output, bounds + 'Bounds.json'), JSON.stringify(result.boxes) + '\n');
            console.log(target, result.boxes.length, 'exposures');
        }
    }
} finally {
    await browser.close();
}
