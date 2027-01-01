import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { publishedCharacter } from '../../resources/js/game/characters/ReleaseCast.js';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const commit = '084be19e6ff317f4536d5d0d9637c4a357a4c35e';
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 64 * 1024 * 1024 });
const blob = path => git('show', commit + ':' + path);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const hashes = paths => Object.fromEntries(paths.map(path => [path, digest(blob(path))]));
const sources = names => names.map(name => 'demian/resources/js/game/' + name + '.js');
const d2d03 = {
    phase: 'D2D-03',
    reviewed: {
        'demian/resources/js/game/characters/SpriteCharacter.js': '66b8f512132be887ab32c08496bc63a19cdcdfaa633cdd50970ce4cbeb5e7f1b',
    },
};

const d2d04 = {
    phase: 'D2D-04',
    reviewed: {
        ...d2d03.reviewed,
        'demian/resources/js/game/characters/CharacterLocomotionModel.js': 'ef8237d18603a748fbb66a05437e7a383824beddabe15bf9766044202d2a03c2',
        'demian/resources/js/game/shared/collision/CollisionWorld.js': 'be2f1ff5b5af4edc8e2dc0366143ef0803f032cc0a06ce3e956e8372b2837ce8',
        'demian/resources/js/game/shared/collision/CollisionMath.js': '068e866bc4a0a52c122b9c9394885124ba73fce420a0620fd0b8e3d17310d433',
        'demian/resources/js/game/shared/navigation/NavigationGrid.js': '372d6d4094e6bf5fe15b9b674748ef873c2e0ee3167582af026354ec9504764c',
    },
};

const d2d11 = {
    phase: 'D2D-11',
    reviewed: {
        ...d2d04.reviewed,
        'demian/resources/js/game/runtime/GameRuntime.js': '08f5e0fb16f2b83e9d40fe5ab7a1931e8db3e7e42fbc4c978dbfca16e30d3633',
    },
};

const classic = {
    phase: 'Classic-17',
    reviewed: {
        ...d2d11.reviewed,
        // 3.43 page lifecycle isolation. The historical D2D-11 pin stays intact.
        'demian/resources/js/game/runtime/GameRuntime.js': '901dbebff2c43efbcdfa0e931fcffe4bc8448af5761d13669c6702293f4cce71',
        'demian/resources/js/game/characters/manifests/CharacterManifestRegistry.js': '7e3515d8f1b6d3db9e7bbf6ad7d062f4b24be013a456bd935db0ef2da6adc32d',
        'demian/resources/js/game/characters/motion/HeliaWorldMotion.js': 'af983925e330a83685224dc899bb558f7d8afbc1afea58cd7abfb6a385cf3a4d',
        'demian/resources/js/game/shared/cafe/CafeReferenceLayout.js': '5f50cf372b7b22ccb6054e4aded555bcb1a23a05634b53bec8a000f7d87226cd',
    },
};

