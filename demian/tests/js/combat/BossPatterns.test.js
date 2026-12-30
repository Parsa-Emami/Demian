import test from 'node:test';
import assert from 'node:assert/strict';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import { CLOCKWORK_GUARDIAN, selectGuardianPattern } from '../../../resources/js/game/combat/ClockworkGuardian.js';
import { INPUT as key, MAX_COMBAT_TICKS } from '../../../resources/js/game/combat/CombatRules.js';
import { LanternTrial, Trial } from '../../../resources/js/game/games/boss-arena/LanternTrial.js';
import { trialCue } from '../../../resources/js/game/games/boss-arena/LanternPresentation.js';

function advance(game, count, input = 0) {
    for (let i = 0; i < count; i++) game.step(input);
}

function guardian(move, side = 1, difficulty = 'standard') {
    const model = new CombatSimulation({ seed: 123, difficulty, expandedGuardian: true });
    model.boss.phase = 2;
    model.player.x = model.boss.x + side * 85;
    for (const { id } of CLOCKWORK_GUARDIAN.patterns) {
        if (id !== move) model.boss.cooldowns[id] = MAX_COMBAT_TICKS;
    }
    advance(model, model.boss.readyAt);
    assert.equal(model.boss.attack.pattern.id, move);
    assert.equal(model.boss.attack.direction, side);
    return model;
}

test('all six attacks occur in a winnable Guardian run at each difficulty using ordinary inputs', () => {
    for (const difficulty of ['story', 'standard', 'expert']) {
        const model = new CombatSimulation({ seed: 8, difficulty, expandedGuardian: true });
        const moves = new Set();
        while (model.status === 'playing') {
            const { player, boss, tick } = model;
            const attack = boss.attack;
            let input = Math.abs(player.x - boss.x) > 62 ? (player.x > boss.x ? key.left : key.right) : 0;
            if (attack) {
                const remaining = attack.startedAt + attack.windup - tick;
                if (attack.pattern.targeted && remaining === 1) input = key.dodge;
                if (attack.pattern.id === 'boiler-slam' && remaining === 6) input = key.jump;
                if (attack.pattern.parryable && remaining === 1) input = key.parry;
            }
            if ((!attack || tick > attack.startedAt + attack.windup + attack.pattern.active) && tick % 11 === 0) {
                input |= player.energy >= 55 ? key.special : key.heavy;
            }
            for (const event of model.step(input)) if (event.type === 'telegraph') moves.add(event.pattern);
        }
        assert.equal(model.status, 'win');
        assert.deepEqual(moves, new Set(CLOCKWORK_GUARDIAN.patterns.map(pattern => pattern.id)));
    }
});

test('new Guardian attacks join the weighted selection in phase two, outside the tutorial and archived fights', () => {
    for (const expanded of [true, false]) for (const phase of [1, 2, 3]) {
        const ids = new Set();
        for (let i = 0; i < 100; i++) {
            ids.add(selectGuardianPattern({ phase, expanded, tick: 100, distance: 85, cooldowns: {}, random: () => i / 100 }).id);
        }
        assert.equal(ids.has('steam-vent'), expanded && phase > 1);
        assert.equal(ids.has('flywheel'), expanded && phase > 1);
    }
});

test('the steam vent locks to the start position, beats guard and permits a sidestep or timed dodge', () => {
    for (const side of [-1, 1]) {
        const stay = guardian('steam-vent', side);
        const { origin, direction, pattern, windup } = stay.boss.attack;
        assert.equal(origin + direction * pattern.reach / 2, stay.player.x);
        advance(stay, windup - 1, key.guard);
        assert.equal(stay.stats.damageTaken, 0);
        advance(stay, pattern.active, key.guard);
        assert.equal(stay.stats.damageTaken, pattern.damage);
        const leave = guardian('steam-vent', side);
        advance(leave, 12, side > 0 ? key.right : key.left);
        assert.equal(leave.boss.attack.origin, origin);
        advance(leave, windup + pattern.active - 12);
        assert.equal(leave.stats.damageTaken, 0);
        const dodge = guardian('steam-vent', side);
        advance(dodge, windup - 1);
        dodge.step(key.dodge);
        advance(dodge, 10);
        assert.equal(dodge.stats.dodges, 1);
        assert.equal(dodge.stats.damageTaken, 0);
    }
});

