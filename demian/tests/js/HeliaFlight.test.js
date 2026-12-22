import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three/src/math/Vector3.js';
import { HeliaRig, joints } from '../../resources/js/game/helia3d/HeliaRig.js';
import { sculptHelia } from '../../resources/js/game/helia3d/HeliaSculpt.js';
import { FlightPose, HeliaTravel, floatingHeight, wantsFlight } from '../../resources/js/game/helia3d/HeliaTravel.js';
import SettingsStore from '../../resources/js/game/settings/SettingsStore.js';
import GroundCompanion from '../../resources/js/game/games/open-world/entities/GroundCompanion.js';
import { checkD2DBoundaries } from '../../tools/validation/d2dBoundaries.mjs';

test('Helia geometry stays indexed, weighted and within the two triangle budgets', () => {
    for (const detail of [true, false]) {
        const mesh = sculptHelia(detail);
        const { position, influence, shade, uv } = mesh.attributes;
        for (const attr of Object.values(mesh.attributes)) {
            assert.equal(attr.count, position.count);
            assert(attr.array.every(Number.isFinite));
        }
        assert(mesh.index.count / 3 <= (detail ? 36000 : 23000));
        assert(mesh.index.array.every(i => i < position.count));
        const blended = new Set();
        for (let i = 0; i < position.count; i++) {
            const a = influence.getX(i), b = influence.getY(i), t = influence.getZ(i);
            assert(joints[a] && joints[b] && t >= 0 && t <= 1);
            if (t > 0 && t < 1) blended.add(joints[b][0]);
            if (shade.getW(i)) assert(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
        }
        assert.deepEqual([...blended].sort(), ['forearmLeft','forearmRight','hips','shinLeft','shinRight']);
        mesh.dispose();
    }
});

test('Shoulders, wrists, waist and legs preserve joint spacing and scale under action blends', () => {
    const rig = new HeliaRig();
    const p = new Vector3(), q = new Vector3();
    assert.equal(rig.bones.length, 13);
    for (let i = 0; i < 360; i++) {
        const phase = i * Math.PI / 45;
        const t = i % 60 / 59;
        const action = { [['crouch','wave','flourish','jump'][Math.floor(i / 60) % 4]]: t };
        const palette = rig.pose(phase, t, Math.sin(phase), 1 - (action.crouch ?? 0), 1, action);
        assert(palette.every(Number.isFinite));
        for (const { world, parent, offset } of rig.bones) {
            assert(Math.abs(world.determinant() - 1) < 1e-6);
            if (parent < 0) continue;
            p.setFromMatrixPosition(world);
            q.setFromMatrixPosition(rig.bones[parent].world);
            assert(Math.abs(p.distanceTo(q) - offset.length()) < 1e-6);
        }
    }
});

test('Flight crosses north by the short arc and sheds redraws only while under load', () => {
    const p = new FlightPose(), actor = { state: 'sprint' };
    p.advance(actor, Math.PI - .04, 1 / 60, false);
    p.advance(actor, -Math.PI + .04, 1 / 60, false);
    assert(p.yaw > Math.PI - .04 && p.yaw < Math.PI + .04);
    for (let i = 0; i < 24; i++) p.advance(actor, 0, .04, false);
    assert(p.slow);
    for (let i = 0; i < 90; i++) p.advance(actor, 0, 1 / 60, false);
    assert(!p.slow);
    assert(p.advance(actor, 0, 1 / 60, true));
    const height = p.altitude(160, true);
    for (let i = 0; i < 40; i++) {
        assert(!p.advance(actor, 0, 1 / 60, true));
        assert.equal(p.altitude(160, true), height);
    }
    assert(p.advance(actor, 1, .016, true));
    assert.equal(p.yaw, 1);
});

test('Context loss returns the same actor to its sprite and never moves its floor point', () => {
    const context = { settings: { snapshot: () => ({ heliaTravel: 'float', quality: 'high' }) } };
    const f = new HeliaTravel(context);
    const actor = { atlas: { meta: { slug: 'helia' }, contours: { turnaround: { naturalWidth: 960 } } },
        direction: 'n', state: 'run', position: Object.freeze({ x: 5, z: -6 }) };
    const screen = Object.freeze({ x: 55, y: 180 });
    const sprite = () => ({ metrics: { screen, anchorY: 180, labelY: 40, bodyHeight: 140, jumpHeight: 0 } });
    let lost = false, disposed = false;
    f.actor = actor;
    f.mode = 'float';
    f.detail = true;
    f.directions = { n: Math.PI };
    f.status = 'ready';
    f.surface = { gl: { isContextLost: () => lost }, render: () => true, dispose: () => { disposed = true; } };
    const first = sprite();
    f.attach(actor, first, 1 / 60, false);
    assert(first.metrics.anchorY < screen.y && floatingHeight(actor) > 0);
    lost = true;
    const fallback = sprite();
    f.attach(actor, fallback, 1 / 60, false);
    assert.equal(f.status, 'fallback');
    assert.equal(floatingHeight(actor), 0);
    assert.equal(fallback.flight, undefined);
    assert.equal(fallback.metrics.anchorY, screen.y);
    assert(disposed);
});

test('Classic presentation retires flight preferences without changing quality or motion', () => {
    let saved = JSON.stringify({ heliaTravel: 'float', worldCharacters: 'on', quality: 'balanced', motion: 'reduced' });
    const storage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
    const settings = new SettingsStore({ storage });
    assert.equal(settings.snapshot().heliaTravel, 'classic');
    assert.equal(settings.snapshot().worldCharacters, 'classic');
    assert.equal(settings.snapshot().quality, 'balanced');
    assert.equal(settings.resolvedReducedMotion(), true);
    assert(!wantsFlight('auto','high',true));
    assert(!wantsFlight('auto','performance',false));
    assert(!wantsFlight('classic','high',false));
    settings.update({ heliaTravel: 'float', worldCharacters: 'on', frameRate: '30' });
    const restored = new SettingsStore({ storage }).snapshot();
    assert.equal(restored.heliaTravel, 'classic');
    assert.equal(restored.worldCharacters, 'classic');
    assert.equal(restored.frameRate, '30');
    const f = new HeliaTravel({ settings: { snapshot: () => ({ heliaTravel: 'float' }) } });
    f.attach({ atlas: { meta: { slug: 'helia', variant: 'runner' }, contours: { turnaround: { naturalWidth: 960 } } } },
        { metrics: {} }, .016, false);
    assert.equal(f.status,'idle');
});

test('Rabbit prefers a visible trailing position and can route around blocked tiles', () => {
    const grid = { nearestWalkable: p => p, worldToCell: p => p, cellToWorld: p => p,
        lineWalkable: () => true, findPath: () => [] };
    const owner = { x: 0, z: 0 };
    const rabbit = new GroundCompanion(grid, owner, owner, true);
    rabbit.chooseTarget(owner, { x: 1, z: 0 });
    assert(rabbit.route[0].x < -1);
    grid.lineWalkable = (_, p) => p.x > 0;
    rabbit.chooseTarget(owner, { x: 1, z: 0 });
    assert(rabbit.route[0].x > 0);
});

test('The 3D math imports cannot leak through the camera, simulation or a new scene dependency', () => {
    const file = 'game/helia3d/HeliaRig.js';
    const rig = [file, 'import "three/src/math/Matrix4.js"'];
    checkD2DBoundaries([rig]);
    for (const from of ['game/core/CameraController.js','game/core/FooModel.js']) {
        assert.throws(() => checkD2DBoundaries([[from, 'import "../helia3d/HeliaRig.js"'], rig]), /external dependency/);
    }
    assert.throws(() => checkD2DBoundaries([[file, 'import "three"']]), /unexpected Three.js/);
});
