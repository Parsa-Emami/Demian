import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import InputRouter from '../../../resources/js/game/input/InputRouter.js';
import { INPUT_CONTEXTS } from '../../../resources/js/game/input/InputContexts.js';
import { readStick } from '../../../resources/js/game/input/TouchStick.js';
import GamepadSource from '../../../resources/js/game/input/GamepadSource.js';
import { CONTROL_LAYOUTS } from '../../../resources/js/game/controls/ControlLayoutService.js';
import { INPUT, combatInput, COMBAT_MOVES, PLAYER } from '../../../resources/js/game/combat/CombatRules.js';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import { combatFallbackPose, sampleCombatFallback } from '../../../resources/js/game/combat/CombatFallbackAnimation.js';
import FrameAnimator from '../../../resources/js/game/characters/FrameAnimator.js';
import { characterAssetRelativePath } from '../../../resources/js/game/characters/CharacterVisualContract.js';
import { characterRosterSlugs } from '../../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';

test('Boss Arena projects bounded stick input to existing replay bits without new semantics', () => {
    assert.equal(CONTROL_LAYOUTS.BOSS_ARENA.joystick, true);
    assert.deepEqual(INPUT_CONTEXTS.BOSS_ARENA.analog, { xAxis: 'x', upwardJump: true });
    for (const [dx, dy, direction] of [[0, 60, 0], [3, 0, 0], [60, 0, INPUT.right], [-60, 0, INPUT.left], [60, 60, INPUT.right]]) {
        const stick = readStick(dx, dy, 40, .1, 1);
        assert.ok(stick.magnitude <= 1);
        assert.equal(combatInput({ x: stick.x, light: true }), direction | INPUT.light);
    }
});

test('context-specific stick owns the axis, shares independent actions and is reset on clear', () => {
    const world = { value: { x: -1, z: 0, magnitude: 1 }, reset() { Object.assign(this.value, { x: 0, z: 0, magnitude: 0 }); } };
    const boss = { value: { x: 1, z: 0, magnitude: 1 }, gesture: { id: 1 }, reset() {
        Object.assign(this.value, { x: 0, z: 0, magnitude: 0 }); this.gesture = null;
    } };
    const router = Object.assign(Object.create(InputRouter.prototype), {
        contextName: 'BOSS_ARENA', contexts: new Map(Object.entries(INPUT_CONTEXTS)),
        contextTouchSticks: new Map([['BOSS_ARENA', [boss]]]), touchStick: world, analog: world.value,
        gamepad: new GamepadSource(), bindings: { context: (_, def) => def },
        held: new Set(), pressed: new Set(), released: new Set(), virtualHeld: new Set(['guard']), virtualPressed: new Set(['light', 'dodge', 'jump']),
        pointerHolds: new Map(), pendingPointerPresses: new Map(), accessibilityPressed: new Set(), latchedHolds: new Map(),
        touchControls: {},
    });
    assert.equal(router.activeTouchStick(), boss);
    const first = router.snapshot();
    assert.equal(combatInput(first), INPUT.right | INPUT.light | INPUT.guard | INPUT.dodge | INPUT.jump);
    assert.equal(combatInput(router.snapshot()), INPUT.right | INPUT.guard);
    Object.assign(boss.value, { x: 0, z: 0, magnitude: 0 });
    router.gamepad.stick = { x: -1, z: 0, magnitude: 1 };
    assert.equal(router.snapshot().x, 0);
    router.gamepad.reset();
    router.clearTouch();
    assert.equal(router.snapshot().x, 0);
    assert.equal(router.virtualHeld.size, 0);
    assert.equal(world.value.magnitude, 0);
    router.contextName = 'OPEN_WORLD';
    assert.equal(router.activeTouchStick(), world);
});


