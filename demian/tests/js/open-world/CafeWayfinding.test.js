import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../../../resources/js/game/games/open-world/data/DemianReferenceCafeManifest.js';
import { animateWayfinding, drawWaystone } from '../../../resources/js/game/games/open-world/render/Wayfinder.js';
import { cafeMapCamera } from '../../../resources/js/game/games/open-world/ui/CafeMapProjection.js';
import { chartPlaces } from '../../../resources/js/game/games/open-world/ui/CafeChart.js';
import WorldMap from '../../../resources/js/game/games/open-world/ui/WorldMap.js';
import WorldDiscovery from '../../../resources/js/game/games/open-world/world/WorldDiscovery.js';
import { stationLight } from '../../../resources/js/game/rendering2d/CafeBeacon.js';

function context() {
    const drawings = [];
    return new Proxy({ drawings, measureText: label => ({ width: label.length * 7 }) }, {
        get: (obj, key) => obj[key] ?? ((...args) => drawings.push([key, ...args])),
    });
}

test('Persian labels select their intended destination at native and scaled touch resolutions', () => {
    for (const d of [1, 1.35, 2]) {
        const ctx = context();
        const rect = { left: 15, top: 118, width: 348, height: 337 };
        const width = rect.width * d, height = rect.height * d;
        const canvas = { width, height, getBoundingClientRect: () => rect };
        const camera = cafeMapCamera(manifest.bounds, width, height, 24 * d);
        const discovery = new WorldDiscovery();
        discovery.unlockSavePoint(manifest.savePoints[0].id);
        const chartAreas = chartPlaces(ctx, camera, manifest, discovery, manifest.spawn, null, d);
        assert.equal(chartAreas.length, manifest.savePoints.length);
        for (const label of chartAreas) {
            const { left, top, width, height, point } = label;
            assert.ok(left > 0 && top > 0 && left + width < canvas.width && top + height < canvas.height);
            let selected;
            const map = { canvas, manifest, chartAreas, selectPoint(p) { selected = p; } };
            const tap = { clientX: rect.left + (left + width / 2) / d, clientY: rect.top + (top + height / 2) / d };
            map.dragMoved = true;
            WorldMap.prototype.selectFromPointer.call(map, tap);
            assert.equal(selected, undefined);
            WorldMap.prototype.selectFromPointer.call(map, tap);
            assert.equal(selected, point);
        }
    }
});

test('waystones cull before allocating and match the activation radius at both scales', () => {
    for (const unit of [14, 48]) {
        const camera = { pixelsPerUnit: unit, viewportHeight: 400, viewportWidth: 360, worldToScreen: p => p };
        const ctx = context();
        const cache = new Map();
        drawWaystone(ctx, camera, { x: 30, y: 550 }, true, cache, 0);
        assert.equal(cache.size, 0);
        assert.equal(ctx.drawings.length, 0);
        const sprite = {};
        cache.set(true, sprite);
        drawWaystone(ctx, camera, { x: 50, y: 85 }, true, cache, 0);
        const r = 2.6 * unit;
        assert.deepEqual(ctx.drawings.find(([method]) => method === 'drawImage'), ['drawImage', sprite, -r, -r, 2*r, 2*r]);
    }
});

test('reduced motion and performance settings freeze every station glint', () => {
    function frame(time, quality, reduced) {
        const ctx = context();
        stationLight(ctx, 12, 21, 36, '#ffdb95', true, time, quality, reduced);
        return ctx.drawings;
    }
    for (const [tier, reduced] of [['balanced', true], ['performance', false]]) {
        assert.equal(animateWayfinding(tier, reduced), false);
        assert.deepEqual(frame(1, tier, reduced), frame(2, tier, reduced));
    }
    assert.notDeepEqual(frame(1, 'high', false), frame(2, 'high', false));
});
