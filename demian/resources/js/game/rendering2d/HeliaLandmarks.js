import { grip } from './ClassicDetails.js';

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const angle = (a, b) => Math.atan2(a[0] - b[0], b[1] - a[1]);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function heliaHeadPitch(pose, follow = pose.headFollow ?? pose.follow ?? 0) {
    return (pose.nod ?? 0) + pose.angle * .27 + follow * (pose.frontal ? .014 : .025);
}

export function heliaBoot(pose, [, , , knee, foot, roll]) {
    const support = Math.max(pose.legs[0][4][1], pose.legs[1][4][1]);
    const lift = Math.min(1, (support - foot[1]) / 9);
    const delta = angle(knee, foot) - roll / 1000;
    const flex = Math.atan2(Math.sin(delta), Math.cos(delta));
    const follow = lift * Math.sign(flex) * Math.max(0, Math.abs(flex) - .68);
    const pitch = roll / 1000 + follow;
    return { pitch, cuff: mix(knee, foot, .92), cuffPitch: pitch + (flex - follow) * .55 };
}

export function heliaWrist(pose, limb) {
    const [, sign, , elbow, hand] = limb;
    const { x, y, angle, size, width } = grip(pose, limb);
    const reach = distance(hand, elbow);
    if (pose.runner) {
        const tuck = pose.tuck ?? (pose.standing ? 1 : 0);
        const pocket = tuck * tuck * (3 - 2 * tuck);
        const cuff = mix(hand, elbow, .22 * pocket + (1 - pocket) * Math.min(.72, 6.2 / Math.max(1, reach)));
        const lip = pocket ? 4.7 - 5.6 * pocket : null;
        return { x, y, angle, size, width: width * (pose.rear ? -sign : sign), lip, cuff };
    }
    const stride = pose.stepping || pose.tuck > 0 || pose.inFlight;
    const cuff = mix(hand, elbow, Math.min(.76, 5.3 * size / Math.max(1, reach)));
    const lip = pose.tuck > 0 ? 5 - 5.95 * pose.tuck * pose.tuck * (3 - 2 * pose.tuck) : null;
    return { x, y, angle, size, width: stride && pose.frontal ? width * (pose.rear ? -sign : sign) : width, lip, cuff };
}

export function heliaLayers(pose) {
    return {
        backStride: (pose.stepping || pose.standing) && pose.view === 'n',
        behind: limb => limb[0] < 0 && (!pose.frontal || pose.rear),
        headFirst: pose.action === 'arena',
    };
}
