import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { build } from 'vite';

const reference = 'a2fc8797e0c40579636298bbb524bdcd03facd7b';
const root = resolve(import.meta.dirname, '../../..');
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 16 * 1024 * 1024 });
const asset = path => git('show', reference + ':playable/' + path).toString();

async function bundle(dir) {
    const source = git('archive', reference, 'demian/resources/js', 'demian/resources/game');
    execFileSync('tar', ['-xf', '-', '-C', dir], { input: source });
    await symlink(join(root, 'demian/node_modules'), join(dir, 'node_modules'), 'junction');
    await symlink(join(root, 'demian/resources'), join(dir, 'current'), 'junction');
    const entry = join(dir, 'parity.js');
    await writeFile(entry, `
        export { Scene, Texture } from 'three';
        ${['demian/resources', 'current'].map((path, i) => `
            export { default as World${i} } from './${path}/js/game/characters/SpriteCharacter.js';
            export { default as Avatar${i} } from './${path}/js/game/characters/CanvasCharacterAvatar.js';
            export { default as Runner${i} } from './${path}/js/game/games/dino-run/DinoRunGame.js';
            export { characterRenderPose as pose${i} } from './${path}/js/game/characters/CharacterRenderState.js';
        `).join('')}
    `);
    const [result] = await build({
        root: dir, configFile: false, publicDir: false, logLevel: 'error',
        build: { write: false, minify: false, lib: { entry, name: 'Parity', formats: ['iife'] } },
    });
    return result.output[0].code;
}

function compare({ character, world, runner }) {
    const { slug } = character;
    const dt = 1 / 60;
    const api = window.Parity;
    if (api.World0 === api.World1 || api.Runner0 === api.Runner1) throw Error('Expected independent builds');
    Math.random = () => .5;
    const actors = [
        new api.World0({ character, atlas: JSON.parse(world), controlled: true, scene: new api.Scene(), texture: new api.Texture() }),
        new api.World1({ character, atlas: JSON.parse(world), controlled: true }),
    ];
    actors[0].group.position.set(-2, 0, 3);
    actors[1].position.set(-2, 3);
    const games = [0, 1].map(i => {
        const game = new api['Runner' + i]();
        game.context = { app: { sessionState: 'playing' }, root: document.body, eventBus: { emit() {} } };
        game.actor = { position: { x: 86, z: 0 }, forward: { x: 1, z: 0 } };
        game.avatar = new api['Avatar' + i]({ slug, atlas: JSON.parse(runner ?? world), image: {}, player: true, sideView: true });
        game.model.reset({ seed: 42 });
        game.model.spawnIn = Infinity;
        return game;
    });
    function sample(actor, index) {
        const { state, direction, facing, animator, visual } = actor;
        const frame = animator.currentFrameName();
        if (!actor.atlas.frames[frame]) throw Error(slug + ' missing frame ' + frame);
        return {
            state, direction, facing, frame, clip: animator.animationName, playback: animator.playbackSnapshot(),
            between: animator.sample(.5), pose: api['pose' + index](actor), interpolated: api['pose' + index](actor, .5),
            visual, height: actor.visualHeight(),
        };
    }
    const headings = new Set();
    function trace(mode, route, step) {
        const states = new Set();
        let ticks = 0;
        for (const [duration, input] of route) {
            for (let t = 0; t < duration; t++) {
                const expected = step(0, input);
                const actual = step(1, input);
                ticks++;
                for (const key of Object.keys(expected)) {
                    if (JSON.stringify(expected[key]) !== JSON.stringify(actual[key])) {
                        throw Error(`${slug} ${mode} tick ${ticks} ${key}: ${JSON.stringify(expected[key])} → ${JSON.stringify(actual[key])}`);
                    }
                }
                states.add(actual.state);
            }
        }
        return { ticks, states: [...states] };
    }
    const idle = { x: 0, z: 0 };
    const route = [];
    for (let heading = 0; heading < 8; heading++) {
        const x = Math.cos(heading * Math.PI / 4), z = Math.sin(heading * Math.PI / 4);
        route.push([36, { x, z }], [36, { x: x * .8, z: z * .8, run: true }], [36, { x, z, run: true }]);
    }
    route.push([25, { x: -1, z: 0, run: true }], [35, idle], [1, { ...idle, jump: true, jumpHeld: true }],
        [65, { ...idle, jumpHeld: true }], [1, { x: 1, z: 0, jump: true }], [50, { x: 1, z: 0, jumpHeld: false }],
        [1, { ...idle, slide: true }], [42, idle], [25, { x: 0, z: 1, crawl: true }], [35, idle],
        [1, { ...idle, dash: true }], [32, idle], [1, { ...idle, dodge: true }], [50, idle],
        [1, { ...idle, wave: true }], [85, idle]);
    const movement = trace('world', route, (i, input) => {
        const actor = actors[i];
        actor.update(dt, input);
        if (i && ['walk', 'run', 'sprint'].includes(actor.state)) headings.add(actor.state + '-' + actor.direction);
        return {
            ...sample(actor, i), focus: actor.focusPoint(), grounded: actor.grounded, jumpVelocity: actor.jumpVelocity,
            speed: actor.speed(), velocity: [actor.velocity.x, actor.velocity.z], width: actor.bodyWorldWidth,
        };
    });
    for (const actor of actors) actor.dispose();
    const run = trace('runner', [[1, { jump: true, jumpHeld: true }], [60, { jumpHeld: true }],
        [28, { duck: true }], [40, {}]], (i, input) => {
        const game = games[i];
        game.fixedUpdate(dt, input);
        const { y, vy, duck, distance } = game.model;
        return { ...sample(game.avatar, i), y, vy, duck, distance, speed: game.avatar.speedValue };
    });
    return { movement, run, headings: [...headings] };
}

