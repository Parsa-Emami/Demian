import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { motionClip, nextSupport, strikePose } from '../../resources/js/game/characters/motion/DemianMotionCore.js';
import { rabbitPose } from '../../resources/js/game/characters/HeliaRabbit.js';
import { combatSkillRules } from '../../resources/js/game/combat/CombatSkillRegistry.js';
import { HELIA_RULES_VERSION } from '../../resources/js/game/combat/CombatRules.js';
import GroundCompanion from '../../resources/js/game/games/open-world/entities/GroundCompanion.js';
import NavigationGrid from '../../resources/js/game/shared/navigation/NavigationGrid.js';

const atlas = JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/helia-atlas-v16-mobile.json',
    import.meta.url)));

test('Motion clip selects the next planted foot in every phase and preserves travel metadata', () => {
    for (const gait of ['walk', 'run', 'sprint']) {
        const clip = motionClip(atlas, gait, atlas.animations[gait]);
        assert.equal(clip.directionSet.length, 8);
        assert.equal(clip.rootOwner, 'simulation');
        assert.equal(clip.sourceSha256, atlas.meta.referenceSha256);
        assert.equal(clip.rootCurve[1], atlas.motion.locomotionProfile.strideLengths[gait]);
        for (let frame = 0; frame < 32; frame++) {
            const next = nextSupport(clip, frame);
            assert.equal(next.support, frame > 0 && frame <= 16 ? 'right' : 'left');
            assert.equal((frame + next.distance) % 32, next.phase * 32);
            assert.ok(next.distance < 16);
        }
        assert.equal(nextSupport(clip, 32), null);
        assert.throws(() => motionClip(atlas, gait, { ...atlas.animations[gait], contactFrames: [16, 0] }));
    }
});

test('All nine moves expose the simulation windows, and only the active ticks show the contact pose', () => {
    const rules = combatSkillRules(HELIA_RULES_VERSION);
    for (const move of Object.values(rules.moves)) {
        const clip = motionClip(atlas, 'arena-jab', atlas.arenaAnimations['arena-jab'],
            { move, cancels: rules.cancels[move.id] });
        assert.equal(clip.stance, 'combat');
        assert.deepEqual(clip.cancelWindows, rules.cancels[move.id] ?? []);
        for (let tick = 0; tick < clip.gameplayEvents.at(-1).tick; tick++) {
            assert.equal(strikePose(move, tick) === 4, tick >= move.windup && tick < move.windup + move.active);
        }
    }
});

test('rabbit moves clear of the shoes when the player walks across its starting column', () => {
    const grid = new NavigationGrid({ minX: -16, maxX: 16, minZ: -16, maxZ: 16, cellSize: .5 });
    const start = { x: 0, z: 0 };
    const rabbit = new GroundCompanion(grid, start, start, true);
    const owner = { x: rabbit.position.x, z: 0 };
    for (let tick = 0; tick < 120; tick++) {
        const previous = rabbit.position;
        rabbit.step(1 / 60, owner, { x: 1, z: 0 });
        assert.ok(grid.lineWalkable(previous, rabbit.position));
    }
    assert.ok(Math.abs(rabbit.position.x - owner.x) >= .9);
    assert.equal(rabbit.moving, false);
});

test('Rabbit routes around furniture without moving its owner and settles after a warp', () => {
    const grid = new NavigationGrid({ minX: -16, maxX: 16, minZ: -16, maxZ: 16, cellSize: .5 });
    grid.fillAabb({ minX: 3.5, maxX: 4, minZ: -2, maxZ: 2 }, 'blocked', .25);
    const owner = Object.freeze({ x: 7, z: 0 });
    const follower = new GroundCompanion(grid, { x: 0, z: 0 });
    const facing = { x: 1, z: 0 };
    for (let tick = 0; tick < 240; tick++) {
        const previous = follower.position;
        follower.step(1 / 60, owner, facing);
        assert.ok(grid.lineWalkable(previous, follower.position));
    }
    assert.ok(Math.hypot(follower.position.x - owner.x, follower.position.z) < 2.3);
    const arrival = { x: -9, z: -7 };
    follower.step(1 / 60, arrival, facing);
    assert.ok(Math.hypot(follower.position.x - arrival.x, follower.position.z - arrival.z) < 2.3);
    assert.equal(follower.moving, false);
    const frames = new Set();
    for (let tick = 0; tick < 60; tick++) {
        frames.add(rabbitPose(tick / 60, true, false).frame);
        assert.deepEqual(rabbitPose(tick / 60, true, true), { frame: 0, lift: 0 });
    }
    assert.deepEqual([...frames], [1, 2, 3, 4]);
});
