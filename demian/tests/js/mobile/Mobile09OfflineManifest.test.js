import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, truncateSync, readFileSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { buildOfflinePackManifest, splitOfflineModules, OFFLINE_GAME_IDS, OFFLINE_MAX_PACK_BYTES, OFFLINE_HASH_MAX_BYTES } from '../../../tools/offline_pack_manifest.mjs';
import {
    BUILTIN_CHARACTER_SLUGS, characterPackVersion, dinoRunCharacterFiles,
} from '../../../resources/js/game/characters/CharacterVisualContract.js';
import { characterManifestEntry } from '../../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import {
    HELIA_CLASSIC_TURNAROUND, HELIA_CONTOURS, HELIA_TURNAROUND, starlightFiles,
} from '../../../resources/js/game/characters/HeliaStarlight.js';
import { sendPwaMessage } from '../helpers/PwaWorkerClient.js';

const entry = { file: 'assets/app-test.js', css: ['assets/app-test.css'] };
const version = '0123456789abcdef';
function fixture() {
    const root = mkdtempSync(join(tmpdir(), 'demian-mobile09-'));
    const write = (path, value = 'data') => {
        const full = join(root, path);
        mkdirSync(dirname(full), { recursive: true });
        writeFileSync(full, value);
        return full;
    };
    for (const path of [
        'index.html', 'characters.json', 'manifest.webmanifest',
        'favicon.ico', 'icons/demian-192.png', 'icons/demian-512.png',
        'icons/demian-notification-badge.png', 'icons/demian-notification.png',
        'privacy/index.html', 'terms/index.html', 'competition-rules/index.html',
        'build/assets/app-test.js', 'build/assets/app-test.css',
        'build/assets/font.woff2',
        'assets/characters/character-manifest-v4.json',
        'assets/characters/master-motion-v1.json',
        'assets/companions/pishi/atlas.json', 'assets/companions/pishi/pishi.webp', 'assets/companions/pishi/portrait.webp',
        'assets/environments/cafe-runner-v1/wordmark.png',
        'assets/environments/magnolia-v1/canal.webp', 'assets/environments/magnolia-v1/runner.webp', 'assets/environments/magnolia-v1/planter.webp',
        'assets/environments/salon-v1/skyline.webp', 'assets/environments/salon-v1/mosaic.webp',
        'assets/environments/salon-v1/arcade.webp', 'assets/environments/salon-v1/banquette.webp', 'assets/environments/salon-v1/counterwork.webp',
        'assets/environments/foyer-v1/parquet.webp', 'assets/environments/foyer-v1/salon.webp', 'assets/environments/foyer-v1/loggia.webp',
        'assets/environments/cafe-runner-v1/interior.webp',
        'assets/environments/demian-fbx/polished-v1/preview.webp',
        'assets/environments/demian-fbx/floorplan.webp',
        'assets/environments/demian-fbx/floorplan-detail.webp',
        'assets/environments/demian-fbx/polished-v1/lod-1024/0-0.webp',
        'assets/classic/helia/17.0/nocturne.webp', 'assets/classic/helia/17.0/portrait.webp', 'assets/lobby/nocturne.mp3',
        ...['lobby', ...OFFLINE_GAME_IDS].map(id => 'assets/score/lantern-v1/' + id + '.mp3'),
        'assets/lobby/demian-at-dusk.webp',
        ...OFFLINE_GAME_IDS.map(id => 'assets/lobby/' + id + '.webp'),
        ...OFFLINE_GAME_IDS.map(id => 'assets/lobby/' + id + '-preview.webp'),
    ]) write(path);
    for (const slug of BUILTIN_CHARACTER_SLUGS) {
        const v = characterPackVersion(slug), base = 'assets/characters/' + slug + '/' + slug;
        write(base + '-preview-v' + v + '.png');
        const row = characterManifestEntry(slug);
        const variant = row.minimumGameplayVariant ?? 'lite';
        write(`${base}-atlas-v${v}-${variant}.json`);
        write(`${base}-spritesheet-v${v}-${variant}.${row.spriteFormat ?? 'png'}`);
        if (row.selectionPortrait) { write(row.selectionPortrait); write(row.assetManifest); }
    }
    for (const slug of BUILTIN_CHARACTER_SLUGS) {
        for (const path of Object.values(dinoRunCharacterFiles(slug) ?? {})) write(path);
    }
    return { root, write };
}

