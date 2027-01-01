import test from 'node:test';
import assert from 'node:assert/strict';
import { floorRoute, salonRoute, panelRoutes } from '../../../resources/js/game/rendering2d/FloorRoutes.js';
import { trackSigns } from '../../../resources/js/game/rendering2d/SurfaceRail.js';
import { cafePennant } from '../../../resources/js/game/rendering2d/CafePennant.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';
import { createCafeGround } from '../../../resources/js/game/shared/cafe/CafeGround.js';
import { CAFE_BOUNDS } from '../../../resources/js/game/shared/cafe/CafeReferenceLayout.js';
import { DEMIAN_REFERENCE_CAFE_DEFINITION } from '../../../resources/js/game/games/open-world/data/DemianReferenceCafeManifest.js';
import { SHIFT_EXIT, SHIFT_LOCKER, SHIFT_PANELS, CIRCUITS } from '../../../resources/js/game/games/after-hours/AfterHoursMap.js';
import { RUSH_SPOTS } from '../../../resources/js/game/games/cafe-rush/CafeRushMap.js';

function ink(draw) {
    const marks = [], ctx = {
        createLinearGradient: () => ({ addColorStop() {} }),
    };
    for (const op of ['save', 'restore', 'translate', 'scale', 'rotate', 'beginPath', 'moveTo', 'lineTo',
        'stroke', 'fill', 'fillRect', 'setLineDash', 'closePath']) {
        ctx[op] = (...args) => marks.push([op, ...args]);
    }
    draw(ctx);
    assert.equal(marks.filter(([op]) => op === 'save').length, marks.filter(([op]) => op === 'restore').length);
    assert.ok(marks.flat(2).every(value => typeof value !== 'number' || Number.isFinite(value)));
    return marks;
}

test('brass inlays pass through the real waystones, relays and service points with foot clearance', t => {
    const ground = createCafeGround({ bounds: CAFE_BOUNDS, radius: .66, actors: {}, owner: 'map-art' });
    t.after(() => ground.dispose());
    const includes = (route, point) => route.some(([x,z]) => x === point.x && z === point.z);
    for (const { position } of DEMIAN_REFERENCE_CAFE_DEFINITION.savePoints) assert.ok(includes(salonRoute, position));
    for (const target of [SHIFT_EXIT, SHIFT_LOCKER, ...SHIFT_PANELS]) assert.ok(includes(Object.values(panelRoutes).flat(), target));
    for (const { id, minZ, maxZ } of CIRCUITS) {
        assert.equal(panelRoutes[id][0][1], id === 'exit' ? SHIFT_EXIT.z : maxZ);
        assert.equal(panelRoutes[id].at(-1)[1], id === 'storage' ? SHIFT_LOCKER.z : minZ);
    }
    const desk = RUSH_SPOTS.find(point => point.id === 'tickets');
    const aisles = RUSH_SPOTS.filter(s => s !== desk).map(s => [[desk.x, desk.z], [s.x, s.z]]);
    for (const route of [salonRoute, ...Object.values(panelRoutes), ...aisles]) {
        for (let i = 1; i < route.length; i++) {
            const [x,z] = route[i-1], [x2,z2] = route[i];
            const n = Math.ceil(Math.hypot(x2-x,z2-z) / .05);
            for (let j = 0; j <= n; j++) {
                const point = { x: x + (x2-x)*j/n, z: z + (z2-z)*j/n };
                assert.ok(ground.canStand(point), JSON.stringify(point));
            }
        }
    }
});

test('a dark relay breaks the line, service arrows follow the station and the fallback removes ornament', t => {
    const camera = { viewportWidth: 390, viewportHeight: 844, pixelsPerUnit: 20, worldToScreen: () => ({x:195,y:640}) };
    const route = (finish, quality = 'high') => ink(ctx => floorRoute(ctx, camera, panelRoutes.exit, finish, quality));
    const dashes = marks => marks.filter(([op]) => op === 'setLineDash');
    assert.equal(dashes(route('dark')).length, 2);
    assert.deepEqual(dashes(route('powered')), []);
    assert.notDeepEqual(route('service'), route('powered'));
    assert.deepEqual(route('service', 'performance'), []);
    t.after(() => setRallyEffect('normals', true));
    setRallyEffect('normals', false);
    assert.deepEqual(route('salon'), []);
});

test('runner markers sit within the lower apron and lift trim tracks the actual interpolated support', t => {
    const game = { width: 390, shift: -20, scale: 1.5, environment: { tier:'high' }, model: { grounded: true, body: { surface: 4 } } };
    const draw = frame => ink(ctx => trackSigns(ctx, game, frame, 410));
    const glyph = response => draw({ obstacles: [{ x:100, w:40, response }] });
    const traces = ['run','short','double','jump','duck'].map(glyph);
    assert.equal(new Set(traces.map(r => JSON.stringify(r))).size, 5);
    for (const trace of traces) {
        assert.deepEqual(trace.filter(([op]) => op === 'translate'), [['translate',-20,410],['translate',120,11]]);
    }
    const lift = { platforms: [{ x:45.1, w:77, y:46.5, anchor:4 }] };
    const supported = draw(lift);
    assert.ok(supported.some(([op,x,y]) => op === 'translate' && x === 45.1 && y === -46.5));
    game.model.grounded = false;
    assert.notDeepEqual(draw(lift), supported);
    assert.deepEqual(draw({ ...lift, y:-3 }), []);
    game.environment.tier = 'performance';
    assert.deepEqual(draw(lift), []);
    game.environment.tier = 'high';
    t.after(() => setRallyEffect('normals', true));
    setRallyEffect('normals', false);
    assert.deepEqual(glyph('jump'), []);
});

test('each pennant uses distinct geometry, reuses its paths and vanishes at miniature sizes', t => {
    globalThis.Path2D = class { constructor(path) { this.data = path; } };
    t.after(() => { delete globalThis.Path2D; });
    const paint = (kind, h=90) => ink(ctx => cafePennant(ctx, 33, 161, h, kind)).filter(([op]) => op === 'fill');
    const banners = ['orchard', 'garden', 'harbor', 'tower'].map(kind => paint(kind));
    assert.equal(new Set(banners.map(marks => marks.at(-1)[1])).size, 4);
    assert.equal(banners[0].at(-1)[1], paint('orchard').at(-1)[1]);
    assert.deepEqual(paint('tower', 18), []);
});
