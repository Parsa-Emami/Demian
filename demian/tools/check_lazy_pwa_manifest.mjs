import { releaseCastForMarkup } from '../resources/js/game/characters/ReleaseCast.js';
// Verify Vite output and real release offline manifest rather than source text.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { splitOfflineModules, offlineGameIds } from './offline_pack_manifest.mjs';
const root = resolve(import.meta.dirname, '..');
const vite = JSON.parse(readFileSync(resolve(root, '_site/build/manifest.json'), 'utf8'));
const offline = JSON.parse(readFileSync(resolve(root, '_site/offline-packs.json'), 'utf8'));
const entry = vite['resources/js/app.js'];
assert.ok(entry?.isEntry, 'Missing Vite entry');
const eager = new Set();
function follow(key, visited = new Set()) {
    if (visited.has(key)) return;
    visited.add(key);
    const row = vite[key];
    assert.ok(row?.file, 'Invalid eager dependency: ' + key);
    eager.add('build/' + row.file);
    for (const css of row.css ?? []) eager.add('build/' + css);
    for (const asset of row.assets ?? []) eager.add('build/' + asset);
    for (const child of row.imports ?? []) follow(child, visited);
}
follow('resources/js/app.js');
const graph = splitOfflineModules(vite);
const pwa = vite['resources/js/game/performance/PwaUpdateController.js'];
assert.ok(pwa?.isDynamicEntry, 'PWA controller must load after hydration');
assert.ok(!eager.has('build/' + pwa.file), 'PWA controller included in startup');
assert.ok(graph.core.includes('build/' + pwa.file), 'PWA absent from offline core');
assert.ok(offline.core.some(row => row.path === 'build/' + pwa.file), 'PWA absent from emitted offline pack');
const stage = vite['resources/js/game/core/PostProcessingPipeline.js'];
assert.ok(stage?.isDynamicEntry, 'The stage shader must load on demand');
for (const chunk of [stage, ...stage.imports.map(key => vite[key]).filter(row => row.name === 'three.module')]) {
    const path = 'build/' + chunk.file;
    assert.ok(!eager.has(path), 'Stage module in initial download ' + path);
    assert.ok(graph.core.includes(path) && offline.core.some(row => row.path === path && row.sha256), 'Missing offline ' + path);
}
const viewer = vite['resources/js/ui/ClassicCharacterViewer.js'];
assert.ok(viewer?.isDynamicEntry, 'Classic viewer must load on demand');
const viewerPath = 'build/' + viewer.file;
assert.ok(!eager.has(viewerPath), 'Classic viewer entered the initial download');
assert.ok(graph.core.includes(viewerPath) && offline.core.some(row => row.path === viewerPath), 'Missing offline ' + viewerPath);
for (const [key, row] of Object.entries(vite)) {
    assert.ok(!key.includes('/helia3d/') && !/^assets\/(?:HeliaViewer|HeliaSurface|WorldFaces|WorldCast)-/.test(row.file),
        'A 3D character module leaked into the classic release: ' + key);
}
const cast = releaseCastForMarkup(readFileSync(resolve(root, '_site/index.html'), 'utf8'));
assert.deepEqual(JSON.parse(readFileSync(resolve(root, '_site/characters.json'), 'utf8')).data.map(row => row.slug), cast);
if (cast.includes('hannaneh')) {
    for (const slug of cast) {
        for (const file of ['portrait', 'nocturne', 'turnaround']) {
            const path = `assets/classic/${slug}/17.0/${file}.webp`;
            assert.ok(offline.core.some(row => row.path === path && row.sha256), 'Missing verified offline ' + path);
        }
    }
}
const inspectorKey = 'resources/js/game/rendering3d/FbxCafeInspector.js';
const inspector = vite[inspectorKey];
assert.ok(inspector?.isDynamicEntry, 'Map inspector must stay separate from the 2D world');
const inspectorPath = 'build/' + inspector.file;
assert.ok(!eager.has(inspectorPath) && !graph.core.includes(inspectorPath), 'Inspector leaked into the shell');
assert.ok(vite['resources/js/game/games/open-world/OpenWorldGame.js'].dynamicImports.includes(inspectorKey));
assert.ok(offline.games.find(game => game.id === 'open-world').files.some(file => file.path === inspectorPath),
    'Saved world is missing the optional inspector');
const expectedIds = offlineGameIds(vite);
const games = {
    'open-world': 'open-world/OpenWorldGame.js',
    'dino-run': 'dino-run/DinoRunGame.js',
    'after-hours': 'after-hours/AfterHoursGame.js',
    'cafe-rush': 'cafe-rush/CafeRushGame.js',
    'cafe-critters': 'cafe-critters/CafeCrittersGame.js',
    'coffee-crash': 'coffee-crash/CoffeeCrashGame.js',
    'cafe-drift': 'cafe-drift/CafeDriftGame.js',
};
if (expectedIds.includes('boss-arena')) games['boss-arena'] = 'boss-arena/BossArenaGame.js';
const styles = {
    'boss-arena': ['boss-arena'],
    'open-world': [],
    'dino-run': ['phase5-step23-dino-run'],
    'after-hours': ['after-hours'],
    'cafe-rush': ['after-hours', 'cafe-rush'],
    'cafe-critters': ['after-hours', 'cafe-critters'],
    'coffee-crash': ['coffee-crash'],
    'cafe-drift': [],
};
assert.deepEqual(offline.games.map(x => x.id), expectedIds);
for (const [id, name] of Object.entries(games)) {
    const row = vite['resources/js/game/games/' + name];
    assert.ok(row?.isDynamicEntry, 'Missing game chunk: ' + id);
    assert.ok(!eager.has('build/' + row.file), 'Eager game chunk: ' + id);
    assert.ok(graph.games[id].includes('build/' + row.file), 'Offline split misses ' + id);
    for (const [otherId, otherName] of Object.entries(games)) {
        if (otherId === id) continue;
        const other = vite['resources/js/game/games/' + otherName];
        assert.ok(!graph.games[id].includes('build/' + other.file),
            'One selected game downloads unrelated game chunk: ' + id + ' / ' + otherId);
    }
    const selected = offline.games.find(x => x.id === id);
    assert.ok(selected?.files.some(x => x.path === 'build/' + row.file),
        'Offline pack missing game: ' + id);
    if (id === 'cafe-drift') {
        // Café Drift imports its CSS from within the game module itself.
        // Vite records this stylesheet in the game's CSS array; re-importing
        // it as a standalone dynamic CSS entry would duplicate downloads.
        assert.ok((row.css ?? []).length, 'Café Drift game-bound CSS missing');
        for (const css of row.css ?? []) {
            const path = 'build/' + css;
            assert.ok(!eager.has(path), 'Café Drift CSS leaked into startup');
            assert.ok(selected.files.some(asset => asset.path === path),
                'Café Drift game-bound CSS absent from offline pack');
        }
    }
    for (const name of styles[id]) {
        const css = vite['resources/css/' + name + '.css'];
        assert.ok(css?.file, 'Missing dynamic stylesheet: ' + name);
        const path = 'build/' + css.file;
        assert.ok(!eager.has(path) && !graph.core.includes(path),
            'Game stylesheet leaked into initial/core graph: ' + name);
        assert.ok(graph.games[id].includes(path), 'Game offline graph misses style: ' + name);
        assert.ok(selected.files.some(asset => asset.path === path),
            'Offline release misses game stylesheet: ' + id + '/' + name);
    }
}
console.log('PASS: Selective game chunks, deferred PWA, and isolated offline game styles.');
