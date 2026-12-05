import test from 'node:test';
import assert from 'node:assert/strict';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import { CLOCKWORK_GUARDIAN, GUARDIAN_TIMING } from '../../../resources/js/game/combat/ClockworkGuardian.js';
import { guardianMusicFrame } from '../../../resources/js/game/games/boss-arena/GuardianAudio.js';
import { GUARDIAN_OUTRO_TICKS, guardianPresentation } from '../../../resources/js/game/games/boss-arena/GuardianPresentation.js';

test('each Guardian attack shows its own contact pose on the first active tick in either direction', () => {
    const model = new CombatSimulation({ seed: 15 });
    const expected = ['punch', 'slam', 'ratchet', 'governor'];
    for (const [index, pattern] of CLOCKWORK_GUARDIAN.patterns.entries()) {
        for (const direction of [-1, 1]) {
            const startedAt = 160;
            const windup = pattern.windup + 10;
            model.boss.facing = -direction;
            model.boss.attack = { pattern, direction, startedAt, windup };
            model.tick = startedAt + windup - 1;
            assert.equal(guardianPresentation(model, model.tick + .99, 0, false).frame, expected[index] + '-windup');
            model.tick++;
            const contact = guardianPresentation(model, model.tick, 0, true);
            assert.deepEqual(contact, {
                clip: 'contact', frame: expected[index] + '-active', facing: direction, lean: 0, scaleY: 1,
            });
            model.tick += pattern.active;
            assert.equal(guardianPresentation(model, model.tick, 0, false).clip, 'recovery');
        }
    }
});

test('Guardian opening, phase change and shutdown use ordered grounded poses with a stable reduced-motion end', () => {
    const model = new CombatSimulation({ seed: 15 });
    const sample = (tick, outro = 0, reduced = false) => {
        model.tick = tick;
        return guardianPresentation(model, tick, outro, reduced);
    };

    assert.equal(sample(0).frame, 'power-up');
    assert.equal(sample(25).frame, 'ready');
    assert.equal(sample(GUARDIAN_TIMING.opening).clip, 'idle');
    model.boss.phaseUntil = 200 + GUARDIAN_TIMING.phaseChange;
    assert.equal(sample(200).frame, 'recovery');
    assert.equal(sample(226).frame, 'power-up');
    assert.equal(sample(263).frame, 'ready');
    assert.equal(sample(model.boss.phaseUntil).clip, 'idle');

    model.boss.hp = 0;
    assert.equal(sample(400).frame, 'stagger');
    assert.equal(sample(400, 15).frame, 'collapse');
    assert.equal(sample(400, GUARDIAN_OUTRO_TICKS).frame, 'defeat');
    assert.deepEqual(sample(400, 0, true), { clip: 'shutdown', frame: 'defeat', facing: -1, lean: 0, scaleY: 1 });
});

test('the original Guardian score repeats at a phrase boundary and gains intensity across phases', () => {
    const first = guardianMusicFrame(1, 0);
    const second = guardianMusicFrame(2, 0);
    const third = guardianMusicFrame(3, 0);
    assert.deepEqual(guardianMusicFrame(1, 8), first);
    assert.notEqual(guardianMusicFrame(1, 1).leadHz, first.leadHz);
    assert.ok(first.beatSeconds > second.beatSeconds && second.beatSeconds > third.beatSeconds);
    assert.ok(third.leadHz > first.leadHz);
});
