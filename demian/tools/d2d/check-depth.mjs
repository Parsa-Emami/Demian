import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { FOYER } from '../../resources/js/game/games/open-world/render/FoyerLayout.js';
import { SALON_PIECES, SALON_WALLS } from '../../resources/js/game/games/open-world/render/SalonLayout.js';
import { FOYER_ART, GARDEN_ART, SALON_ART } from '../../resources/js/game/games/open-world/render/GardenArt.js';

const { values: { url, out } } = parseArgs({ options: { url: { type: 'string' }, out: { type: 'string' } } });
assert(url && out, 'Pass --url http://127.0.0.1:4361/ --out /tmp/depth');
const { version, sourceCommit, releaseId } = await (await fetch(new URL('release-version.json', url))).json();
const output = resolve(out);
await mkdir(output, { recursive: true });
const probes = [
    { name: 'counter', id: 'foyer-counter', x: 9.72, behind: -21.24, front: -16.19, depth: -16.92 },
    { name: 'dining', id: 'dining-north', x: .54, behind: -76.15, front: -69.84, depth: -70.92 },
    { name: 'basin', id: 'basin-west', x: 2.6, behind: -128.16, front: -125.28, depth: -126.36 },
    { name: 'gallery', id: 'shelves-', x: -7.2, behind: -143.7, front: -141.36, depth: -142.2 },
    { name: 'garland', id: 'garland-', x: -9.62, behind: -151.8, front: -150.6, depth: -151.2, overhead: true },
];
const espresso = { name: 'espresso', id: 'espresso', x: 8.66, behind: -27.36, front: -25.92, depth: -26.64,
    baked: { left: 4.32, right: 7.92, top: -35.04 } };

async function enter(page, mobile) {
    await page.goto(url);
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    await press('.menu-character-button');
    await press('[data-select-character="builtin-helia"]');
    await page.waitForFunction(() => window.demianGameApplication.characterVisuals.activeSlug === 'helia');
    if (!mobile) await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('[data-character-manager]').dataset.sidebarState === 'collapsed');
    await press('[data-shell-action="continue"]');
    await page.waitForFunction(() => {
        const app = window.demianGameApplication;
        const game = app.activeGame;
        if (app.sessionState !== 'playing' || app.activeGameId !== 'open-world' || !game.firstFrameRendered) return false;
        const actor = game.characterManager.activeEntity;
        return actor.character.slug === 'helia' && actor.texture.image.naturalWidth && !game.pixelRenderer.garden.pending.size;
    });
    return page.evaluate(async () => {
        const app = window.demianGameApplication;
        app.runtime.pause({ notifyGame: false });
        const manager = app.activeGame.characterManager;
        const variant = manager.visualService.runtimeVariant({ player: true, slug: 'helia' });
        const actor = await manager.ensureEntity(manager.activeRecord, 0, { variant });
        actor.animator.play('idle', { restart: true });
        actor.presentationTime = 2;
        return { revision: actor.atlas.meta.artRevision, idle: actor.animator.currentFrameName(), variant: actor.runtimeSpriteVariant,
            reduced: app.settings.resolvedReducedMotion() };
    });
}