test('same-context replay can mount its replacement before the old game exits; failed switch restores previous stick', () => {
    const router = Object.assign(Object.create(InputRouter.prototype), {
        contextName: 'BOSS_ARENA', contexts: new Map(Object.entries(INPUT_CONTEXTS)), contextTouchSticks: new Map(),
        clearTouch() {},
    });
    const createZone = () => {
        const listeners = new Map();
        const element = {
            classList: { remove() {} }, style: { removeProperty() {} },
            querySelector() { return element; },
        };
        return {
            listeners, querySelector: () => element,
            addEventListener: (event, handler) => listeners.set(event, handler),
            removeEventListener: event => listeners.delete(event),
            ownerDocument: { defaultView: { addEventListener() {}, removeEventListener() {} } },
        };
    };
    const old = createZone(), next = createZone(), failed = createZone();
    const disposeOld = router.mountContextStick('BOSS_ARENA', old);
    const oldStick = router.activeTouchStick();
    const disposeNext = router.mountContextStick('BOSS_ARENA', next);
    const nextStick = router.activeTouchStick();
    assert.notEqual(oldStick, nextStick);
    disposeOld();
    assert.equal(old.listeners.size, 0);
    assert.equal(router.activeTouchStick(), nextStick);
    const disposeFailed = router.mountContextStick('BOSS_ARENA', failed);
    assert.notEqual(router.activeTouchStick(), nextStick);
    disposeFailed();
    assert.equal(failed.listeners.size, 0);
    assert.equal(router.activeTouchStick(), nextStick);
    disposeNext();
    assert.equal(next.listeners.size, 0);
    assert.equal(router.contextTouchSticks.size, 0);
});

test('direction, attack, dodge and jump follow the same simulation for touch and gamepad', () => {
    const simulate = (x, action) => {
        const model = new CombatSimulation({ seed: 23, difficulty: 'story' });
        model.step(combatInput({ x, [action]: true }));
        return model;
    };
    const source = new GamepadSource();
    const pad = (axis, indexes = []) => [{ connected: true, mapping: 'standard', index: 0, axes: [axis, 0],
        buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: indexes.includes(index) })) }];
    for (const [axis, action, button] of [[-1, 'dodge', 1], [1, 'jump', 0], [-1, 'light', 2]]) {
        source.reset();
        source.poll(pad(0), 'BOSS_ARENA');
        source.poll(pad(axis, [button]), 'BOSS_ARENA');
        assert.equal(source.action(action, 'press', true), true);
        const touch = simulate(readStick(axis * 60, 0, 40, .1, 1).x, action);
        const gamepad = simulate(source.stick.x, action);
        assert.deepEqual(touch.player, gamepad.player);
        if (action === 'dodge') assert.equal(touch.player.dodgeDirection, axis);
        if (action === 'jump') assert.ok(touch.player.y > 0);
        if (action === 'light') assert.equal(touch.player.attack.direction, axis);
        assert.equal(source.action(action, 'press', true), false);
        source.poll([], 'BOSS_ARENA');
        assert.equal(source.stick.magnitude, 0);
    }
});

test('all shipped Practice roster lite atlases resolve visible fallback action poses in both directions', () => {
    const roster = characterRosterSlugs(true);
    assert.deepEqual(roster, ['helia', 'hannaneh']);
    for (const slug of roster) {
        const path = characterAssetRelativePath(slug, 'lite', 'atlas', true, true);
        const atlas = JSON.parse(readFileSync(new URL('../../../public/' + path, import.meta.url), 'utf8'));
        const animator = new FrameAnimator(atlas);
        const move = COMBAT_MOVES.light;
        const model = new CombatSimulation({ seed: 0 });
        model.player.attack = { move, startedAt: 1 };
        for (const direction of ['e', 'w']) {
            animator.setDirection(direction);
            const states = [];
            for (let tick = 1; tick < 1 + move.windup + move.active + move.recovery; tick++) {
                model.tick = tick;
                const pose = combatFallbackPose(model);
                sampleCombatFallback(animator, pose);
                const frame = animator.sample(1).frameName;
                assert.ok(atlas.frames[frame], slug + '/' + direction + '/' + pose.clip);
                states.push(frame);
            }
            assert.ok(new Set(states).size > 1, slug + ' has no moving attack fallback');
            model.tick = 1;
        }
        model.player.attack = null;
        model.player.dodgeUntil = 1 + PLAYER.dodgeTicks;
        const dodgeFrames = new Set();
        for (let tick = 1; tick < model.player.dodgeUntil; tick++) {
            model.tick = tick;
            sampleCombatFallback(animator, combatFallbackPose(model));
            const frame = animator.sample(1).frameName;
            assert.ok(atlas.frames[frame]);
            dodgeFrames.add(frame);
        }
        assert.ok(dodgeFrames.size > 1, slug + ' has no moving dodge fallback');
        model.tick = model.player.dodgeUntil + 1;
        model.player.y = 10;
        assert.equal(combatFallbackPose(model), null);
    }
});
