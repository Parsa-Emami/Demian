import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import {
    COMBAT_RULES_VERSION, COMBAT_TICK_RATE, DIFFICULTIES, INPUT, LEGACY_COMBAT_RULES_VERSION,
    MAX_COMBAT_TICKS, MAX_ENERGY, MAX_STAMINA, PLAYER, combatInput, isCombatInput,
} from '../../../resources/js/game/combat/CombatRules.js';
import { compileAdvancedCombatSkills, combatSkillRules, moveTicks, skillAvailability } from '../../../resources/js/game/combat/CombatSkillRegistry.js';
import { parseCombatReplay, recomputeCombatResult, recordCombatInput, replayCombatInputs } from '../../../resources/js/game/combat/CombatReplay.js';
import { applyStatusEffect, statusEffect } from '../../../resources/js/game/combat/CombatStatusEffects.js';
import manifest from '../../../resources/game/combat/skills-v2.json' with { type: 'json' };
import legacy from './fixtures/clockwork-practice-v1.json' with { type: 'json' };
import advanced from './fixtures/clockwork-practice-v2.json' with { type: 'json' };

const rules = combatSkillRules(COMBAT_RULES_VERSION);
const { charged, special, ultimate } = rules.moves;
const advance = (model, count, input = 0) => {
    for (let tick = 0; tick < count; tick++) model.step(input);
};
const close = () => {
    const model = new CombatSimulation({ seed: 42 });
    model.boss.readyAt = MAX_COMBAT_TICKS + 1;
    model.player.x = model.boss.x - 55;
    return model;
};
const strike = { damage: 16, stress: 10, blockable: true, parryable: true };

test('skill manifest rejects unschedulable animation, early cancels, invalid costs and unregistered effects', () => {
    assert.equal(rules.version, manifest.rulesVersion);
    assert.equal(Object.keys(rules.moves).length, 9);
    assert.ok(Object.isFrozen(rules));
    assert.ok(Object.isFrozen(rules.moves.charged.animation.phaseFrames));
    assert.ok(Object.isFrozen(rules.cancels.heavy[0]));
    for (const change of [
        data => { data.tickRate = 59; },
        data => { data.skills.ultimate.energyOnHit = 1; },
        data => { data.skills.charged.animation.phaseFrames[1] = 9; },
        data => { data.skills.charged.cooldownTicks = 1; },
        data => { data.cancels.special[0].from = 10; },
        data => { data.cancels.special.push(data.cancels.special[0]); },
        data => { data.effects.exposed.durationTicks = -1; },
        data => { data.skills.special.effectOnHit = '__proto__'; },
        data => { data.charge.previewFrames = 15; },
    ]) {
        const invalid = structuredClone(manifest);
        change(invalid);
        assert.throws(() => compileAdvancedCombatSkills(invalid), /Invalid combat skill manifest/);
    }
});

test('legacy golden replays preserve both final results and the exact simulation event stream', () => {
    for (const { replay, result, eventsSha256 } of legacy.samples) {
        const parsed = parseCombatReplay(replay);
        assert.equal(parsed.version, LEGACY_COMBAT_RULES_VERSION);
        const model = new CombatSimulation(parsed);
        const events = [];
        for (const command of replayCombatInputs(parsed)) events.push(...model.step(command));
        assert.deepEqual(model.result(), result);
        assert.deepEqual(recomputeCombatResult(replay), result);
        assert.equal(createHash('sha256').update(JSON.stringify(events)).digest('hex'), eventsSha256);
    }
});

test('the saved V2 reference encounter preserves its complete command and event contract', () => {
    const model = new CombatSimulation(parseCombatReplay(advanced.replay));
    const events = [];
    for (const command of replayCombatInputs(advanced.replay)) events.push(...model.step(command));
    assert.deepEqual(model.result(), advanced.result);
    assert.equal(createHash('sha256').update(JSON.stringify(events)).digest('hex'), advanced.eventsSha256);
    const used = new Set(events.filter(event => event.type === 'swing').map(event => event.move));
    assert.ok(['charged', 'special', 'ultimate'].every(ability => used.has(ability)));
});

