import test from 'node:test';
import assert from 'node:assert/strict';
import { drawCourtPlate, ARENA_CLEAR } from '../../../resources/js/game/games/boss-arena/CourtPlate.js';

function fixture(available = true) {
    const screen = [], cached = [];
    const ink = {
        fillRect(...rect) { cached.push([this.fillStyle, ...rect]); },
        drawImage(...args) { cached.push(args); },
        isContextLost() { return this.lost; },
    };
    const plate = {
        getContext: () => available ? ink : null,
        addEventListener(type, fn) { if (type === 'contextlost') this.lose = fn; },
    };
    let allocations = 0;
    const ctx = {
        canvas: { ownerDocument: { createElement() { allocations++; return plate; } } },
        imageSmoothingEnabled: true, imageSmoothingQuality: 'high',
        drawImage(...args) { screen.push(args); },
    };
    const stage = { canvas: {}, width: 780 };
    const layer = { canvas: { width: 1100 }, room: 1688 };
    function draw(x = -123.75, dim = 1182, room = layer) {
        screen.length = 0;
        drawCourtPlate(ctx, stage, room, x, dim, 1688);
        return screen.slice();
    }
    return { screen, cached, ink, plate, ctx, stage, layer, draw, allocations: () => allocations };
}

test('stationary portrait camera flattens only the exact static layers at native size', () => {
    const { draw, stage, layer, plate, cached, ink, allocations } = fixture();
    const original = [[stage.canvas, 0, 0], [layer.canvas, -123.75, 0, 1182, 1688]];
    assert.deepEqual(draw(), original);
    assert.deepEqual(draw(), original);
    assert.equal(allocations(), 0);
    assert.deepEqual(draw(), [[plate, 0, 0]]);
    assert.equal(plate.width, 780);
    assert.equal(plate.height, 1688);
    assert.equal(ink.imageSmoothingQuality, 'high');
    for (let i = 0; i < 60; i++) assert.deepEqual(draw(), [[plate, 0, 0]]);
    assert.deepEqual(cached, [[ARENA_CLEAR, 0, 0, 780, 1688], ...original]);
    assert.equal(allocations(), 1);
});

test('fractional parallax, zoom, rebuilt lighting, quality and context recovery invalidate the plate', () => {
    const { draw, layer, plate, ctx, ink, allocations } = fixture();
    draw();
    draw();
    assert.equal(draw().length, 1);
    for (const x of [-123.751, -123.752, -123.753]) assert.equal(draw(x).length, 2);
    assert.equal(draw(-123.753, 1183).length, 2);
    assert.equal(draw(-123.753, 1183).length, 2);
    assert.equal(draw(-123.753, 1183).length, 1);
    assert.equal(draw(-123.753, 1183, { ...layer }).length, 2);
    draw();
    draw();
    assert.equal(draw().length, 1);
    ctx.imageSmoothingQuality = 'medium';
    assert.equal(draw().length, 2);
    draw();
    assert.equal(draw().length, 1);
    plate.lose();
    ink.lost = true;
    for (let i = 0; i < 3; i++) assert.equal(draw().length, 2);
    ink.lost = false;
    draw();
    draw();
    assert.equal(draw().length, 1);
    assert.equal(allocations(), 1);
});

test('large surfaces, integer copies, non-cinema and unavailable contexts keep direct composition', () => {
    const { stage, layer, draw, allocations } = fixture();
    for (let i = 0; i < 5; i++) assert.equal(draw(-112, layer.canvas.width).length, 2);
    layer.room = 0;
    for (let i = 0; i < 5; i++) assert.equal(draw().length, 2);
    layer.room = 1688;
    stage.width = 1280;
    for (let i = 0; i < 5; i++) assert.equal(draw().length, 2);
    assert.equal(allocations(), 0);
    const fallback = fixture(false);
    for (let i = 0; i < 6; i++) assert.equal(fallback.draw().length, 2);
});
