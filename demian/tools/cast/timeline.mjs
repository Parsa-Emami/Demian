import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { timeline } from '../qa/classic_sheet_standard.mjs';
import { hasRunnerExposure } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import standard from '../../docs/character-standards/cqa-01/classic-pair-3.42.0.json' with { type: 'json' };

const reference = resolve(import.meta.dirname, '../../../playable');
const read = file => JSON.parse(readFileSync(file, 'utf8'));

function clipsFor(group, data) {
    const clips = [];
    const slots = new Map();
    const slot = key => {
        if (!slots.has(key)) slots.set(key, slots.size);
        return slots.get(key);
    };
    if (group === 'combat') {
        for (const [family, manifest] of Object.entries(data)) {
            for (const [direction, rows] of Object.entries(manifest.clips)) {
                for (const [name, clip] of Object.entries(rows)) {
                    const ticks = [], frames = [];
                    clip.frameDurations.forEach((duration, i) => {
                        const key = name + '_' + i;
                        const mid = manifest.midpoints[direction][name][i];
                        frames.push(slot(direction + '/' + key));
                        ticks.push(mid ? Math.ceil(duration / 2) : duration);
                        if (mid) {
                            frames.push(slot(direction + '/' + key + '~'));
                            ticks.push(Math.floor(duration / 2));
                        }
                    });
                    clips.push({ group, family, name, direction, frames, ticks, loop: !!clip.loop });
                }
            }
        }
    } else {
        for (const [name, row] of Object.entries({ ...data.animations, ...(group === 'world' ? data.arenaAnimations : {}) })) {
            for (const [direction, exposures] of Object.entries(row.framesByDirection)) {
                const mid = group === 'world' && ['walk','run','sprint'].includes(name);
                const frames = exposures.flatMap(key => mid ? [slot(key), slot(key + '~')] : [slot(key)]);
                clips.push({ group, name, direction, frames, fps: row.fps * (mid ? 2 : 1), loop: !!row.loop });
            }
        }
    }
    const keys = [...slots.keys()];
    const spec = standard.groups[group];
    assert.equal(keys.length, spec.frames);
    assert.equal(clips.length, spec.clips);
    assert.equal(timeline(clips, keys), spec.timelineSha256, 'Classic timing drift in ' + group);
    return { clips, keys, spec };
}

export function buildMotion(site = reference) {
    const file = path => read(join(site, 'assets', path));
    const character = path => file('characters/' + path);
    const rig = path => file('starlight/helia/16.19/' + path + '.json');
    const data = rig('world/contours');
    const combat = {};
    for (const family of ['combat','jump']) {
        const { clips } = rig(family + '/manifest');
        const { midpoints } = rig(family + '/detail');
        combat[family] = { clips, midpoints };
    }
    const groups = {
        world: clipsFor('world', character('helia/helia-atlas-v16-detail.json')),
        runner: clipsFor('runner', character('helia/dino-run-v16/atlas.json')),
        combat: clipsFor('combat', combat),
    };
    const secondary = character('hannaneh/hannaneh-atlas-v16-detail.json');
    assert.deepEqual(clipsFor('world', secondary), groups.world);
    assert.deepEqual(clipsFor('runner', character('hannaneh/dino-run-v16/atlas.json')), groups.runner);
    const layout = rig('world/detail');
    const faces = rig('world/faces');
    const anchors = groups.world.keys.map(name => {
        const [, , , h, tx, ty] = layout.frames[name];
        const [, dx, dy, , side] = faces.frames[name];
        const anchor = [Math.round(tx * 16000 / layout.cell + dx), Math.round((ty + h) * 16000 / layout.cell + dy), side];
        const frame = secondary.frames[name.replace(/~$/, '')];
        assert.ok(anchor.every(Number.isFinite) && Math.abs(side) === 1);
        assert.deepEqual(name.endsWith('~') ? frame.midNeck : frame.neck, anchor, 'Hannaneh neck must match Helia in ' + name);
        assert.ok(data.joints[data.world[name]]);
        return anchor;
    });
    assert.ok(groups.runner.keys.every(hasRunnerExposure));
    const { version, sourceCommit, releaseId } = read(join(site, 'release-version.json'));
    return { groups, data, anchors, tickRate: standard.tickRate, version, sourceCommit, releaseId };
}