const dir = await mkdtemp(join(tmpdir(), 'demian-parity-'));
let browser;
try {
    const code = await bundle(dir);
    browser = await chromium.launch({
        executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || process.env.CHROMIUM_PATH || undefined,
        args: ['--disable-gpu', '--disable-dev-shm-usage'],
    });
    const page = await browser.newPage();
    await page.addScriptTag({ content: code });
    const { data } = JSON.parse(asset('characters.json'));
    const sheets = new Set(git('ls-tree', '-r', '--name-only', reference, 'playable/assets/characters').toString().split('\n'));
    let worldTicks = 0, runnerTicks = 0, dedicated = 0;
    for (const character of data) {
        const world = asset(character.atlas_url);
        const version = JSON.parse(world).meta.version;
        const path = character.atlas_url.replace(/[^/]+$/, `dino-run-v${version}/atlas.json`);
        const runner = sheets.has('playable/' + path) ? asset(path) : null;
        const { movement, run, headings } = await page.evaluate(compare, { character, world, runner });
        for (const gait of ['walk', 'run', 'sprint']) {
            for (const direction of ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']) {
                assert(headings.includes(gait + '-' + direction), character.slug + ' ' + gait + ' ' + direction);
            }
        }
        for (const state of ['takeoff', 'jump', 'fall', 'land', 'run', 'slide']) {
            assert(movement.states.includes(state) && run.states.includes(state), character.slug + ' ' + state);
        }
        for (const state of ['idle', 'skid', 'dash', 'dodge', 'wave']) {
            assert(movement.states.includes(state), character.slug + ' ' + state);
        }
        worldTicks += movement.ticks;
        runnerTicks += run.ticks;
        if (runner) dedicated++;
    }
    assert.equal(data.length, 26);
    assert.equal(dedicated, 8);
    console.log(JSON.stringify({ reference, chromium: browser.version(), characters: data.length,
        dedicatedRunnerSheets: dedicated, simulationHz: 60, worldTicks, runnerTicks, runnerObstacles: false }));
} finally {
    await browser?.close();
    await rm(dir, { recursive: true, force: true });
}