function snapshot() {
    const { version, sourceCommit, releaseId, deploymentChannel } = JSON.parse(blob('playable/release-version.json'));
    const build = JSON.parse(blob('playable/build/manifest.json'));
    const entries = Object.keys(build).filter(key => key.endsWith('Game.js')).sort();
    const modes = entries.map(key => key.split('/').at(-2));
    const hz = Number(/DEFAULT_FIXED_STEP = 1 \/ (\d+)/.exec(blob(sources(['runtime/GameRuntime'])[0]).toString())[1]);
    const { bounds, colliders, floorRows } = JSON.parse(blob(sources(['shared/cafe/FbxCafeData'])[0])
        .toString().split('export default ')[1].trim().replace(/;$/, ''));
    const art = ['demian/resources/js/game/characters/helia-rabbit.png'];
    const revisions = {};
    for (const slug of ['helia']) {
        const base = 'playable/assets/characters/' + slug + '/';
        revisions[slug] = {};
        for (const variant of ['lite', 'compact', 'mobile', 'runtime', 'detail', 'runner']) {
            const folder = base + (variant === 'runner' ? 'dino-run-v16/' : '');
            const path = folder + (variant === 'runner' ? 'atlas.json' : slug + '-atlas-v16-' + variant + '.json');
            const { meta, pivot } = JSON.parse(blob(path));
            assert.equal(meta.slug, slug);
            assert.deepEqual(pivot, { x: .5, y: .94 });
            assert.match(meta.image, /^[a-zA-Z0-9.-]+$/);
            art.push(path, folder + meta.image);
            revisions[slug][variant] = meta.artRevision;
        }
    }
    return {
        schema: 1, commit, tree: git('rev-parse', commit + '^{tree}').toString().trim(),
        release: { version, sourceCommit, releaseId, deploymentChannel },
        modes, hz, revisions, cafe: {
            bounds, colliderCount: colliders.length, collision: digest(JSON.stringify(colliders)), floor: digest(JSON.stringify(floorRows)),
        },
        sha256: {
            gameplay: hashes(sources([
                'runtime/GameRuntime', 'characters/CharacterLocomotionModel', 'characters/SpriteCharacter',
                'characters/manifests/CharacterManifestRegistry', 'characters/motion/HeliaWorldMotion',
                'shared/cafe/FbxCafeData', 'shared/cafe/CafeWalkthroughScene', 'shared/cafe/CafeReferenceLayout',
                'shared/collision/CollisionWorld', 'shared/collision/CollisionMath', 'shared/navigation/NavigationGrid',
                'games/open-world/data/DemianReferenceCafeManifest', 'games/open-world/persistence/OpenWorldSaveStore',
                'games/open-world/world/CafeTravelSafety', 'games/dino-run/DinoRunModel', 'games/dino-run/RunnerReplay',
                'security/ReplayIntegrity',
            ])),
            art: hashes(art),
            entrypoints: hashes(['resources/js/app.js', 'resources/js/game/registry/GameDefinitions.js', ...entries]
                .map(path => 'demian/' + path)),
            presentation: hashes([
                ...sources(['core/CameraController', 'rendering2d/PixelCamera2D', 'rendering2d/CharacterFollowRig',
                    'rendering2d/CafePixelRenderer', 'rendering2d/CafeAtmosphere2D', 'rendering2d/PixelActorRenderer',
                    'games/open-world/render/OpenWorldPixelRenderer', 'characters/CharacterRenderState', 'characters/HeliaRabbit']),
                'playable/assets/environments/demian-fbx/floorplan.webp',
                'playable/assets/environments/demian-fbx/floorplan-detail.webp',
            ]),
            export: hashes(['playable/index.html', 'playable/release-version.json', 'playable/build/manifest.json',
                ...['resources/js/app.js', ...entries].map(key => 'playable/build/' + build[key].file)]),
        },
    };
}

function compare(reference, phase = {}) {
    const reviewed = phase.reviewed ?? {};
    for (const [path, hash] of Object.entries(reviewed)) {
        assert.ok(Object.hasOwn(reference.sha256.gameplay, path), 'Unknown gameplay path ' + path);
        assert.match(hash, /^[a-f0-9]{64}$/);
        assert.notEqual(hash, reference.sha256.gameplay[path]);
    }
    let checked = 0;
    const changed = {};
    for (const [group, files] of Object.entries(reference.sha256)) {
        if (group === 'export') continue;
        changed[group] = [];
        for (const [path, expected] of Object.entries(files)) {
            const subject = /^playable\/assets\/characters\/([^/]+)\//.exec(path)?.[1];
            const source = subject && !publishedCharacter(subject) ? path.replace('playable/', 'demian/public/') : path;
            const bytes = readFileSync(resolve(root, source));
            const content = /\.(js|json)$/.test(path) ? bytes.toString().replaceAll('\r\n', '\n') : bytes;
            const target = group === 'gameplay' ? reviewed[path] ?? expected : expected;
            if (digest(content) !== target) changed[group].push(path);
            checked++;
        }
    }
    console.log(JSON.stringify({ commit, ...phase, checked, changed }, null, 2));
    if (changed.gameplay.length || changed.art.length) process.exitCode = 1;
}

const action = process.argv[2];
if (action === '--print') {
    console.log(JSON.stringify(snapshot(), null, 2));
} else if (['--verify', '--compare', '--compare-d2d-03', '--compare-d2d-04', '--compare-d2d-11', '--compare-classic'].includes(action)) {
    const reference = JSON.parse(readFileSync(resolve(root, 'demian/docs/d2d-01/baseline.json')));
    assert.equal(reference.commit, commit);
    if (action === '--compare') compare(reference);
    else if (action === '--compare-classic') compare(reference, classic);
    else if (action === '--compare-d2d-11') compare(reference, d2d11);
    else if (action === '--compare-d2d-04') compare(reference, d2d04);
    else if (action === '--compare-d2d-03') compare(reference, d2d03);
    else {
        assert.deepEqual(snapshot(), reference);
        console.log('D2D-01 source and preview verified against ' + commit);
    }
} else {
    throw new Error('Usage: node tools/d2d/baseline.mjs --print | --verify | --compare | --compare-d2d-03 | --compare-d2d-04 | --compare-d2d-11 | --compare-classic');
}
