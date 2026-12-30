import test from 'node:test';
import assert from 'node:assert/strict';
import PlayerLayer from '../../../resources/js/game/games/open-world/render/PlayerLayer.js';
import { drawCafeCast } from '../../../resources/js/game/rendering2d/CafeActorLight.js';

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

test('the shadow and rim share the native pose with the player at fractional screen coordinates', () => {
    const { layer, ctx, ink } = fixture();
    const operations = [];
    const mask = {
        createLinearGradient: () => ({ addColorStop() {} }), clearRect() {}, fillRect() {},
        save() { operations.push('save'); }, restore() { operations.push('restore'); },
        scale(...args) { operations.push(['scale', ...args]); },
        translate(...args) { operations.push(['translate', ...args]); },
        drawImage(...args) { operations.push(['drawImage', ...args]); },
    };
    const scene = {
        canvas: { ownerDocument: { createElement: () => ({ getContext: () => mask }) } },
        globalAlpha: 1, save() {}, restore() {}, transform() {}, rotate() {}, drawImage() {},
    };
    const image = {}, frame = { x: 0, y: 0, w: 72, h: 72 };
    const metrics = {
        anchorX: 213.25, anchorY: 344.5, screen: { y: 350 }, jumpHeight: .2, rotation: 0,
        frameWidth: 256, frameHeight: 192, bodyHeight: 144, pivotX: .5, pivotY: .9375,
        lightPose: { reduced: false, flight: { track: 'jump' } },
    };
    let poses = 0;
    const project = target => {
        assert.equal(target, mask);
        assert.equal(target.imageSmoothingQuality, 'high');
        const ready = layer.prepare(ctx, { left: 85, top: 164, right: 342, bottom: 357 }, () => poses++);
        if (ready) layer.stamp(target);
        return ready;
    };
    const draw = () => drawCafeCast(scene, image, frame, metrics, 'high', null, project);
    const rim = draw();
    assert.deepEqual(operations, [
        'save', ['scale', .5, 128 / 192], ['translate', -85.25, -164.5],
        ['drawImage', ink.canvas, 83, 162], 'restore', ['drawImage', rim, 0, 0, 128, 128, 0, 128, 128, 128],
    ]);
    const shown = [];
    layer.present({ drawImage: (...args) => shown.push(args) }, {}, { sprite: { metrics } });
    assert.deepEqual(shown, [[ink.canvas, 83, 162]]);
    assert.equal(draw(), rim);
    assert.equal(poses, 1);
    metrics.lightPose.flight.track = 'landing';
    ink.isContextLost = () => true;
    assert.equal(draw(), rim);
    assert.equal(poses, 1);
    assert.deepEqual(operations.slice(-3), [
        'restore', ['drawImage', image, 0, 0, 72, 72, 0, 0, 128, 128],
        ['drawImage', image, 0, 0, 72, 72, 0, 128, 128, 128],
    ]);
});
