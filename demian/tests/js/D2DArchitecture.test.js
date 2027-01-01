import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import test from 'node:test';
import { checkD2DBoundaries } from '../../tools/validation/d2dBoundaries.mjs';

const root = resolve(import.meta.dirname, '../../resources/js');
const kernel = 'game/runtime/d2d/';
const reExport = path => 'export * from ' + JSON.stringify(path);
const lazyImport = path => 'import(' + JSON.stringify(path) + ')';

test('D2D is self-contained, simulation stays headless and Three.js imports stay confined', () => {
    const sources = readdirSync(root, { recursive: true })
        .filter(file => /\.[cm]?[jt]sx?$/.test(file))
        .map(file => [file.split(sep).join('/'), readFileSync(join(root, file), 'utf8')]);
    assert.ok(sources.some(([file]) => file.startsWith(kernel)), 'Missing D2D runtime');
    checkD2DBoundaries(sources);
});

test('D2D rejects browser, canvas, storage and dependencies outside its own layer', () => {
    for (const source of [
        'document.createElement("canvas")', 'ctx.drawImage(image, 0, 0)', 'new OffscreenCanvas(2, 2)',
        'globalThis["localStorage"]', 'sessionStorage.clear()', 'requestAnimationFrame(step)',
        'import "node:fs"', reExport('../GameRuntime.js'), 'import(path)',
    ]) {
        assert.throws(() => checkD2DBoundaries([[kernel + 'step.js', source]]),
            /host dependency|external dependency|outside D2D|computed module/, source);
    }
});

test('new Three.js imports fail even through re-exports, dynamic imports and legacy add-ons', () => {
    for (const [file, source] of [
        ['game/main.js', 'import "three"'],
        ['game/main.js', 'export * from "three/webgpu"'],
        ['game/main.js', 'import("three")'],
        ['game/main.js', 'require("three")'],
        ['game/main.js', 'import(`three/addons/loaders/GLTFLoader.js`)'],
        ['game/characters/SpriteCharacter.js', 'import "three/addons/loaders/GLTFLoader.js"'],
    ]) assert.throws(() => checkD2DBoundaries([[file, source]]), /unexpected Three.js/, source);
});

test('classic games and roster previews cannot load retired character renderers', () => {
    checkD2DBoundaries([['game/helia3d/HeliaRig.js', 'import "./HeliaSurface.js"']]);
    for (const [file, source] of [
        ['game/main.js', 'import "./helia3d/HeliaTravel.js"'],
        ['game/games/after-hours/AfterHoursRenderer.js', reExport('../../helia3d/HeliaSculpt.js')],
        ['ui/ClassicCharacterViewer.js', lazyImport('../game/helia3d/HeliaSurface.js')],
    ]) assert.throws(() => checkD2DBoundaries([[file, source]]), /retired character renderer/, source);
});

test('character and camera adapters cannot reach Three.js through retained scene modules', () => {
    const postFX = ['game/core/PostProcessingPipeline.js', 'import "three"'];
    checkD2DBoundaries([postFX]);
    for (const owner of [
        'core/CameraController.js', 'core/CameraGestures.js', 'rendering2d/CharacterFollowRig.js',
        'rendering2d/PixelCamera2D.js', 'games/open-world/render/OpenWorldPixelRenderer.js',
        'characters/SpriteCharacter.js', 'characters/SpriteAnimator.js', 'characters/FrameAnimator.js',
        'characters/CharacterSpeechBubble.js', 'characters/runtime/CharacterAssetLoader.js',
        'characters/motion/MasterMotionController.js', 'managers/CharacterManager.js', 'npc/NpcBrain.js',
    ]) {
        const file = 'game/' + owner;
        const helper = '../'.repeat(owner.split('/').length - 1) + 'helper.js';
        assert.throws(() => checkD2DBoundaries([[file, 'import "three"']]), /unexpected Three.js/, owner);
        assert.throws(() => checkD2DBoundaries([[file, lazyImport(helper)],
            ['game/helper.js', reExport('./core/PostProcessingPipeline.js')], postFX,
        ]), /helper.*PostProcessingPipeline.*(THREE|three)/, owner);
        assert.throws(() => checkD2DBoundaries([[file, 'new globalThis.THREE.Vector3()']]), /host dependency.*THREE/, owner);
    }
});

test('a browser adapter reachable by the manager stays outside actor updates', () => {
    const adapter = [
        ['game/managers/CharacterManager.js', lazyImport('../characters/CharacterSpeechBubble.js')],
        ['game/characters/CharacterSpeechBubble.js', 'document.createElement("canvas")'],
    ];
    checkD2DBoundaries(adapter);
    for (const entry of ['characters/SpriteCharacter.js', 'characters/SpriteAnimator.js', 'npc/NpcBrain.js']) {
        assert.throws(() => checkD2DBoundaries([...adapter,
            ['game/' + entry, reExport('../characters/CharacterSpeechBubble.js')],
        ]), /CharacterSpeechBubble.*host dependency.*document/, entry);
    }
});

test('roster preview permissions are limited to existing metadata APIs and actor dependencies', () => {
    const actor = ['game/characters/FrameAnimator.js', reExport('./CharacterVisualContract.js')];
    const metadata = ['game/characters/CharacterVisualContract.js', 'globalThis.document?.baseURI'];
    checkD2DBoundaries([actor, metadata]);
    assert.throws(() => checkD2DBoundaries([actor, [metadata[0], 'globalThis.localStorage']]), /localStorage/);
    assert.throws(() => checkD2DBoundaries([actor, metadata,
        ['game/characters/CharacterLocomotionModel.js', actor[1]],
    ]), /CharacterLocomotionModel.*host dependency/);
});

test('replay checks follow helpers and cycles without treating strings or local parameters as globals', () => {
    const chain = [
        ['game/RunnerReplay.js', reExport('./helper.js')],
        ['game/helper.js', 'import "./RunnerReplay.js"; ' + lazyImport('./leaf.js')],
    ];
    checkD2DBoundaries([...chain, ['game/leaf.js', 'const contact = window => window.from + "document"']]);
    assert.throws(() => checkD2DBoundaries([...chain, ['game/leaf.js', 'window.alert()']]), /RunnerReplay.*helper.*leaf.*window/);
    assert.throws(() => checkD2DBoundaries([...chain,
        ['game/leaf.js', 'import "./ui/Panel.js"'], ['game/ui/Panel.js', 'export const panel = 1'],
    ]), /Panel.js.*outside simulation/);
});

test('D2D-04 keeps spatial setup, steering and movement independent of rendering', () => {
    for (const file of ['games/open-world/world/CafeSpatialModel', 'games/open-world/world/WorldPartition',
        'games/open-world/entities/GroundCompanion', 'shared/interaction/InteractionService',
        'shared/collision/CollisionWorld', 'shared/navigation/NavigationGrid']) {
        assert.throws(() => checkD2DBoundaries([
            ['game/' + file + '.js', 'import "/view.js"'],
        ]), /external dependency|outside simulation/);
    }
});
