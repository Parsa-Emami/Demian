import { decodeContour } from '../rendering2d/HeliaContours.js';
import { paintHannaneh, paintHannanehContour } from '../rendering2d/HannanehClassic.js';
import { bindContours, HELIA_CLASSIC_PRESENTATION, HELIA_PRESENTATION } from './HeliaStarlight.js';

import { paintFrame, runnerFrames } from './CharacterFrame.js';
import { paintClassicRunner, hasRunnerExposure } from './motion/ClassicRunnerMotion.js';

const painters = new Map([
    ['hannaneh', { body: paintHannaneh, contour: paintHannanehContour }],
]);

export function hasClassicPainter(slug) {
    return painters.has(slug);
}

function bindWorldFrames(atlas, data, turnaround, painter) {
    const frames = atlas.frames;
    for (const gait of ['walk', 'run', 'sprint']) {
        for (const route of Object.values(atlas.animations[gait].framesByDirection)) {
            route.forEach((key, index) => {
                const from = frames[key];
                const next = route[(index + 1) % route.length];
                const mid = from?.midNeck;
                if (!Array.isArray(mid) || mid.length !== 3 || mid[2] !== from.neck?.[2]
                    || mid[2] !== frames[next]?.neck?.[2] || !Number.isInteger(data.world[key + '~'])) {
                    throw Error('Missing or inconsistent stride anchor');
                }
                from.intermediateTo = next;
                frames[key + '~'] = { ...from, neck: mid };
            });
        }
    }
    bindContours(atlas, data, null, null, turnaround);
    atlas.contours.paintWorld = (ctx, row, face, factor, combat, world) =>
        painter.contour(ctx, decodeContour(row), face, factor, combat, world);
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
            painter.contour(ctx, decodeContour(row), face, 1, null, { name, lateral, art, reducedMotion });
            ctx.restore();
        });
    }
}

export function bindClassicFrames(source, art) {
    const painter = painters.get(source.meta.slug);
    if (!painter || art.slug !== source.meta.slug) throw Error('Classic artwork mismatch');
    const { data, turnaround } = art;
    const atlas = { ...source, frames: Object.fromEntries(Object.entries(source.frames).map(([name, frame]) => [name, { ...frame }])),
        meta: { ...source.meta, classicRevision: HELIA_CLASSIC_PRESENTATION, presentationRevision: HELIA_PRESENTATION } };
    if (source.meta.variant === 'runner') {
        atlas.classicRunner = turnaround;
        for (const [name, frame] of Object.entries(atlas.frames)) {
            if (!hasRunnerExposure(name)) throw Error('Missing runner reference for ' + name);
            runnerFrames.add(frame);
            paintFrame.set(frame, (ctx, texture, x, y, width, height, reducedMotion, state) =>
                paintClassicRunner(ctx, texture, name, x, y, width, height, painter.body, { state, reducedMotion, slug: art.slug }));
        }
    } else bindWorldFrames(atlas, data, turnaround, painter);
    return { atlas, image: turnaround, spriteUrl: art.path };
}
