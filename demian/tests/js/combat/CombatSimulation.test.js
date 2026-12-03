import test from 'node:test';
import assert from 'node:assert/strict';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import {
    ARENA, COMBAT_MOVES, LEGACY_COMBAT_RULES_VERSION, COMBAT_TICK_RATE, DIFFICULTIES, INPUT,
    MAX_COMBAT_TICKS, MAX_ENERGY, MAX_POSTURE, MAX_STAMINA, PLAYER, combatInput, isCombatInput,
} from '../../../resources/js/game/combat/CombatRules.js';
import { CLOCKWORK_GUARDIAN, selectGuardianPattern } from '../../../resources/js/game/combat/ClockworkGuardian.js';
import { intersectsStrike } from '../../../resources/js/game/combat/CombatGeometry.js';
import {
    parseCombatReplay, recomputeCombatResult, recordCombatInput,
} from '../../../resources/js/game/combat/CombatReplay.js';

const advance = (model, count, input = 0) => {
    for (let index = 0; index < count; index++) model.step(input);
};

function nearGuardian(difficulty = 'standard') {
    const model = new CombatSimulation({ version: LEGACY_COMBAT_RULES_VERSION, seed: 42, difficulty });
    model.player.x = model.boss.x - 56;
    return model;
}

function preparePattern(id, difficulty, { distance = 55, phase = 1 } = {}) {
    const model = nearGuardian(difficulty);
    model.player.x = model.boss.x - distance;
    model.boss.phase = phase;
    const pattern = CLOCKWORK_GUARDIAN.patterns.find(row => row.id === id);
    for (const alternate of CLOCKWORK_GUARDIAN.patterns) {
        if (alternate !== pattern) model.boss.cooldowns[alternate.id] = MAX_COMBAT_TICKS;
    }
    advance(model, model.boss.readyAt);
    assert.equal(model.boss.attack.pattern.id, id);
    return model;
}

function fight(model) {
    const { player, boss, tick } = model;
    const attack = boss.attack;
    const distance = Math.abs(player.x - boss.x);
    const next = tick + 1;
    let input = distance > 63 ? (player.x < boss.x ? INPUT.right : INPUT.left) : 0;
    if (attack) {
        const impact = attack.startedAt + attack.windup;
        if (attack.pattern.id === 'boiler-slam' && next === impact - 6) input |= INPUT.jump;
        if (attack.pattern.parryable && next === impact) input = INPUT.guard | INPUT.parry;
    }
    if (!attack || next > attack.startedAt + attack.windup + attack.pattern.active) {
        if (tick % 11 === 0) input |= player.energy >= 55 ? INPUT.special : INPUT.heavy;
    }
    return input;
}

function play({ seed = 42, difficulty = 'standard', input = fight } = {}) {
    const model = new CombatSimulation({ version: LEGACY_COMBAT_RULES_VERSION, seed, difficulty });
    const trace = [];
    const runs = [];
    while (model.status === 'playing') {
        const command = input(model);
        recordCombatInput(runs, command);
        trace.push(...model.step(command));
    }
    return { trace, result: model.result(), replay: {
        seed, difficulty, ticks: model.tick, version: LEGACY_COMBAT_RULES_VERSION, runs,
    } };
}

test('complete encounters traverse three phases on every profile and replay exactly', () => {
    for (const difficulty of Object.keys(DIFFICULTIES)) {
        const original = play({ difficulty });
        const duplicate = play({ difficulty });
        assert.deepEqual(original, duplicate);
        assert.equal(original.result.status, 'win');
        assert.equal(original.result.phase, 3);
        assert.deepEqual(original.trace.filter(event => event.type === 'phase').map(event => event.phase), [2, 3]);
        assert.equal(original.trace.at(-1).type, 'win');
        assert.deepEqual(recomputeCombatResult(JSON.parse(JSON.stringify(original.replay))), original.result);
    }
});

test('idle encounter ends in defeat and a terminal simulation ticks once only', () => {
    const { replay, result } = play({ input: () => 0 });
    assert.equal(result.status, 'loss');
    assert.equal(result.playerHp, 0);
    assert.deepEqual(recomputeCombatResult(replay), result);
    const model = new CombatSimulation({ version: LEGACY_COMBAT_RULES_VERSION, seed: replay.seed, difficulty: replay.difficulty });
    advance(model, result.tick + 60);
    assert.deepEqual(model.result(), result);
    assert.deepEqual(model.step(INPUT.jump), []);
});

