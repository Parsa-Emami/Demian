import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import golden from '../../docs/character-standards/cqa-01/helia-rc1.json' with { type: 'json' };
import { characterManifestEntry, HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW, heliaProfileRevision } from '../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { dinoRunCharacterFiles } from '../../resources/js/game/characters/CharacterVisualContract.js';
import { CHARACTER_MOVEMENT_SETTINGS, CHARACTER_JUMP_TUNING, groundLocomotionState } from '../../resources/js/game/characters/CharacterLocomotionModel.js';
import { IMPULSE_ACTIONS } from '../../resources/js/game/characters/CharacterActionBuffer.js';
import { characterJumpPose } from '../../resources/js/game/characters/CharacterMotionProfile.js';
import { GAME_DEFINITIONS } from '../../resources/js/game/registry/GameDefinitions.js';
import DinoRunModel, { RUNNER_CONFIG } from '../../resources/js/game/games/dino-run/DinoRunModel.js';
import { advanceRunnerBody, newRunnerBody, ultimateBodyBounds } from '../../resources/js/game/games/dino-run/RunnerUltimatePhysics.js';
import { ULTIMATE_RULES } from '../../resources/js/game/games/dino-run/RunnerUltimateRules.js';
import { BOSS_ARENA_ID } from '../../resources/js/game/combat/CombatPreview.js';
import { COMBAT_REFERENCE_CHARACTERS } from '../../resources/js/game/combat/CombatReferenceAssets.js';
import { loadCombatReference } from '../../resources/js/game/combat/CombatReferenceAnimation.js';
import { combatFallbackPose } from '../../resources/js/game/combat/CombatFallbackAnimation.js';
import { COMBAT_RULES_VERSION, COMBAT_TICK_RATE, INPUT, PLAYER } from '../../resources/js/game/combat/CombatRules.js';
import { combatSkillRules } from '../../resources/js/game/combat/CombatSkillRegistry.js';
import CombatSimulation from '../../resources/js/game/combat/CombatSimulation.js';

