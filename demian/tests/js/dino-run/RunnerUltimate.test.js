import assert from 'node:assert/strict';
import test from 'node:test';
import { buildChain, chains } from '../../../resources/js/game/games/dino-run/RunnerUltimateChains.js';
import { seededRandom } from '../../../resources/js/game/games/dino-run/DinoRunModel.js';
import { canTraverse, encounterInput, nextEncounterTick, nextRunnerEncounter } from '../../../resources/js/game/games/dino-run/RunnerUltimateCourse.js';
import RunnerUltimateModel from '../../../resources/js/game/games/dino-run/RunnerUltimateModel.js';
import { advanceRunnerBody, newRunnerBody, sweptOverlap } from '../../../resources/js/game/games/dino-run/RunnerUltimatePhysics.js';
import RunnerUltimateReplay, { playUltimateReplay, ultimateInput, validUltimateReplay } from '../../../resources/js/game/games/dino-run/RunnerUltimateReplay.js';
import { RUNNER_TICK, ULTIMATE_RULES as rules, ultimateDistance, ultimatePressure } from '../../../resources/js/game/games/dino-run/RunnerUltimateRules.js';
import RunnerUltimateScore from '../../../resources/js/game/games/dino-run/RunnerUltimateScore.js';

const level = [{ id: 'ground', y: 0, previousY: 0 }];
const step = (m, input) => m.step(RUNNER_TICK, input);

test('Ultimate coyote window, jump buffer, air-jump cap, variable height and fast fall', () => {
    const leftLedge = newRunnerBody();
    for (let tick = 0; tick < rules.coyoteTicks - 1; tick++) advanceRunnerBody(leftLedge, [], {});
    advanceRunnerBody(leftLedge, [], { jump: true, jumpHeld: true });
    assert.equal(leftLedge.jumps, 1);
    assert.ok(leftLedge.vy > 0);
    advanceRunnerBody(leftLedge, [], { jump: true, jumpHeld: true });
    assert.equal(leftLedge.jumps, 2);
    const airSpeed = leftLedge.vy;
    assert.ok(airSpeed < rules.jumpSpeed);
    advanceRunnerBody(leftLedge, [], { jump: true, jumpHeld: true });
    assert.equal(leftLedge.launched, false);
    assert.ok(leftLedge.vy < airSpeed);
    advanceRunnerBody(leftLedge, [], { fastFall: true });
    assert.equal(leftLedge.fastFall, true);
    assert.ok(leftLedge.vy < -rules.fastFallSpeed);

    const rising = held => {
        const body = newRunnerBody();
        for (let tick = 0; tick < 20; tick++) advanceRunnerBody(body, level, { jump: tick === 0, jumpHeld: held });
        return body.y;
    };
    assert.ok(rising(true) > rising(false) + 25);

    const landing = { ...newRunnerBody(), surface: null, jumps: 2, coyote: 0, y: 6, vy: -420 };
    advanceRunnerBody(landing, level, { jump: true });
    assert.equal(landing.surface, 'ground');
    assert.ok(landing.landingSpeed > 420);
    advanceRunnerBody(landing, level, {});
    assert.equal(landing.launched, true);
    assert.equal(landing.jumps, 1);
});

test('Ultimate moving floor carries the body and a missed gap ends the run', () => {
    const lift = { id: 135, y: 44, previousY: 40 };
    const body = { ...newRunnerBody(), surface: null, coyote: 0, y: 45, vy: -320 };
    advanceRunnerBody(body, [lift], {});
    assert.equal(body.surface, 135);
    assert.equal(body.y, 44);
    advanceRunnerBody(body, [{ ...lift, y: 49 }], {});
    assert.equal(body.y, 49);
    advanceRunnerBody(body, level, {});
    assert.equal(body.surface, null);

    const model = new RunnerUltimateModel(1);
    model.course = [{ anchor: 120, hazards: [], pickups: [], gap: { x: 30, w: 300 }, platform: null }];
    model.nextEncounter = Infinity;
    step(model, { jump: true, duck: true });
    while (model.status === 'running' && model.tick < 100) step(model, {});
    assert.equal(model.endReason, 'fall');
    assert.equal(model.passed, 0);
});

test('Ultimate swept collision requires overlap on both axes at the same instant', () => {
    const a = { x: 0, y: 0, w: 3, h: 3 };
    const b = { x: 14, y: 0, w: 3, h: 3 };
    assert.equal(sweptOverlap(a, { ...a, x: 24 }, b, b), true);
    assert.equal(sweptOverlap(a, { ...a, x: 24, y: 24 }, b, b), false);
    assert.equal(sweptOverlap(a, a, { ...b, x: 3 }, { ...b, x: 3 }), false);
});

