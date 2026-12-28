import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bindCombatIntervals, prepareCombatReference } from '../../resources/js/game/combat/CombatReferenceAnimation.js';
import { prepareDirectionalJumpLayout } from '../../resources/js/game/combat/CombatDirectionalJump.js';
import { CLASSIC_PRACTICE_CAST, LEAD } from '../../resources/js/game/characters/ReleaseCast.js';
import { hasClassicPainter } from '../../resources/js/game/characters/ClassicFrames.js';
import { hasClassicSubject } from '../../resources/js/game/characters/ClassicSubject.js';
import { eyeCenters } from '../../tools/qa/observe_runner_heads.mjs';
import { timeline } from '../../tools/qa/classic_sheet_standard.mjs';
import standard from '../../docs/character-standards/cqa-01/classic-pair-3.42.0.json' with { type: 'json' };

const read = path => JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../playable/assets', path)));
function slots(group) {
    const keys = new Map(), clips = [];
    const slot = key => {
        if (!keys.has(key)) keys.set(key, keys.size);
        return keys.get(key);
    };
    return { slot, clips, verify() {
        const spec = standard.groups[group];
        assert.equal(clips.length, spec.clips);
        assert.equal(keys.size, spec.frames);
        assert.equal(timeline(clips, [...keys.keys()]), spec.timelineSha256, group + ' order or timing');
    } };
}

test('Classic registrations retain both technical subjects and use subject-specific gaze and body art', () => {
    for (const [slug, spec] of Object.entries(standard.subjects)) {
        assert.ok(CLASSIC_PRACTICE_CAST.includes(slug));
        assert.deepEqual(eyeCenters[slug], spec.runnerEyes);
    }
    for (const slug of CLASSIC_PRACTICE_CAST) {
        assert.ok(hasClassicSubject(slug), slug);
        assert.ok(slug === LEAD || hasClassicPainter(slug), slug);
        assert.ok(eyeCenters[slug]?.length === 2 && eyeCenters[slug].every((v, i) => v > 0 && v < (i ? 800 : 384)), slug);
    }
});

for (const slug of CLASSIC_PRACTICE_CAST) {
    test(slug + ' retains the named world, interpolated gait and runner exposures in release order', () => {
        for (const group of ['world', 'runner']) {
            const catalog = slots(group);
            const filename = group === 'world' ? slug + '-atlas-v16-detail.json' : 'dino-run-v16/atlas.json';
            const atlas = read('characters/' + slug + '/' + filename);
            assert.equal(atlas.meta.slug, slug);
            assert.deepEqual([atlas.pivot.x, atlas.pivot.y], standard.groups[group].pivot);
            for (const [name, clip] of Object.entries({ ...atlas.animations, ...atlas.arenaAnimations })) {
                const mid = group === 'world' && ['walk', 'run', 'sprint'].includes(name);
                for (const [direction, keys] of Object.entries(clip.framesByDirection)) {
                    const frames = keys.flatMap(key => mid ? [key, key + '~'] : [key]).map(catalog.slot);
                    catalog.clips.push({ name, direction, frames, fps: clip.fps * (mid ? 2 : 1), loop: !!clip.loop });
                }
            }
            catalog.verify();
        }
    });
}

test('both combat facings retain their exact attack, recovery and airborne timing in all quality tiers', () => {
    const load = (group, name) => read('starlight/helia/16.19/' + group + '/' + name + '.json');
    for (const profile of ['lite', 'compact', 'runtime', 'mobile', 'desktop', 'detail']) {
        const body = load('combat', profile), air = load('jump', profile);
        const images = Object.fromEntries(Object.entries(body.pages).map(([k, p]) =>
            [k, { naturalWidth:p.width, naturalHeight:p.height }]));
        const fighter = bindCombatIntervals(prepareCombatReference(LEAD, profile, load('combat', 'manifest'), body, images), body);
        const jump = bindCombatIntervals(prepareDirectionalJumpLayout(fighter, load('jump', 'manifest'), air), air);
        const catalog = slots('combat');
        for (const pack of [fighter, jump]) for (const [direction, set] of Object.entries(pack.clips)) {
            for (const [name, clip] of Object.entries(set)) {
                const frames = [], ticks = [];
                clip.durations.forEach((duration, i) => {
                    const key = direction + '/' + name + '_' + i;
                    frames.push(catalog.slot(key));
                    if (clip.midpoints[i]) {
                        frames.push(catalog.slot(key + '~'));
                        ticks.push(Math.ceil(duration/2), Math.floor(duration/2));
                    } else ticks.push(duration);
                });
                catalog.clips.push({ name, direction, frames, ticks, loop:clip.loop });
            }
        }
        catalog.verify();
    }
});

test('moving an exposure, changing its duration or losing a slot breaks the comparison', () => {
    const keys = ['fall0', 'fall1'];
    const clip = { name:'fall', direction:'left', frames:[0,1], loop:false, ticks:[2,3] };
    const locked = timeline([clip], keys);
    for (const change of [{frames:[1,0]}, {ticks:[3,2]}, {loop:true}, {direction:'right'}]) {
        assert.notEqual(timeline([{ ...clip, ...change }], keys), locked);
    }
    assert.throws(() => timeline([clip,clip], keys), /Duplicate clip/);
    assert.throws(() => timeline([clip], keys.slice(0,1)), /Invalid slot/);
    assert.throws(() => timeline([{ ...clip, frames:[0,0] }], keys), /Unreferenced/);
});