test('CQA-01 maps the exact RC1 opt-in, Practice and the complete consumer list', t => {
    const release = JSON.parse(readFileSync(new URL('../../../playable/release-version.json', import.meta.url)));
    assert.equal(HELIA_FINAL_PREVIEW, golden.artRevision);
    assert.equal(release.characterRevisions.helia, HELIA_GOLDEN_PREVIEW);
    assert.notEqual(release.characterRevisions.helia, HELIA_FINAL_PREVIEW);
    const previous = globalThis.document;
    t.after(() => {
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
    });
    for (const revision of [undefined, '16.6', '16.6-final-rc1-other', '16.7-other', '16.8-other', '16.9-other', '16.10-other', '16.11-other', '16.12-other', '16.13-other', '16.14-other', '16.15-other', '16.16-other', '16.17-other', '16.18-other', HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW]) {
        globalThis.document = { querySelector: selector => selector === 'meta[name="demian-helia-preview"]'
            ? { content: revision } : null };
        const entry = characterManifestEntry('helia');
        assert.equal(entry.packVersion, 16);
        assert.equal(heliaProfileRevision(revision, 'runtime'), revision);
        assert.equal(heliaProfileRevision(revision, 'runner'), ['16.10', '16.11', '16.12', '16.17', '16.18'].includes(revision) ? '16.9' : revision);
        assert.equal(entry.artRevision, [HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(revision) ? revision : undefined);
        assert.equal(entry.animationContract, [HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(revision) ? golden.contract : undefined);
        assert.deepEqual(dinoRunCharacterFiles('helia'), {
            atlas: 'assets/characters/helia/dino-run-v16/atlas.json',
            sprite: 'assets/characters/helia/dino-run-v16/sprites.webp',
        });
    }
    assert.deepEqual(new Set([...Object.keys(GAME_DEFINITIONS), BOSS_ARENA_ID]),
        new Set(['open-world', 'dino-run', 'cafe-rush', 'after-hours', 'cafe-critters', 'coffee-crash', 'cafe-drift', 'boss-arena']));
});

test('Restored and directional Helia releases keep the 16.6 full-body arena path isolated from the 16.7 rig', async t => {
    const previous = globalThis.document;
    const fetch = globalThis.fetch;
    t.after(() => {
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
        globalThis.fetch = fetch;
    });
    let requests = 0;
    globalThis.fetch = async () => { requests++; throw Error('Unexpected combat request'); };
    for (const content of [undefined, '16.6', HELIA_FINAL_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW, '16.7-next']) {
        globalThis.document = { querySelector: () => ({ content }) };
        assert.equal(await loadCombatReference('helia', 'lite'), null);
    }
    assert.equal(requests, 0);
});

test('CQA-01 world movement, air poses, slide and gait hysteresis remain shared', () => {
    assert.deepEqual(CHARACTER_MOVEMENT_SETTINGS, {
        walk_speed: 3.55, run_speed: 6.9, sprint_speed: 7.6, jump_force: 6.8,
        gravity: 17.5, air_control: .58, scale: 1,
    });
    assert.deepEqual(CHARACTER_JUMP_TUNING, {
        bufferSeconds: .14, coyoteSeconds: .11, apexRatio: .18, heldApexGravity: .65, releasedRiseGravity: 1.65,
    });
    assert.deepEqual(IMPULSE_ACTIONS.slide, { duration: .58, speed: 9.7, reverse: false });
    assert.deepEqual([6.8, 1, 0, -1, -6.8].map(v => characterJumpPose(v, 6.8).state),
        ['takeoff', 'jump', 'jump', 'jump', 'fall']);
    assert.equal(characterJumpPose(0, 6.8).progress, .5);
    const states = [];
    for (const speed of [0, 3.55, 5, 7.6, 5.4, 5, 4.2, 3.55, .1, 0]) {
        states.push(groundLocomotionState(speed, states.at(-1), { sprintAllowed: true }));
    }
    assert.deepEqual(states, ['idle', 'walk', 'run', 'sprint', 'sprint', 'run', 'run', 'walk', 'walk', 'idle']);
});

test('CQA-01 measures short and held jumps at 60 Hz and the real inset collision boxes', () => {
    assert.equal(RUNNER_CONFIG.tickRate, 60);
    const dt = 1 / RUNNER_CONFIG.tickRate;
    for (const [held, ticks, apex, height, score] of [[false, 30, 13, 67.84375, 22], [true, 46, 23, 115.65073, 34]]) {
        const model = new DinoRunModel({ seed: 271 });
        let max = 0, peak;
        for (let i = 0; i < ticks; i++) {
            model.step(dt, { jump: i === 0, jumpHeld: held });
            if (model.y > max) { max = model.y; peak = model.tick; }
            if (i < ticks - 1) assert.ok(model.y > 0);
        }
        assert.equal(model.y, 0);
        assert.equal(model.score, score);
        assert.equal(peak, apex);
        assert.ok(Math.abs(max - height) < 1e-5);
        assert.equal(model.landingTime, .16);
        assert.deepEqual(model.playerBounds(), { x: 72, y: 3, w: 28, h: 54 });
    }
    for (const slide of [false, true]) {
        const model = new DinoRunModel();
        model.reset({ lesson: 'duck', seed: 271 });
        for (let i = 0; i < 80; i++) model.step(dt, { slide });
        assert.equal(model.status, slide ? 'running' : 'over');
        assert.equal(model.playerBounds().h, slide ? 31 : 54);
        assert.deepEqual(model.playerBounds(), ultimateBodyBounds(86, 0, slide));
    }
});

test('CQA-01 Ultimate keeps a second jump, bounded air impulse and fast fall', () => {
    const body = newRunnerBody();
    const ground = [{ id: 'ground', y: 0, previousY: 0 }];
    const jump = () => advanceRunnerBody(body, ground, { jump: true, jumpHeld: true });
    assert.equal(ULTIMATE_RULES.airJumpFactor, .83);
    jump();
    const first = body.vy;
    jump();
    assert.equal(body.jumps, 2);
    assert.ok(body.vy < first && body.launched);
    jump();
    assert.equal(body.launched, false);
    advanceRunnerBody(body, ground, { fastFall: true });
    assert.ok(body.fastFall && body.vy < -570);
});

test('CQA-01 preserves all nine Practice move windows, reach, damage and cost', () => {
    assert.equal(COMBAT_TICK_RATE, 60);
    assert.equal(COMBAT_RULES_VERSION, 'clockwork-practice-v2');
    assert.equal(COMBAT_REFERENCE_CHARACTERS.includes('helia'), true);
    assert.deepEqual([PLAYER.hp, PLAYER.halfWidth, PLAYER.bodyHeight, PLAYER.dodgeTicks, PLAYER.dodgeInvulnerable],
        [100, 17, 60, 19, 10]);
    const rules = combatSkillRules(COMBAT_RULES_VERSION);
    assert.deepEqual(Object.fromEntries(Object.entries(rules.moves).map(([id, m]) => [
        id, [m.windup, m.active, m.recovery, m.reach, m.height, m.damage, m.stamina, m.energy ?? 0, m.cooldownTicks ?? 0],
    ])), {
        light: [5, 3, 12, 57, 42, 11, 9, 0, 0],
        'follow-up': [5, 3, 12, 66, 46, 14, 10, 0, 0],
        finisher: [8, 4, 20, 77, 50, 20, 14, 0, 0],
        heavy: [13, 4, 24, 88, 52, 28, 23, 0, 0],
        air: [6, 6, 14, 58, 78, 15, 12, 0, 0],
        counter: [4, 4, 14, 104, 54, 30, 8, 0, 0],
        special: [10, 6, 25, 138, 70, 42, 14, 55, 240],
        charged: [12, 5, 21, 102, 56, 34, 27, 0, 150],
        ultimate: [18, 7, 32, 145, 75, 62, 34, 100, 600],
    });
});

test('CQA-01 synchronizes the real Practice simulation with Helia fallback poses and one hit', () => {
    for (const [move, active] of [['light', 'wave'], ['heavy', 'dash']]) {
        const model = new CombatSimulation({ seed: 271, difficulty: 'standard' });
        model.player.x = model.boss.x - 56;
        const spec = model.rules.moves[move];
        const hits = [];
        for (let age = 0; age < spec.windup + spec.active + spec.recovery; age++) {
            const events = model.step(age ? 0 : INPUT[move]);
            for (const event of events) if (event.type === 'boss-hit') hits.push([age, event.damage]);
            const expected = age < spec.windup ? 'ready' : age < spec.windup + spec.active ? active : 'stop';
            assert.equal(combatFallbackPose(model).clip, expected);
            assert.ok(golden.animation.world.clips[expected]);
        }
        assert.deepEqual(hits, [[spec.windup, spec.damage]]);
    }
});
