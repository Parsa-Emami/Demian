import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import lock from '../../docs/character-standards/cqa-01/helia-family.json' with { type:'json' };
import { CLASSIC_PRACTICE_CAST, LEAD } from '../../resources/js/game/characters/ReleaseCast.js';
import { bindContours, bindFaceArt, bindWorldArt } from '../../resources/js/game/characters/HeliaStarlight.js';
import { exposure } from '../../resources/js/game/rendering2d/ClassicFootPlant.js';
import { classicRunnerPose } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { roofPose } from '../../resources/js/game/games/roofline/RoofPose.js';
import { followsHelia, heliaFamily } from '../../tools/cast/motion-family.mjs';
import { pair } from '../../tools/cast/lock.mjs';
import { subjects } from '../../tools/cast/subjects.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';
import { heliaReference } from '../../tools/qa/helia_family_reference.mjs';
import { ascent } from './fixtures/lantern-replay.mjs';

const motion = buildMotion();
const read = path => readFileSync(resolve(import.meta.dirname, '../..', path));
const world = name => JSON.parse(read('../playable/assets/starlight/helia/16.19/world/' + name + '.json'));
const image = ({ image }) => ({ naturalWidth:image.width, naturalHeight:image.height });

test('the reference pair and every selectable appearance use Helia with their own registered identity', () => {
    assert.equal(lock.reference, LEAD);
    assert.equal(LEAD, 'helia');
    assert.deepEqual(lock.characters, CLASSIC_PRACTICE_CAST);
    assert.deepEqual(pair.map(actor => actor.slug), lock.characters);
    assert.deepEqual(pair.map(actor => actor.sheetSha256), [lock.sourceSheetSha256, lock.hannanehSheetSha256]);
    const cast = [...pair, ...subjects];
    assert.deepEqual(cast.map(actor => actor.slug).sort(), [...heliaFamily].sort());
    assert.equal(new Set(heliaFamily).size, cast.length);
    const identities = cast.map(actor => {
        assert.ok(followsHelia(actor.slug), actor.slug);
        const digest = createHash('sha256').update(read(actor.source)).digest('hex');
        assert.equal(digest, actor.stripSha256 ?? actor.sheetSha256, actor.slug);
        return digest;
    });
    assert.equal(new Set(identities).size, cast.length);
});

test('all world, runner, combat and Lantern poses retain the baseline Helia tracks in both motion modes', () => {
    assert.equal(lock.posePrecision, .0001);
    assert.deepEqual(heliaReference(motion), lock.heliaTracks);
});

test('every detail and reduced-size crop resolves to the same Helia neck including half strides', () => {
    const faces = world('faces');
    const base = JSON.parse(read('../playable/assets/characters/helia/helia-atlas-v16-detail.json'));
    for (const profile of ['detail', 'runtime', 'mobile', 'compact', 'lite', 'entry']) {
        const index = world(profile);
        const meta = { slug:LEAD, variant:index.variant, artRevision:index.rig };
        const atlas = bindFaceArt(bindWorldArt({ ...base, meta }, index, image(index)), faces, image(faces));
        bindContours(atlas, motion.data, image(faces), faces.anchors, { naturalWidth:1920, naturalHeight:800 });
        for (const [slot, key] of motion.groups.world.keys.entries()) {
            const {x, y, side} = exposure(atlas, key);
            const [nx, ny, sign] = motion.anchors[slot];
            assert.ok(side === sign && Math.hypot(x*16000-nx, y*16000-ny) < 1e-7, profile + '/' + key);
        }
    }
});

test('Hannaneh follows the same recoil, grip and recovery at every runner and Lantern tick', () => {
    for (const reducedMotion of [false,true]) {
        for (const clip of motion.groups.runner.clips) {
            for (const slot of clip.frames) {
                const key = motion.groups.runner.keys[slot];
                const sample = slug => classicRunnerPose(key, { slug, state:clip.name, reducedMotion });
                assert.deepEqual(sample('hannaneh'), sample(LEAD), key);
            }
        }
        const {inputs} = ascent(state => {
            assert.deepEqual(roofPose(state, 'hannaneh', reducedMotion), roofPose(state, LEAD, reducedMotion));
        });
        assert.equal(inputs.length, lock.heliaTracks.lantern.exposures);
    }
});
