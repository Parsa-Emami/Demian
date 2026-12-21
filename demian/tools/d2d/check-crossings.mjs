import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { enter } from './enter-world.mjs';

const { values: { url, baseline, out, high } } = parseArgs({ options: {
    url: { type: 'string' }, baseline: { type: 'string' }, out: { type: 'string' }, high: { type: 'boolean' },
} });
assert(url && baseline && out, 'Pass --url and --baseline for two local exports and --out for the JSON report');

function measure(candidate) {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const manager = game.characterManager;
    const renderer = game.pixelRenderer;
    const { camera, queue } = renderer;
    const hero = manager.activeEntity;
    const ctx = app.rendererService.bufferContext;
    const params = { characterManager: { activeEntity: hero, entities: new Map([['helia', hero]]) },
        discovery: game.discovery, environmentPractice: true };
    const probes = [
        ['table', -7.5, -8.64], ['counter', 9.72, -16.92], ['gallery', -7.24, -142.2],
        ['basin', 2.45, -126.36], ['dining', .54, -70.92], ['lamp', -14.11, -77],
        ['service', 6, -20.52], ['post', .25, -114.48], ['planter', 7, 3.6],
    ];
    function draw(x, z) {
        manager.setPosition({ x, z });
        hero.previousRenderPose = null;
        renderer.visualElapsed = 1;
        if (!renderer.render(params)) throw new Error('Empty frame');
    }
    function delta(a, b) {
        let changed = 0, sum = 0;
        for (let i = 0; i < a.length; i += 4) {
            const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
            if (d > 24) changed++;
            sum += d;
        }
        return { changed, sum };
    }
    const contacts = probes.map(([id, x, z]) => {
        manager.setPosition({ x, z });
        game.focusCharacter();
        draw(x, z);
        const point = camera.worldToScreen({ x, z });
        const size = Math.round(camera.pixelsPerUnit * 5);
        const sample = offset => {
            draw(x, z + offset);
            return ctx.getImageData(Math.round(point.x - size / 2), Math.round(point.y - size * .9), size, size).data;
        };
        const before = sample(-.0008), after = sample(.0008);
        const repeat = delta(before, sample(-.0008));
        if (repeat.changed) throw new Error('Contact did not reverse at ' + id);
        return { id, ...delta(before, after) };
    });
    if (!candidate) return { contacts };

    const add = queue.add;
    const { animator, atlas } = hero;
    const canvas = document.createElement('canvas');
    const ink = canvas.getContext('2d', { willReadFrequently: true });
    let body;
    queue.add = function (item) {
        if (item.kind === 'player') body = item;
        return add.call(this, item);
    };
    const x = 9.72, z = -17.16;
    manager.setPosition({ x, z });
    game.focusCharacter();
    let poses = 0, elevated = 0;
    const zooms = new Set();
    try {
        for (const [clip, animation] of Object.entries(atlas.animations)) {
            for (const [direction, frames] of Object.entries(animation.framesByDirection)) {
                animator.setDirection(direction);
                animator.play(clip, { restart: true });
                if (!frames.includes(animator.currentFrameName())) throw new Error(clip + '/' + direction);
                const lift = ['jump', 'fall', 'takeoff'].includes(clip) ? 1.4 : 0;
                camera.setMagnification([1, 1.25, .85][poses % 3], true);
                hero.bodyRoot.position.y = lift;
                body = null;
                draw(x, z);
                zooms.add(camera.pixelsPerUnit);
                if (!body?.silhouette || body.y !== z) throw new Error('Invalid foot order for ' + clip);
                const { left, top, right, bottom } = body.bounds;
                canvas.width = right - left;
                canvas.height = bottom - top;
                ink.translate(-left, -top);
                body.silhouette(ink);
                const pixels = ink.getImageData(0, 0, canvas.width, canvas.height).data;
                if (!pixels.some((v, i) => i % 4 === 3 && v > 128)) throw new Error('No mask for ' + clip);
                poses++;
                if (lift) elevated++;
            }
        }
    } finally {
        queue.add = add;
    }
    return { contacts, poses, elevated, zooms: [...zooms] };
}

const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--disable-gpu', '--disable-dev-shm-usage'] });
async function sample(site, candidate) {
    const { version, sourceCommit } = await (await fetch(new URL('release-version.json', site))).json();
    const viewport = high ? { width: 1280, height: 720 } : { width: 1152, height: 648 };
    const page = await browser.newPage({ viewport, serviceWorkers: 'block' });
    await page.addInitScript(quality => localStorage.setItem('demian.platform.settings.v1', JSON.stringify({ quality })),
        high ? 'high' : 'auto');
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
        const actor = await enter(page, false, site);
        const data = await page.evaluate(measure, candidate);
        assert.deepEqual(errors, []);
        return { version, sourceCommit, actor, ...data };
    } finally {
        await page.close();
    }
}

try {
    const before = await sample(baseline, false);
    const after = await sample(url, true);
    assert.deepEqual(after.actor, before.actor);
    assert.equal(after.actor.revision, '16.18');
    assert.equal(after.poses, 45 * 8);
    assert.equal(after.elevated, 24);
    assert.equal(after.zooms.length, 3);
    const total = samples => samples.reduce((sum, item) => sum + item.changed, 0);
    const original = total(before.contacts), current = total(after.contacts);
    for (const [i, row] of after.contacts.entries()) {
        const old = before.contacts[i];
        assert.equal(row.id, old.id);
        assert.ok(row.changed <= old.changed + 8 && row.sum <= old.sum * 1.1, row.id + ' regressed');
    }
    assert.ok(original > 0 && current <= original * .4, 'Expected a clear reduction in abrupt transitions');
    console.log({ original, current, poses: after.poses });
    await writeFile(out, JSON.stringify({ browser: browser.version(), quality: high ? 'high' : 'auto', original, current, before, after }, null, 2) + '\n');
} finally {
    await browser.close();
}