test('Ultimate constructs traversable seeded encounters across the entire speed range', () => {
    const patterns = new Set();
    for (let seed = 0; seed < 1000; seed++) {
        let tick = rules.leadTicks;
        let previous;
        const rng = seededRandom(Math.imul(seed, 0x9e3779b1));
        for (let count = 0; count < 100; count++) {
            const encounter = nextRunnerEncounter(tick, rng, previous);
            assert.ok(canTraverse(encounter, encounter.witnessOffset), `seed ${seed} at tick ${tick}`);
            patterns.add(encounter.kind);
            previous = encounter.kind;
            const later = nextEncounterTick(tick, rng, encounter.kind, count + 1);
            assert.ok(later - tick >= (encounter.kind === 'double-gap' ? 89 : 46));
            assert.ok(later - tick <= 155);
            tick = later;
        }
    }
    assert.deepEqual([...patterns].sort(), [...Object.keys(chains), 'canopy', 'cart', 'charge', 'convoy', 'crate', 'double-gap',
        'drop', 'hurdles', 'lift', 'overhead', 'pair', 'pit', 'pounce', 'swing', 'triple', 'tunnel'].sort());
});

test('Ultimate completes twelve seeded courses with the generated paths and bounded active objects', () => {
    for (let seed = 1; seed <= 12; seed++) {
        const model = new RunnerUltimateModel(seed * 1379);
        step(model, { jump: true });
        while (model.status === 'running') {
            const next = model.tick + 1;
            const encounter = model.course.findLast(entry => entry.anchor <= next + 18);
            const offset = (seed % 5) - 2;
            step(model, encounter ? encounterInput(encounter, next, encounter.witnessOffset + offset) : {});
            assert.ok(model.course.length <= 5);
        }
        assert.equal(model.endReason, 'time-limit', `seed ${seed}`);
        assert.equal(model.tick, rules.maxTicks);
        assert.equal(model.score, Math.floor(model.distance / 10) + model.scoring.bonus);
        assert.ok(model.passed > 2700);
        assert.ok(model.scoring.pickups > 1800);
    }
});

test('Ultimate caps and expires combo multipliers without scaling distance points', () => {
    const score = new RunnerUltimateScore();
    for (let tick = 1; tick <= 12; tick++) {
        score.advance(tick);
        score.award('pickups', 25, tick);
    }
    assert.equal(score.pickups, 12);
    assert.equal(score.peak, rules.maxCombo);
    assert.equal(score.total(100), (36 + 4 * 8) * 25 + 10);
    score.advance(12 + rules.comboTicks);
    assert.equal(score.combo, 0);
    score.award('nearMisses', 10, 12 + rules.comboTicks);
    assert.deepEqual(score.rewards, [{ kind: 'nearMisses', points: 10 }]);
});

test('Ultimate awards a narrow pass once, after clearance, and never for a collision', () => {
    const model = new RunnerUltimateModel(12);
    model.nextEncounter = Infinity;
    const hazard = { x: 95, y: 39, w: 45, h: 30, anchor: 16, appearance: 'pendant', response: 'duck' };
    model.course = [{ anchor: 16, hazards: [hazard], pickups: [], gap: null, platform: null }];
    step(model, { jump: true, duck: true });
    while (model.tick < 30) step(model, { duck: true });
    assert.equal(model.passed, 1);
    assert.equal(model.scoring.nearMisses, 1);
    for (let tick = 30; tick < 60; tick++) step(model, {});
    assert.equal(model.scoring.nearMisses, 1);

    const collision = new RunnerUltimateModel(12);
    collision.nextEncounter = Infinity;
    collision.course = [{ anchor: 16, hazards: [{ ...hazard, scored: false, clearance: undefined }], pickups: [] }];
    step(collision, { jump: true, duck: true });
    while (collision.status === 'running' && collision.tick < 60) step(collision, {});
    assert.equal(collision.endReason, 'collision');
    assert.equal(collision.scoring.bonus, 0);
});

test('Ultimate replay records a distinct fast-fall bit and exactly reproduces terminal score', () => {
    const model = new RunnerUltimateModel(12);
    const recording = new RunnerUltimateReplay(model.seed, 'zohre');
    for (let tick = 0; model.status !== 'over' && tick < 900; tick++) {
        const input = ultimateInput({ jump: tick === 0 || tick === 9, jumpHeld: tick < 18, duck: tick === 18 }, model.grounded);
        recording.record(input);
        step(model, input);
    }
    const replay = recording.payload();
    assert.equal(model.status, 'over');
    assert.ok(validUltimateReplay(replay));
    assert.ok(replay.transitions.some(entry => entry.mask & 8));
    const playback = playUltimateReplay(replay);
    const watched = new RunnerUltimateModel(replay.seed);
    while (watched.tick < playback.ticks) step(watched, playback.inputAt(watched.tick));
    assert.equal(watched.tick, model.tick);
    assert.equal(watched.score, model.score);
    assert.deepEqual(watched.snapshot(), model.snapshot());
    assert.equal(watched.endReason, model.endReason);

    for (const invalid of [{ rulesVersion: 'cafe-runner-v2' }, { schemaVersion: 1 }, { seed: -1 },
        { tickRate: 30 }, { transitions: [{ tick: 0, mask: 13 }] },
        { transitions: [{ tick: 0, mask: 1 }, { tick: 0, mask: 8 }] },
        { transitions: [{ tick: 0, mask: 1 }, { tick: replay.ticks, mask: 0 }] }]) {
        assert.equal(playUltimateReplay({ ...replay, ...invalid }), null);
    }
});