test('replay commands are bounded by the recorded rules and mixed charge edges are invalid', () => {
    const base = { seed: 42, difficulty: 'story', ticks: 1 };
    const v2 = { ...base, version: COMBAT_RULES_VERSION, runs: [[1, INPUT.chargeRelease | INPUT.right]] };
    assert.deepEqual(parseCombatReplay(v2), v2);
    assert.equal(combatInput({ charge: true, chargeRelease: true }), INPUT.charge);
    assert.equal(combatInput({ chargeRelease: true, ultimate: true }), INPUT.chargeRelease | INPUT.ultimate);
    assert.ok(isCombatInput(INPUT.chargeRelease, COMBAT_RULES_VERSION));
    assert.ok(!isCombatInput(INPUT.charge | INPUT.chargeRelease, COMBAT_RULES_VERSION));
    assert.ok(!isCombatInput(INPUT.ultimate, LEGACY_COMBAT_RULES_VERSION));
    for (const invalid of [
        { ...v2, version: '__proto__' },
        { ...v2, version: LEGACY_COMBAT_RULES_VERSION },
        { ...v2, runs: [[1, INPUT.charge | INPUT.chargeRelease]] },
        { ...v2, runs: [[1, 4096]] },
        { ...v2, ticks: 2, runs: [[1, INPUT.charge], [1, INPUT.charge]] },
        { ...v2, ticks: MAX_COMBAT_TICKS + 1 },
    ]) assert.throws(() => parseCombatReplay(invalid), /Invalid|Unsupported/);
    assert.throws(() => recomputeCombatResult(v2), /ended before result/);
});

test('charge needs a complete held interval and explicit release, then uses a single hit window', () => {
    const model = close();
    const { player, boss } = model;
    const initialX = player.x;
    advance(model, rules.charge.minimumTicks - 1, INPUT.charge | INPUT.right);
    model.step(INPUT.chargeRelease);
    assert.equal(player.attack, null);
    assert.equal(player.stamina, MAX_STAMINA);
    assert.equal(player.x, initialX);

    advance(model, rules.charge.minimumTicks, INPUT.charge);
    assert.equal(model.events.at(-1)?.type, 'charge-ready');
    assert.equal(player.skillCooldowns.charged, undefined);
    const hp = boss.hp;
    model.step(INPUT.chargeRelease);
    const started = model.tick;
    assert.equal(player.charge, null);
    assert.equal(player.attack.move.id, 'charged');
    assert.equal(player.stamina, MAX_STAMINA - charged.stamina);
    assert.equal(player.skillCooldowns.charged, started + charged.cooldownTicks);
    advance(model, charged.windup - 1);
    assert.equal(boss.hp, hp);
    model.step(0);
    assert.equal(boss.hp, hp - charged.damage);
    assert.equal(player.energy, charged.energyOnHit);
    assert.equal(model.events.find(event => event.type === 'slash').tick, started + charged.windup);
    assert.equal(statusEffect(boss, 'exposed', model.tick).effect.id, 'exposed');
    advance(model, charged.active + charged.recovery);
    assert.equal(boss.hp, hp - charged.damage);
});

test('charge drops on blur, timeout and hit; a continuously held button cannot rearm it', () => {
    const model = close();
    advance(model, rules.charge.minimumTicks, INPUT.charge);
    model.step(0);
    model.step(INPUT.chargeRelease);
    assert.equal(model.player.charge, null);
    assert.equal(model.player.attack, null);
    assert.equal(model.player.stamina, MAX_STAMINA);

    advance(model, rules.charge.maximumTicks + 25, INPUT.charge);
    assert.equal(model.player.charge, null);
    model.step(INPUT.chargeRelease);
    assert.equal(model.player.attack, null);

    advance(model, rules.charge.minimumTicks, INPUT.charge);
    model.receiveStrike(strike, model.boss.x);
    assert.equal(model.player.charge, null);
    assert.equal(model.events.find(event => event.type === 'skill-interrupt')?.move, 'charged');
    advance(model, PLAYER.hurtTicks + 10, INPUT.charge);
    model.step(INPUT.chargeRelease);
    assert.equal(model.player.attack, null);
    assert.equal(model.player.stamina, MAX_STAMINA);

    advance(model, rules.charge.maximumTicks, INPUT.charge);
    model.step(INPUT.chargeRelease);
    assert.equal(model.player.attack.move.id, 'charged');
});

test('special and ultimate spend both resources atomically and cooldown unlocks on its exact tick', () => {
    const model = close();
    const { player } = model;
    player.energy = special.energy - 1;
    model.step(INPUT.special);
    assert.equal(player.attack, null);
    assert.equal(player.stamina, MAX_STAMINA);
    assert.deepEqual(Object.keys(player.skillCooldowns), []);
    player.energy = special.energy;
    model.step(0);
    assert.equal(player.attack.move.id, 'special');
    assert.equal(player.energy, 0);
    const returnedAt = model.tick + special.cooldownTicks;
    assert.equal(player.skillCooldowns.special, returnedAt);
    advance(model, moveTicks(special));
    player.energy = MAX_ENERGY;
    advance(model, returnedAt - model.tick - 2);
    model.step(INPUT.special);
    assert.equal(player.attack, null);
    assert.equal(player.energy, MAX_ENERGY);
    assert.deepEqual(skillAvailability(player, special, model.tick), { reason: 'cooldown', cooldown: 1 });
    model.step(0);
    assert.equal(player.attack.startedAt, returnedAt);
    assert.equal(player.energy, MAX_ENERGY - special.energy);

    const other = close();
    other.player.energy = ultimate.energy;
    other.player.stamina = ultimate.stamina - 2;
    other.step(INPUT.ultimate);
    assert.equal(other.player.attack, null);
    assert.equal(other.player.energy, ultimate.energy);
    other.player.stamina = ultimate.stamina;
    other.step(INPUT.ultimate | INPUT.special);
    assert.equal(other.player.attack.move.id, 'ultimate');
    assert.equal(other.player.energy, 0);
    assert.equal(other.player.stamina, 0);
    assert.equal(other.player.skillCooldowns.ultimate, other.tick + ultimate.cooldownTicks);
});