test('time limit is exact when a player never enters damage range', () => {
    const model = new CombatSimulation({ version: LEGACY_COMBAT_RULES_VERSION, seed: 90, difficulty: 'story' });
    model.boss.readyAt = MAX_COMBAT_TICKS + 1;
    advance(model, MAX_COMBAT_TICKS - 1);
    assert.equal(model.status, 'playing');
    model.step(0);
    assert.equal(model.tick, MAX_COMBAT_TICKS);
    assert.equal(model.status, 'timeout');
    assert.equal(model.result().seconds, 180);
});

test('directions quantize symmetrically and ambiguous commands are rejected', () => {
    assert.equal(combatInput({ x: .349, light: true }), INPUT.light);
    assert.equal(combatInput({ x: -.35, dodge: true }), INPUT.left | INPUT.dodge);
    assert.equal(combatInput({ x: .35, jump: true, guard: true }), INPUT.right | INPUT.jump | INPUT.guard);
    assert.equal(isCombatInput(INPUT.left | INPUT.right), false);
    for (const invalid of [-1, 512, .1, Number.NaN, BigInt(1), '4']) {
        assert.equal(isCombatInput(invalid, LEGACY_COMBAT_RULES_VERSION), false);
        assert.throws(() => nearGuardian().step(invalid), /Invalid combat input/);
    }
});

test('active window applies a player hit exactly once and only in facing range', () => {
    const model = nearGuardian();
    const hp = model.boss.hp;
    model.step(INPUT.light);
    advance(model, COMBAT_MOVES.light.windup - 1);
    assert.equal(model.boss.hp, hp);
    model.step(0);
    assert.equal(model.boss.hp, hp - COMBAT_MOVES.light.damage);
    advance(model, COMBAT_MOVES.light.active + COMBAT_MOVES.light.recovery);
    assert.equal(model.boss.hp, hp - COMBAT_MOVES.light.damage);
    const away = nearGuardian();
    const startHp = away.boss.hp;
    away.step(INPUT.left | INPUT.light);
    advance(away, 21);
    assert.equal(away.boss.hp, startHp);
    assert.equal(intersectsStrike(0, -1, 80, 14, 38, { x: -40, y: 40, bodyHeight: 34, halfWidth: 10 }), false);
});

test('input buffered late in recovery chains three distinct attacks', () => {
    const model = nearGuardian();
    const { boss } = model;
    boss.readyAt = 999;
    model.step(INPUT.light);
    advance(model, 10);
    model.step(INPUT.light);
    advance(model, 2);
    assert.equal(model.player.attack.move.id, 'follow-up');
    advance(model, 10);
    model.step(INPUT.light);
    advance(model, 2);
    assert.equal(model.player.attack.move.id, 'finisher');
    advance(model, COMBAT_MOVES.finisher.windup);
    assert.equal(model.stats.maxCombo, 3);
    assert.equal(model.player.stamina, MAX_STAMINA - 33);
    advance(model, HIT_RECOVERY_TEST_TICKS);
    assert.equal(model.stats.combo, 0);
    assert.equal(model.player.stamina, MAX_STAMINA);
});
const HIT_RECOVERY_TEST_TICKS = 160;

test('perfect parry refunds power, interrupts the strike and opens a counter', () => {
    const model = preparePattern('escapement', 'standard');
    const windup = model.boss.attack.windup;
    advance(model, windup - 1);
    const events = model.step(INPUT.parry | INPUT.guard);
    assert.ok(events.some(event => event.type === 'perfect-parry'));
    assert.equal(model.player.hp, PLAYER.hp);
    assert.equal(model.stats.perfectParries, 1);
    assert.equal(model.boss.attack, null);
    assert.equal(model.boss.posture, 37);
    model.step(INPUT.light);
    assert.equal(model.player.attack.move.id, 'counter');
});

test('early guard blocks a parryable strike and guard break has a finite recovery', () => {
    const model = preparePattern('escapement', 'standard');
    const windup = model.boss.attack.windup;
    model.step(INPUT.guard | INPUT.parry);
    advance(model, windup - 1, INPUT.guard);
    assert.equal(model.stats.parries, 0);
    assert.equal(model.player.hp, PLAYER.hp);
    assert.equal(model.player.posture, 19);
    const tired = preparePattern('escapement', 'standard');
    tired.player.stamina = 1;
    advance(tired, tired.boss.attack.windup, INPUT.guard);
    assert.ok(tired.events.some(event => event.type === 'guard-break'));
    assert.ok(tired.player.hp < PLAYER.hp);
    assert.equal(tired.player.stamina, 0);
    assert.ok(tired.player.hurtUntil > tired.tick);
    tired.boss.readyAt = MAX_COMBAT_TICKS;
    advance(tired, 150);
    assert.ok(tired.player.hurtUntil < tired.tick);
    assert.equal(tired.player.stamina, MAX_STAMINA);
});

