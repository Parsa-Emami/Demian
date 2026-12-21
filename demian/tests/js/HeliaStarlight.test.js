import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { bindContours, bindFaceArt, bindWorldArt, HELIA_ART_ROOT, HELIA_PRESENTATION } from '../../resources/js/game/characters/HeliaStarlight.js';
import hashes from '../../resources/js/game/characters/HeliaStarlightHashes.json' with { type: 'json' };
import { nearestHeliaPose } from '../../resources/js/game/rendering2d/HeliaNocturne.js';
import { bindCombatIntervals, combatExposure, combatReferenceFrame, prepareCombatReference }
    from '../../resources/js/game/combat/CombatReferenceAnimation.js';
import { prepareDirectionalJump } from '../../resources/js/game/combat/CombatDirectionalJump.js';
import { COMBAT_REFERENCE_PROFILES } from '../../resources/js/game/combat/CombatReferenceAssets.js';

const root = resolve(import.meta.dirname, '../../public', HELIA_ART_ROOT);
const motion = process.env.DEMIAN_QA_HELIA_ASSETS ?? resolve(import.meta.dirname, '../../../playable/assets/characters/helia');
const read = file => readFileSync(resolve(root, file));
const json = file => JSON.parse(read(file));
const digest = data => createHash('sha256').update(data).digest('hex');
const image = ({ width, height }) => ({ naturalWidth: width, naturalHeight: height });

test('all packaged Starlight textures and descriptors match their pinned bytes', () => {
    assert.equal(Object.keys(hashes).length, 55);
    const pages = new Set();
    for (const [file, pin] of Object.entries(hashes)) {
        const bytes = read(file);
        assert.equal('sha256-' + Buffer.from(digest(bytes), 'hex').toString('base64'), pin, file);
        if (!file.endsWith('.webp')) continue;
        assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
        const format = bytes.toString('ascii', 12, 16);
        assert.ok(['VP8X', 'VP8L'].includes(format));
        const size = file.startsWith('world/') ? json(file.replace('.webp', '.json')).image
            : json(file.split('-')[0] + '.json').pages[file.split('-')[1].split('.')[0]];
        assert.equal(size.sha256, digest(bytes));
        const descriptor = bytes.readUInt32LE(21);
        assert.equal(size.width, 1 + (format === 'VP8L' ? descriptor & 16383 : bytes.readUIntLE(24, 3)));
        assert.equal(size.height, 1 + (format === 'VP8L' ? descriptor >>> 14 & 16383 : bytes.readUIntLE(27, 3)));
        assert.ok(size.width <= 4096 && size.height <= 4096);
        pages.add(pin);
    }
    assert.equal(pages.size, 32);
});

test('full-body drawing follows the face, pivots and anatomical left wrist on both headings', () => {
    const data = json('world/contours.json');
    const faces = json('world/faces.json');
    const atlas = { frames: faces.frames };
    bindContours(atlas, data, image(faces.image), faces.anchors);
    assert.deepEqual(Object.keys(data.world).sort(), Object.keys(faces.frames).sort());
    assert.equal(Object.keys(data.world).length, 4226);
    for (const [name, id] of Object.entries(data.world)) {
        const { mirror, arms, legs } = decodeContour(data.joints[id]);
        assert.equal(mirror, faces.frames[name][4] === -1);
        assert.deepEqual(arms.map(a => a[5]), [1, 0]);
        assert.deepEqual(arms.map(a => a[1]), mirror ? [-1, 1] : [1, -1]);
        for (const [, , root, joint, end] of [...arms, ...legs]) {
            for (const xy of [root, joint, end]) assert.ok(xy.every(n => Number.isFinite(n) && Math.abs(n) < 140));
        }
    }
    for (const [group, count] of [['combat', 718], ['jump', 69]]) {
        for (const side of ['left', 'right']) {
            const rows = Object.values(data[group][side]);
            assert.equal(rows.length, count);
            for (const [index, head, dx, dy] of rows) {
                const { mirror, arms } = decodeContour(data.joints[index]);
                assert.equal(mirror, side === 'left');
                assert.deepEqual(arms.map(a => a[5]), mirror ? [0, 1] : [1, 0]);
                assert.ok(faces.anchors[head] && Number.isFinite(dx + dy));
            }
        }
    }
    for (const problem of [{ version: 0 }, { world: {} }, { joints: [['s', 0]] }]) {
        const target = { frames: atlas.frames };
        assert.throws(() => bindContours(target, { ...data, ...problem }), /Invalid Helia/);
        assert.equal(target.contours, undefined);
    }
});

