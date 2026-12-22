import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { paintContour } from '../../resources/js/game/rendering2d/HeliaContours.js';

const { createCanvas, loadImage, Path2D } = createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.Path2D = Path2D;
const output = process.argv[2];
if (!output?.endsWith('.html')) throw Error('Supply a destination .html outside the public build');
const file = path => readFileSync(new URL('../../public/assets/' + path, import.meta.url));
const data = JSON.parse(file('starlight/helia/16.19/world/contours.json'));
const art = await loadImage(file('classic/helia/17.0/turnaround.webp'));
const ctx = createCanvas(448, 384).getContext('2d');
const face = { x: 112, y: 90, side: 1, scale: 1 / 2.25 };
const trials = [];
function clip(answer, count, period, draw) {
    const frames = [];
    for (let i = 0; i < count; i++) {
        ctx.clearRect(0, 0, 448, 384);
        draw(i);
        frames.push(ctx.canvas.toBuffer('image/webp', 92).toString('base64'));
    }
    trials.push({ answer, period, frames });
}
for (const [action, count] of [['victory', 16], ['hit-reaction', 8], ['defeat', 14]]) {
    clip(action, count, 72, i => {
        const expression = action + '_' + i;
        const [index] = data.combat.right[expression];
        paintContour(ctx, data.joints[index], face, 2, { expression, art });
    });
}
for (const heading of ['n', 's']) for (const gait of ['run', 'sprint']) {
    clip(gait, 32, 38, i => {
        const suffix = '_' + gait + '-v1618-' + String(i).padStart(2, '0');
        const name = 'world_' + heading + suffix;
        const lateral = data.joints[data.world['world_e' + suffix]];
        paintContour(ctx, data.joints[data.world[name]], face, 2, null, { name, lateral, art });
    });
}
const html = readFileSync(new URL('recognition.html', import.meta.url), 'utf8');
writeFileSync(output, html.replace('__TRIALS__', JSON.stringify(trials)), { flag: 'wx' });
