import test from 'node:test';
import assert from 'node:assert/strict';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import {
    COMBAT_RULES_VERSION, HELIA_RULES_VERSION, INPUT, LEGACY_COMBAT_RULES_VERSION, MOONSTEP, PLAYER,
} from '../../../resources/js/game/combat/CombatRules.js';
import { parseCombatReplay, recomputeCombatResult, recordCombatInput } from '../../../resources/js/game/combat/CombatReplay.js';
import { CLOCKWORK_GUARDIAN } from '../../../resources/js/game/combat/ClockworkGuardian.js';

const helia = () => new CombatSimulation({ seed: 32, character: 'helia' });
const until = (model, tick) => {
    while (model.tick < tick && model.status === 'playing') model.step(0);
    assert.equal(model.tick, tick);
};

test('Only an accepted Helia dodge conceals her and a hidden target cannot be reacquired', () => {
    const model = helia();
    model.player.stamina = 0;
    model.step(INPUT.dodge);
    assert.equal(model.invisible, false);
    assert.equal(model.player.veil.readyAt, 0);
    model.player.stamina = PLAYER.dodgeCost;
    const origin = model.boss.x;
    const events = model.step(0);
    assert.deepEqual(events.map(event => event.type), ['dodge', 'veil-start']);
    assert.equal(model.player.stamina, 0);
    assert.equal(model.player.invulnerableUntil, model.tick + PLAYER.dodgeInvulnerable);
    const start = model.tick;
    until(model, start + MOONSTEP.durationTicks - 1);
    assert.equal(model.invisible, true);
    assert.equal(model.boss.attack, null);
    assert.equal(model.boss.x, origin);
    assert.equal(model.step(0).find(e => e.type === 'veil-end').reason, 'expired');
    assert.equal(model.invisible, false);
    assert.ok(model.boss.x < origin);
    model.boss.readyAt = 9999;
    model.step(INPUT.dodge);
    assert.equal(model.invisible, false);
    until(model, start + MOONSTEP.cooldownTicks - 1);
    model.step(INPUT.dodge);
    assert.equal(model.invisible, true);
});

test('A committed attack still connects after normal dodge protection and breaks concealment', () => {
    const model = helia();
    const pattern = CLOCKWORK_GUARDIAN.patterns[0];
    const boss = model.boss;
    model.player.x = boss.x - 57;
    boss.attack = { pattern, origin: boss.x, direction: -1, startedAt: 0, windup: 15, resolved: false };
    model.step(INPUT.right | INPUT.dodge);
    until(model, 14);
    assert.equal(model.invisible, true);
    const events = model.step(0);
    assert.ok(events.some(e => e.type === 'player-hit'));
    assert.equal(model.invisible, false);
    assert.ok(model.player.hp < PLAYER.hp);
});

test('Guard, charge, attack and round end reveal Helia. Walking and jumping do not', () => {
    for (const mask of [INPUT.guard, INPUT.charge, INPUT.light, INPUT.jump, INPUT.right]) {
        const model = helia();
        model.step(INPUT.dodge);
        until(model, PLAYER.dodgeTicks);
        model.step(mask);
        assert.equal(model.invisible, mask === INPUT.jump || mask === INPUT.right);
        model.finish('timeout');
        assert.equal(model.invisible, false);
        assert.equal(helia().player.veil.readyAt, 0);
    }
});

test('Old recordings and other fighters keep their original rules, Helia replays bind the character', () => {
    for (const version of [LEGACY_COMBAT_RULES_VERSION, COMBAT_RULES_VERSION]) {
        for (const character of ['helia', 'darya']) {
            const original = new CombatSimulation({ version, character, seed: 32 });
            original.step(INPUT.dodge);
            assert.equal(original.invisible, false);
            assert.equal(original.player.veil, undefined);
        }
    }
    const model = helia();
    assert.equal(model.version, HELIA_RULES_VERSION);
    const runs = [];
    while (model.status === 'playing') {
        const command = model.tick % 550 === 0 ? INPUT.dodge : 0;
        recordCombatInput(runs, command);
        model.step(command);
    }
    const replay = { version: model.version, seed: model.seed, difficulty: model.difficultyId,
        character: 'helia', ticks: model.tick, runs };
    assert.deepEqual(recomputeCombatResult(replay), model.result());
    for (const character of [undefined, 'darya']) {
        assert.throws(() => parseCombatReplay({ ...replay, character }), /character/);
        assert.throws(() => new CombatSimulation({ ...replay, character }), /requires Helia/);
    }
});
