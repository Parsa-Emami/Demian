import assert from 'node:assert/strict';
import test from 'node:test';
import PixelRenderQueue from '../../../resources/js/game/rendering2d/PixelRenderQueue.js';
import ContactBlend from '../../../resources/js/game/games/open-world/render/ContactBlend.js';
import PlayerReveal, { revealHeight } from '../../../resources/js/game/games/open-world/render/PlayerReveal.js';
import { compareContacts, CROSSING_SPAN, frontWeight, SpriteSurface } from '../../../resources/js/game/games/open-world/render/WorldDepth.js';

test('crossing is monotone in world units up to the exact tie where the painter takes over', () => {
    for (const z of [-142.2, -16.92, 0, 3.6]) {
        let last = 0;
        for (let i = 100; i >= 1; i--) {
            const weight = frontWeight(z - CROSSING_SPAN * i / 100, z);
            assert.ok(weight >= last && weight <= 1);
            if (i === 50) assert.ok(Math.abs(weight - .5) < .001);
            last = weight;
        }
        assert.ok(last > .999);
        for (const y of [z, z + .01, z - 1]) assert.equal(frontWeight(y, z), 0);
    }
});

const bounds = { left: -9, top: 40, right: 68, bottom: 149 };
function setup() {
    const trace = [];
    const ink = { canvas: { width: 300, height: 150 }, save() {}, restore() {}, translate() {},
        clearRect(...area) { trace.push(area); }, drawImage() { trace.push(this.globalCompositeOperation); } };
    const ctx = { canvas: { width: 100, height: 100, ownerDocument: { createElement: () => ({ getContext: () => ink }) } },
        drawImage(image, ...args) { assert.equal(image, ink.canvas); trace.push(args); } };
    const queue = new PixelRenderQueue(compareContacts);
    const add = (kind, id, y, extra) => queue.add({ id, kind, y, layer: 20, bounds,
        silhouette: kind === 'scenery' ? undefined : context => trace.push([id, context.globalAlpha]),
        draw: () => trace.push(id), ...extra });
    return { trace, ink, queue, add, ctx, contacts: new ContactBlend(), shared: new SpriteSurface() };
}

test('overlapping actors use stable identity, a clipped alpha mask and an isolated baked underlay', () => {
    for (const reverse of [false, true]) {
        const { trace, ink, queue, add, ctx, contacts, shared } = setup();
        const bodies = [['actor', 'b', -.2], ['actor', 'a', 0, { restore() {} }]];
        for (const args of reverse ? bodies.reverse() : bodies) add(...args);
        contacts.prepare(queue, shared);
        queue.flush(ctx);
        assert.equal(shared.ink, null);
        assert.equal(contacts.nested.ink, ink);
        assert.deepEqual(ink.canvas, { width: 128, height: 64 });
        assert.deepEqual(trace, ['b', [0, 0, 68, 60], ['b', frontWeight(-.2, 0)], 'source-in', 'a',
            [0, 0, 68, 60, 0, 40, 68, 60]]);
        contacts.dispose();
        assert.equal(contacts.nested.ink, null);
        assert.equal(ink.canvas.width, 1);
    }
});

test('near props share a surface across multiple moving silhouettes', () => {
    for (const kind of ['player', 'actor', 'rabbit', 'pishi', 'find']) {
        const { trace, ink, queue, add, ctx, contacts, shared } = setup();
        add('scenery', 'near', .2);
        add(kind, 'body', 0);
        add('scenery', 'far', .1);
        contacts.prepare(queue, shared);
        queue.flush(ctx);
        assert.equal(shared.ink, ink);
        assert.equal(contacts.nested.ink, null);
        assert.deepEqual(trace.filter(row => typeof row === 'string'), ['body', 'source-in', 'far', 'source-in', 'near']);
    }
});

test('overheads, distant and disjoint covers and equal feet need no scratch canvas', () => {
    const { trace, queue, add, ctx, contacts, shared } = setup();
    add('player', 'hero', 0);
    add('scenery', 'arch', .1, { layer: 22 });
    add('scenery', 'side', .2, { bounds: { ...bounds, left: 80 } });
    add('scenery', 'table', 1);
    add('scenery', 'tie', 0);
    contacts.prepare(queue, shared);
    queue.flush(ctx);
    assert.deepEqual(trace, ['tie', 'hero', 'side', 'table', 'arch']);
    assert.equal(shared.ink, null);
    assert.equal(contacts.nested.ink, null);
});

test('a tucked pose lowers the readability mask without changing the foot pivot', () => {
    const metrics = { frameHeight: 100, bodyHeight: 80, pivotY: .94 };
    const height = y => revealHeight({ metrics, frame: { trim: { y, h: 100 } } });
    assert.ok(Math.abs(height(20) - 74) < .001);
    assert.ok(Math.abs(height(60) - 34) < .001);
    assert.equal(height(90), 28);
    assert.equal(revealHeight({ metrics, frame: {} }), 80);
});

test('transparent corners skip the reveal mask while covered crowns and airborne poses retain it', () => {
    const reveal = new PlayerReveal();
    let masks = 0;
    reveal.surface.acquire = () => { masks++; return null; };
    const sprite = { metrics: { frameWidth: 180, frameHeight: 180, bodyWidth: 64, bodyHeight: 128,
        pivotY: .94, anchorX: 100, anchorY: 180 }, frame: {} };
    const ctx = { canvas: { width: 200, height: 200 } };
    const player = { kind: 'player', bounds: { left: 10, top: 10, right: 190, bottom: 190 } };
    const check = (left, top, expected) => {
        const part = { left, top, right: left + 6, bottom: top + 6 };
        reveal.capture(ctx, sprite, player, [{ bounds: player.bounds, behind: player, covered: [part] }]);
        assert.equal(masks, expected);
    };
    check(136, 75, 0);
    check(98, 30, 0);
    check(98, 50, 1);
    sprite.metrics.flight = { amount: .8 };
    check(136, 75, 2);
    player.bounds.left -= 70;
    sprite.metrics.anchorX -= 70;
    check(2, 60, 3);
});
