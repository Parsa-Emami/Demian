import test from 'node:test';
import assert from 'node:assert/strict';
import { canalOffset, drawCanal } from '../../../resources/js/game/games/dino-run/Canal.js';
import { drawArcadeVault } from '../../../resources/js/game/games/dino-run/ArcadeVault.js';
import { paneCast } from '../../../resources/js/game/games/dino-run/PrismLight.js';
import { dappledShade, waystoneSetting } from '../../../resources/js/game/games/open-world/render/Marquetry.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

function paint(t) {
    const tiles = [], draws = [], clips = [], transforms = [];
    const ownerDocument = { createElement() {
        const canvas = { getContext: () => ink };
        tiles.push(canvas);
        return canvas;
    } };
    const ink = new Proxy({ canvas: { ownerDocument }, globalAlpha: 1,
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        drawImage: (surface, ...dims) => draws.push([surface, ...dims]),
        rect: (...coords) => clips.push(coords),
        transform: (...args) => transforms.push(args),
    }, { get: (o, k) => o[k] ?? (() => {}) });
    const previous = globalThis.Path2D;
    globalThis.Path2D = class {};
    t.after(() => {
        if (previous) globalThis.Path2D = previous;
        else delete globalThis.Path2D;
        for (const key of ['motion', 'shadows', 'reflection', 'volumetric']) setRallyEffect(key, true);
    });
    return { ink, tiles, draws, clips, transforms };
}

test('river architecture moves behind arches at 18 percent with seamless edges and stops on request', t => {
    const { ink, draws, tiles } = paint(t);
    assert.equal(canalOffset(100, 2, false), -36);
    assert.equal(canalOffset(100, 2, true), 0);
    assert.equal(canalOffset(Number.NaN, 2, false), 0);
    for (const speed of [0, 123.1, 2066.666, 2066.667, 800000]) {
        draws.length = 0;
        drawCanal(ink, 900, 12, 123, { distance: speed }, {});
        assert.ok(draws[0][1] <= 0 && draws.at(-1)[1] + draws.at(-1)[3] >= 900);
        for (let i = 1; i < draws.length; i++) assert.equal(draws[i - 1][1] + draws[i - 1][3], draws[i][1]);
        assert.ok(draws.every(([, x, y, w, h]) => Number.isFinite(x) && y > 12 && w > 0 && y + h === 135));
    }
    assert.equal(tiles.length, 1);
    setRallyEffect('motion', false);
    setRallyEffect('reflection', false);
    draws.length = 0;
    drawCanal(ink, 900, 12, 123, { distance: 495 }, {});
    assert.equal(draws[0][1], 0);
    assert.equal(tiles.length, 2);
});

test('panels preserve a four unit clearance around hazards and fall back on low quality', t => {
    const { ink, clips, tiles } = paint(t);
    const game = { ground: 400, width: 390, height: 844, scale: 1, shift: 0, environment: { cinema: true, tier: 'high' } };
    const frame = { distance: 14, gaps: [{ x: 180, w: 70 }] };
    drawArcadeVault(ink, game, frame);
    assert.deepEqual(clips, [[0,421,178,423],[252,421,138,423]]);
    assert.equal(tiles.length, 2);
    drawArcadeVault(ink, game, frame);
    assert.equal(tiles.length, 2);
    game.environment.tier = 'performance';
    drawArcadeVault(ink, game, frame);
    assert.equal(tiles.length, 3);
});

test('pane lights reuse two color plates and lock parallax in reduced motion', t => {
    const { ink, tiles, draws, transforms } = paint(t);
    for (const px of [40, 120, 230]) paneCast(ink, px, 290, 390, .4, true);
    assert.equal(tiles.length, 2);
    assert.equal(draws.length, 6);
    assert.deepEqual(transforms[0], transforms[2]);
    paneCast(ink, 40, 290, 390, .4, false);
    assert.notDeepEqual(transforms[0], transforms.at(-1));
    setRallyEffect('volumetric', false);
    paneCast(ink, 40, 290, 390, .4, false);
    assert.equal(draws.length, 8);
});

test('Open World reuses one branch and one brass inlay across viewpoints and respects shadows', t => {
    const { ink, tiles, draws } = paint(t);
    waystoneSetting(ink, 18, true, 5);
    assert.equal(tiles.length, 0);
    for (let i = 0; i < 60; i++) {
        dappledShade(ink, i, i, 36, 7, i / 60, false);
        waystoneSetting(ink, 70, false, i / 60);
    }
    assert.deepEqual(tiles.map(c => [c.width, c.height]), [[336, 196], [384, 384]]);
    const before = draws.length;
    setRallyEffect('shadows', false);
    dappledShade(ink, 42, 21, 60, 7, 1, false);
    assert.equal(draws.length, before);
});