test('six portable offline bundles share one complete core and contain no credentials or API URLs', t => {
    const { root } = fixture(); t.after(() => rmSync(root, { recursive: true, force: true }));
    const manifest = buildOfflinePackManifest({ release: root, entry, releaseId: version });
    assert.equal(manifest.release, version);
    for (const id of OFFLINE_GAME_IDS) {
        assert.ok(manifest.core.some(f => f.path === 'assets/lobby/' + id + '-preview.webp'));
    }
    const salon = f => f.path.includes('/salon-v1/');
    assert.equal(manifest.core.some(salon), false);
    for (const pack of manifest.games) assert.equal(pack.files.filter(salon).length, ['open-world','after-hours','cafe-rush'].includes(pack.id) ? 5 : pack.id === 'cafe-critters' ? 1 : 0);
    const foyer = f => f.path.includes('/foyer-v1/');
    assert.equal(manifest.core.some(foyer), false);
    for (const pack of manifest.games) assert.equal(pack.files.filter(foyer).length, ['open-world','after-hours','cafe-rush'].includes(pack.id) ? 3 : 0);
    const magnolia = f => f.path.includes('/magnolia-v1/');
    assert.equal(manifest.core.some(magnolia), false);
    for (const pack of manifest.games) assert.equal(pack.files.filter(magnolia).length, ['open-world','after-hours','cafe-rush'].includes(pack.id) ? 3 : 0);
    assert.deepEqual(manifest.games.map(g => g.id), OFFLINE_GAME_IDS);
    assert.ok(manifest.core.length > 35);
    assert.ok(manifest.core.some(f => f.path === 'index.html'));
    assert.ok(manifest.core.some(f => f.path.endsWith('.woff2')));
    assert.ok(manifest.core.some(f => f.path.includes('-lite.png')));
    for (const pack of manifest.games) {
        assert.equal(pack.totalBytes, manifest.coreBytes + pack.bytes);
        assert.ok(pack.totalBytes <= OFFLINE_MAX_PACK_BYTES);
        assert.ok(pack.files.every(f => !f.path.includes('api/') && !f.path.startsWith('/')));
    }
    assert.ok(manifest.games.find(g => g.id === 'open-world').files.some(f => f.path === 'assets/companions/pishi/pishi.webp'));
    assert.ok(manifest.games.find(g => g.id === 'cafe-critters').files.some(f => f.path === 'assets/companions/pishi/portrait.webp'));
    assert.ok(manifest.games.find(g => g.id === 'open-world').files.some(f => f.path.includes('lod-1024/')));
});

test('classic Helia shares verified lobby and turnaround art across all offline games with a legacy fallback', t => {
    const { root, write } = fixture();
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const build = () => buildOfflinePackManifest({ release: root, entry, releaseId: version });
    assert.ok(!build().core.some(row => row.path === HELIA_CLASSIC_TURNAROUND));
    for (const file of [...starlightFiles('world', 'lite'), HELIA_CONTOURS, HELIA_TURNAROUND]) write(file);
    assert.throws(build, /Missing PWA asset: assets\/classic/);
    const sheet = write(HELIA_CLASSIC_TURNAROUND, 'new turnaround');
    const { core, games } = build();
    for (const name of ['nocturne', 'portrait', 'turnaround']) {
        const path = 'assets/classic/helia/17.0/' + name + '.webp';
        const records = core.filter(row => row.path === path);
        assert.equal(records.length, 1);
        assert.equal(records[0].sha256, createHash('sha256').update(readFileSync(join(root, path))).digest('hex'));
        assert.ok(!games.some(game => game.files.some(row => row.path === path)));
    }
    assert.ok(core.some(row => row.path === HELIA_TURNAROUND));
    truncateSync(sheet, OFFLINE_HASH_MAX_BYTES + 1);
    assert.throws(build, /Invalid offline classic image size/);
});

