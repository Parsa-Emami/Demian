import { decodeContour } from '../rendering2d/HeliaContours.js';
import { drawHannanehRunner, paintHannanehContour } from '../rendering2d/HannanehClassic.js';
import { bindContours, HELIA_CLASSIC_PRESENTATION, HELIA_PRESENTATION } from './HeliaStarlight.js';

import { paintFrame } from './CharacterFrame.js';

function bindWorldFrames(atlas, data, turnaround) {
    const frames = atlas.frames;
    for (const gait of ['walk', 'run', 'sprint']) {
        for (const route of Object.values(atlas.animations[gait].framesByDirection)) {
            route.forEach((key, index) => {
                const from = frames[key];
                const next = route[(index + 1) % route.length];
                const to = frames[next];
                if (!from?.neck || !to?.neck || !Number.isInteger(data.world[key + '~'])) throw Error('Missing stride anchor');
                from.intermediateTo = next;
                const [x, y, side] = from.neck;
                frames[key + '~'] = { ...from, neck: [(x + to.neck[0]) / 2, (y + to.neck[1]) / 2, side] };
            });
        }
    }
    bindContours(atlas, data, null, null, turnaround);
    for (const [name, frame] of Object.entries(frames)) {
        const [nx, ny, side] = frame.neck ?? [];
        if (!Number.isFinite(nx) || !Number.isFinite(ny) || Math.abs(nx) > 16000 || Math.abs(ny) > 16000 || Math.abs(side) !== 1) {
            throw Error('Invalid classic anchor');
        }
        const lateral = data.joints[data.world[name.replace(/^world_[a-z]+_/, 'world_e_')]];
        const row = data.joints[data.world[name]];
        const face = { x: nx / 100, y: ny / 100, scale: 1 / 2.25, side };
        paintFrame.set(frame, (ctx, art, x, y, width, height, reducedMotion) => {
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(width / 160, height / 160);
            paintHannanehContour(ctx, decodeContour(row), face, 1, null, { name, lateral, art, reducedMotion });
            ctx.restore();
        });
    }
}

export function bindClassicFrames(source, art) {
    if (source.meta.slug !== 'hannaneh' || art.slug !== source.meta.slug) throw Error('Classic artwork mismatch');
    const { data, turnaround } = art;
    const atlas = { ...source, frames: Object.fromEntries(Object.entries(source.frames).map(([name, frame]) => [name, { ...frame }])),
        meta: { ...source.meta, classicRevision: HELIA_CLASSIC_PRESENTATION, presentationRevision: HELIA_PRESENTATION } };
    if (source.meta.variant === 'runner') {
        atlas.classicRunner = turnaround;
        for (const [name, frame] of Object.entries(atlas.frames)) {
            paintFrame.set(frame, (ctx, texture, x, y, width, height, reducedMotion, state) =>
                drawHannanehRunner(ctx, texture, name, x, y, width, height, { state, reducedMotion }));
        }
    } else bindWorldFrames(atlas, data, turnaround);
    return { atlas, image: turnaround, spriteUrl: art.path };
}