test('flywheel cancels on parry, otherwise a second telegraph precedes the low slam', () => {
    for (const difficulty of ['story', 'standard', 'expert']) {
        const parry = guardian('flywheel', -1, difficulty);
        const { pattern, windup } = parry.boss.attack;
        advance(parry, windup - 1);
        parry.step(key.guard | key.parry);
        advance(parry, pattern.active + 1);
        assert.equal(parry.boss.attack, null);
        assert.equal(parry.stats.perfectParries, 1);
        const block = guardian('flywheel', -1, difficulty);
        advance(block, windup + pattern.active, key.guard);
        assert.equal(block.events.find(e => e.type === 'telegraph')?.pattern, 'boiler-slam');
        assert.equal(block.boss.cooldowns.flywheel, block.boss.readyAt + pattern.cooldown);
        assert.ok(block.boss.attack.windup >= 27);
        assert.equal(block.player.posture, pattern.stress);
        advance(block, block.boss.attack.windup - 6);
        block.step(key.jump);
        advance(block, 15);
        assert.equal(block.stats.damageTaken, 0);
    }
});

function court(style, level = 1, phase = 2, x = 340) {
    const trial = new LanternTrial();
    trial.start(Trial.Arena, 1, level, 271, style);
    trial.turn = 1;
    trial.phase = phase;
    trial.x = x;
    trial.prepare();
    return trial;
}

test('all ten opponents telegraph their advanced moves and expert gives less time to recover', () => {
    for (const [style, pattern] of [7, 6, 8, 8, 6, 7, 7, 8, 6, 8].entries()) {
        const story = court(style, 0), expert = court(style, 2);
        assert.equal(story.pattern, pattern);
        assert.equal(expert.pattern, pattern);
        assert.ok(story.warning > expert.warning && expert.warning >= 30);
        assert.ok(trialCue(expert).length > 8);
        for (const t of [story, expert]) {
            advance(t, t.windup - 1);
            assert.equal(t.hp, 100);
            t.step(0);
            advance(t, 6 + t.pauseTicks);
            assert.equal(t.active, 0);
        }
        assert.ok(expert.rest >= 24 && expert.rest < story.rest);
    }
    assert.deepEqual([2, 3, 4, 5].map(phase => court(9, 2, phase).pattern), [8, 7, 8, 6]);
});

test('a vault follows a grounded arc to the marked landing on both sides, with time to jump', () => {
    for (const x of [28, 772]) {
        const hit = court(4, 2, 2, x);
        advance(hit, hit.windup - 16);
        assert.equal(hit.enemyY, 128);
        assert.equal(hit.enemy, Math.floor((hit.rushStart + hit.aim) / 2));
        advance(hit, 16, key.guard);
        assert.equal(hit.enemyY, 0);
        assert.equal(hit.enemy, hit.aim);
        assert.equal(hit.hp, 84);
        const avoid = court(4, 2, 2, x);
        advance(avoid, avoid.windup - 8);
        avoid.step(key.jump);
        advance(avoid, 14);
        assert.equal(avoid.hp, 100);
    }
});

test('three full-height columns have two safe gaps and hit once even through a jump', () => {
    for (const [ticks, hit] of [[0, true], [12, false], [24, true]]) {
        const t = court(5, 2);
        advance(t, ticks, key.left);
        advance(t, t.windup - ticks - 12);
        t.step(key.jump);
        advance(t, 18);
        assert.equal(t.hp, hit ? 84 : 100);
        assert.equal(t.frost, 0);
    }
});

test('pincer waves close at ground level, resolve one contact, expire and clear between rooms', () => {
    for (const evade of [false, true]) {
        const t = court(7);
        advance(t, t.windup);
        assert.equal(t.shots, 2);
        const left = t.bolt, right = t.second;
        advance(t, 10);
        assert.ok(t.bolt > left && t.second < right);
        assert.equal(t.hp, 100);
        t.step(evade ? key.jump : 0);
        advance(t, 24);
        assert.equal(t.hp, evade ? 100 : 88);
        assert.equal(t.shots, 0);
        t.room();
        assert.equal(t.rushHit + t.shots + t.launchY + t.enemyY, 0);
    }
});
