import test from 'node:test';
import assert from 'node:assert/strict';
import PlayerLayer from '../../../resources/js/game/games/open-world/render/PlayerLayer.js';

function fixture() {
    const events = [];
    const ink = {
        canvas: { width: 300, height: 150 },
        clearRect: (...args) => events.push(['clear', ...args]),
        translate: (...args) => events.push(['translate', ...args]),
        save: () => events.push('save'),
        restore: () => events.push('restore'),
    };
    const ctx = { canvas: { ownerDocument: { createElement: () => ({ getContext: () => ink }) } } };
    return { ink, ctx, events, layer: new PlayerLayer() };
}

test('one native pose supports independent reflection, body and reveal without another animation sample', () => {
    const { layer, ink, ctx, events } = fixture();
    const bounds = { left: -15, top: 99, right: 306, bottom: 420 };
    const calls = [];
    const pass = name => ({ drawImage: (...args) => calls.push([name, ...args]) });
    assert.ok(layer.prepare(ctx, bounds, target => {
        assert.equal(target, ink);
        events.push('pose');
    }));
    layer.stamp(pass('reflection'));
    layer.present(pass('body'), {}, { sprite: { metrics: {} } });
    layer.stamp(pass('reveal'));
    assert.deepEqual(events, [['clear', 0, 0, 384, 384], 'save', ['translate', 17, -97], 'pose', 'restore']);
    assert.deepEqual(calls, ['reflection', 'body', 'reveal'].map(name => [name, ink.canvas, -17, 97]));
    assert.ok(layer.prepare(ctx, { left: 12, top: 30, right: 210, bottom: 228 }, () => events.push('next')));
    assert.deepEqual(events.slice(-5), [['clear', 0, 0, 384, 384], 'save', ['translate', -10, -28], 'next', 'restore']);
    layer.dispose();
    assert.equal(layer.ink, null);
    assert.equal(ink.canvas.width * ink.canvas.height, 1);
});

test('outsize or lost surfaces use the original renderer and a failed paint unwinds its transform', () => {
    const { layer, ink, ctx, events } = fixture();
    const box = { left: 20, top: 20, right: 280, bottom: 280 };
    const abort = () => { throw Error('paint'); };
    assert.equal(layer.prepare({}, box, abort), false);
    assert.equal(layer.prepare(ctx, { ...box, bottom: 529 }, abort), false);
    ink.isContextLost = () => true;
    assert.equal(layer.prepare(ctx, box, abort), false);
    assert.deepEqual(events, []);
    ink.isContextLost = () => false;
    assert.throws(() => layer.prepare(ctx, box, abort), /paint/);
    assert.equal(events.at(-1), 'restore');
});
