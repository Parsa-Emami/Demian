import test from 'node:test';
import assert from 'node:assert/strict';
import { strikePose, paintImpact, paintSlash } from '../../../resources/js/game/games/boss-arena/StrikePresentation.js';
import { COMBAT_MOVES } from '../../../resources/js/game/combat/CombatRules.js';

test('lean is mirrored and follows the exact rule windows with no residual displacement', () => {
    for (const move of Object.values(COMBAT_MOVES)) for (const direction of [-1, 1]) {
        const attack = Object.freeze({ direction, move, startedAt: 12 });
        const at = age => strikePose(attack, 12 + age, false);
        assert.equal(at(-1), 0);
        assert.ok(at(move.windup / 2) * direction < 0);
        assert.ok(at(move.windup + move.active / 2) * direction > 0);
        assert.equal(at(move.windup + move.active + move.recovery), 0);
        assert.equal(strikePose(attack, 13, true), 0);
    }
    assert.equal(strikePose(null, 12, false), 0);
});

test('a swing is distinct from confirmed contact and never causes an impact burst on a miss', () => {
    const event = { type: 'slash', direction: -1, reach: 68, x: 80, y: 30 };
    let fills = 0, depth = 0;
    const ctx = new Proxy({ save() { depth++; }, restore() { depth--; }, fill() { fills++; } },
        { get: (target, key) => target[key] ?? (() => {}) });
    paintSlash(ctx, event, 0, false);
    paintSlash(ctx, event, 9, false);
    paintImpact(ctx, event, 1, false);
    assert.equal(fills, 1);
    const contact = { ...event, type: 'boss-hit' };
    paintImpact(ctx, contact, 0, true);
    paintImpact(ctx, contact, 0, false);
    paintImpact(ctx, contact, 12, false);
    assert.equal(fills, 2);
    assert.equal(depth, 0);
});

test('both outcome clips reach the final exposure while game and replay ticks stay frozen', async () => {
    const { default: Animation } = await import('../../../resources/js/game/combat/CombatReferenceAnimation.js');
    const { REFERENCE_CLIPS, frameDurations } = await import('../../../resources/js/game/combat/CombatReferenceContract.js');
    for (const id of ['victory', 'defeat']) {
        const durations = frameDurations(REFERENCE_CLIPS[id]);
        const clip = { durations, ticks: durations.reduce((a, b) => a + b), frames: durations.map((_, i) => [i]) };
        const animation = new Animation({ clips: { right: { [id]: clip } }, images: {} });
        animation.id = id;
        const exposed = new Set(Array.from({ length: 37 }, (_, i) => animation.sample(i / 36).frame));
        assert.equal(exposed.size, durations.length);
        assert.equal(animation.sample(1).frame, durations.length - 1);
        assert.equal(animation.elapsed, 0);
    }
});
