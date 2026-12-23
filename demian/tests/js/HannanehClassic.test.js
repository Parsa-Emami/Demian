import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bindClassicFrames } from '../../resources/js/game/characters/ClassicFrames.js';
import { hasClassicSubject } from '../../resources/js/game/characters/ClassicSubject.js';
import { paintFrame } from '../../resources/js/game/characters/CharacterFrame.js';
import { followsClassicMotion, usesHeliaWorldMotion } from '../../resources/js/game/characters/motion/HeliaWorldMotion.js';

const asset = path => JSON.parse(readFileSync(new URL('../../public/assets/' + path, import.meta.url)));
const read = variant => asset('characters/hannaneh/' + (variant === 'runner' ? 'dino-run-v16/atlas.json' : 'hannaneh-atlas-v16-' + variant + '.json'));
const world = '1a783ce61eed146359f624d42de0c9c02d201ff18b499cf2565b1b005d1efa87';
const side = 'b8ac93e7d294c0cb01427c205a0e2ce85dd8493db26931071f7be1761e420b43';
const art = { slug: 'hannaneh', turnaround: { naturalWidth: 1920, naturalHeight: 800 } };

test('every Hannaneh profile uses the complete approved Helia 16.18 or 16.9 animation table', () => {
    for (const variant of ['detail', 'desktop', 'compact', 'mobile', 'runtime', 'lite', 'runner']) {
        const source = read(variant);
        assert.equal(followsClassicMotion(source), true);
        assert.equal(usesHeliaWorldMotion(source), variant !== 'runner');
        assert.equal(createHash('sha256').update(JSON.stringify(source.animations)).digest('hex'), variant === 'runner' ? side : world);
        assert.equal(followsClassicMotion(source, 'helia'), false);
        source.meta.motionSourceRevision = '0';
        assert.equal(followsClassicMotion(source), false);
    }
});

test('all six world profiles use Helia’s authored neck anchors at every stride phase and seam', () => {
    const layout = asset('starlight/helia/16.19/world/detail.json');
    const faces = asset('starlight/helia/16.19/world/faces.json');
    const expected = name => {
        const [, , , height, x, y] = layout.frames[name];
        const [, dx, dy, , side] = faces.frames[name];
        return [Math.round(x * 16000 / layout.cell + dx), Math.round((y + height) * 16000 / layout.cell + dy), side];
    };
    for (const variant of ['detail', 'desktop', 'compact', 'mobile', 'runtime', 'lite']) {
        const { frames } = read(variant);
        for (const [name, frame] of Object.entries(frames)) {
            assert.deepEqual(frame.neck, expected(name), variant + ' ' + name);
            const mid = name + '~';
            assert.deepEqual(frame.midNeck, layout.frames[mid] ? expected(mid) : undefined, variant + ' ' + mid);
        }
    }
});

test('classic binding isolates fallback frames and joins all eight stride loops at the midpoint', () => {
    const source = read('detail');
    const data = asset('starlight/helia/16.19/world/contours.json');
    const { atlas, image } = bindClassicFrames(source, { ...art, data });
    assert.equal(image, art.turnaround);
    assert.equal(Object.keys(atlas.frames).length, Object.keys(source.frames).length + 768);
    for (const gait of ['walk', 'run', 'sprint']) {
        const routes = Object.values(source.animations[gait].framesByDirection);
        assert.equal(routes.length, 8);
        for (const route of routes) route.forEach((key, index) => {
            const next = route[(index + 1) % route.length];
            const a = atlas.frames[key], mid = atlas.frames[key + '~'];
            assert.equal(a.intermediateTo, next);
            assert.deepEqual(mid.neck, source.frames[key].midNeck);
            assert.ok(paintFrame.has(mid) && paintFrame.has(a));
            assert.ok(!paintFrame.has(source.frames[key]) && !source.frames[key].intermediateTo);
        });
    }
    const key = source.animations.walk.framesByDirection.e[0];
    const saved = source.frames[key].midNeck;
    delete source.frames[key].midNeck;
    assert.throws(() => bindClassicFrames(source, { ...art, data }), /stride anchor/);
    source.frames[key].midNeck = [saved[0], saved[1], -saved[2]];
    assert.throws(() => bindClassicFrames(source, { ...art, data }), /stride anchor/);
    source.frames[key].midNeck = saved;
    delete data.world[key + '~'];
    assert.throws(() => bindClassicFrames(source, { ...art, data }), /stride anchor/);
});

test('runner binding refuses an identity mismatch and never borrows Helia artwork', () => {
    assert.ok(hasClassicSubject('helia') && hasClassicSubject('hannaneh'));
    assert.equal(hasClassicSubject('unknown'), false);
    const source = read('runner');
    assert.throws(() => bindClassicFrames(source, { ...art, slug: 'helia' }), /mismatch/);
    const { atlas } = bindClassicFrames(source, art);
    assert.equal(atlas.classicRunner, art.turnaround);
    assert.ok(Object.values(atlas.frames).every(frame => paintFrame.has(frame)));
    assert.ok(Object.values(source.frames).every(frame => !paintFrame.has(frame)));
});