function measure({ id, depth, x, z, baked, save }) {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const renderer = game.pixelRenderer;
    const { queue, camera } = renderer;
    const actor = game.characterManager.activeEntity;
    const manager = { activeEntity: actor, entities: new Map([[actor.character.slug, actor]]) };
    const context = app.rendererService.bufferContext;
    const scale = camera.pixelsPerUnit;
    const feet = camera.worldToScreen({ x, z });
    const left = Math.max(0, Math.round(feet.x - scale * 6));
    const top = Math.max(0, Math.round(feet.y - scale * 7));
    const width = Math.min(context.canvas.width - left, Math.round(scale * 12));
    const height = Math.min(context.canvas.height - top, Math.round(scale * 11));
    const add = queue.add;
    const order = [];
    const snapshot = () => context.getImageData(left, top, width, height);
    let before, after, opacity, silhouette;
    function render(player, piece) {
        queue.add = function(item) {
            const target = Math.abs(item.y - depth) < .01 && (item.id === id || (id.endsWith('-') && item.id?.startsWith(id)));
            if ((target && !piece) || (item.kind === 'player' && !player)) return false;
            if (player && !piece && item.kind === 'player') {
                return add.call(this, { ...item, draw: ctx => {
                    const canvas = document.createElement('canvas');
                    canvas.width = ctx.canvas.width;
                    canvas.height = ctx.canvas.height;
                    const transparent = canvas.getContext('2d');
                    transparent.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
                    transparent.imageSmoothingQuality = ctx.imageSmoothingQuality;
                    item.draw(transparent);
                    silhouette = transparent.getImageData(left, top, width, height);
                    item.draw(ctx);
                } });
            }
            if (!player || !piece || (!target && !['player', 'reveal'].includes(item.kind))) return add.call(this, item);
            return add.call(this, { ...item, draw: ctx => {
                order.push(target ? 'prop' : item.kind);
                if (item.kind === 'reveal') {
                    before = snapshot();
                    item.draw(ctx);
                    after = snapshot();
                } else if (target && item.kind === 'scenery') {
                    const draw = ctx.drawImage;
                    ctx.drawImage = function(...args) {
                        opacity ??= this.globalAlpha;
                        return draw.apply(this, args);
                    };
                    try { item.draw(ctx); } finally { delete ctx.drawImage; }
                } else item.draw(ctx);
            } });
        };
        renderer.visualElapsed = 2;
        if (!renderer.render({ characterManager: manager, discovery: game.discovery, environmentPractice: true })) {
            throw new Error('Presentation failed');
        }
        return snapshot();
    }

    let empty, furniture, hero, scene;
    try {
        empty = render(false, false);
        furniture = render(false, true);
        hero = render(true, false);
        scene = render(true, true);
    } finally {
        queue.add = add;
    }
    if (!after) throw new Error('Missing player reveal pass for ' + id);
    let overlap = 0, covered = 0, retained = 0, distant = 0, spill = 0, reveal = 0, leak = 0;
    const delta = (a, b, i) => Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]),
        Math.abs(a.data[i + 2] - b.data[i + 2]));
    for (let i = 0; i < scene.data.length; i += 4) {
        const offset = (i / 4 % width + left - feet.x) / scale;
        const dx = Math.abs(offset);
        const dy = (feet.y - (Math.floor(i / 4 / width) + top)) / scale;
        if (delta(before, after, i) > 5) {
            reveal++;
            if (silhouette.data[i + 3] === 0) leak++;
        }
        const onProp = baked ? x + offset >= baked.left && x + offset < baked.right && z - dy >= baked.top && z - dy < depth
            : delta(furniture, empty, i) >= 18;
        if (!onProp) continue;
        if (silhouette.data[i + 3] === 0 && delta(hero, empty, i) < 3) {
            distant++;
            if (delta(scene, furniture, i) > 8) spill++;
        }
        if (dx > 1 || dy < .4 || dy > 3.75 || delta(hero, empty, i) < 18 || delta(furniture, hero, i) < 20) continue;
        overlap++;
        if (delta(scene, hero, i) > 12) covered++;
        if (delta(scene, furniture, i) > 12) retained++;
    }
    let png;
    if (save) {
        const crop = document.createElement('canvas');
        crop.width = width;
        crop.height = height;
        crop.getContext('2d').putImageData(scene, 0, 0);
        png = crop.toDataURL();
    }
    return { order, opacity, overlap, covered, retained, distant, spill, reveal, leak, png };
}

