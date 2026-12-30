import { kineticPose } from './ClassicKinetics.js';
import { act } from './HeliaExpression.js';
import { dressPose } from './HeliaSilhouette.js';
import { pocketArc, verticalStride } from './HeliaStride.js';

const ease = t => t * t * (3 - 2 * t);
const blend = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function fitClassicPose(pose, classic = true) {
    const tailored = classic ? dressPose(act(verticalStride(pose))) : pose;
    return kineticPose({ ...tailored, legs: fittedLegs(tailored), arms: tailored.arms.map(arm => fittedSleeve(tailored, arm)) });
}

function projectedLength(length, minimum) {
    const d = length - minimum;
    if (d >= 1) return length;
    return minimum + .25 * Math.max(0, d + 1) ** 2;
}

export function fittedSleeve(pose, arm) {
    const sleeve = pocketArc(pose, arm);
    if (!pose.frontal || pose.standing || !(pose.stepping || pose.inFlight)) return sleeve;
    const extension = Math.hypot(arm[3][0] - arm[2][0], arm[3][1] - arm[2][1]) - 13.5;
    if (extension >= 1) return arm;
    const fitted = foldSleeve(pose, sleeve);
    if (extension <= 0) return fitted;
    const t = ease(extension);
    return [arm[0], arm[1], arm[2], blend(fitted[3], arm[3], t), blend(fitted[4], arm[4], t), arm[5]];
}

function foldSleeve(pose, sleeve) {
    const [depth, sign, root, elbow, hand, tag] = sleeve;
    const dx = hand[0] - root[0], dy = hand[1] - root[1];
    const reach = Math.hypot(dx, dy);
    if (reach < 1) return sleeve;
    const upper = Math.hypot(elbow[0] - root[0], elbow[1] - root[1]);
    const lower = Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1]);
    const a = projectedLength(upper, 9.6);
    const b = projectedLength(lower, 9.2);
    if (a === upper && b === lower) return sleeve;
    const along = (a * a - b * b + reach * reach) / (2 * reach);
    const outward = (pose.rear ? -sign : sign) * Math.sqrt(Math.max(0, a * a - along * along));
    const x = root[0] + (dx * along + dy * outward) / reach;
    const y = root[1] + (dy * along - dx * outward) / reach;
    const loose = 1 - ease(pose.tuck ?? 0);
    const weight = loose * Math.min(1, 3.65 / Math.max(.001, Math.hypot(x - elbow[0], y - elbow[1])));
    return [depth, sign, root, blend(elbow, [x, y], weight), hand, tag];
}

export function fittedLegs(pose) {
    if (!pose.frontal || pose.standing || !(pose.inFlight || pose.stepping)) return pose.legs;
    const support = Math.max(pose.legs[0][4][1], pose.legs[1][4][1]);
    return pose.legs.map(leg => {
        const [depth, sign, hip, knee, foot, roll] = leg;
        const clearance = support - foot[1];
        const rise = Math.min(1, Math.max(0, (clearance - 7) / 12));
        if (!rise) return leg;
        const outward = (pose.rear ? -sign : sign) * 2.15 * ease(rise);
        return [depth, sign, hip, [knee[0] + outward, knee[1]], foot, roll];
    });
}

export function fabricAxis(root, joint, tip, radius) {
    const dx = tip[0] - root[0], dy = tip[1] - root[1];
    const length = Math.hypot(dx, dy);
    const bulge = ((root[0] - joint[0]) * dy - (root[1] - joint[1]) * dx) / Math.max(1, length);
    return [Math.min(0, bulge) - radius, Math.max(0, bulge) + radius];
}