test('mobile fast release selects actual pixel-exact lite WebP in offline core and rejects duplicate formats', t => {
    const { root, write } = fixture(); t.after(() => rmSync(root, { recursive: true, force: true }));
    const slug = BUILTIN_CHARACTER_SLUGS[0], packVersion = characterPackVersion(slug);
    const base = 'assets/characters/' + slug + '/' + slug + '-spritesheet-v' + packVersion + '-lite';
    renameSync(join(root, base + '.png'), join(root, base + '.webp'));
    const manifest = buildOfflinePackManifest({ release: root, entry, releaseId: version });
    assert.ok(manifest.core.some(f => f.path === base + '.webp'));
    assert.ok(!manifest.core.some(f => f.path === base + '.png'));
    write(base + '.png');
    assert.throws(() => buildOfflinePackManifest({ release: root, entry, releaseId: version }),
        /Missing or ambiguous offline lite atlas/);
});

test('a broken or oversized release fails before any offline manifest is published', t => {
    const { root } = fixture(); t.after(() => rmSync(root, { recursive: true, force: true }));
    assert.throws(() => buildOfflinePackManifest({ release: root, entry, releaseId: 'invalid' }),
        /release hash/);
    const oversize = join(root, 'assets/environments/demian-fbx/floorplan-detail.webp');
    truncateSync(oversize, OFFLINE_MAX_PACK_BYTES + 1);
    assert.throws(() => buildOfflinePackManifest({ release: root, entry, releaseId: version }),
        /exceeds 96 MiB/);
    truncateSync(oversize, 4);
    rmSync(join(root, 'index.html'));
    assert.throws(() => buildOfflinePackManifest({ release: root, entry, releaseId: version }),
        /Missing PWA asset/);
});

test('offline message exchange forwards progress, success and explicit worker errors', async () => {
    const worker = { postMessage(_data, ports) {
        const port = ports[0];
        port.postMessage({ type: 'PROGRESS', done: 1, total: 3 });
        port.postMessage({ type: 'DONE', coreReady: true, games: { 'dino-run': true } });
    } };
    const progress = [];
    const ready = await sendPwaMessage(worker, { type: 'DEMIAN_PACK_DOWNLOAD', id: 'dino-run' },
        { onProgress: x => progress.push(x.done), timeoutMs: 2000 });
    assert.deepEqual(progress, [1]);
    assert.equal(ready.games['dino-run'], true);
    await assert.rejects(sendPwaMessage({
        postMessage(_data, ports) { ports[0].postMessage({ type: 'ERROR', message: 'quota' }); },
    }, { type: 'DEMIAN_PACK_DOWNLOAD', id: 'dino-run' }), /quota/);
    await assert.rejects(sendPwaMessage(null, { type: 'DEMIAN_PACK_STATUS' }), /Service Worker/);
});

