import test from 'node:test';
import assert from 'node:assert/strict';
import MiniMap from '../../../resources/js/game/games/open-world/ui/MiniMap.js';
import CharacterManagerUI from '../../../resources/js/ui/CharacterManagerUI.js';

test('studio HUD writes only changed display values and updates duplicate labels', () => {
    let writes = 0;
    const label = () => ({
        get textContent() { return this.text; },
        set textContent(text) { writes++; this.text = text; },
    });
    const hud = Object.assign(Object.create(CharacterManagerUI.prototype), {
        stateLabels: [label(), label()], speedLabels: [label(), label()],
        positionLabels: [label()], cameraLabels: [label()],
    });
    hud.renderHud();
    assert.equal(writes, 6);
    writes = 0;
    for (let i = 0; i < 150; i++) hud.renderHud({ speed: .002, position: { x: .01 } });
    assert.equal(writes, 0);
    hud.renderHud({ speed: 3.51, state: 'run', position: { x: 1.2, z: -9 } });
    assert.equal(writes, 5);
    assert.equal(hud.positionLabels[0].textContent, '1.2 / -9.0');
    assert.deepEqual(hud.speedLabels.map(node => node.textContent), ['3.51', '3.51']);
    assert.deepEqual(hud.stateLabels.map(node => node.textContent), ['RUN', 'RUN']);
    hud.cameraLabels[0].textContent = 'FOLLOW';
    hud.renderHud();
    assert.equal(hud.cameraLabels[0].textContent, 'OVERVIEW');
});

function mountMap(t, observe) {
    const stats = { layouts: 0, paints: 0, prepared: 0 };
    const noop = () => {};
    const context = new Proxy({
        createLinearGradient: () => ({ addColorStop: noop }),
        drawImage: () => stats.paints++,
    }, { get: (target, key) => target[key] ?? noop });
    const canvas = {
        getContext: () => context,
        getBoundingClientRect: () => { stats.layouts++; return stats.rect; },
    };
    const button = { dataset: {}, querySelector: () => canvas, setAttribute: noop,
        addEventListener: noop, removeEventListener: noop, remove: noop };
    const map = new MiniMap({ host: { append: noop }, manifest: {
        bounds: { minX: 0, maxX: 12, minZ: 0, maxZ: 12 }, chunks: [], savePoints: [],
    } });
    map.cafe.prepare = () => stats.prepared++;
    map.cafe.draw = noop;
    for (const key of ['document', 'ResizeObserver', 'devicePixelRatio']) {
        const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
        t.after(() => descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]);
    }
    globalThis.document = { createElement: tag => tag === 'button' ? button : { getContext: () => context } };
    globalThis.devicePixelRatio = 1;
    globalThis.ResizeObserver = observe ? class {
        constructor(callback) { stats.notify = callback; }
        observe(target) { assert.equal(target, canvas); }
        disconnect() { stats.disconnected = true; }
    } : undefined;
    function resize(width, height) {
        stats.rect = { width, height };
        stats.notify?.([{ target: canvas, contentRect: stats.rect }]);
    }
    resize(0, 0);
    map.mount();
    return { map, canvas, stats, resize };
}

test('a hidden minimap avoids layout polling and paint, then resumes at current position and density', t => {
    const { map, canvas, stats, resize } = mountMap(t, true);
    for (let i = 0; i < 150; i++) map.update({ position: { x: i / 100, z: 8 } });
    assert.deepEqual([stats.layouts, stats.prepared, stats.paints], [0, 0, 0]);
    resize(101, 87);
    assert.deepEqual([canvas.width, canvas.height, stats.paints], [101, 87, 1]);
    assert.equal(map.player.x, 1.49);
    globalThis.devicePixelRatio = 3;
    map.update();
    assert.deepEqual([canvas.width, canvas.height, stats.paints], [202, 174, 2]);
    resize(0, 0);
    map.update();
    assert.deepEqual([stats.layouts, stats.paints], [0, 2]);
    map.dispose();
    assert.equal(stats.disconnected, true);
    resize(150, 150);
    assert.equal(stats.paints, 2);
});

test('minimap fallback detects visibility without ResizeObserver', t => {
    const { map, canvas, stats, resize } = mountMap(t, false);
    assert.equal(stats.paints, 0);
    resize(123.6, 73.2);
    map.update();
    assert.deepEqual([canvas.width, canvas.height, stats.paints], [124, 73, 1]);
    resize(100, 0);
    map.update();
    assert.equal(stats.paints, 1);
    map.dispose();
});
