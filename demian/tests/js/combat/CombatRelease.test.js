import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { BOSS_ARENA_ART, BOSS_ARENA_ID, BOSS_ARENA_MODULE } from '../../../resources/js/game/combat/CombatPreview.js';
import { GAME_CATALOG } from '../../../resources/js/game/catalog/GameCatalog.js';
import { GAME_DEFINITIONS } from '../../../resources/js/game/registry/GameDefinitions.js';
import { INPUT_CONTEXTS } from '../../../resources/js/game/input/InputContexts.js';
import ArcadeWorld from '../../../resources/js/game/world/ArcadeWorld.js';
import GamepadSource from '../../../resources/js/game/input/GamepadSource.js';
import { offlineGameIds, splitOfflineModules } from '../../../tools/offline_pack_manifest.mjs';

import { assetDecision } from '../../../tools/release_asset_policy.mjs';

const root = new URL('../../../', import.meta.url);
const bytes = path => readFileSync(new URL(path, root));
const sha = data => createHash('sha256').update(data).digest('hex');

test('default runtime has no combat cabinet, launch entry or ranking registration', () => {
    assert.equal(GAME_CATALOG.length, 7);
    assert.ok(!GAME_CATALOG.some(game => game.id === BOSS_ARENA_ID));
    assert.ok(!Object.hasOwn(GAME_DEFINITIONS, BOSS_ARENA_ID));
    assert.ok(!offlineGameIds({}).includes(BOSS_ARENA_ID));
    assert.ok(!new ArcadeWorld(null).cabinets.some(cabinet => cabinet.gameId === BOSS_ARENA_ID));
    for (const item of Object.values(BOSS_ARENA_ART)) {
        const path = item.slice('assets/'.length);
        assert.equal(assetDecision(path).keep, false);
        assert.equal(assetDecision(path, { combatPreview: true }).keep, true);
    }
    assert.doesNotMatch(bytes('app/Services/Arcade/RankedGameCatalog.php').toString(), /boss-arena|clockwork-practice/);
});

test('preview chunk and style are exclusive to the optional combat offline package', () => {
    const ids = ['open-world/OpenWorldGame.js', 'dino-run/DinoRunGame.js',
        'after-hours/AfterHoursGame.js', 'cafe-rush/CafeRushGame.js',
        'cafe-critters/CafeCrittersGame.js', 'coffee-crash/CoffeeCrashGame.js', 'cafe-drift/CafeDriftGame.js'];
    const manifest = Object.fromEntries(ids.map((path, index) => [
        'resources/js/game/games/' + path, { file: 'assets/game-' + index + '.js' },
    ]));
    const arenaStyle = 'resources/css/boss-arena.css';
    manifest[BOSS_ARENA_MODULE] = { file: 'assets/boss.js', imports: ['resources/js/app.js'] };
    manifest[arenaStyle] = { file: 'assets/boss.css' };
    manifest['resources/js/app.js'] = { file: 'assets/app.js', dynamicImports: [...Object.keys(manifest)] };
    const graph = splitOfflineModules(manifest);
    assert.deepEqual(graph.core, ['build/assets/app.js']);
    assert.deepEqual(graph.games[BOSS_ARENA_ID], ['build/assets/boss.js', 'build/assets/boss.css']);
    assert.equal(graph.games['dino-run'].length, 1);
});

test('active Guardian atlas has unique anchored cells matching its source and runtime hashes', () => {
    const raw = bytes('public/' + BOSS_ARENA_ART.atlas);
    const atlas = JSON.parse(raw);
    assert.equal(atlas.reviewStatus, 'practice-candidate');
    assert.deepEqual(atlas.atlasSize, [498, 342]);
    assert.deepEqual(atlas.anchor, [84, 109]);
    const poses = Object.values(atlas.frames);
    assert.equal(poses.length, 9);
    assert.equal(new Set(poses.map(pose => pose.poseSha256)).size, poses.length);
    assert.equal(new Set(poses.map(({ x, y }) => x + ',' + y)).size, poses.length);
    assert.ok(poses.every(({ x, y, w, h }) => x >= 0 && y >= 0
        && x + w <= atlas.atlasSize[0] && y + h <= atlas.atlasSize[1]));
    const image = bytes('public/' + BOSS_ARENA_ART.sprites);
    const background = bytes('public/' + BOSS_ARENA_ART.background);
    assert.equal(sha(image), atlas.imageSha256);
    assert.equal(sha(background), atlas.backgroundSha256);
    assert.equal(sha(bytes('sources/combat/clockwork-guardian-v1.png')), atlas.sourceSha256);
    assert.ok(image.length + background.length + raw.length <= 256 * 1024);
});

test('gamepad combat mapping preserves distinct attack buttons and one parry per guard edge', () => {
    const source = new GamepadSource();
    const pad = (indexes = []) => [{
        connected: true, mapping: 'standard', index: 0, axes: [0, 0],
        buttons: Array.from({ length: 16 }, (_, button) => ({ pressed: indexes.includes(button) })),
    }];
    source.poll(pad(), 'BOSS_ARENA');
    source.poll(pad([2, 4]), 'BOSS_ARENA');
    assert.equal(source.action('light', 'press', true), true);
    assert.equal(source.action('parry', 'press', true), true);
    assert.equal(source.action('guard', 'hold', true), true);
    source.poll(pad([4]), 'BOSS_ARENA');
    assert.equal(source.action('parry', 'press', true), false);
    assert.equal(source.action('guard', 'hold', true), true);
    source.poll(pad([3, 5]), 'BOSS_ARENA');
    assert.equal(source.action('heavy', 'press', true), true);
    assert.equal(source.action('special', 'press', true), true);
    assert.equal(source.action('guard', 'hold', true), false);
    assert.equal(INPUT_CONTEXTS.BOSS_ARENA.actions.guard.mode, 'hold');
    assert.equal(INPUT_CONTEXTS.BOSS_ARENA.actions.parry.mode, 'press');
    source.poll(pad([6, 7]), 'BOSS_ARENA');
    assert.equal(source.action('charge', 'hold', true), true);
    assert.equal(source.action('ultimate', 'press', true), true);
    assert.equal(source.action('chargeRelease', 'release', true), false);
    source.poll(pad([7]), 'BOSS_ARENA');
    assert.equal(source.action('charge', 'hold', true), false);
    assert.equal(source.action('chargeRelease', 'release', true), true);
    assert.equal(source.action('chargeRelease', 'release', true), false);
    source.poll(pad([6]), 'BOSS_ARENA');
    source.poll([], 'BOSS_ARENA');
    assert.equal(source.action('chargeRelease', 'release', true), false);
});
