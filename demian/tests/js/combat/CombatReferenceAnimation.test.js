import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import { COMBAT_MOVES, INPUT, LEGACY_COMBAT_RULES_VERSION, PLAYER } from '../../../resources/js/game/combat/CombatRules.js';
import CombatReferenceAnimation, { combatReferenceFrame, prepareCombatReference } from '../../../resources/js/game/combat/CombatReferenceAnimation.js';
import { ATTACK_CLIPS, REFERENCE_CLIPS, frameDurations } from '../../../resources/js/game/combat/CombatReferenceContract.js';
import {
    COMBAT_REFERENCE_CHARACTERS, COMBAT_REFERENCE_PROFILES, combatReferenceFiles,
} from '../../../resources/js/game/combat/CombatReferenceAssets.js';

const root = new URL('../../../public/', import.meta.url);
const bytes = path => readFileSync(new URL(path, root));
const sha = data => createHash('sha256').update(data).digest('hex');

function load(character = 'helia', profile = 'lite') {
    const paths = combatReferenceFiles(character, profile);
    const manifest = JSON.parse(bytes(paths.manifest));
    const atlasBytes = bytes(paths.atlas);
    const atlas = JSON.parse(atlasBytes);
    assert.equal(manifest.profiles[profile], sha(atlasBytes));
    const images = Object.fromEntries(Object.entries(atlas.pages).map(([direction, page]) => {
        assert.equal(page.sha256, sha(bytes(paths.pages[direction])));
        return [direction, { naturalWidth: page.width, naturalHeight: page.height }];
    }));
    return { manifest, atlas, images, pack: prepareCombatReference(character, profile, manifest, atlas, images) };
}

test('DCS-V16-C publishes independent right and left clips for each character and quality', () => {
    for (const character of COMBAT_REFERENCE_CHARACTERS) {
        for (const profile of COMBAT_REFERENCE_PROFILES) {
            const { manifest, pack } = load(character, profile);
            assert.equal(manifest.reviewStatus, 'practice-candidate');
            assert.equal(Object.keys(pack.clips.left).length, Object.keys(REFERENCE_CLIPS).length);
            for (const [id, rules] of Object.entries(REFERENCE_CLIPS)) {
                const right = manifest.clips.right[id];
                const left = manifest.clips.left[id];
                assert.notEqual(left.contentHash, right.contentHash, id);
                assert.equal(right.frameCount, rules.phaseFrames.reduce((sum, count) => sum + count, 0), id);
                assert.equal(new Set(right.poseHashes).size, right.frameCount, id);
                if (rules.gameplay === 'art-only') {
                    assert.deepEqual(right.hitboxTimeline, []);
                    assert.deepEqual(right.hurtboxTimeline, []);
                    assert.deepEqual(right.eventTimeline, []);
                }
            }
        }
    }
});

test('the combat reference loader rejects mixed geometry, source revisions and move timings', () => {
    const { manifest, atlas, images } = load();
    assert.throws(() => prepareCombatReference('unknown', 'lite', manifest, atlas, images), /revisions/);
    const timing = structuredClone(manifest);
    timing.clips.right['light-1'].frameDurations[0] += 1;
    assert.throws(() => prepareCombatReference('helia', 'lite', timing, atlas, images), /light-1/);
    const badAtlas = structuredClone(atlas);
    badAtlas.frames.left['combat-idle'][0][0] = -1;
    assert.throws(() => prepareCombatReference('helia', 'lite', manifest, badAtlas, images), /combat-idle/);
});