test('ten pressure levels compress cadence with explicit recovery and no impossible rapid jumps', () => {
    const levels = new Set();
    let previous = Infinity;
    for (let tick = 0; tick < rules.maxTicks; tick++) {
        const { level, interval, spread } = ultimatePressure(tick);
        levels.add(level);
        assert.ok(interval + spread <= previous);
        previous = interval + spread;
    }
    assert.equal(levels.size, 10);
    assert.ok(previous <= 50);
    assert.equal(nextEncounterTick(30000, () => 0, 'crate', 9) - 30000, 68);
    assert.equal(nextEncounterTick(30000, () => 0, 'double-gap') - 30000, 89);
});

test('both lessons use Ultimate physics and isolate one obstacle', () => {
    for (const action of ['jump', 'duck']) {
        for (const correct of [false, true]) {
            const model = new RunnerUltimateModel(0, action);
            assert.equal(model.course.length, 1);
            const encounter = model.course[0];
            assert.equal(encounter.hazards[0].response, action);
            for (let tick = 1; tick <= 100; tick++) step(model, correct ? encounterInput(encounter, tick) : {});
            assert.equal(model.passed, Number(correct));
            assert.equal(model.status, correct ? 'running' : 'over');
            assert.equal(model.scoring.pickups, 0);
        }
    }
});

test('a full seeded Ultimate recording covers the long gaps, moving props and both attackers', () => {
    const model = new RunnerUltimateModel(164);
    const recording = new RunnerUltimateReplay(model.seed, 'helia');
    const props = new Set(), attackers = new Set();
    let gaps = 0;
    while (model.status !== 'over') {
        const tick = model.tick + 1;
        const e = model.course.findLast(entry => entry.anchor <= tick + 18);
        if (e?.anchor === tick) {
            for (const h of e.hazards) {
                props.add(h.appearance);
                if (h.attacker) attackers.add(h.attacker);
            }
            if (e.gap?.double) gaps++;
        }
        const input = e ? encounterInput(e, tick, e.witnessOffset) : { jump: tick === 1 };
        recording.record(input);
        step(model, input);
    }
    assert.equal(model.endReason, 'time-limit');
    assert.ok(gaps > 30);
    assert.equal(props.size, 21);
    assert.deepEqual(attackers, new Set(rules.attackers));
    const replay = recording.payload();
    assert.equal(playUltimateReplay({ ...replay, rulesVersion: 'demian-runner-ultimate-v1' }), null);
    const player = playUltimateReplay(replay);
    const watched = new RunnerUltimateModel(replay.seed);
    for (let i = 0; i < player.ticks; i++) step(watched, player.inputAt(i));
    assert.deepEqual([watched.tick, watched.score, watched.passed], [rules.maxTicks, model.score, model.passed]);
    assert.deepEqual(watched.snapshot(), model.snapshot());
});

test('every compound course has five verified input timings through the final hazard before handoff', () => {
    for (const anchor of [4500, 36000]) {
        for (const [kind, course] of Object.entries(chains)) {
            const encounter = buildChain({ anchor, kind, hazards: [], pickups: [] }, course, ultimateDistance);
            for (let offset = -2; offset <= 2; offset++) {
                assert.ok(canTraverse(encounter, offset), kind + ' at ' + anchor + ' with offset ' + offset);
            }
        }
    }
});

test('green gates demand an upright stride and the new chains distinguish hops, air jumps and fast drops', () => {
    const attempt = (kind, change) => {
        const model = new RunnerUltimateModel(1);
        model.status = 'running';
        model.tick = 10000;
        const entry = buildChain({ anchor: 10030, kind, hazards: [], pickups: [] }, chains[kind], ultimateDistance);
        model.course = [entry];
        model.nextEncounter = Infinity;
        for (let t = -29; t < 84 && model.status === 'running'; t++) {
            const keys = change(encounterInput(entry, entry.anchor + t), t);
            step(model, ultimateInput({ ...keys, duck: keys.duck || keys.fastFall }, model.grounded));
        }
        return model;
    };
    for (const kind of ['passage', 'hop', 'vault', 'plunge', 'spring', 'airlock', 'switchback', 'rhythm', 'skyline']) {
        const clean = attempt(kind, input => input);
        assert.equal(clean.status, 'running', kind);
        assert.equal(clean.passed, chains[kind].sequence.length);
    }
    assert.equal(attempt('passage', () => ({ duck: true })).hitObstacle.response, 'run');
    assert.equal(attempt('passage', (_, t) => ({ jump: t === -7 })).hitObstacle.response, 'run');
    assert.equal(attempt('hop', keys => ({ ...keys, jumpHeld: true })).hitObstacle.appearance, 'awning');
    assert.equal(attempt('vault', (keys, t) => t === 2 ? {} : keys).hitObstacle.appearance, 'stack');
    assert.equal(attempt('plunge', (keys, t) => t > 9 ? {} : keys).hitObstacle.appearance, 'shutter');
});
