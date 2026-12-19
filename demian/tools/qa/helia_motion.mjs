import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertPlayableHumanAtlas, characterFrameWorldSize } from '../../resources/js/game/characters/CharacterVisualContract.js';
import FrameAnimator from '../../resources/js/game/characters/FrameAnimator.js';
import { advanceCharacterAnimation } from '../../resources/js/game/characters/CharacterMotionProfile.js';
import { HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW, heliaProfileRevision } from '../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { createHash } from 'node:crypto';
import { checkDrawGeometry } from './character_draw_geometry.mjs';
import { PRACTICE_CHARACTERS } from '../../resources/js/game/characters/manifests/PracticeCharacterRoster.js';
import golden from '../../docs/character-standards/cqa-01/helia-rc1.json' with { type: 'json' };

const dt = 1 / 60;
const gaits = ['walk', 'run', 'sprint'];
const [pack, slug = 'helia', output, heliaRevision = HELIA_FINAL_PREVIEW] = process.argv.slice(2);
const target = PRACTICE_CHARACTERS.find(row => row.slug === slug);
assert.ok(slug === 'helia' || ['rez', 'zohre', 'mojtaba'].includes(slug) && target);
assert.ok([HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(heliaRevision));
const revision = target?.artRevision ?? heliaRevision;
const mojtaba = slug === 'mojtaba' && revision === HELIA_GOLDEN_PREVIEW;
const currentHelia = slug === 'helia' && [HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(revision);
const profiles = {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const seals = target ? JSON.parse(readFileSync(new URL(
    `../../docs/character-standards/acceptance/${slug}.json`, import.meta.url))).profiles : currentHelia ? JSON.parse(readFileSync(new URL(
    `../../docs/character-standards/cqa-01/helia-v${revision.replace('.', '')}.json`, import.meta.url))).profiles : golden.profiles;
assert.ok(pack, 'Usage: node tools/qa/helia_motion.mjs PACK');
const totals = { bridges: 0, directions: 0, clips: 0 };

function advance(animator, state, previousFrameIndex = 0, movementSpeed = 0) {
    animator.captureStep();
    advanceCharacterAnimation(animator, {
        state, deltaTime: dt, previousFrameIndex, movementSpeed, travelledDistance: 0, physicsOwnsJumpHeight: true,
    });
    assert.ok(animator.atlas.frames[animator.currentFrameName()], state);
}

function start(atlas, direction, state, phase = 0) {
    const animator = new FrameAnimator(atlas);
    animator.setDirection(direction);
    animator.play(state);
    advance(animator, state);
    animator.locomotionPhase = phase;
    animator.seekLoop(phase);
    return animator;
}

function bridge(atlas, direction, from, to, clip, { phase = 0, reverse = false, index = 0 } = {}) {
    const animator = start(atlas, direction, from, phase);
    const label = [atlas.meta.variant, direction, from, to, clip].join('/');
    advance(animator, to, index);
    assert.equal(animator.animationName, clip, label);
    assert.equal(animator.spriteMotionTransition?.reverse, reverse, label);
    const route = atlas.animations[clip].framesByDirection[direction];
    assert.equal(animator.currentFrameName(), reverse ? route.at(-1) : route[0], label);
    const ticks = Math.ceil(animator.duration(clip) / dt) + 2;
    for (let tick = 0; tick < ticks && animator.spriteMotionTransition; tick++) advance(animator, to, index);
    assert.equal(animator.spriteMotionTransition, null, label);
    assert.equal(animator.presentedMotionState, to, label);
    assert.equal(animator.currentFrameName(), reverse ? route[0] : route.at(-1), label);
    totals.bridges++;
}

function auditEveryGaitChange(atlas, headings) {
    let count = 0;
    for (const direction of headings) {
        for (const from of gaits) {
            for (const to of gaits) {
                if (from === to) continue;
                const route = atlas.animations[from].framesByDirection[direction];
                for (const [index, frame] of route.entries()) {
                    const actor = start(atlas, direction, from, index / route.length);
                    const label = [atlas.meta.variant, direction, from, to, index].join('/');
                    advance(actor, to);
                    assert.deepEqual(atlas.frames[actor.currentFrameName()], atlas.frames[frame], label);
                    const support = index === 0 || index > 16 ? 0 : 16;
                    for (let tick = 0; actor.spriteMotionTransition && tick < 24; tick++) advance(actor, to);
                    assert.equal(actor.spriteMotionTransition, null, label);
                    assert.equal(actor.presentedMotionState, to, label);
                    const target = atlas.animations[to].framesByDirection[direction][support];
                    assert.deepEqual(atlas.frames[actor.currentFrameName()], atlas.frames[target], label);
                    const interrupt = start(atlas, direction, from, index / route.length);
                    advance(interrupt, to);
                    advance(interrupt, 'takeoff');
                    assert.equal(interrupt.animationName, 'takeoff', label);
                    assert.equal(interrupt.spriteMotionTransition, null, label);
                    count++;
                }
            }
        }
    }
    assert.equal(count, 1536);
    return count;
}

function auditWorld(atlas, headings) {
    for (const from of headings) {
        for (const to of headings) {
            for (const gait of gaits) {
                const actor = start(atlas, from, gait, .375);
                actor.setDirection(to);
                advance(actor, gait, 0, 3.4);
                assert.equal(actor.locomotionPhase, .375);
                assert.equal(actor.currentFrameName(), atlas.animations[gait].framesByDirection[to][actor.currentFrames().length * .375]);
                totals.directions++;
            }
            const actor = start(atlas, from, 'walk');
            actor.setDirection(to);
            advance(actor, 'walk', 0, 1);
            const distance = Math.abs(headings.indexOf(from) - headings.indexOf(to));
            assert.equal(actor.animationName, Math.min(distance, 8 - distance) >= 3 ? 'turn' : 'walk');
            totals.directions++;
        }
        for (const state of ['takeoff', 'jump', 'fall']) {
            for (const gait of gaits) bridge(atlas, from, state, gait, 'land-' + gait);
        }
    }
}

for (const profile of Object.keys(golden.profiles)) {
    const runner = profile === 'runner';
    const path = runner ? 'dino-run-v16/atlas.json' : `${slug}-atlas-v16-${profile}.json`;
    const atlas = JSON.parse(readFileSync(join(pack, path), 'utf8'));
    const mode = golden.animation[runner ? 'runner' : 'world'];
    const artRevision = slug === 'helia' ? heliaProfileRevision(revision, profile) : revision;
    assert.equal(atlas.meta.artRevision, artRevision);
    const seal = seals[profile];
    assert.equal(hash(join(pack, path)), seal.atlasSha256);
    assert.equal(hash(join(pack, runner ? 'dino-run-v16' : '', atlas.meta.image)), seal.imageSha256);
    if (mojtaba) {
        assert.equal(atlas.meta.motionSourceRevision, '16.9');
        assert.equal(atlas.meta.slug, 'mojtaba');
        const baseline = JSON.parse(readFileSync(new URL(
            '../../docs/character-standards/cqa-01/helia-v1618.json', import.meta.url))).profiles[profile];
        assert.deepEqual(atlas.meta.motionReference, {
            artRevision: runner ? '16.9' : HELIA_GOLDEN_PREVIEW, atlasSha256: baseline.atlasSha256,
        });
    } else if (target) {
        assert.deepEqual(atlas.meta.motionReference, {
            artRevision: golden.artRevision, atlasSha256: golden.profiles[profile].atlasSha256,
        });
    }
    if (target || currentHelia) {
        profiles[profile] = checkDrawGeometry(atlas, profile, seal);
    }
    const registration = { animationContract: golden.contract, artRevision };
    assertPlayableHumanAtlas(atlas, slug, profile, registration);
    const frame = characterFrameWorldSize(atlas);
    assert.equal(frame.frameHeight, 3.75 / .7);
    assert.equal(frame.frameWidth, frame.frameHeight);
    for (const invalid of [
        { ...atlas, pivot: { x: .5, y: .93 } },
        { ...atlas, render: { ...atlas.render, lockBodyScale: false } },
        { ...atlas, meta: { ...atlas.meta, artRevision: '16.6' } },
    ]) {
        assert.throws(() => assertPlayableHumanAtlas(invalid, slug, profile, registration), { code: 'ASSET_INTEGRITY' });
    }
    const directional = (mojtaba || slug === 'helia') && [HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(revision);
    const strideHandoff = runner && (mojtaba || slug === 'helia') && [HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(revision);
    assert.deepEqual(atlas.motion, strideHandoff ? { ...mode.motion, phaseAwareGaitTransitions: true } : mode.motion);
    assert.deepEqual(Object.keys(atlas.animations).sort(), Object.keys(mode.clips).sort());
    for (const direction of mode.directions) {
        const animator = new FrameAnimator(atlas);
        animator.setDirection(direction);
        for (const [name, expected] of Object.entries(mode.clips)) {
            animator.play(name);
            assert.equal(animator.animationName, name);
            assert.deepEqual(animator.currentFrames(), atlas.animations[name].framesByDirection[direction]);
            const stride = directional && gaits.includes(name);
            const rise = directional && runner && mode.motion.slideExitClips.includes(name);
            assert.equal(animator.currentFrames().length, stride ? 32 : rise ? 10 : expected.frames, name);
            assert.equal(animator.animation.loop, expected.loop);
            assert.deepEqual(animator.animation.contactFrames ?? [], stride ? [0, 16] : expected.contacts, name);
            assert.ok(Math.abs(animator.duration(name) * 1000 - expected.nominalMs) < .0001, name);
            totals.clips++;
        }
        for (const [pair, clip] of Object.entries(mode.motion.transitionClips)) {
            const [from, to] = pair.split(':');
            for (const phase of from === 'idle' ? [0] : [0, .5]) {
                const name = phase ? clip + '-b' : clip;
                bridge(atlas, direction, from, to, name, { phase });
                if (gaits.includes(from) && gaits.includes(to)) {
                    bridge(atlas, direction, to, from, name, { phase, reverse: true });
                }
            }
        }
        if (runner) {
            for (const state of ['slide-enter', 'slide']) {
                for (let index = 0; index < mode.clips[state].frames; index++) {
                    bridge(atlas, direction, state, 'slide-exit', mode.motion.slideExitClips[index], { index });
                }
            }
            for (const state of mode.motion.runHandoffClips) {
                bridge(atlas, direction, state, 'sprint', 'run-to-sprint');
            }
        }
    }
    if (!runner) auditWorld(atlas, mode.directions);
    if (!runner && (mojtaba || slug === 'helia') && [HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(revision)) {
        profiles[profile].gaitChangesAndInterrupts = auditEveryGaitChange(atlas, mode.directions);
    }
}
assert.deepEqual(totals, { bridges: 1480, directions: 1536, clips: 2236 });
if (output) writeFileSync(output, JSON.stringify({ slug, revision, totals, profiles }, null, 2) + '\n');
console.log(slug, revision, 'animator replay', totals);
