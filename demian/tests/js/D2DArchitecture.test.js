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