async function pair(page, name, probe, save = true) {
    const results = [];
    for (const side of ['behind', 'front', 'return']) {
        const z = side === 'front' ? probe.front : probe.behind;
        await page.evaluate(({ x, z }) => {
            const game = window.demianGameApplication.activeGame;
            game.characterManager.setPosition({ x, z });
            game.focusCharacter();
            game.renderScene({ strict: true });
        }, { x: probe.x, z });
        await page.waitForFunction(() => {
            const { stream } = window.demianGameApplication.activeGame.pixelRenderer.cafe;
            return !stream.active.size && !stream.queue.length;
        });
        const { png, ...stats } = await page.evaluate(measure, { ...probe, z, save: save && side !== 'return' });
        const label = [name, probe.name, side].join('-');
        if (png) await writeFile(join(output, label + '.png'), Buffer.from(png.split(',')[1], 'base64'));
        const front = side === 'front' && !probe.overhead;
        const draws = front ? probe.baked ? ['player'] : ['prop', 'player'] : ['player', 'prop'];
        assert.deepEqual(stats.order, [...draws, 'reveal'], label);
        if (!probe.baked) assert.equal(stats.opacity, 1, label + ' whole prop faded');
        assert(stats.overlap > 40 && stats.distant > 40, label + ' insufficient real overlap');
        assert.equal(stats.spill, 0, label + ' changed furniture outside actor');
        assert.equal(stats.leak, 0, label + ' changed pixels outside actor');
        if (front) {
            assert.equal(stats.reveal, 0, label + ' unnecessary reveal in front');
            assert(stats.retained > stats.overlap * .85 && stats.covered < stats.overlap * .25, label + ' player hidden in front');
        } else {
            assert(stats.covered > stats.overlap * .5 && stats.reveal > 20, label + ' missing occlusion or reveal');
            if (side === 'return') assert.deepEqual(stats, results[0].stats, label + ' stale depth on return');
        }
        results.push({ side, z, stats });
    }
    return { ...probe, results };
}

async function checkRoster(page) {
    const records = await page.evaluate(() => window.demianGameApplication.activeGame.characterManager.characters
        .map(({ id, slug }) => ({ id, slug })));
    assert(records.length > 1);
    const results = [];
    for (const record of records) {
        const variant = await page.evaluate(async ({ id, slug }) => {
            const manager = window.demianGameApplication.activeGame.characterManager;
            const preferred = manager.visualService.runtimeVariant({ player: true, slug });
            const actor = await manager.select(id, { hydrateRoster: false, variant: preferred });
            if (actor?.character.slug !== slug || !actor.texture.image.naturalWidth) throw new Error('Missing sprite ' + slug);
            actor.animator.play('idle', { restart: true });
            actor.presentationTime = 2;
            actor.previousRenderPose = null;
            return actor.runtimeSpriteVariant;
        }, record);
        const { results: samples } = await pair(page, record.slug, probes[0], false);
        results.push({ slug: record.slug, variant, samples });
    }
    return results;
}

async function sweep(page) {
    const points = [...SALON_PIECES, ...SALON_WALLS, ...Object.values(FOYER).flat()]
        .map(p => ({ x: p.x + p.width / 2, z: p.z - .36 }));
    for (const x of [-14, 14]) for (let i = 0; i < 51; i++) points.push({ x, z: -169 + i * 3.6 });
    const results = await page.evaluate(points => {
        const app = window.demianGameApplication;
        const game = app.activeGame;
        const renderer = game.pixelRenderer;
        const { camera, queue } = renderer;
        const actor = game.characterManager.activeEntity;
        const data = { characterManager: { activeEntity: actor, entities: new Map([['helia', actor]]) },
            discovery: game.discovery, environmentPractice: true };
        const ctx = app.rendererService.bufferContext;
        const add = queue.add;
        let peakBytes = 0;
        const differences = [];
        try {
            for (const point of points) {
                game.characterManager.setPosition(point);
                game.focusCharacter();
                renderer.render(data);
                const feet = camera.worldToScreen(actor.group.position);
                const scale = camera.pixelsPerUnit;
                const render = skip => {
                    queue.add = function(item) {
                        if (item.kind === 'player') {
                            if (skip) return false;
                            return add.call(this, { ...item, draw() {} });
                        }
                        return add.call(this, item);
                    };
                    renderer.render(data);
                    return ctx.getImageData(Math.round(feet.x - 3 * scale), Math.round(feet.y - 5 * scale),
                        Math.round(scale * 6), Math.round(scale * 3.85)).data;
                };
                const masked = render(false), untouched = render(true);
                queue.add = add;
                let changed = 0;
                for (let i = 0; i < masked.length; i += 4) {
                    const delta = Math.abs(masked[i] - untouched[i]) + Math.abs(masked[i + 1] - untouched[i + 1])
                        + Math.abs(masked[i + 2] - untouched[i + 2]);
                    if (delta > 9) changed++;
                }
                if (changed) differences.push({ ...point, changed });
                const bytes = [renderer.underlay, renderer.reveal.surface].reduce((total, surface) => {
                    const canvas = surface.ink?.canvas;
                    return total + (canvas ? canvas.width * canvas.height * 4 : 0);
                }, 0);
                peakBytes = Math.max(bytes, peakBytes);
            }
        } finally {
            queue.add = add;
        }
        return { positions: points.length, differences, peakBytes };
    }, points);
    assert.deepEqual(results.differences, [], 'Empty sprite should not erase scenery');
    assert(results.peakBytes > 0 && results.peakBytes <= 2 * 512 * 512 * 4);
    return results;
}

