import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextFootContact, supportAt } from '../../resources/js/game/characters/motion/DemianMotionCore.js';

const read = file => JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/' + file, import.meta.url)));
const manifest = read('manifests/helia_animation_manifest_v16.json');
const identity = read('manifests/helia_identity_contract_v16.json');

test('All four adapters expose a single identity and bind metadata to the actual atlas', () => {
    assert.deepEqual(identity.attachments, []);
    assert.equal(identity.heightCm, 164);
    const world = read('helia-atlas-v16-mobile.json');
    const runner = read('dino-run-v16/atlas.json');
    for (const [mode, atlas, group] of [['world', world, 'animations'], ['sideView', world, 'sideViewAnimations'],
        ['arena', world, 'arenaAnimations'], ['runner', runner, 'animations']]) {
        assert.equal(atlas.meta.clipContract, 'demian-motion-v1');
        assert.equal(atlas.meta.turnaroundSha256, identity.turnaround_sha256);
        const clips = manifest.motionClips[mode];
        assert.deepEqual(Object.keys(clips).sort(), Object.keys(atlas[group]).sort());
        for (const [name, clip] of Object.entries(atlas[group])) {
            const descriptor = clips[name];
            assert.equal(descriptor.sourceSha256, identity.turnaround_sha256);
            assert.equal(descriptor.state, name);
            assert.equal(descriptor.authority, 'simulation');
            assert.deepEqual(descriptor.pivotProfile, atlas.pivot);
            assert.deepEqual(descriptor.directionSet, Object.keys(clip.framesByDirection));
            assert.deepEqual(descriptor.phaseCurve, [0, clip.frames.length - Number(!clip.loop)]);
            assert.deepEqual(descriptor.contactEvents, clip.contactEvents ?? []);
            if (clip.contactEvents) assert.deepEqual(descriptor.rootCurve, [0, atlas.motion.locomotionProfile.strideLengths[name]]);
        }
    }
});

test('Planted, passing, flight and wrap samples preserve the intended foot and transition phase', () => {
    const atlas = read('helia-atlas-v16-runtime.json');
    for (const [gait, end] of [['walk', 16], ['run', 9], ['sprint', 8]]) {
        const clip = atlas.animations[gait];
        for (let i = 0; i < 32; i++) {
            const support = supportAt(clip, i);
            assert.equal(support?.foot ?? null, i % 16 <= end ? i < 16 ? 'a' : 'b' : null);
            const next = nextFootContact(clip, i, 32);
            assert.equal(next.distance, (16 - i % 16) % 16);
            assert.equal(next.phase, (i + next.distance) % 32 / 32);
        }
        const invalid = structuredClone(clip);
        invalid.contactEvents[1].foot = 'a';
        assert.equal(nextFootContact(invalid, 11, 32), null);
        assert.equal(supportAt(clip, -1), null);
        assert.equal(supportAt(clip, 32), null);
    }
    assert.deepEqual(nextFootContact({ contactFrames: [0, 8] }, 15, 16), { phase: 0, distance: 1 });
});