test('visual windup, contact, recovery and cancels match every simulation attack tick', () => {
    const animation = new CombatReferenceAnimation(load('helia').pack);
    for (const [moveId, move] of Object.entries(COMBAT_MOVES)) {
        const model = new CombatSimulation({ version: LEGACY_COMBAT_RULES_VERSION, seed: 125 });
        const clip = ATTACK_CLIPS[moveId];
        const contract = REFERENCE_CLIPS[clip];
        const [windup, active] = contract.phaseFrames;
        const total = move.windup + move.active + move.recovery;
        model.player.attack = { move, startedAt: 17, direction: -1 };
        for (let age = 0; age < total; age++) {
            model.tick = 17 + age;
            animation.sync(model, [], 0);
            const { id, frame, direction } = animation.sample();
            assert.equal(id, clip);
            assert.equal(direction, 'left');
            if (age < move.windup) assert.ok(frame < windup);
            else if (age < move.windup + move.active) assert.ok(frame >= windup && frame < windup + active);
            else assert.ok(frame >= windup + active);
        }
        assert.equal(frameDurations(contract).reduce((a, b) => a + b, 0), total);
        assert.equal(contract.cancelWindows[0]?.from, move.cancel);
    }

    const model = new CombatSimulation({ version: LEGACY_COMBAT_RULES_VERSION, seed: 72 });
    animation.reset();
    let events = model.step(INPUT.light);
    animation.sync(model, events, INPUT.light);
    assert.equal(animation.sample().id, 'light-1');
    while (model.tick < 13) {
        events = model.step(0);
        animation.sync(model, events, 0);
    }
    events = model.step(INPUT.light);
    animation.sync(model, events, INPUT.light);
    assert.equal(model.player.attack.move.id, 'follow-up');
    assert.equal(animation.sample().id, 'light-2');
    assert.equal(animation.sample().frame, 0);
});

test('locomotion, defense, dodge and landing follow the fighter without modifying the model', () => {
    const model = new CombatSimulation({ version: LEGACY_COMBAT_RULES_VERSION, seed: 82 });
    const anim = new CombatReferenceAnimation(load().pack);
    anim.sync(model, [], 0);
    assert.equal(anim.sample().id, 'ready');

    const update = command => {
        const events = model.step(command);
        const snapshot = structuredClone(model.player);
        anim.sync(model, events, command);
        assert.deepEqual(model.player, snapshot);
        return anim.sample();
    };
    assert.deepEqual([update(INPUT.left).id, anim.sample().direction], ['combat-run', 'left']);
    assert.equal(update(INPUT.parry).id, 'parry');
    model.receiveStrike({ parryable: true }, model.player.x + model.player.facing * 12);
    anim.sync(model, model.events, INPUT.guard);
    assert.equal(anim.sample().id, 'perfect-parry');
    assert.equal(update(INPUT.light).id, 'counter');

    anim.reset();
    const dodgeModel = new CombatSimulation({ version: LEGACY_COMBAT_RULES_VERSION, seed: 93 });
    const events = dodgeModel.step(INPUT.dodge);
    anim.sync(dodgeModel, events, INPUT.dodge);
    assert.equal(anim.sample().id, 'dodge-roll');
    assert.equal(anim.sample().frame, 0);
    assert.equal(REFERENCE_CLIPS['dodge-roll'].invulnerabilityWindows[0].until,
        dodgeModel.player.invulnerableUntil - dodgeModel.tick);
    dodgeModel.tick = dodgeModel.player.dodgeUntil - 1;
    anim.sync(dodgeModel, [], 0);
    assert.equal(anim.sample().frame, REFERENCE_CLIPS['dodge-roll'].phaseFrames[0] - 1);

    dodgeModel.tick += 1;
    dodgeModel.player.landingUntil = dodgeModel.tick + PLAYER.landTicks;
    anim.sync(dodgeModel, [], 0);
    assert.equal(anim.sample().id, 'landing');
    assert.equal(anim.sample().frame, 0);
});

test('holds the last one-shot frame and preserves a whole-cycle loop boundary', () => {
    const durations = [2, 1, 4];
    assert.deepEqual([0, 1, 2, 3, 6, 7, 120].map(tick => combatReferenceFrame({ durations, ticks: 7 }, tick)),
        [0, 0, 1, 2, 2, 2, 2]);
    assert.deepEqual([0, 6, 7, 8, 9].map(tick => combatReferenceFrame({ durations, ticks: 7, loop: true }, tick)),
        [0, 2, 0, 0, 1]);
});

