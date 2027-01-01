import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import ViewerMotion from '../../resources/js/ui/ViewerMotion.js';
import { vaultPanels } from '../../resources/js/game/games/dino-run/ArcadeVault.js';

const directions = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
for (const profile of ['runtime', 'lite']) test('Viewer follows Helia through all eight landings on ' + profile, () => {
    const atlas = JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/helia-atlas-v16-' + profile + '.json', import.meta.url)));
    const motion = new ViewerMotion({ slug: 'helia', atlas });
    assert.ok(motion.canJump);
    for (const [i, view] of directions.entries()) {
        motion.turn(view, i);
        for (const action of ['walk', 'run', 'sprint']) {
            motion.gait = action;
            for (let n = 0; n < 40; n++) motion.update(1 / 60);
            assert.equal(motion.actor.animator.direction, view);
            assert.equal(motion.actor.state, action);
            assert.ok(atlas.frames[motion.actor.animator.sample().frameName]);
        }
        motion.jump();
        const phases = new Set();
        let peak = 0;
        for (let n = 0; n < 64; n++) {
            motion.update(1 / 60);
            if (n === 15) motion.jump();
            assert.equal(motion.actor.animator.direction, view);
            assert.equal(motion.actor.jumpHeight, motion.height);
            assert.equal(motion.actor.grounded, !motion.height);
            peak = Math.max(peak, motion.height);
            phases.add(motion.actor.state);
        }
        assert.ok(peak > 1 && peak < 1.8);
        for (const state of ['takeoff', 'jump', 'fall', 'sprint']) assert.ok(phases.has(state), state);
        assert.equal(motion.height, 0);
        motion.gait = 'idle';
        for (let n = 0; n < 45; n++) motion.update(1 / 60);
        assert.equal(motion.actor.state, 'idle');
    }
});

test('Runner gallery preserves gaps and stays stationary with reduced motion', () => {
    const frame = { distance: 81, gaps: [{ x: -10, w: 31 }, { x: 110, w: 20 }, { x: 360, w: 55 }] };
    const { start, panels } = vaultPanels(frame, 1.5, -6, 385, false);
    assert.deepEqual(panels, [[28.5, 156], [192, 385]]);
    assert.equal(vaultPanels(frame, 1.5, -6, 385, true).start, -6);
    assert.equal(start, vaultPanels({ ...frame, distance: 205 }, 1.5, -6, 385, false).start);
});

for (const profile of ['runtime', 'lite']) test('Viewer completes the last turn while braking on ' + profile, () => {
    const atlas = JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/helia-atlas-v16-' + profile + '.json', import.meta.url)));
    const frame = 1 / 60;
    for (const gait of ['walk', 'run', 'sprint']) for (const [sector, view] of directions.entries()) {
        for (let delay = 0; delay <= 12; delay++) {
            const motion = new ViewerMotion({ slug: 'helia', atlas });
            const start = (sector + 4) % 8;
            motion.turn(directions[start], start);
            motion.gait = gait;
            for (let i = 0; i < 30; i++) motion.update(frame);
            motion.gait = 'idle';
            for (let i = 0; i < delay; i++) motion.update(frame);
            const intermediate = (sector + 1) % 8;
            motion.turn(directions[intermediate], intermediate);
            motion.turn(view, sector);
            for (let i = 0; i < 45; i++) motion.update(frame);
            const label = [gait, view, delay].join(' ');
            assert.equal(motion.actor.state, 'idle', label);
            assert.equal(motion.actor.direction, view, label);
            assert.equal(motion.actor.animator.direction, view, label);
            assert.ok(motion.actor.animator.sample().frameName.startsWith('world_' + view + '_idle'), label);
        }
    }
});