test('worker only downloads on explicit message, refuses private API caching, and gates offline shell on a ready marker', () => {
    const sw = readFileSync(new URL('../../../tools/templates/service-worker.js', import.meta.url), 'utf8');
    assert.match(sw, /DEMIAN_PACK_DOWNLOAD/);
    assert.match(sw, /DEMIAN_PACK_REMOVE/);
    assert.match(sw, /request\.headers\.has\('Authorization'\)/);
    assert.match(sw, /request\.credentials === 'include'/);
    assert.match(sw, /request\.credentials === 'include' && !publicStatic/);
    assert.match(sw, /\['image', 'font', 'style', 'script'\]/);
    const visual = readFileSync(new URL('../../../resources/js/game/characters/runtime/CharacterVisualService.js', import.meta.url), 'utf8');
    assert.match(visual, /navigator\?\.onLine === false/);
    assert.match(sw, /isReady\(CORE_CACHE, 'core'\)/);
    assert.match(sw, /await caches\.delete\(cacheName\)/);
    const activation = sw.slice(sw.indexOf("if (type === 'DEMIAN_ACTIVATE_UPDATE')"),sw.indexOf("if (!['DEMIAN_PACK_STATUS'"));
    assert.match(activation,/event\.waitUntil\(\(async \(\) =>/);
    assert.match(activation,/event\.data\.release !== RELEASE_ID/);
    assert.match(activation,/await self\.skipWaiting\(\)/);
    assert.match(activation,/ACTIVATION_REQUESTED/);
    assert.equal([...sw.matchAll(/self\.skipWaiting\(/g)].length,1,'activation must remain explicit');
    assert.doesNotMatch(sw, /fetch\([^)]*\/api\/v1\/arcade/);
});

test('offline game packs include versioned game chunks and their shared dependencies', () => {
    const names = {
        'open-world': 'open-world/OpenWorldGame.js',
        'dino-run': 'dino-run/DinoRunGame.js',
        'after-hours': 'after-hours/AfterHoursGame.js',
        'cafe-rush': 'cafe-rush/CafeRushGame.js',
        'cafe-critters': 'cafe-critters/CafeCrittersGame.js',
        'coffee-crash': 'coffee-crash/CoffeeCrashGame.js',
        'cafe-drift': 'cafe-drift/CafeDriftGame.js',
    };
    const vite = {
        'resources/js/app.js': { file: 'assets/app.js', imports: ['_base'],
            dynamicImports: Object.values(names).map(n => 'resources/js/game/games/' + n) },
        '_base': { file: 'assets/boot.js' },
        '_game-shared': { file: 'assets/shared-game.js' },
    };
    for (const [id, name] of Object.entries(names)) {
        vite['resources/js/game/games/' + name] = {
            file: 'assets/' + id + '.js', isDynamicEntry: true, imports: ['_game-shared'],
        };
    }
    const pwaKey='resources/js/game/performance/PwaUpdateController.js';
    const gameKey='resources/js/game/games/'+names['open-world'];
    // Model Vite/Rolldown hoisting lazy edges into a statically imported chunk.
    vite._base.dynamicImports=[pwaKey,gameKey];
    vite[pwaKey]={file:'assets/pwa.js',isDynamicEntry:true,imports:['_pwa-helper']};
    vite['_pwa-helper']={file:'assets/pwa-helper.js',dynamicImports:['_pwa-lazy']};
    vite['_pwa-lazy']={file:'assets/pwa-lazy.js'};
    const result = splitOfflineModules(vite);
    assert.ok(result.core.includes('build/assets/pwa.js'));
    assert.ok(result.core.includes('build/assets/pwa-helper.js'));
    assert.ok(result.core.includes('build/assets/pwa-lazy.js'));
    assert.ok(result.core.includes('build/assets/boot.js'));
    assert.ok(!result.core.includes('build/assets/open-world.js'));
    for (const id of OFFLINE_GAME_IDS) {
        assert.ok(result.games[id].includes('build/assets/' + id + '.js'));
        assert.ok(result.games[id].includes('build/assets/shared-game.js'));
    }
    // A standalone emitted PWA root must still be retained; do not make
    // unrelated optional games eager merely to resolve the PWA chunk.
    vite._base.dynamicImports=[gameKey];
    const standalone=splitOfflineModules(vite);
    assert.ok(standalone.core.includes('build/assets/pwa.js'));
    assert.ok(!standalone.core.includes('build/assets/open-world.js'));
    delete vite['resources/js/game/games/' + names['open-world']];
    assert.throws(() => splitOfflineModules(vite), /Missing offline game chunk/);
});

test('the selection exposes release updates without an offline-download panel', () => {
    const controller = readFileSync(new URL('../../../resources/js/game/performance/PwaUpdateController.js', import.meta.url), 'utf8');
    assert.doesNotMatch(controller, /PwaOfflineManager|DEMIAN_PACK_DOWNLOAD/);
    assert.match(controller, /querySelector\('\[data-pwa-update-host\]'\)/);
    for (const path of ['../../../resources/views/demian.blade.php', '../../../../playable/index.html']) {
        const html = readFileSync(new URL(path, import.meta.url), 'utf8');
        assert.match(html, /data-pwa-update-host/);
        assert.doesNotMatch(html, /demian-offline-manager|بازی بدون اینترنت/);
    }
});
