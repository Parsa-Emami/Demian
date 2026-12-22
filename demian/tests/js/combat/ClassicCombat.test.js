import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HELIA_CONTOURS, starlightFiles } from '../../../resources/js/game/characters/HeliaStarlight.js';
import { COMBAT_REFERENCE_PROFILES } from '../../../resources/js/game/combat/CombatReferenceAssets.js';
import { bindCombatIntervals, combatContour, drawClassicCombatFrame, loadClassicCombatReference,
    prepareCombatReference } from '../../../resources/js/game/combat/CombatReferenceAnimation.js';
import { prepareDirectionalJump } from '../../../resources/js/game/combat/CombatDirectionalJump.js';

const bytes = path => readFileSync(new URL('../../../public/' + path, import.meta.url));
const read = path => JSON.parse(bytes(path));
const art = { data: read(HELIA_CONTOURS), turnaround: { naturalWidth: 1920, naturalHeight: 800, complete: true } };

function assets(group, profile) {
    const [manifest, atlas] = starlightFiles(group, profile).slice(0, 2).map(read);
    const images = Object.fromEntries(Object.entries(atlas.pages).map(([direction, page]) =>
        [direction, { naturalWidth: page.width, naturalHeight: page.height }]));
    return [manifest, atlas, images];
}

function environment(t) {
    const requested = [];
    const meta = { preview: '16.18', presentation: '16.19', classic: '17.0' };
    const globals = {
        document: { baseURI: 'https://example.test/', querySelector: key => ({ content: meta[key.split('helia-')[1]?.split('"')[0]] }) },
        Path2D: class {},
        OffscreenCanvas: class {
            constructor(w, h) { this.width = w; this.height = h; }
            getContext() { return this.width <= 512 && this.height <= 512 ? { canvas: this } : null; }
        },
        Image: class {
            async decode() {
                const blob = await fetch(this.src).then(r => r.blob());
                const header = Buffer.from(await blob.arrayBuffer());
                assert.equal(header.toString('ascii', 12, 16), 'VP8L');
                const descriptor = header.readUInt32LE(21);
                this.naturalWidth = 1 + (descriptor & 16383);
                this.naturalHeight = 1 + ((descriptor >>> 14) & 16383);
            }
        },
    };
    for (const [name, value] of Object.entries(globals)) {
        const existing = Object.getOwnPropertyDescriptor(globalThis, name);
        t.after(() => existing ? Object.defineProperty(globalThis, name, existing) : delete globalThis[name]);
        globalThis[name] = value;
    }
    const nativeFetch = globalThis.fetch;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        if (String(url).startsWith('blob:')) return nativeFetch(url);
        const path = url.pathname.slice(1);
        const file = bytes(path);
        requested.push(path);
        assert.equal(options.integrity, 'sha256-' + createHash('sha256').update(file).digest('base64'));
        return new Response(file);
    });
    return requested;
}

test('classic Helia shares one verified turnaround and preserves every combat and jump exposure without raster downloads', async t => {
    const requested = environment(t);
    for (const profile of COMBAT_REFERENCE_PROFILES) {
        const pack = await loadClassicCombatReference('helia', profile, new AbortController().signal, Promise.resolve(art));
        assert.equal(pack.classicContours, art);
        assert.deepEqual(requested.splice(0), ['combat', 'jump'].flatMap(group => starlightFiles(group, profile).slice(0, 2)));
        const core = assets('combat', profile), air = assets('jump', profile);
        const original = bindCombatIntervals(prepareCombatReference('helia', profile, ...core), core[1]);
        const jumps = bindCombatIntervals(prepareDirectionalJump(original, ...air), air[1]);
        assert.deepEqual(pack.pivot, original.pivot);
        assert.equal(pack.bodyHeight, original.bodyHeight);
        let count = 0;
        for (const [direct, legacy] of [[pack, original], [pack.directionalJump, jumps]]) {
            assert.deepEqual(direct.clips, legacy.clips);
            for (const direction of ['right', 'left']) {
                assert.equal(direct.images[direction], art.turnaround);
                for (const [id, clip] of Object.entries(direct.clips[direction])) {
                    for (const [i, rect] of [...clip.frames, ...clip.midpoints].entries()) {
                        if (!rect) continue;
                        const frame = combatContour(rect);
                        assert.equal(frame.direction, direction);
                        assert.equal(frame.key, id + '_' + (i % clip.frames.length) + (i >= clip.frames.length ? '~' : ''));
                        assert.equal(frame.group, direct === pack ? 'combat' : 'jump');
                        count++;
                    }
                }
            }
        }
        assert.equal(count, 1574);
    }
});

test('save data and offline mode keep the lite timing profile and cancellation never starts a fallback fetch', async t => {
    const requested = environment(t);
    for (const [name, value] of [['connection', { saveData: true }], ['onLine', false]]) {
        const previous = Object.getOwnPropertyDescriptor(navigator, name);
        try {
            Object.defineProperty(navigator, name, { configurable: true, value });
            const pack = await loadClassicCombatReference('helia', 'detail', undefined, art);
            assert.equal(pack.profile, 'lite');
            assert.equal(pack.classicContours, art);
            assert.equal(requested.splice(0).length, 4);
        } finally {
            if (previous) Object.defineProperty(navigator, name, previous);
            else delete navigator[name];
        }
    }
    const cancelled = new AbortController();
    cancelled.abort();
    assert.equal(await loadClassicCombatReference('helia', 'detail', cancelled.signal, Promise.reject(Error('cancelled'))), null);
    assert.deepEqual(requested, []);
});

test('a missing jump midpoint or invalid turnaround keeps the complete original sprite path for both directions', async t => {
    const requested = environment(t);
    const data = structuredClone(art.data);
    delete data.jump.left['backward_0~'];
    for (const incomplete of [{ ...art, data }, { ...art, turnaround: { naturalWidth: 960, naturalHeight: 400 } }]) {
        const pack = await loadClassicCombatReference('helia', 'lite', undefined, incomplete);
        assert.ok(pack?.directionalJump);
        assert.equal(pack.classicContours, undefined);
        assert.equal(requested.splice(0).filter(path => path.endsWith('.webp')).length, 4);
        assert.equal(drawClassicCombatFrame(null, { rect: pack.clips.right['combat-idle'].frames[0] }, 80), false);
    }
});
