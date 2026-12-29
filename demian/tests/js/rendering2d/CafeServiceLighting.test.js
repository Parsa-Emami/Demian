import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceCounters } from '../../../resources/js/game/games/cafe-rush/ServiceCounter.js';
import { circuitTrim } from '../../../resources/js/game/games/after-hours/CircuitTrim.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

function drawing() {
    const tiles = [], draws = [], light = [];
    const gradient = () => ({ addColorStop() {} });
    const pen = { createLinearGradient: gradient, createRadialGradient: gradient };
    for (const op of ['translate','rotate','beginPath','roundRect','arc','ellipse','fill','stroke','moveTo','lineTo','fillRect']) {
        pen[op] = () => {};
    }
    const ownerDocument = { createElement() {
        const tile = { getContext: () => pen };
        tiles.push(tile);
        return tile;
    } };
    const stack = [];
    const ctx = { ...pen, canvas: { ownerDocument }, globalAlpha: 1,
        save() { stack.push(this.globalAlpha); },
        restore() { this.globalAlpha = stack.pop(); },
        drawImage(...args) { draws.push(args); },
        translate(...args) { light.push(args); },
        scale() {}, transform() {}, setLineDash() {}, quadraticCurveTo() {}, bezierCurveTo() {} };
    return { ctx, draws, tiles, stack, light };
}

test('counter art stays in the cafe, responds to camera and settings, and only bakes twice', t => {
    const { ctx, draws, tiles, stack, light } = drawing();
    let pan = 0;
    const camera = { pixelsPerUnit: 20, viewportWidth: 390, viewportHeight: 844,
        worldToScreen: ({ x, z }) => ({ x: 195 + 20 * x + pan, y: 422 + 20 * (z + 29) }) };
    const paint = (time, reduced = false, quality = 'high') => {
        draws.length = light.length = 0;
        serviceCounters(ctx, camera, quality, reduced, time);
        assert.deepEqual(stack, []);
        return [...light];
    };
    t.after(() => { for (const key of ['grade', 'motion', 'normals', 'shadows']) setRallyEffect(key, true); });
    setRallyEffect('shadows', false);
    paint(0, false, 'performance');
    setRallyEffect('grade', false);
    paint(1);
    setRallyEffect('grade', true);
    setRallyEffect('normals', false);
    paint(2);
    setRallyEffect('normals', true);
    pan = 400;
    paint(3);
    assert.equal(tiles.length, 0);
    pan = 0;
    const first = paint(1);
    assert.equal(draws.length, 2);
    assert.equal(tiles.length, 2);
    assert.deepEqual(draws.map(row => row[0]), tiles);
    const oldX = draws.map(row => row[1]);
    assert.notDeepEqual(paint(2), first);
    pan = 6;
    paint(2);
    assert.deepEqual(draws.map(row => row[1]), oldX.map(x => x + 6));
    const still = paint(1, true);
    assert.deepEqual(paint(2, true), still);
    setRallyEffect('motion', false);
    assert.deepEqual(paint(4), still);
    assert.equal(tiles.length, 2);
    assert.equal(tiles.reduce((sum, tile) => sum + tile.width * tile.height, 0), 160 * (360 + 256));
});

test('circuit relays cache separate live and disconnected lenses with an unlit fallback', t => {
    const { ctx, tiles, draws, stack } = drawing();
    const paint = (off, cinema, quality = 'high') => {
        draws.length = 0;
        circuitTrim(ctx, { x: 0, y: 0, width: 580, height: 390 }, 20, off, quality, 0, cinema);
        assert.deepEqual(stack, []);
    };
    paint(false, false);
    paint(false, true, 'performance');
    assert.equal(tiles.length, 0);
    for (const off of [false, true, false]) {
        paint(off, true);
        assert.equal(draws.length, 4);
        assert.ok(draws.every(row => row[0] === tiles[Number(off)]));
    }
    assert.equal(tiles.length, 2);
    assert.equal(tiles.reduce((sum, tile) => sum + tile.width * tile.height, 0), 32768);
    t.after(() => setRallyEffect('normals', true));
    setRallyEffect('normals', false);
    paint(false, true);
    assert.equal(draws.length, 0);
});

test('Save Data disables detailed service equipment and circuit trim even on a high tier', t => {
    const { ctx, tiles, draws } = drawing();
    const connection = Object.getOwnPropertyDescriptor(navigator, 'connection');
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
    t.after(() => {
        if (connection) Object.defineProperty(navigator, 'connection', connection);
        else delete navigator.connection;
    });
    circuitTrim(ctx, { x: 0, y: 0, width: 580, height: 390 }, 20, false, 'high', 2, true);
    serviceCounters(ctx, { pixelsPerUnit: 20 }, 'high', false, 2);
    assert.equal(tiles.length, 0);
    assert.equal(draws.length, 0);
});