for (const variant of ['lite', 'compact', 'runtime', 'mobile', 'detail']) {
    test('world ' + variant + ' binds every pose and 64 samples per heading and stride without changing the clock', () => {
        const base = json(resolve(motion, 'helia-atlas-v16-' + variant + '.json'));
        const index = json('world/' + variant + '.json');
        const atlas = bindWorldArt(base, index, image(index.image));
        const faces = json('world/faces.json');
        assert.equal(bindFaceArt(atlas, faces, image(faces.image)), atlas);
        for (const [name, frame] of Object.entries(atlas.frames)) {
            const { x, y, side } = frame.face;
            assert.ok(x > 0 && x < frame.w && y > 0 && y < frame.h, name);
            assert.equal(side, /^world_(sw|w|nw)_/.test(name) ? -1 : 1);
        }
        assert.equal(atlas.meta.presentationRevision, HELIA_PRESENTATION);
        assert.equal(atlas.meta.motionImageRevision, base.meta.imageRevision);
        assert.equal(atlas.animations, base.animations);
        assert.equal(atlas.pivot, base.pivot);
        assert.equal(atlas.meta.generatedFrameCount, Object.keys(base.frames).length + 768);
        assert.ok(atlas.meta.decodedBytes <= (variant === 'lite' ? 8 : 44) * 1024 ** 2);
        for (const animationName of ['walk', 'run', 'sprint']) {
            const entity = { atlas, animator: { animationName } };
            const routes = Object.values(atlas.animations[animationName].framesByDirection);
            assert.equal(routes.length, 8);
            for (const route of routes) {
                assert.equal(route.length, 32);
                for (const [i, frameName] of route.entries()) {
                    const nextFrameName = route[(i + 1) % route.length];
                    const pick = progress => nearestHeliaPose(entity, { frameName, nextFrameName, progress }).frameName;
                    assert.equal(pick(.249), frameName);
                    assert.equal(pick(.25), frameName + '~');
                    assert.equal(pick(.749), frameName + '~');
                    assert.equal(pick(.75), nextFrameName);
                    assert.notDeepEqual(atlas.frames[frameName + '~'], atlas.frames[frameName]);
                }
            }
        }
        const runner = { ...base, meta: { ...base.meta, variant: 'runner' } };
        assert.throws(() => bindWorldArt(runner, index, image(index.image)));
        const key = base.animations.run.frames[0] + '~';
        delete index.frames[key];
        assert.throws(() => bindWorldArt(base, index, image(index.image)));
    });
}

for (const profile of COMBAT_REFERENCE_PROFILES) {
    test('combat ' + profile + ' covers both facings, every move and all three directional jumps on the original ticks', () => {
        let base;
        for (const group of ['combat', 'jump']) {
            const manifest = json(group + '/manifest.json');
            const atlas = json(group + '/' + profile + '.json');
            const pages = { left: image(atlas.pages.left), right: image(atlas.pages.right) };
            assert.equal(manifest.profiles[profile], digest(read(group + '/' + profile + '.json')));
            const pack = group === 'combat' ? prepareCombatReference('helia', profile, manifest, atlas, pages)
                : prepareDirectionalJump(base, manifest, atlas, pages);
            bindCombatIntervals(pack, atlas);
            assert.equal(pack.presentationRevision, HELIA_PRESENTATION);
            if (group === 'combat') base = pack;
            for (const clips of Object.values(pack.clips)) {
                assert.equal(Object.keys(clips).length, group === 'combat' ? 39 : 3);
                for (const clip of Object.values(clips)) {
                    let tick = 0;
                    for (const [i, duration] of clip.durations.entries()) {
                        for (let t = 0; t < duration; t++, tick++) {
                            assert.equal(combatReferenceFrame(clip, tick), i);
                            const exposure = combatExposure(clip, clip, tick);
                            assert.equal(exposure.frame, i);
                            assert.equal(exposure.rect, t * 2 >= duration && clip.midpoints[i] || clip.frames[i]);
                        }
                        assert.equal(combatExposure(clip, clip, tick, i).rect, clip.frames[i]);
                    }
                    assert.equal(tick, clip.ticks);
                    assert.equal(combatExposure(clip, clip, tick).frame, clip.loop ? 0 : clip.frames.length - 1);
                }
            }
            const midpoints = Object.values(atlas.midpoints.left).find(route => route.some(Boolean));
            midpoints[midpoints.findIndex(Boolean)] = [99999, 0, 1, 1, 0, 0];
            assert.throws(() => bindCombatIntervals(pack, atlas));
        }
    });
}
