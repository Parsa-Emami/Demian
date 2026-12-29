import assert from 'node:assert/strict';
import test from 'node:test';
import DinoRunGame from '../../../resources/js/game/games/dino-run/DinoRunGame.js';
import RunnerUltimateModel from '../../../resources/js/game/games/dino-run/RunnerUltimateModel.js';
import { ULTIMATE_RULES, ultimateDistance } from '../../../resources/js/game/games/dino-run/RunnerUltimateRules.js';

test('runner updates only changed HUD fields, including active threat and timer transitions', () => {
    const game = new DinoRunGame();
    const writes = [];
    const track = name => new Proxy({}, {
        set(node, field, value) {
            writes.push(name + '.' + field);
            node[field] = value;
            return true;
        },
    });
    for (const name of ['hud', 'ready', 'scoreNode', 'bestNode', 'timeNode', 'passedNode', 'threat',
        'waveNode', 'distanceNode', 'pickupsNode', 'comboNode', 'comboTimer']) game[name] = track(name);
    game.ultimateHud = {};
    game.threat.dataset = track('dataset');
    game.updateHud();
    writes.length = 0;
    game.updateHud();
    assert.deepEqual(writes, []);

    game.model = new RunnerUltimateModel(1, 'jump');
    game.model.scoring.award('pickups', 25, 0);
    game.updateHud();
    assert.equal(game.ready.hidden, true);
    assert.equal(game.hud.hidden, false);
    assert.equal(game.threat.hidden, false);
    assert.equal(game.threat.dataset.response, 'jump');
    assert.equal(game.comboTimer.value, ULTIMATE_RULES.comboTicks);
    assert.equal(game.comboNode.textContent, '×۱');
    writes.length = 0;
    game.updateHud();
    assert.deepEqual(writes, []);
    game.model.tick++;
    game.updateHud();
    assert.deepEqual(writes, ['comboTimer.value']);
    game.model.course[0].hazards[0].scored = true;
    game.model.tick = ULTIMATE_RULES.comboTicks;
    game.model.scoring.advance(game.model.tick);
    game.updateHud();
    assert.equal(game.comboTimer.value, 0);
    assert.equal(game.comboNode.textContent, '—');
    assert.equal(game.threat.hidden, true);
});

test('runner snapshots retain ordered, interpolated, independent draw data across encounters', () => {
    const model = new RunnerUltimateModel(164);
    model.tick = 10;
    model.previousY = 4;
    model.body.y = 16;
    const cart = { appearance: 'cart', x: 120, y: 0, w: 46, h: 39, anchor: 10 };
    const crate = { ...cart, x: 260, appearance: 'coffee-crate' };
    const gap = { x: 170, w: 70 };
    const platform = { x: 180, y: 20, w: 32, travel: 32, anchor: 9 };
    model.course = [
        { hazards: [cart], pickups: [{ x: 100 }, { x: 135, collected: true }] },
        { hazards: [], gap, platform, pickups: [] },
        { hazards: [crate], pickups: [{ x: 255 }] },
    ];
    const distance = ultimateDistance(9) + (ultimateDistance(10) - ultimateDistance(9)) * .25;
    const x = world => ULTIMATE_RULES.playerX + world - distance;
    const expected = {
        distance, y: 7,
        obstacles: [{ ...cart, x: x(120.75) }, { ...crate, x: x(260) }],
        gaps: [{ ...gap, x: x(170) }],
        platforms: [{ ...platform, x: x(180), y: 20.25 }],
        pickups: [{ x: x(100) }, { x: x(255) }],
    };
    const frame = model.snapshot(.25);
    assert.deepEqual(frame, expected);
    assert.deepEqual(model.snapshot(-1), model.snapshot(0));
    assert.deepEqual(model.snapshot(2), model.snapshot(1));
    for (const list of [frame.obstacles, frame.gaps, frame.platforms, frame.pickups]) list[0].x = -1;
    assert.deepEqual(model.snapshot(.25), expected);
});