test('changing pace mid-start retimes the launch without freezing the first combat stride', () => {
    const pack = load('helia').pack;
    for (const facing of [1, -1]) {
        const direction = facing === 1 ? 'right' : 'left';
        const command = facing === 1 ? INPUT.right : INPUT.left;
        for (const gait of ['run', 'walk']) {
            const model = new CombatSimulation({ seed: 33 });
            const animation = new CombatReferenceAnimation(pack);
            model.player.facing = facing;
            const tick = (time, speed) => {
                model.tick = time;
                model.player.speed = speed;
                animation.sync(model, [], speed ? command : 0);
                return animation.sample();
            };
            tick(0, 0);
            const speed = gait === 'run' ? PLAYER.speed : PLAYER.speed / 2;
            tick(10, gait === 'run' ? PLAYER.speed / 2 : PLAYER.speed);
            const transfer = tick(13, speed);
            assert.equal(transfer.id, 'start-' + gait);
            assert.equal(transfer.direction, direction);
            assert.ok(transfer.frame > 0);
            assert.equal(tick(16, speed).id, 'combat-' + gait);
            assert.ok(tick(19, speed).frame > 0);
        }
    }
});

test('a short combat tap reverses from the current launch and an attack preempts the return', () => {
    const model = new CombatSimulation({ version: LEGACY_COMBAT_RULES_VERSION, seed: 33 });
    const animation = new CombatReferenceAnimation(load('helia').pack);
    animation.sync(model, [], 0);
    model.player.speed = PLAYER.speed;
    model.tick = 9;
    animation.sync(model, [], INPUT.right);
    model.tick++;
    animation.sync(model, [], 0);
    assert.equal(animation.sample().id, 'settle');
    assert.ok(animation.sample().frame >= 3);
    model.tick++;
    animation.sync(model, [], INPUT.right);
    assert.equal(animation.sample().id, 'start-run');
    model.player.attack = { move: COMBAT_MOVES.light, startedAt: ++model.tick, direction: -1 };
    animation.sync(model, [], INPUT.light);
    const { id, direction, frame } = animation.sample();
    assert.deepEqual([id, direction, frame], ['light-1', 'left', 0]);
});

test('speed oscillation at the walk threshold cannot loop the two combat transitions indefinitely', () => {
    const pack = load('helia').pack;
    for (const firstChange of [1, 2, 3, 4, 5, 6]) {
        const model = new CombatSimulation({ seed: 33 });
        const animation = new CombatReferenceAnimation(pack);
        animation.sync(model, [], 0);
        const strides = new Set();
        for (let step = 0; step < 24; step++) {
            model.tick = 10 + step;
            model.player.speed = step < firstChange || (step - firstChange) % 2 ? PLAYER.speed : PLAYER.speed - 1;
            animation.sync(model, [], INPUT.right);
            const sample = animation.sample();
            if (sample.id === 'combat-run' || sample.id === 'combat-walk') strides.add(sample.frame);
        }
        assert.ok(strides.size >= 5, 'stride stalled after ' + firstChange + ' ticks');
    }
});

test('both reference packs align V2 charge, special and ultimate frames to the live contact ticks', () => {
    for (const character of COMBAT_REFERENCE_CHARACTERS) {
        const animation = new CombatReferenceAnimation(load(character).pack);
        const model = new CombatSimulation({ seed: 125 });
        model.player.charge = { startedAt: 5 };
        for (let age = 0; age < model.rules.charge.minimumTicks; age++) {
            model.tick = 5 + age;
            animation.sync(model, [], INPUT.charge);
            const sampled = animation.sample();
            assert.equal(sampled.id, 'charged');
            assert.ok(sampled.frame < model.rules.charge.previewFrames);
        }
        const releasePose = animation.sample().frame;
        model.player.charge = null;
        for (const id of ['charged', 'special', 'ultimate']) {
            const move = model.rules.moves[id];
            const [startupFrames, activeFrames] = move.animation.phaseFrames;
            const duration = move.windup + move.active + move.recovery;
            model.player.attack = { move, startedAt: 33, direction: -1 };
            for (let age = 0; age < duration; age++) {
                model.tick = 33 + age;
                animation.sync(model, [], 0);
                const frame = animation.sample();
                assert.equal(frame.id, id);
                assert.equal(frame.direction, 'left');
                assert.ok(frame.rect);
                if (id === 'charged' && age === 0) assert.equal(frame.frame, releasePose);
                if (age < move.windup) assert.ok(frame.frame < startupFrames);
                else if (age < move.windup + move.active) {
                    assert.ok(frame.frame >= startupFrames && frame.frame < startupFrames + activeFrames);
                } else assert.ok(frame.frame >= startupFrames + activeFrames);
            }
        }
    }
});
