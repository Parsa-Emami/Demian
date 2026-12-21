import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { optionalAssetPolicy } from '../../../resources/js/game/characters/runtime/MobileNetworkPolicy.js';
import CafeGarden from '../../../resources/js/game/games/open-world/render/CafeGarden.js';
import { FOYER_ART } from '../../../resources/js/game/games/open-world/render/GardenArt.js';
import { queueFoyer } from '../../../resources/js/game/games/open-world/render/FoyerPresentation.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';
import PixelRenderQueue from '../../../resources/js/game/rendering2d/PixelRenderQueue.js';

test('the salon fits its transfer and decoded surface budgets with the expected atlas dimensions', () => {
    let transfer = 0, decoded = 0;
    for (const [name, path] of Object.entries(FOYER_ART)) {
        const buffer = readFileSync(new URL('../../../public/' + path, import.meta.url));
        assert.equal(buffer.toString('ascii', 8, 12), 'WEBP');
        assert.equal(buffer.readUInt32LE(4) + 8, buffer.length);
        const alpha = name !== 'parquet';
        assert.equal(buffer.toString('ascii', 12, 16), alpha ? 'VP8X' : 'VP8 ');
        if (alpha) assert.ok(buffer[20] & 16);
        const width = alpha ? buffer.readUIntLE(24, 3) + 1 : buffer.readUInt16LE(26);
        const height = alpha ? buffer.readUIntLE(27, 3) + 1 : buffer.readUInt16LE(28);
        assert.deepEqual([width, height], name === 'loggia' ? [1056, 704] : [1024, 1024]);
        transfer += buffer.length;
        decoded += width * height * 4;
    }
    assert.ok(transfer <= 600 * 1024);
    assert.ok(decoded <= 11 * 1024 * 1024);
});

function requestArt(hints = {}) {
    const requests = new Map();
    const garden = new CafeGarden(class {
        set src(path) { requests.set(path, this); }
        removeAttribute() {}
    }, optionalAssetPolicy(hints));
    return { garden, requests, art: Object.values(FOYER_ART).map(path => requests.get(path)) };
}

test('the floor and relief switch together only on full load and never in overview', () => {
    for (const failure of [-1, 0, 1, 2]) {
        const { garden, art } = requestArt();
        for (const i of [2, 0, 1]) {
            assert.equal(garden.foyerReady({ pixelsPerUnit: 24 }), false);
            assert.equal(art[i].fetchPriority, 'low');
            if (i === failure) art[i].onerror();
            else art[i].onload();
        }
        assert.equal(garden.foyerReady({ pixelsPerUnit: 8 }), failure === -1);
        assert.equal(garden.foyerReady({ pixelsPerUnit: 7.99 }), false);
        garden.dispose();
        assert.equal(garden.foyerReady({ pixelsPerUnit: 24 }), false);
    }
});

test('metered connections avoid new images and offline sessions can still use cached art', () => {
    for (const connection of [{ saveData: true }, { effectiveType: '2g' }, { effectiveType: '3g' }]) {
        const { garden, requests, art } = requestArt({ connection });
        assert.ok(art.every(image => !image));
        assert.equal(requests.size, connection.effectiveType === '3g' ? 2 : 0);
        garden.dispose();
    }
    const { garden, art } = requestArt({ online: false });
    assert.ok(art.every(Boolean));
    const late = art[2].onload;
    garden.dispose();
    late();
    assert.equal(garden.revision, 0);
    assert.equal(garden.images.size, 0);
});

function render(focus, options = {}) {
    const camera = new PixelCamera2D({ pixelsPerUnit: 24, viewportWidth: 1024, viewportHeight: 1000 });
    camera.position = focus;
    const queue = new PixelRenderQueue();
    const calls = [], stack = [];
    const ctx = {
        globalAlpha: 1,
        save() { stack.push(this.globalAlpha); },
        restore() { this.globalAlpha = stack.pop(); },
        drawImage(image, ...coords) {
            assert.ok(coords.every(Number.isFinite));
            calls.push([image.name, this.globalAlpha, ...coords]);
        },
        createRadialGradient: () => ({ addColorStop() {} }),
        translate() {}, scale() {}, fillRect() {}, beginPath() {}, moveTo() {}, stroke() {},
        bezierCurveTo(...coords) { calls.push(['steam', ...coords]); },
    };
    const images = new Map([['salon', { name: 'salon', naturalWidth: 1024 }], ['loggia', { name: 'trim', naturalWidth: 1056 }]]);
    queue.add({ layer: 20, y: focus.z, draw: () => calls.push(['player', ctx.globalAlpha]) });
    queueFoyer(queue, camera, images, { focus, time: 0, quality: 'balanced', ...options });
    queue.flush(ctx);
    assert.equal(stack.length, 0);
    assert.equal(ctx.globalAlpha, 1);
    return calls;
}

test('the rail fades over the player, sorts by ground depth and is culled in the north lounge', () => {
    for (const [x, z, behind, fade] of [[0, -1.2, true, true], [0, 1, false, false], [0, -4.68, true, false]]) {
        const calls = render({ x, z });
        const rail = calls.findIndex(([name, , left, top]) => name === 'trim' && left === 0 && top === 0);
        assert.ok(rail >= 0);
        assert.equal(rail > calls.findIndex(([name]) => name === 'player'), behind);
        assert.equal(calls[rail][1] < 1, fade);
    }
    assert.deepEqual(render({ x: 0, z: -68.76 }), [['player', 1]]);
});

test('cup steam animates only when quality and motion policy allow it', () => {
    const focus = { x: -1.8, z: -13.32 };
    assert.ok(render(focus).some(([name]) => name === 'steam'));
    assert.notDeepEqual(render(focus), render(focus, { time: 4 }));
    for (const options of [{ reducedMotion: true }, { quality: 'performance' }]) {
        assert.ok(!render(focus, options).some(([name]) => name === 'steam'));
        assert.deepEqual(render(focus, options), render(focus, { ...options, time: 4 }));
    }
});
