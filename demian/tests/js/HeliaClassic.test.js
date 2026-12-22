import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { HELIA_CLASSIC_INTEGRITY, HELIA_CLASSIC_PRESENTATION, HELIA_CLASSIC_TURNAROUND, bindContours,
    classicTexture } from '../../resources/js/game/characters/HeliaStarlight.js';
import { runnerCrown, drawClassicRunner } from '../../resources/js/game/rendering2d/HeliaNocturne.js';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';

const read = file => readFileSync(new URL('../../public/' + file, import.meta.url));
const data = JSON.parse(read('assets/starlight/helia/16.19/world/contours.json'));

test('classic view uses the pinned five-slot texture and rejects mixed-density rectangles', () => {
    const bytes = read(HELIA_CLASSIC_TURNAROUND);
    assert.equal('sha256-' + createHash('sha256').update(bytes).digest('base64'), HELIA_CLASSIC_INTEGRITY);
    const atlas = { frames: data.world, meta: {} };
    for (const [naturalWidth, naturalHeight] of [[960,800],[1920,400],[1921,800],[0,0]]) {
        assert.throws(() => bindContours(atlas, data, null, [], { naturalWidth, naturalHeight }), /turnaround/);
    }
    bindContours(atlas, data, null, [], { naturalWidth: 1920, naturalHeight: 800 });
    assert.equal(atlas.meta.classicRevision, HELIA_CLASSIC_PRESENTATION);
});

test('classic detail retries a failed request and shares the decoded art across the scene and runner', async t => {
    const original = globalThis.document, Image = globalThis.Image;
    t.after(() => {
        if (original) globalThis.document = original; else delete globalThis.document;
        if (Image) globalThis.Image = Image; else delete globalThis.Image;
    });
    let requests = 0;
    globalThis.document = { baseURI: 'https://example.test/play/' };
    globalThis.Image = class {
        async decode() { this.naturalWidth = 1920; this.naturalHeight = 800; }
    };
    t.mock.method(globalThis, 'fetch', async (url, init) => {
        assert.equal(url.href, document.baseURI + HELIA_CLASSIC_TURNAROUND);
        assert.equal(init.integrity, HELIA_CLASSIC_INTEGRITY);
        if (!requests++) return new Response(null, { status: 404 });
        return new Response(read(HELIA_CLASSIC_TURNAROUND));
    });
    await assert.rejects(classicTexture(), /unavailable/);
    const [one, two] = await Promise.all([classicTexture(), classicTexture()]);
    assert.equal(one, two);
    assert.equal(requests, 2);
});

test('the 32 poses and 32 midpoints of the secondary motion loop follows both contacts with a continuous phase', () => {
    const project = name => projectWorldPose(decodeContour(data.joints[data.world[name]]), name,
        data.joints[data.world[name.replace(/^world_[a-z]+_/, 'world_e_')]]);
    for (const gait of ['walk','run','sprint']) {
        for (const heading of ['e','ne','n','nw','w','sw','s','se']) {
            const rows = Object.keys(data.world).filter(name => name.startsWith('world_' + heading + '_' + gait + '-v')).sort().map(project);
            assert.equal(rows.length, 64);
            for (const [i, pose] of rows.entries()) {
                const next = rows[(i + 1) % rows.length];
                assert.ok(Math.abs(pose.follow - next.follow) < .4);
                assert.ok(Math.abs(pose.flutter - next.flutter) < .2);
                assert.ok(Math.abs(pose.flutter - rows[(i + 32) % 64].flutter) < 1e-10);
                assert.deepEqual(pose.arms.map(arm => arm[5]), [1, 0]);
            }
        }
    }
});

test('runner detail uses the trimmed head center and keeps the original footprint on fallback', () => {
    const rgba = new Uint8ClampedArray(60 * 72 * 4);
    assert.equal(runnerCrown(rgba, 60, 72), null);
    for (let x = 14; x < 48; x++) rgba[(9 * 60 + x) * 4 + 3] = 255;
    assert.equal(runnerCrown(rgba, 60, 72), 31);
    const texture = { image: {} };
    const rect = { x: 8, y: 33, w: 60, h: 72, trim: { x: 10, y: 18, w: 96, h: 96 } };
    let args;
    drawClassicRunner({ drawImage(...values) { args = values; } }, { slug: 'helia', atlas: {}, texture }, rect,
        'side_run_e_000', -96, -180, 192, 192);
    assert.deepEqual(args, [texture.image, 8,33,60,72,-76,-144,120,144]);
});
