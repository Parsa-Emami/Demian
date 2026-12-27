import test from 'node:test';
import assert from 'node:assert/strict';
import EventBus from '../../../resources/js/game/core/EventBus.js';
import InputRouter from '../../../resources/js/game/input/InputRouter.js';
import GameplayQualityProbe from '../../../resources/js/game/quality/GameplayQualityProbe.js';
import BossArenaGame from '../../../resources/js/game/games/boss-arena/BossArenaGame.js';
import { INPUT } from '../../../resources/js/game/combat/CombatRules.js';

async function fixture(t, enabled = true) {
    const root = Object.assign(new EventTarget(), { documentElement: { dataset: {} } });
    globalThis.document = root;
    globalThis.window = new EventTarget();
    const input = new InputRouter({ root, touchRoot: null, initialContext: 'BOSS_ARENA' });
    const stick = { value: { x: 1, magnitude: 1 }, reset() {}, dispose() {} };
    input.contextTouchSticks.set('BOSS_ARENA', [stick]);
    let ms = 100;
    const qa = enabled ? new GameplayQualityProbe({ eventBus: new EventBus(), clock: () => ++ms }) : null;
    const game = new BossArenaGame();
    Object.assign(game, {
        context: { app: { gameplayQuality: qa }, input },
        avatar: { slug: 'helia' }, syncAvatar() {},
        renderer: { reset() {}, addEvents() {}, render() {} },
        hud: { update() {}, showBattle() {}, showEntry() {}, dispose() {} },
    });
    t.after(() => {
        game.dispose();
        input.dispose();
        qa?.dispose();
        delete globalThis.window;
        delete globalThis.document;
    });
    await game.startSession();
    game.startRound(42, 'story');
    const commands = [];
    const stepModel = game.model.step.bind(game.model);
    game.model.step = mask => {
        commands.push(mask);
        return stepModel(mask);
    };
    let sequence = 0;
    const press = (overrides = {}, end = 'pointerup') => {
        const button = {
            dataset: { inputPress: 'light' }, classList: { add() {}, remove() {} },
            getAttribute() { return null; }, closest(selector) { return selector.includes('data-input-') ? this : null; },
        };
        const event = {
            button: 0, target: button, pointerType: 'touch', isTrusted: true, isPrimary: false,
            pointerId: ++sequence, timeStamp: ++ms, preventDefault() {}, stopPropagation() {}, ...overrides,
        };
        input.onPointerDevice(event);
        input.onPointerDown(event);
        input.onPointerUp({ pointerId: sequence, type: end });
    };
    const step = () => game.fixedUpdate(1 / 60, input.snapshot());
    return { input, qa, press, step, game, commands };
}

test('a moving second finger is registered, consumed and drawn on the actual arena ticks', async t => {
    const { input, qa, step, press, game, commands } = await fixture(t);
    step();
    press();
    assert.equal(qa.lightTouches()[0].status, 'registered');
    assert.equal(input.snapshot({ consumePresses: false }).light, true);
    assert.equal(qa.lightTouches()[0].consumedMs, null);
    step();
    assert.equal(qa.lightTouches()[0].renderedMs, null);
    step();
    game.render(0);
    game.render(.5);
    const [row] = qa.lightTouches();
    assert.deepEqual([row.secondary, row.moving, row.status, row.move], [true, true, 'accepted', 'light']);
    assert.deepEqual([row.downTick, row.consumedTick, row.acceptedTick, row.renderedTick], [1, 2, 2, 3]);
    assert.deepEqual([row.downMs, row.registeredMs, row.consumedMs, row.acceptedMs, row.renderedMs],
        [101, 102, 103, 104, 105]);
    assert.equal('frames' in game, false);
    assert.deepEqual(commands, [INPUT.right, INPUT.right | INPUT.light, INPUT.right]);
    row.status = 'changed';
    await game.startSession();
    assert.equal(qa.lightTouches()[0].status, 'accepted');
    assert.equal(input.arenaLight, null);
    game.startRound(66, 'story');
    press();
    step();
    assert.equal(qa.lightTouches()[1].acceptedTick, 1);
    assert.doesNotMatch(JSON.stringify(qa.lightTouches()), /pointerId|clientX|target|seed|score|token/);
});

test('the trace distinguishes expiration from a buffered combo accepted at the first cancel tick', async t => {
    const { qa, step, press, game } = await fixture(t);
    press();
    step();
    press();
    step();
    assert.equal(qa.lightTouches()[1].status, 'buffered');
    while (game.model.tick < 10) step();
    const expired = qa.lightTouches()[1];
    assert.deepEqual([expired.bufferReason, expired.expiresTick, expired.reason], ['too-early', 9, 'expired']);
    press();
    while (game.model.tick < 14) step();
    const combo = qa.lightTouches()[2];
    assert.deepEqual([combo.buffered, combo.bufferReason, combo.consumedTick, combo.acceptedTick, combo.move],
        [true, 'too-early', 11, 14, 'follow-up']);
});

test('cancelled, simultaneous and higher priority attacks never claim a second light swing', async t => {
    const { qa, input, press, step } = await fixture(t);
    press({}, 'pointercancel');
    press();
    press();
    input.virtualPressed.add('heavy');
    step();
    assert.deepEqual(qa.lightTouches().map(row => row.reason), ['cancelled', 'priority', 'coalesced']);
    assert.equal(qa.lightTouches().some(row => row.acceptedMs !== null), false);
    press();
    input.clearTouch();
    assert.equal(qa.lightTouches().at(-1).reason, 'cleared');
});

test('only trusted touch contacts are retained and diagnostics stay bounded', async t => {
    const { qa, input, press } = await fixture(t);
    press({ isTrusted: false });
    press({ pointerType: 'mouse' });
    assert.deepEqual(qa.lightTouches(), []);
    assert.doesNotThrow(() => input.arenaLight.register({}, undefined));
    for (let i = 0; i < 260; i++) press({}, 'pointercancel');
    const rows = qa.lightTouches();
    assert.equal(rows.length, 256);
    assert.equal(rows[0].id, 5);
});

test('with QA disabled combat has identical live input masks without allocating a trace', async t => {
    const { input, press, step, game, commands } = await fixture(t, false);
    step();
    press();
    step();
    step();
    assert.equal(input.arenaLight, undefined);
    assert.equal('frames' in game, false);
    assert.deepEqual(commands, [INPUT.right, INPUT.right | INPUT.light, INPUT.right]);
});
