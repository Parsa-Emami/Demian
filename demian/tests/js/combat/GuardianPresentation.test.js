import test from 'node:test';
import assert from 'node:assert/strict';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import { CLOCKWORK_GUARDIAN, GUARDIAN_TIMING } from '../../../resources/js/game/combat/ClockworkGuardian.js';
import { guardianMusicFrame } from '../../../resources/js/game/games/boss-arena/GuardianAudio.js';
import { GUARDIAN_OUTRO_TICKS, guardianPresentation } from '../../../resources/js/game/games/boss-arena/GuardianPresentation.js';

import { duelCamera } from '../../../resources/js/game/games/boss-arena/BossArenaRenderer.js';

test('portrait duels keep both fighters and the intervening attack lane visible at all separations', () => {
    for (const [width, height] of [[320, 568], [390, 844], [768, 1024]]) {
        for (let a = 36; a <= 764; a += 8) for (let b = 36; b <= 764; b += 8) {
            const { scale, left } = duelCamera(width, height, a, b, false);
            assert.ok(left + (Math.min(a, b) - 74) * scale >= -.001);
            assert.ok(left + (Math.max(a, b) + 74) * scale <= width + .001);
            assert.ok(scale * 180 < height / 2);
        }
        assert.ok(duelCamera(width, height, 255, 545, false).scale > width / 470);
        assert.equal(duelCamera(width, height, 300, 410, true).scale, width / 800);
    }
    assert.equal(duelCamera(1280, 800, 255, 545, false).scale, 1.6);
});

test('each Guardian attack shows its own contact pose on the first active tick in either direction', () => {
    const model = new CombatSimulation({ seed: 15 });
    const expected = ['punch', 'slam', 'ratchet', 'governor', 'governor', 'ratchet'];
    const impact = ['punch', 'slam', 'ratchet', 'governor', 'slam', 'punch'];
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
                clip: 'contact', frame: impact[index] + '-active', facing: direction, lean: 0, scaleY: 1,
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

test('portrait plate holds its lighting through zoom and is rebuilt on viewport or art change', async () => {
    const { default: BossArenaRenderer } = await import('../../../resources/js/game/games/boss-arena/BossArenaRenderer.js');
    const paints = [], copies = [];
    const ink = {
        drawImage(...args) { paints.push(args); }, createLinearGradient() { return { addColorStop() {} }; }, fillRect() {},
    };
    const canvas = { getContext: () => ink };
    const ctx = {
        canvas: { ownerDocument: { createElement: () => canvas } },
        drawImage(source) { copies.push(source); },
    };
    const renderer = new BossArenaRenderer({}, { background: {} });
    const draw = (width, scale) => renderer.drawStage(ctx, width, 844, 548.6, 725.84, scale, true, false);
    draw(390, .82);
    draw(390, 1.22);
    assert.equal(paints.length, 1);
    assert.equal(copies.length, 2);
    assert.equal(canvas.width, 390);
    assert.ok(canvas.height <= 844);
    draw(360, .6);
    renderer.art.background = {};
    draw(360, .6);
    assert.equal(paints.length, 3);
    assert.equal(paints[2][0], renderer.art.background);
});
