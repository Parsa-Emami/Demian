import { posix as path } from 'node:path';
import { parseSync } from 'vite';

const kernel = 'game/runtime/d2d/';
const simulation = /(?:Model|Simulation|Replay)\.js$|^game\/(?:shared\/(?:collision|navigation)\/|security\/ReplayIntegrity\.js|games\/tetris\/(?:domain|replay)\/)/;
const character = /^game\/(?:characters\/|managers\/CharacterManager\.js|combat\/.*Animation\.js|core\/AnimationRegistry\.ts)/;
const spatial = new Set([
    'game/games/open-world/world/CafeSpatialModel.js',
    'game/games/open-world/world/CafeTravelSafety.js',
    'game/games/open-world/world/WorldPartition.js',
    'game/games/open-world/entities/GroundCompanion.js',
    'game/shared/interaction/InteractionService.js',
]);
const actors = new Set([
    'game/characters/SpriteCharacter.js', 'game/characters/SpriteAnimator.js',
    'game/characters/FrameAnimator.js', 'game/npc/NpcBrain.js',
]);
const previewAccess = new Map([
    ['game/characters/CharacterVisualContract.js', ['globalThis.document']],
    ['game/characters/manifests/PracticeCharacterRoster.js', ['globalThis.document']],
    ['game/characters/manifests/CharacterManifestRegistry.js', [
        'globalThis.document', 'globalThis.setTimeout', 'globalThis.clearTimeout', 'fetch',
    ]],
]);
const presentation = /\/(?:rendering[23]d|render|ui|shell|persistence|assets|settings|network)\/|(?:Renderer|Canvas|Ui|Hud|Store|Audio)\.js$/;
const canvasMethods = new Set(['getContext', 'drawImage', 'fillRect', 'clearRect', 'fillText', 'getImageData']);
const browser = new Set([
    'THREE', 'window', 'self', 'globalThis', 'document', 'navigator', 'HTMLElement', 'HTMLCanvasElement',
    'CanvasRenderingContext2D', 'OffscreenCanvas', 'Image', 'ImageData', 'Audio', 'AudioContext',
    'Path2D', 'ImageBitmap', 'createImageBitmap', 'WebGLRenderingContext', 'Worker', 'matchMedia',
    'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'localStorage', 'sessionStorage',
    'indexedDB', 'caches', 'fetch', 'WebSocket', 'XMLHttpRequest', 'addEventListener', 'setInterval', 'setTimeout',
]);

const cameras = new Set([
    'game/core/CameraController.js', 'game/core/CameraGestures.js',
    'game/rendering2d/PixelCamera2D.js', 'game/rendering2d/CharacterFollowRig.js',
    'game/games/open-world/render/OpenWorldPixelRenderer.js',
]);

const threeOwners = new Map([
    ['Legacy post-processing', ['core/PostProcessingPipeline.js']],
    ['Tetris blocks and effects', ['games/tetris/render/BlockPool.js', 'games/tetris/render/TetrisEffects.js']],
    ['Optional FBX café inspector', ['rendering3d/FbxCafeInspector.js']],
].flatMap(([reason, files]) => files.map(file => ['game/' + file, reason])));

const geometryImports = new Map([
    ['game/helia3d/HeliaRig.js', ['math/Euler', 'math/Matrix4', 'math/Quaternion', 'math/Vector3']],
    ['game/helia3d/HeliaSculpt.js', ['core/BufferGeometry', 'core/BufferAttribute', 'extras/curves/CatmullRomCurve3', 'math/Vector3']],
    ['game/helia3d/HeliaSurface.js', ['math/Matrix4']],
]);

const addons = new Map([
    ['game/core/PostProcessingPipeline.js', [
        'postprocessing/EffectComposer.js', 'postprocessing/RenderPass.js',
        'postprocessing/UnrealBloomPass.js', 'postprocessing/OutputPass.js',
    ]],
    ['game/rendering3d/FbxCafeInspector.js', [
        'loaders/GLTFLoader.js', 'controls/OrbitControls.js', 'libs/fflate.module.js',
    ]],
]);

