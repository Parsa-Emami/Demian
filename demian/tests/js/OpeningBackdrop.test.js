import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { awaitBackdrop, primeBackdrop, runnerPreview, cafePreview } from '../../resources/js/game/performance/OpeningBackdrop.js';
import DinoRunEnvironment, { arcadeProjection } from '../../resources/js/game/games/dino-run/DinoRunEnvironment.js';

function fakeImages(t, scene) {
    const images = [];
    const originals = { document: globalThis.document, Image: globalThis.Image };
    const baseURI = 'https://demian.test/' + scene + '/';
    globalThis.document = { baseURI };
    globalThis.Image = class {
        constructor() { images.push(this); }
        naturalWidth = 612;
        naturalHeight = 324;
        decode() { return Promise.resolve(); }
    };
    t.after(() => {
        for (const [k,v] of Object.entries(originals)) {
            if (v === undefined) delete globalThis[k];
            else globalThis[k] = v;
        }
    });
    return { images, baseURI };
}

test('the idle menu stays lazy and all five floor games share one high priority decode', async t => {
    const { images, baseURI } = fakeImages(t, 'floor');
    for (const id of ['menu', 'boss-arena', 'cafe-drift']) assert.equal(primeBackdrop(id), null);
    assert.equal(images.length, 0);
    const floor = primeBackdrop('open-world');
    for (const id of ['coffee-crash', 'cafe-critters', 'after-hours', 'cafe-rush']) assert.equal(primeBackdrop(id), floor);
    assert.equal(images.length, 1);
    assert.equal(images[0].src, baseURI + cafePreview);
    assert.equal(images[0].fetchPriority, 'high');
    await images[0].onload();
    assert.equal(await floor, images[0]);
});

test('a failed texture is retried and a late decode cannot restore a disposed runner', async t => {
    const { images, baseURI } = fakeImages(t, 'failure');
    const broken = primeBackdrop('dino-run');
    images[0].onerror();
    assert.equal(await broken, null);
    const corrupt = primeBackdrop('dino-run');
    images[1].decode = () => Promise.reject(new Error('decode failed'));
    await images[1].onload();
    assert.equal(await corrupt, null);
    const scene = new DinoRunEnvironment();
    const loading = scene.load();
    const pending = primeBackdrop('dino-run');
    assert.equal(images.length, 3);
    assert.equal(images[2].src, baseURI + runnerPreview);
    scene.dispose();
    await images[2].onload();
    await loading;
    assert.equal(scene.image, null);
    assert.equal(await pending, images[2]);
});

test('an optional backdrop failure or stall cannot block the launch or cancel late delivery', async () => {
    const delayed = Promise.withResolvers();
    await awaitBackdrop(delayed.promise, 5);
    await awaitBackdrop(Promise.reject(new Error('offline')), -20);
    delayed.resolve('ready');
    assert.equal(await delayed.promise, 'ready');
});

test('the packed Caspian preview fits 50 KiB and contains both the window and the floor', () => {
    const buffer = readFileSync(new URL('../../public/' + runnerPreview, import.meta.url));
    assert.ok(buffer.length < 50 * 1024);
    assert.equal(buffer.toString('ascii', 8, 16), 'WEBPVP8 ');
    assert.equal(buffer.readUInt16LE(26) & 16383, 612);
    assert.equal(buffer.readUInt16LE(28) & 16383, 324);
});

test('preview continuity matches the Caspian camera across aspect ratios, scrolling and reduced motion', () => {
    for (const [width, height] of [[390,844],[844,390],[1440,900],[2560,720]]) {
        const scale = Math.min(width / 420, height / 430);
        const ground = height * (width < height ? .715 : .756);
        for (const reduced of [true,false]) for (const distance of [0,155,148966]) {
            const frame = arcadeProjection(width, ground, distance, scale, reduced);
            const tile = ground / scale / .86 * 1939 / 811;
            const scroll = reduced ? 0 : distance * .217;
            const start = -( (scroll + tile * .578 - width / scale * .5 + tile * Math.ceil(width / scale / tile)) % tile );
            assert.ok(Math.abs(frame.start - start * scale) < .001);
            assert.ok(frame.start <= 0 && frame.start + frame.tileWidth > 0);
            assert.ok(frame.tileHeight > ground);
        }
    }
});

test('the first runner draw covers the full window and floor without fetching the full atlas twice', async t => {
    const { images } = fakeImages(t, 'draw');
    const scene = new DinoRunEnvironment({ reducedMotion: true });
    const primed = primeBackdrop('dino-run');
    const loading = scene.load();
    await images[0].onload();
    await Promise.all([primed, loading]);
    const calls = [];
    const ctx = { save() {}, restore() {}, fillRect() {}, drawImage(...args) { calls.push(args); },
        createLinearGradient() { return { addColorStop() {} }; } };
    scene.draw(ctx, { width: 2560, height: 720, scale: 1.5, distance: 23, ground: 544, time: 0 });
    assert.equal(images.length, 1);
    for (const [strip, y] of [[0,0],[260,544]]) {
        let right = 0;
        for (const [image, sx, sy, sw, sh, dx, dy, dw] of calls.filter(call => call[2] === strip)) {
            assert.equal(image, images[0]);
            assert.ok(sx + sw <= image.naturalWidth && sy + sh <= image.naturalHeight);
            assert.equal(dy, y);
            assert.ok(dx <= right);
            right = dx + dw;
        }
        assert.ok(right >= 2560);
    }
});
