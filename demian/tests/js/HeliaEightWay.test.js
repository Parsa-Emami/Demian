import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import CanvasCharacterAvatar from '../../resources/js/game/characters/CanvasCharacterAvatar.js';
import { DIRECTIONS } from '../../resources/js/game/characters/DirectionResolver.js';
import { impulseProgress, travelHeading, usesHeliaWorldMotion } from '../../resources/js/game/characters/motion/HeliaWorldMotion.js';
import { IMPULSE_ACTIONS } from '../../resources/js/game/characters/CharacterActionBuffer.js';

const pack = profile => JSON.parse(readFileSync(new URL(
    '../../../playable/assets/characters/helia/helia-atlas-v16-' + profile + '.json', import.meta.url)));
const atlas = pack('runtime');
const dt = 1 / 60;
const vector = index => ({ x: Math.cos(index * Math.PI / 4), z: Math.sin(index * Math.PI / 4) });
const actor = () => new CanvasCharacterAvatar({ slug: 'helia', atlas, player: true, image: {} });

const mojtaba = JSON.parse(readFileSync(new URL(
    '../../public/assets/characters/mojtaba/practice-v16/mojtaba-atlas-v16-runtime.json', import.meta.url)));

for (const pack of [atlas, mojtaba]) test(pack.meta.slug + ' crosses the shortest arc in all 56 moving turns, keeping stride phase and identity', () => {
    for (const gait of ['walk', 'run', 'sprint']) {
        for (const [from, heading] of DIRECTIONS.entries()) for (const [to, target] of DIRECTIONS.entries()) {
            if (from === to) continue;
            const avatar = new CanvasCharacterAvatar({ slug: pack.meta.slug, atlas: pack, player: true, image: {} });
            let x = 0, z = 0;
            const step = dir => {
                const forward = vector(dir);
                x += forward.x * 4 * dt;
                z += forward.z * 4 * dt;
                avatar.sync({ position: { x, z }, forward, speed: 4, travelledDistance: 4 * dt, motionState: gait }, dt);
            };
            for (let i = 0; i < 24; i++) step(from);
            assert.equal(avatar.direction, heading);
            const count = Math.min(Math.abs(from - to), 8 - Math.abs(from - to));
            const start = avatar.animator.locomotionPhase;
            for (let i = 1; i <= count; i++) {
                const last = DIRECTIONS.indexOf(avatar.direction);
                step(to);
                const change = Math.abs(DIRECTIONS.indexOf(avatar.direction) - last);
                assert.equal(Math.min(change, 8 - change), 1);
                const expected = start + i * 4 * dt / pack.motion.locomotionProfile.strideLengths[gait];
                assert.ok(Math.abs(avatar.animator.locomotionPhase - expected) < 1e-9);
                assert.ok(avatar.animator.currentFrameName().startsWith('world_' + avatar.direction + '_' + gait + '-'));
            }
            assert.equal(avatar.direction, target);
        }
    }
});

test('Helia follows the wall tangent and preserves the last heading on a blocked stick', () => {
    const avatar = actor();
    const forward = { x: 1, z: 1 };
    for (let i = 0; i < 27; i++) {
        avatar.sync({ x: 0, z: i * .05, speed: 3, forward, motionState: 'walk' }, dt);
    }
    assert.equal(avatar.direction, 's');
    avatar.replaceVisualAssets({}, pack('lite'));
    for (let i = 0; i < 24; i++) {
        avatar.sync({ x: 0, z: 1.3, speed: 0, forward: vector(4), motionState: 'idle' }, dt);
    }
    assert.equal(avatar.direction, 's');
    assert.equal(avatar.animator.animationName, 'idle');
    assert.equal(avatar.animator.direction, 's');
});