function inspect(file, source) {
    const { program, errors } = parseSync(file, source);
    if (errors.length) throw Error(file + ': ' + errors[0].message);
    const imports = new Set();
    const host = new Set();

    function visit(node, parent, locals) {
        if (!node?.type) return;
        if (Array.isArray(node.params)) locals = new Set([...locals, ...node.params.map(param => param.name)]);
        const request = node.type === 'CallExpression' && node.callee.name === 'require'
            ? node.arguments[0] : node.source;
        if (request?.type) {
            const name = request.type === 'TemplateLiteral' && !request.expressions.length
                ? request.quasis[0].value.cooked : request.value;
            if (typeof name !== 'string') throw Error(file + ': computed module dependency');
            imports.add(name);
        }
        if (node.type === 'Identifier' && browser.has(node.name) && !locals.has(node.name)
            && (parent.computed || (parent.property !== node && parent.key !== node))) {
            host.add(node.name === 'globalThis' && parent.object === node && !parent.computed
                ? 'globalThis.' + parent.property.name : node.name);
        }
        if (node.type === 'MemberExpression') {
            const property = node.property.name ?? node.property.value;
            if (canvasMethods.has(property)) host.add('Canvas API');
            if (property === 'THREE') host.add('THREE');
        }
        for (const child of Object.values(node)) {
            if (Array.isArray(child)) child.forEach(item => visit(item, node, locals));
            else if (child?.type) visit(child, node, locals);
        }
    }

    visit(program, null, new Set());
    return { imports, host };
}

export function checkD2DBoundaries(sources) {
    const graph = new Map();
    for (const [file, source] of sources) {
        const module = inspect(file, source);
        graph.set(file, module);
        for (const specifier of module.imports) {
            if (!file.startsWith('game/helia3d/') && /(?:^|\/)helia3d(?:[/?#]|$)/.test(specifier)) {
                throw Error(file + ': external dependency on retired character renderer ' + specifier);
            }
            if (!/(^|\/)three(?:[/?#]|$)/.test(specifier)) continue;
            if (geometryImports.get(file)?.some(name => specifier === 'three/src/' + name + '.js')) continue;
            if (specifier === 'three' && threeOwners.has(file)) continue;
            if (addons.get(file)?.some(addon => specifier === 'three/addons/' + addon)) continue;
            const reason = threeOwners.get(file);
            throw Error(file + ': unexpected Three.js dependency ' + specifier + (reason ? ' (' + reason + ')' : ''));
        }
    }

    const visited = new Set();
    function check(file, chain, scope) {
        const key = scope + ':' + file;
        if (visited.has(key)) return;
        visited.add(key);
        const module = graph.get(file);
        const headless = scope !== 'presentation';
        const allowed = scope === 'actor' ? previewAccess.get(file) ?? [] : [];
        if (file.startsWith(kernel) && !file.endsWith('.js')) throw Error(chain + ': expected plain JavaScript');
        if (!module || (headless && presentation.test(file))) throw Error(chain + ': outside simulation');
        const forbidden = [...module.host].filter(name => (headless || name === 'THREE') && !allowed.includes(name));
        if (forbidden.length) throw Error(chain + ': host dependency ' + forbidden.join(', '));
        for (const specifier of module.imports) {
            const target = path.join(path.dirname(file), specifier);
            const next = chain + ' -> ' + specifier;
            if (!/^\.\.?\//.test(specifier)) throw Error(next + ': external dependency');
            if (file.startsWith(kernel) && !target.startsWith(kernel)) throw Error(next + ': outside D2D');
            if (!file.startsWith(kernel) && target.endsWith('.json')) continue;
            const resolved = !headless && !path.extname(target) ? target + '.js' : target;
            check(resolved, next, scope);
        }
    }
    for (const file of graph.keys()) {
        if (file.startsWith(kernel) || simulation.test(file) || spatial.has(file)) check(file, file, 'simulation');
        if (actors.has(file)) check(file, file, 'actor');
        else if (character.test(file) || cameras.has(file)) check(file, file, 'presentation');
    }
}
