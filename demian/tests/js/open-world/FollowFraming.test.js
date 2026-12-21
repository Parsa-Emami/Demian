import assert from 'node:assert/strict';
import test from 'node:test';
import manifest from '../../../resources/js/game/games/open-world/data/DemianReferenceCafeManifest.js';
import OpenWorldPixelRenderer from '../../../resources/js/game/games/open-world/render/OpenWorldPixelRenderer.js';
import CharacterFollowRig from '../../../resources/js/game/rendering2d/CharacterFollowRig.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';

function scene(width, height, density, reducedMotion = false) {
    return new OpenWorldPixelRenderer({
        renderer: {
            dimensions: () => ({ width, height }),
            logicalDimensions: () => ({ width: Math.floor(width * density), height: Math.floor(height * density) }),
        },
        settings: { resolvedReducedMotion: () => reducedMotion },
    }, manifest);
}

test('Open World preserves its 127.5 CSS pixel body at supported densities and after resize', () => {
    for (const density of [.8, 1, 1.35, 1.75, 2]) {
        const world = scene(390, 844, density);
        const { camera } = world;
        const bodySize = () => 3.75 * camera.pixelsPerUnit * 390 / camera.viewportWidth;
        world.setMode('FOLLOW', manifest.spawn, { immediate: true });
        assert.ok(Math.abs(bodySize() - 127.5) < .01);
        world.resize();
        assert.ok(Math.abs(bodySize() - 127.5) < .01);
        world.dispose();
    }
    assert.equal(new PixelCamera2D().setZoom(48).targetPixelsPerUnit, 32);
});

test('returning from overview keeps the entrance in frame at 30, 60 and 120 Hz', () => {
    for (const [width, height, density] of [[390, 844, 1.35], [844, 390, 1.75], [1366, 768, 1]]) {
        const samples = [];
        for (const hz of [30, 60, 120]) {
            const world = scene(width, height, density);
            const { camera } = world;
            world.setMode('FOLLOW', manifest.spawn);
            let previous = camera.worldToScreen(manifest.spawn).y;
            for (let i = 1; i <= hz; i++) {
                camera.update(1 / hz);
                const feet = camera.worldToScreen(manifest.spawn).y;
                assert.ok(feet <= previous + 1e-6 && feet <= camera.viewportHeight);
                assert.ok(feet - 3.75 * camera.pixelsPerUnit >= 0);
                previous = feet;
                if (i === hz / 3) samples.push(feet);
            }
            world.dispose();
        }
        assert.ok(Math.max(...samples) - Math.min(...samples) < 1e-6);
    }
});

test('rapid turns respect the same radial lead cap, teleports and reduced motion reset lead', () => {
    const rig = new CharacterFollowRig();
    rig.reset({ x: 0, z: 0 });
    for (let n = 1; n <= 20; n++) rig.sample({ x: n, z: n }, .1);
    assert.ok(Math.hypot(rig.lead.x, rig.lead.z) <= 1.1);
    rig.sample({ x: 20, z: 20 }, 0, { reducedMotion: true });
    assert.deepEqual(rig.lead, { x: 0, z: 0 });
    assert.deepEqual(rig.sample(manifest.spawn, 1 / 60), { ...manifest.spawn, immediate: true });
    const world = scene(844, 390, 1.75, true);
    world.setMode('FOLLOW', manifest.spawn);
    assert.equal(world.camera.pixelsPerUnit, world.followZoom());
    world.dispose();
});