test('Octant deadband rejects boundary chatter and teleports never steer Helia', () => {
    for (const [i, heading] of DIRECTIONS.entries()) {
        for (const offset of [-.59, -.48, .49, .57]) {
            const v = vector(i + offset);
            assert.equal(travelHeading(heading, v, .1 * v.x, .1 * v.z, dt, true), heading);
        }
        assert.equal(travelHeading(heading, vector(i), 30, 9, dt, true), heading);
        assert.equal(travelHeading(heading, vector(i + 4), 0, 0, 0, false), DIRECTIONS[(i + 4) % 8]);
    }
});

test('Release at every gait pose reaches the next foot and settles in under 300 ms', () => {
    for (const gait of ['walk', 'run', 'sprint']) for (let index = 0; index < 32; index++) {
        const avatar = actor();
        const sample = { x: 0, z: 0, speed: 4, travelledDistance: 0, motionState: gait };
        for (let i = 0; i < 20; i++) avatar.sync(sample, dt);
        avatar.animator.locomotionPhase = index / 32;
        avatar.sync(sample, dt);
        const pose = avatar.animator.currentFrameName();
        const stop = { ...sample, speed: 0, motionState: 'idle' };
        avatar.sync(stop, dt);
        assert.deepEqual(atlas.frames[avatar.animator.currentFrameName()], atlas.frames[pose]);
        assert.equal(avatar.animator.spriteMotionTransition.phase, index > 0 && index <= 16 ? .5 : 0);
        for (let i = 1; i < 18; i++) avatar.sync(stop, dt);
        assert.equal(avatar.animator.animationName, 'idle', gait + '/' + index);
    }
});

test('Impulse poses track braking monotonically with unchanged endpoints and isolate the runner', () => {
    assert.ok(usesHeliaWorldMotion(atlas));
    assert.equal(usesHeliaWorldMotion(atlas, true), false);
    for (const [slug, artRevision] of [['darya', '16.11'], ['helia', '16.10'], ['helia', '16.9']]) {
        assert.equal(usesHeliaWorldMotion({ meta: { slug, artRevision } }), false);
    }
    for (const [state, { duration }] of Object.entries(IMPULSE_ACTIONS)) {
        const steps = Array.from({ length: 101 }, (_, i) => impulseProgress(state, duration * i / 100, duration));
        assert.equal(steps[0], 0);
        assert.equal(steps.at(-1), 1);
        assert.ok(steps.every((value, i) => !i || value > steps[i - 1]));
        assert.ok(steps[25] > .25);
    }
});

test('A third gait finishes the current support transfer without restarting the source clip', () => {
    const gaits = ['walk', 'run', 'sprint'];
    for (const first of gaits) for (const second of gaits.filter(g => g !== first)) {
        const third = gaits.find(g => g !== first && g !== second);
        for (const contact of [0, .5]) {
            const avatar = actor();
            const tick = motionState => avatar.sync({ x: 0, z: 0, speed: 4, travelledDistance: 0, motionState }, dt);
            for (let i = 0; i < 24; i++) tick(first);
            const a = avatar.animator;
            a.locomotionPhase = contact;
            tick(first);
            tick(second);
            tick(second);
            const transfer = a.animationName;
            tick(third);
            assert.equal(a.animationName, transfer);
            for (let i = 0; i < 20; i++) tick(third);
            assert.equal(a.animationName, third);
            assert.equal(a.locomotionPhase % 1, contact);
        }
    }
});

test('Takeoff interrupts a redirected handoff on the input tick and quality swaps retain the source pose', () => {
    const avatar = actor();
    const step = motionState => avatar.sync({ x: 0, z: 0, speed: 5, travelledDistance: 0, motionState }, dt);
    for (let i = 0; i < 20; i++) step('walk');
    step('run');
    step('run');
    step('sprint');
    const pose = avatar.animator.currentFrameName();
    avatar.replaceVisualAssets({}, pack('lite'));
    assert.equal(avatar.animator.currentFrameName(), pose);
    avatar.sync({ grounded: false, jumpVelocity: 6.5 }, dt);
    assert.equal(avatar.animator.animationName, 'takeoff');
    assert.equal(avatar.animator.spriteMotionTransition, null);
});

