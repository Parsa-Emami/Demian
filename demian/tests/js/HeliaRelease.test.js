import test from 'node:test';
import assert from 'node:assert/strict';
import { RELEASE_CAST, releaseCatalog, releasedAsset, publishedCharacter } from '../../resources/js/game/characters/ReleaseCast.js';
import { FlightPose } from '../../resources/js/game/helia3d/HeliaTravel.js';
import CafeDriftRenderer from '../../resources/js/game/games/cafe-drift/CafeDriftRenderer.js';
import { DRIFT } from '../../resources/js/game/games/cafe-drift/CafeDriftModel.js';

test('release exposes exactly one default while retaining the editable source catalog', () => {
    const source = { production_character: 'darya', samples: ['darya'], characters: [
        { slug: 'darya', is_default_active: true }, { slug: 'helia', is_default_active: false },
    ] };
    const released = releaseCatalog(source);
    assert.deepEqual(RELEASE_CAST, ['helia']);
    assert.deepEqual(released.characters, [{ slug: 'helia', is_default_active: true }]);
    assert.equal(released.production_character, 'helia');
    assert.deepEqual(released.samples, ['helia']);
    assert.equal(source.characters.length, 2);
    assert.equal(source.characters[1].is_default_active, false);
    assert.throws(() => releaseCatalog({ characters: [] }));
    assert.throws(() => releaseCatalog({ characters: [...source.characters, source.characters[1]] }));
    assert.equal(publishedCharacter('negar'), false);
});

test('retired portraits, specials, pets and motion packs never enter release assets', () => {
    for (const path of ['characters/rose/art.png', 'companions/pishi/idle.png',
        'combat/references/v1/negar/atlas.json', 'combat/directional-jump-v1/uzudi/jump.png']) {
        assert.equal(releasedAsset(path), false, path);
    }
    for (const path of ['characters/helia/portrait.webp', 'characters/master-motion-v1.json',
        'combat/references/v1/helia/atlas.json', 'combat/directional-jump-v1/helia/jump.png']) {
        assert.equal(releasedAsset(path), true, path);
    }
});

test('grounded 3D keeps the 2D foot phase through gait changes and quiets secondary motion', () => {
    const pose = new FlightPose();
    pose.grounded = true;
    for (const [state, locomotionPhase] of [['walk', .28], ['run', .63], ['sprint', .98], ['walk', .02]]) {
        pose.advance({ state, animator: { locomotionPhase } }, 0, 1 / 60, false);
        assert.ok(Math.abs(pose.stride - locomotionPhase * 2 * Math.PI) < 1e-9);
        assert.equal(pose.altitude(128, false), 0);
    }
    const phase = pose.phase;
    pose.advance({ state: 'idle' }, .75, 1 / 60, true);
    assert.equal(pose.stride, 0);
    assert.equal(pose.phase, phase);
    assert.equal(pose.bank, 0);
});

test('the painted track and input agree on every lane at the player line after rotation', () => {
    for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
        const renderer = new CafeDriftRenderer({ resizeSmooth() {}, logicalDimensions: () => ({ width, height }) });
        renderer.resize();
        for (let i = -DRIFT.targetMax; i <= DRIFT.targetMax; i++) {
            const point = renderer.project(i * DRIFT.targetUnit, 1);
            assert.ok(point.x >= 0 && point.x <= width && point.y < height);
            assert.equal(renderer.target(point.x / width) + 0, i);
        }
    }
});