test('unblockable shockwave can be read and jumped or evaded', () => {
    const guard = preparePattern('boiler-slam', 'standard');
    advance(guard, guard.boss.attack.windup, INPUT.guard);
    assert.equal(guard.player.hp, PLAYER.hp - 23);
    const air = preparePattern('boiler-slam', 'standard');
    advance(air, air.boss.attack.windup - 7);
    air.step(INPUT.jump);
    advance(air, 14);
    assert.equal(air.player.hp, PLAYER.hp);
    assert.ok(air.player.y > 20);
    const roll = preparePattern('boiler-slam', 'standard');
    advance(roll, roll.boss.attack.windup - 1);
    roll.step(INPUT.dodge);
    assert.equal(roll.stats.dodges, 1);
    advance(roll, PLAYER.dodgeTicks);
    assert.equal(roll.player.hp, PLAYER.hp);
    assert.ok(roll.player.invulnerableUntil < roll.tick);
});

test('governor trains a finite projectile response and cannot hit twice', () => {
    const model = preparePattern('governor', 'standard', { phase: 3, distance: 177 });
    advance(model, model.boss.attack.windup);
    assert.ok(model.projectile);
    assert.equal(model.player.hp, PLAYER.hp);
    while (model.projectile) model.step(INPUT.guard);
    assert.equal(model.player.hp, PLAYER.hp);
    assert.equal(model.player.posture, 28);
    assert.equal(model.player.stamina, MAX_STAMINA - 28);
    advance(model, 8, INPUT.guard);
    assert.equal(model.player.posture, 28);
});

test('phase and ranges restrict selection and each pattern has a telegraph and punish window', () => {
    const cooldowns = Object.create(null);
    const choose = (phase, distance, lastPattern = null, random = () => .96) =>
        selectGuardianPattern({ phase, distance, tick: 10, cooldowns, lastPattern, random });
    assert.equal(choose(1, 210), null);
    assert.equal(choose(2, 210).id, 'ratchet');
    assert.equal(choose(3, 300).id, 'governor');
    assert.equal(choose(1, 85, 'boiler-slam').id, 'escapement');
    cooldowns.governor = 90;
    assert.equal(choose(3, 300), null);
    for (const pattern of CLOCKWORK_GUARDIAN.patterns) {
        assert.ok(pattern.windup + DIFFICULTIES.expert.telegraphBonus >= .4 * COMBAT_TICK_RATE);
        assert.ok(pattern.recovery >= .5 * COMBAT_TICK_RATE);
        assert.ok(pattern.max >= pattern.min && pattern.reach > 0);
        assert.ok(pattern.active < pattern.recovery);
    }
});

test('corner contact, posture, energy, hit points and stamina remain bounded', () => {
    const model = nearGuardian('expert');
    for (let index = 0; index < 620; index++) {
        model.step(INPUT.right | (index % 20 === 0 ? INPUT.light : 0));
        for (const actor of [model.player, model.boss]) {
            assert.ok(actor.x >= ARENA.left + actor.halfWidth && actor.x <= ARENA.right - actor.halfWidth);
            assert.ok(actor.hp >= 0);
            assert.ok(actor.posture >= 0 && actor.posture <= MAX_POSTURE);
        }
        assert.ok(Math.abs(model.player.x - model.boss.x) >= model.player.halfWidth + model.boss.halfWidth);
        assert.ok(model.player.energy >= 0 && model.player.energy <= MAX_ENERGY);
        assert.ok(model.player.stamina >= 0 && model.player.stamina <= MAX_STAMINA);
    }
});

test('replay rejects wrong versions, impossible input, oversized and truncated timelines', () => {
    const { replay, result } = play({ input: () => 0 });
    for (const invalid of [
        { ...replay, version: 'unknown' },
        { ...replay, seed: -1 },
        { ...replay, difficulty: '__proto__' },
        { ...replay, ticks: MAX_COMBAT_TICKS + 1 },
        { ...replay, runs: [[1, 512]] },
        { ...replay, runs: [[1, INPUT.left | INPUT.right]] },
        { ...replay, runs: [[replay.ticks - 1, 0]] },
        { ...replay, runs: [[1, 0], [replay.ticks - 1, 0]] },
    ]) assert.throws(() => parseCombatReplay(invalid), /Invalid|mismatch|Unsupported/);
    assert.throws(() => recomputeCombatResult({ ...replay, ticks: 1, runs: [[1, 0]] }), /ended before result/);
    assert.throws(() => recomputeCombatResult({ ...replay, ticks: replay.ticks + 1, runs: [[replay.ticks + 1, 0]] }),
        /continues after result/);
    assert.deepEqual(recomputeCombatResult({ ...replay, score: 999999 }), result);
});