async function check(browser, name, width, height) {
    const mobile = name !== 'desktop', reduced = name === 'landscape', legacy = name === 'legacy', partial = name === 'partial';
    const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
        deviceScaleFactor: mobile ? 2 : 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const errors = [], blocked = new Set();
    page.on('pageerror', e => errors.push(e.message));
    const paths = legacy ? '**/assets/environments/{foyer-v1,magnolia-v1,salon-v1}/**' : '**/assets/environments/salon-v1/**';
    if (partial || legacy) await page.route(paths, route => {
        blocked.add(new URL(route.request().url()).pathname.split('/').pop());
        return route.abort();
    });
    try {
        const actor = await enter(page, mobile);
        assert.equal(actor.revision, '16.18');
        assert.equal(actor.reduced, reduced);
        assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.pixelRenderer.garden.salonReady), !(legacy || partial));
        const denied = legacy ? { ...GARDEN_ART, ...FOYER_ART } : partial ? SALON_ART : {};
        assert.deepEqual(blocked, new Set(Object.values(denied).map(path => path.split('/').pop())));
        if (legacy) {
            await page.context().setOffline(true);
            assert.equal(await page.evaluate(() => navigator.onLine), false);
        }
        const pairs = [];
        for (const probe of legacy ? [espresso] : partial ? [probes[0], espresso] : probes) pairs.push(await pair(page, name, probe));
        const scenery = name === 'desktop' ? await sweep(page) : undefined;
        const roster = name === 'desktop' ? await checkRoster(page) : undefined;
        assert.deepEqual(errors, []);
        assert.deepEqual(await page.evaluate(() => [...window.demianGameApplication.runtime.errorCounts]), []);
        assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.pixelRenderer.cafe.stream.failed.size), 0);
        console.log(name, pairs.map(p => p.name).join(' '));
        return { name, width, height, ...actor, blocked: [...blocked].sort(), scenery, pairs, roster };
    } finally {
        await page.close();
    }
}

const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || undefined,
    args: ['--disable-gpu', '--disable-dev-shm-usage'] });
try {
    const report = { version, sourceCommit, releaseId, browser: browser.version(),
        method: 'Software Chromium with emulated mobile profiles. Paused placements at fixed visual time. Four passes independently toggle the prop or baked cover and the Helia body draw, preserving the ground shadow. Pixel counts use RGB deltas in the logical buffer. Partial blocks salon art. Legacy blocks optional garden, foyer and salon art and switches offline after startup.',
        profiles: [] };
    for (const profile of [['desktop', 1280, 720], ['portrait', 390, 844], ['landscape', 844, 390], ['partial', 390, 844], ['legacy', 390, 844]]) {
        report.profiles.push(await check(browser, ...profile));
    }
    await writeFile(join(output, 'depth.json'), JSON.stringify(report, null, 2) + '\n');
} finally {
    await browser.close();
}