test('interrupting a committed skill preserves its spend and cooldown but prevents contact', () => {
    const model = close();
    model.player.energy = ultimate.energy;
    const hp = model.boss.hp;
    model.step(INPUT.ultimate);
    const cooldown = model.player.skillCooldowns.ultimate;
    model.receiveStrike(strike, model.boss.x);
    assert.equal(model.events.find(event => event.type === 'skill-interrupt')?.move, 'ultimate');
    advance(model, moveTicks(ultimate));
    assert.equal(model.player.attack, null);
    assert.equal(model.boss.hp, hp);
    assert.equal(model.player.energy, 0);
    assert.equal(model.player.skillCooldowns.ultimate, cooldown);
});

test('dodge cancel is confined to recovery and consumes stamina only when it succeeds', () => {
    const model = close();
    const window = rules.cancels.heavy[0];
    model.step(INPUT.heavy);
    const from = model.player.attack.startedAt + window.from;
    model.step(INPUT.dodge);
    assert.equal(model.player.attack.move.id, 'heavy');
    assert.equal(model.player.dodgeUntil, 0);
    advance(model, from - model.tick - 2);
    model.step(INPUT.dodge);
    assert.equal(model.tick, from - 1);
    assert.equal(model.player.attack.move.id, 'heavy');
    const before = model.player.stamina;
    model.step(0);
    assert.equal(model.player.attack, null);
    assert.equal(model.player.stamina, before - PLAYER.dodgeCost);
    assert.equal(model.player.invulnerableUntil, from + PLAYER.dodgeInvulnerable);
    assert.deepEqual(model.events.map(event => event.type), ['skill-cancel', 'dodge']);

    const tired = close();
    tired.player.stamina = rules.moves.heavy.stamina;
    tired.step(INPUT.heavy);
    advance(tired, window.from - 1);
    tired.step(INPUT.dodge);
    assert.equal(tired.player.attack.move.id, 'heavy');
    assert.equal(tired.player.dodgeUntil, 0);
    assert.equal(tired.player.stamina, 0);
});

test('special can cancel a finisher in the declared window only with the full price', () => {
    const model = close();
    const window = rules.cancels.finisher[0];
    model.beginAttack(rules.moves.finisher);
    advance(model, window.from - 1);
    const stamina = model.player.stamina;
    model.step(INPUT.special);
    assert.equal(model.player.attack.move.id, 'finisher');
    assert.equal(model.player.stamina, stamina);
    assert.equal(model.player.skillCooldowns.special, undefined);
    model.player.energy = special.energy;
    model.step(0);
    assert.equal(model.player.attack.move.id, 'special');
    assert.equal(model.player.energy, 0);
    assert.equal(model.player.stamina, stamina - special.stamina);
    assert.deepEqual(model.events.map(event => event.type), ['skill-cancel', 'swing']);
});

test('status duration refreshes without stacking, expires on its exact tick and cannot skip a boss phase', () => {
    const model = close();
    const { boss } = model;
    const exposed = rules.effects.exposed;
    const first = applyStatusEffect(boss, exposed, model.tick);
    advance(model, 12);
    const refreshed = applyStatusEffect(boss, exposed, model.tick);
    assert.equal(refreshed, first + 12);
    assert.deepEqual(Object.keys(boss.effects), ['exposed']);
    advance(model, refreshed - model.tick - rules.moves.light.windup - 1);
    model.step(INPUT.light);
    const hp = boss.hp;
    advance(model, rules.moves.light.windup);
    assert.equal(model.tick, refreshed);
    assert.equal(statusEffect(boss, 'exposed', model.tick), null);
    assert.deepEqual(Object.keys(boss.effects), []);
    assert.equal(boss.hp, hp - rules.moves.light.damage);

    const powerful = close();
    powerful.player.energy = MAX_ENERGY;
    applyStatusEffect(powerful.boss, exposed, powerful.tick);
    powerful.boss.staggerUntil = 100;
    const threshold = Math.floor(powerful.difficulty.bossHealth * 69 / 100);
    powerful.boss.hp = threshold + 10;
    powerful.step(INPUT.ultimate);
    advance(powerful, ultimate.windup);
    assert.equal(powerful.boss.hp, threshold);
    assert.equal(powerful.boss.phase, 2);
    assert.deepEqual(Object.keys(powerful.boss.effects), []);
    advance(powerful, 10);
    assert.equal(powerful.boss.phase, 2);
    assert.equal(powerful.player.energy, 0);
});

