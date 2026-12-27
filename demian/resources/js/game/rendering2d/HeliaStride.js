import { cuts } from './HeliaWorldPose.js';
import { sleevePose } from './HeliaTailoring.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = t => t * t * (3 - 2 * t);
const gait = /^(walk|run|sprint|start|stop|turn)(-|$)/;

export function verticalStride(pose) {
    if (pose.view === 'e' || pose.standing || pose.still || !gait.test(pose.action)) return pose;
    const { arms, legs, hip, rear, axis } = pose;
    const weight = 1 - ease(pose.tuck);
    const support = Math.max(legs[0][4][1], legs[1][4][1]);
    const extension = clamp((36.65 - (support - hip[1])) * .54, 0, 3.55);
    if (!pose.frontal) {
        const rise = .5 * extension;
        const up = ([x, y]) => [x, y - rise];
        return {
            ...pose, hip: up(hip), collar: up(pose.collar),
            arms: arms.map(([d, s, a, b, c, f]) => [d, s, up(a), up(b), up(c), f]),
            legs: legs.map(([d, s, a, b, c, f]) => [d, s, up(a), [b[0], b[1] - .5 * rise], c, f]),
        };
    }
    const drive = clamp((arms[0][4][1] - arms[1][4][1]) * arms[0][1] / 10, -1, 1) * weight;
    const sway = rear ? -drive : drive;
    const shift = .78 * sway;
    const angle = .35 * pose.angle - .036 * sway;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const pelvis = [hip[0] + shift, hip[1] - extension];
    const collar = [pelvis[0] + axis * sin, pelvis[1] - axis * cos];
    const sleeves = arms.map(([depth, sign, root, elbow, hand, side]) => {
        const socket = cuts[pose.view].shoulder[sign > 0 ? 0 : 1];
        const shoulder = [collar[0] + socket * cos - 5.8 * sin, collar[1] + socket * sin + 5.8 * cos];
        const dy = shoulder[1] - root[1];
        const swing = drive * sign;
        const arc = weight * (1 - swing * swing);
        const spread = (rear ? -sign : sign) * arc;
        return [depth, sign, shoulder,
            [elbow[0] + .86 * spread, elbow[1] + dy - .45 * arc],
            [hand[0] + spread * (rear ? 1.38 : .84), hand[1] + dy - .66 * swing], side];
    });
    const trousers = legs.map(([depth, sign, root, knee, foot, roll]) => {
        const lift = ease(clamp((support - foot[1]) / 17, 0, 1)) * weight;
        const inward = (rear ? sign : -sign) * lift;
        return [depth, sign, [root[0] + shift, root[1] - extension],
            [knee[0] + shift * .5 - .58 * inward, knee[1] - extension * .5 - .75 * lift],
            [foot[0] + 1.45 * inward, foot[1]], roll + 94 * inward];
    });
    return { ...pose, angle, collar, hip: pelvis, arms: sleeves, legs: trousers, vertical: true };
}

export function pocketArc(pose, arm) {
    const limb = sleevePose(pose, arm);
    if (pose.still || !pose.tuck || pose.tuck >= 1) return limb;
    const [, sign, , elbow, hand] = limb;
    const open = ease(pose.tuck);
    const arc = 4 * open * (1 - open);
    const side = pose.view === 'e' ? -1 : pose.rear ? -sign : sign;
    elbow[0] += 1.16 * side * arc;
    elbow[1] -= .58 * arc;
    hand[0] += .72 * side * arc;
    hand[1] -= 1.55 * arc;
    return limb;
}
