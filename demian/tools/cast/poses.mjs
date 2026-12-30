import { classicRunnerPose, runnerHeadAnchor } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { cuts, projectArenaPose, projectWorldPose, sheetUnit } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { fitClassicPose } from './fit.mjs';
import { details } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { reaction } from '../../resources/js/game/rendering2d/HeliaExpression.js';
import { directions } from './subjects.mjs';
import { followsHelia } from './motion-family.mjs';
import { heliaHeadPitch } from '../../resources/js/game/rendering2d/HeliaLandmarks.js';

export function sole([, , , , foot, pitch]) {
    const radians = pitch / 1000;
    return foot[1] + 6.85 * Math.cos(radians) + (pitch < 0 ? -5.4 : 12) * Math.sin(radians);
}

export const frameStart = (clip, index) => clip.ticks
    ? clip.ticks.slice(0,index).reduce((a,b) => a+b, 0) / 60 : index / clip.fps;

export function frameAt(clip, seconds) {
    const n = clip.frames.length;
    const time = Math.max(0, seconds) % frameStart(clip, n);
    if (!clip.ticks) return Math.min(n-1, Math.floor(time * clip.fps + 1e-8));
    let ticks = 0;
    for (let i=0; i<n; i++) {
        ticks += clip.ticks[i];
        if (ticks > time * 60 + 1e-8) return i;
    }
    return n-1;
}

export function samplePose(motion, clip, ordinal, reduced = false) {
    const { groups, data } = motion;
    const slot = clip.frames[ordinal];
    const key = groups[clip.group].keys[slot];
    let pose, x=0, y=0;
    if (clip.group === 'runner') {
        pose = classicRunnerPose(key, { state:clip.name, reducedMotion:reduced });
    } else {
        if (clip.group === 'world') {
            const row = data.joints[data.world[key]];
            const lateral = data.joints[data.world[key.replace(/^world_[a-z]+_/,'world_e_')]];
            pose = projectWorldPose(decodeContour(row), key, lateral);
            const [nx,ny] = motion.anchors[slot];
            x = nx / 100 - 80;
            y = ny / 100 - 150.4;
        } else {
            const [direction, name] = key.split('/');
            const [index, , , dy] = data[clip.family][direction][name];
            pose = projectArenaPose(decodeContour(data.joints[index]), name);
            pose.expression = name;
            y = dy / 100;
        }
        if (reduced) pose.follow = pose.flutter = 0;
        pose = fitClassicPose({ ...pose, still:reduced });
        if (pose.standing || pose.stepping || /^(combat-walk|combat-run|combat-idle|slide)$/.test(clip.name)) {
            y = -Math.max(...pose.legs.map(sole));
        }
    }
    const progress = ordinal / Math.max(1, clip.frames.length - Number(!clip.loop));
    return dress({ ...pose, still:reduced }, key, progress, x, y, slot);
}

export function dress(pose, key, progress, x=0, y=0, slot=0) {
    const profile = pose.head?.view ?? pose.view;
    const heading = pose.mirror ? profile.replace('e','w') : profile;
    const flow = details(pose, pose.still);
    const mood = pose.mood ?? reaction(pose.expression ?? pose.action);
    return { ...pose, key, progress, x, y, slot, heading, facing:directions.indexOf(heading), side:pose.mirror ? -1 : 1,
        mood, hair:flow.hair, fabric:flow.cloth, swing:flow.swing,
        flutter:pose.still ? 0 : pose.flutter, follow:pose.still ? 0 : pose.follow };
}

export function headPlacement(pose, actor) {
    const { chin, eyes } = actor;
    const ratio = 168 / chin;
    if (pose.runner) {
        const [x,y] = runnerHeadAnchor(pose.head, eyes, 27 * ratio, 27);
        return { x:x * 5/3, y:y * 5/3, w:45 * ratio, h:45, pitch:pose.head.pitch };
    }
    if (followsHelia(actor.slug)) {
        const h = cuts[pose.view].cy * sheetUnit;
        return { x:pose.collar[0], y:pose.collar[1] - h, w:h * ratio, h, pitch:heliaHeadPitch(pose) };
    }
    const h = 43;
    return { x:pose.collar[0], y:pose.collar[1] - h + 2, w:h * ratio, h,
        pitch:(pose.nod ?? 0) + pose.angle * .27 + (pose.follow ?? 0) * .026 };
}