test('focus increases recovery while exhaustion independently suppresses it across guard break', () => {
    const model = close();
    const { player } = model;
    player.energy = special.energy;
    model.step(INPUT.special);
    advance(model, special.windup);
    assert.equal(statusEffect(player, 'focus', model.tick)?.effect.id, 'focus');
    advance(model, moveTicks(special) - special.windup - 1);
    const before = player.stamina;
    model.step(0);
    assert.equal(player.stamina, before + 2);

    player.posture = 99;
    player.guard = true;
    player.parryAt = -100;
    model.receiveStrike(strike, model.boss.x);
    const exhaustedUntil = statusEffect(player, 'exhausted', model.tick).expiresAt;
    advance(model, exhaustedUntil - model.tick - 1);
    assert.equal(player.stamina, 0);
    assert.ok(statusEffect(player, 'focus', model.tick));
    model.step(0);
    assert.equal(statusEffect(player, 'exhausted', model.tick), null);
    assert.equal(player.stamina, 2);
});

function v2Command(model, swung) {
    const { player, boss, tick } = model;
    const distance = Math.abs(player.x - boss.x);
    const next = tick + 1;
    const attack = boss.attack;
    if (attack) {
        const impact = attack.startedAt + attack.windup;
        if (attack.pattern.id === 'boiler-slam' && next === impact - 6) return INPUT.jump;
        if (attack.pattern.parryable && next === impact) return INPUT.guard | INPUT.parry;
    }
    if (player.charge) {
        return next - player.charge.startedAt >= rules.charge.minimumTicks ? INPUT.chargeRelease : INPUT.charge;
    }
    const movement = distance > 61 ? (player.x < boss.x ? INPUT.right : INPUT.left) : 0;
    if (player.attack || player.y > 0 || tick < Math.max(player.dodgeUntil, player.hurtUntil, player.landingUntil)) {
        return movement;
    }
    if (!swung.has('charged') && distance < 112 && !player.chargeHeld && !skillAvailability(player, charged, tick).reason) {
        return INPUT.charge;
    }
    if (!attack || next > attack.startedAt + attack.windup + attack.pattern.active) {
        if (!skillAvailability(player, ultimate, tick).reason) return movement | INPUT.ultimate;
        if (!swung.has('special') && !skillAvailability(player, special, tick).reason) return movement | INPUT.special;
        if (tick % 11 === 0) return movement | INPUT.heavy;
    }
    return movement;
}

test('complete V2 encounters traverse every difficulty and replay advanced skills deterministically', () => {
    for (const difficulty of Object.keys(DIFFICULTIES)) {
        const model = new CombatSimulation({ seed: 42, difficulty });
        const swung = new Set();
        const trace = [];
        const runs = [];
        while (model.status === 'playing') {
            assert.ok(model.tick < MAX_COMBAT_TICKS);
            const command = v2Command(model, swung);
            recordCombatInput(runs, command);
            for (const event of model.step(command)) {
                if (event.type === 'swing') swung.add(event.move);
                trace.push(event);
            }
            assert.ok(model.player.energy >= 0 && model.player.energy <= MAX_ENERGY);
            assert.ok(model.player.stamina >= 0 && model.player.stamina <= MAX_STAMINA);
        }
        assert.equal(model.result().status, 'win');
        assert.equal(model.result().phase, 3);
        assert.deepEqual(trace.filter(event => event.type === 'phase').map(event => event.phase), [2, 3]);
        assert.ok(swung.has('charged') && swung.has('special'));
        if (difficulty !== 'standard') assert.ok(swung.has('ultimate'));
        assert.ok(trace.some(event => event.type === 'status-applied'));
        const replay = { version: COMBAT_RULES_VERSION, seed: model.seed, difficulty, ticks: model.tick, runs };
        const clone = new CombatSimulation(parseCombatReplay(replay));
        const rerun = [];
        for (const input of replayCombatInputs(replay)) rerun.push(...clone.step(input));
        assert.deepEqual(rerun, trace);
        assert.deepEqual(recomputeCombatResult({ ...replay, score: 999999 }), model.result());
        assert.ok(model.result().seconds <= MAX_COMBAT_TICKS / COMBAT_TICK_RATE);
    }
});
