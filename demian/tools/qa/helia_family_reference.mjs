import { createHash } from 'node:crypto';
import { samplePose } from '../cast/poses.mjs';
import { buildMotion } from '../cast/timeline.mjs';
import { roofPose } from '../../resources/js/game/games/roofline/RoofPose.js';
import { ascent } from '../../tests/js/fixtures/lantern-replay.mjs';
import { resolve } from 'node:path';

function quantize(key, value) {
    if (typeof value !== 'number') return value;
    if (!Number.isFinite(value)) throw Error('Invalid Helia pose value ' + key);
    return Math.round(value * 10000);
}

function track() {
    const normal = createHash('sha256'), reduced = createHash('sha256');
    let exposures = 0;
    return {
        add(name, sample) {
            for (const still of [false, true]) {
                const hash = still ? reduced : normal;
                hash.update(JSON.stringify([name, sample(still)], quantize) + '\n');
            }
            exposures++;
        },
        result: () => ({ exposures, normal: normal.digest('hex'), reduced: reduced.digest('hex') }),
    };
}

export function heliaReference(motion) {
    const result = {};
    for (const [group, { clips }] of Object.entries(motion.groups)) {
        const poses = track();
        for (const clip of clips) {
            for (const index of clip.frames.keys()) {
                poses.add([clip.name, clip.direction, index], still => samplePose(motion, clip, index, still));
            }
        }
        result[group] = poses.result();
    }
    const lantern = track();
    const { state } = ascent(course => lantern.add(course.mode, still => roofPose(course, 'helia', still)));
    if (state.mode !== 'finish') throw Error('Incomplete Lantern reference');
    return { ...result, lantern: lantern.result() };
}

if (import.meta.filename === resolve(process.argv[1] ?? '.')) {
    console.log(JSON.stringify(heliaReference(buildMotion(process.argv[2])), null, 2));
}