test('Both café games keep the same distance and pose history at 30, 60 and 120 Hz', async () => {
    const { default: GameRuntime } = await import('../../resources/js/game/runtime/GameRuntime.js');
    const { default: CafeRush } = await import('../../resources/js/game/games/cafe-rush/CafeRushModel.js');
    const { default: AfterHours } = await import('../../resources/js/game/games/after-hours/AfterHoursModel.js');
    const inputs = [
        { x: 1, z: 0 }, { x: -.75, z: 0, run: true },
        { x: 0, z: 1, run: true }, { x: 0, z: 0 },
    ];
    function replay(Game, hz) {
        const model = new Game(), avatar = actor(), trace = [];
        const move = (model.movePlayer ?? model.move).bind(model);
        const runtime = new GameRuntime({
            inputRouter: { snapshot: () => inputs[Math.floor(trace.length / 30)] },
            requestFrame: () => 1, cancelFrame: () => {}, visibilityTarget: null,
        });
        runtime.setGame({
            fixedUpdate(step, input) {
                move(step, input);
                avatar.sync(model.player, step, input);
                trace.push([model.player.travelledDistance, avatar.direction, avatar.state,
                    avatar.animator.locomotionPhase, avatar.animator.currentFrameName()]);
            },
            update() {}, render() {},
        });
        for (let i = 0; i < 2 * hz; i++) runtime.step(1 / hz);
        runtime.dispose();
        assert.equal(trace.length, 120);
        assert.deepEqual([...new Set(trace.map(row => row[2]))].sort(), ['idle', 'run', 'sprint', 'walk']);
        return trace;
    }
    for (const Game of [AfterHours, CafeRush]) {
        const baseline = replay(Game, 60);
        for (const hz of [30, 120]) assert.deepEqual(replay(Game, hz), baseline);
    }
});

test('Weighted travel recognises the sealed winged rig and preserves the Helia 16.12 path', async () => {
    const { usesWeightedTravel } = await import('../../resources/js/game/characters/motion/HeliaWorldMotion.js');
    assert.equal(usesWeightedTravel(atlas), true);
    assert.equal(usesWeightedTravel(mojtaba), true);
    assert.equal(usesHeliaWorldMotion(mojtaba, true), false);
    assert.equal(usesHeliaWorldMotion({ meta: { ...atlas.meta, variant: 'runner' } }), false);
    for (const meta of [{ variant: 'runner' }, { slug: 'mojtaba' }, { artRevision: '16.12' }]) {
        assert.equal(usesWeightedTravel({ meta: { ...atlas.meta, ...meta } }), false);
    }
    assert.equal(usesHeliaWorldMotion({ meta: { slug: 'helia', artRevision: '16.12' } }), true);
});

test('Takeoff keeps earned speed and correction opens on descent', async () => {
    const { approachRate, carriedJumpSpeed, steeringRate } = await import('../../resources/js/game/characters/motion/HeliaWorldMotion.js');
    const launch = (speed, stick) => carriedJumpSpeed(speed, stick, 3.55, 7.6);
    assert.equal(launch(0, .05), 0);
    assert.equal(launch(0, 1), 3.55);
    assert.equal(launch(5.52, .8), 5.52);
    assert.equal(launch(7.6, 0), 7.6);
    assert.equal(launch(12, 1), 7.6);
    assert.ok(approachRate(0, 7.6, 1, true) < approachRate(7, 7.6, 1, true));
    const reverse = vertical => steeringRate(vertical, 6.8, .58, -1);
    assert.ok(reverse(6.8) < reverse(3.4) && reverse(3.4) < reverse(-2));
    assert.ok(reverse(6.8) < steeringRate(6.8, 6.8, .58, 1));
});
