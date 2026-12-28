import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCKWORK_GUARDIAN } from '../../../resources/js/game/combat/ClockworkGuardian.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';
import { LanternTrial, Trial } from '../../../resources/js/game/games/boss-arena/LanternTrial.js';
import { techniques } from '../../../resources/js/game/games/boss-arena/LanternPresentation.js';
import { courtLighting, guardianLighting, paintBolt, trialLighting } from '../../../resources/js/game/games/boss-arena/CourtLighting.js';

const stage = { finish: { mode: 'cinema' }, quality: { quality: 'high' } };

function canvas() {
    const calls = [];
    const gradient = { addColorStop() {} };
    const ctx = { calls, globalAlpha: 1, createRadialGradient: () => gradient };
    const stack = [];
    ctx.save = () => stack.push(ctx.globalAlpha);
    ctx.restore = () => { ctx.globalAlpha = stack.pop(); };
    for (const method of ['beginPath', 'stroke', 'arc', 'ellipse', 'fill', 'fillRect', 'rect', 'moveTo',
        'lineTo', 'scale', 'translate', 'createLinearGradient']) {
        ctx[method] = (...args) => {
            assert.ok(args.every(Number.isFinite));
            assert.ok(ctx.globalAlpha > 0 && ctx.globalAlpha <= 1);
            calls.push([method, ...args]);
            if (method === 'createLinearGradient') return gradient;
        };
    }
    return ctx;
}

test('each court has a stable, distinct crest, with the classic path for ungraded and light profiles', () => {
    const courts = techniques.map((_, id) => courtLighting(stage, id));
    assert.equal(new Set(courts.map(court => court.crest)).size, 10);
    for (const [id, court] of courts.entries()) assert.equal(courtLighting(stage, id), court);
    assert.equal(courtLighting({}, 1), null);
    assert.equal(courtLighting({ finish: { mode: 'classic' } }, 1), null);
    assert.equal(courtLighting({ ...stage, quality: { quality: 'performance' } }, 1), null);
    try {
        setRallyEffect('grade', false);
        assert.equal(courtLighting(stage, 1), null);
    } finally {
        setRallyEffect('grade', true);
    }
});

test('both Guardian facings charge, strike, recover and expire on the attack clock without retained effects', () => {
    for (const direction of [-1, 1]) for (const pattern of CLOCKWORK_GUARDIAN.patterns) {
        const windup = pattern.windup + 5;
        const attack = Object.freeze({ direction, pattern, windup, startedAt: 56 });
        const boss = Object.freeze({ hp: 50, attack });
        const sample = age => {
            const ctx = canvas();
            guardianLighting(ctx, courtLighting(stage, 1), boss, 600, attack.startedAt + age);
            assert.equal(ctx.globalAlpha, 1);
            return ctx.calls.filter(([name]) => name === 'arc' || name === 'ellipse').map(([name]) => name);
        };
        assert.deepEqual(sample(windup - 1), ['arc']);
        assert.deepEqual(sample(windup), ['arc', 'ellipse']);
        assert.deepEqual(sample(windup + pattern.active), ['ellipse']);
        assert.deepEqual(sample(windup + pattern.active + pattern.recovery), []);
    }
});

test('court lights follow the airborne body and second twin, ignore the decoy and reset on retry', () => {
    for (const id of techniques.keys()) {
        const t = new LanternTrial();
        const court = courtLighting(stage, id);
        const sample = () => {
            const ctx = canvas();
            const before = { ...t };
            trialLighting(ctx, court, t);
            assert.deepEqual({ ...t }, before);
            assert.equal(ctx.globalAlpha, 1);
            return ctx.calls.filter(([name]) => name === 'translate');
        };
        t.start(Trial.Arena, 0, 1, 271, id);
        t.prepare();
        t.fight();
        const body = ['translate', t.enemy, -46 - t.enemyY];
        const mirror = ['translate', 800 - t.enemy, -46 - t.enemyY];
        assert.deepEqual(sample(), t.twin() ? [body, mirror] : [body]);
        while (t.warning) t.fight();
        assert.equal(sample().length, t.twin() ? 2 : 1);
        t.start(Trial.Arena, 1, 1, 271, id);
        assert.deepEqual(sample(), []);
    }
});

test('low and high bolts keep opposite headings and exact anchors without motion trails in either motion override', () => {
    const shot = (facing, low, reduced) => {
        const ctx = canvas();
        paintBolt(ctx, courtLighting(stage, 8), 313, low ? -18 : -83, facing, reduced);
        assert.deepEqual(ctx.calls[0], ['translate', 313, low ? -18 : -83]);
        assert.deepEqual(ctx.calls[1], ['scale', facing, 1]);
        assert.ok(ctx.calls.some(([name]) => name === 'arc'));
        return ctx.calls.some(([name]) => name === 'createLinearGradient');
    };
    assert.equal(shot(1, true, false), true);
    assert.equal(shot(-1, false, true), false);
    try {
        setRallyEffect('motion', false);
        assert.equal(shot(1, true, false), false);
    } finally {
        setRallyEffect('motion', true);
    }
});
