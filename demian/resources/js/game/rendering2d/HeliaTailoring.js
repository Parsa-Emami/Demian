const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const pocket = {
    s: [[13.4, 17.2, 10.1, 25.8], [-13.4, 17.2, -10.1, 25.8]],
    n: [[-13, 17.1, -10.6, 25.4], [13, 17.1, 10.6, 25.4]],
    se: [[11.7, 17, 8.6, 24.7], [-11.4, 17.1, -6.9, 25.4]],
    e: [[-1.6, 16.8, 4.1, 25.3], [-1.6, 16.8, 4.1, 25.3]],
    ne: [[-10.9, 16.7, -9.1, 24.7], [11.4, 17.3, 10.3, 25.6]],
};

export function sleevePose(pose, arm) {
    if (!pose.stepping && !pose.tuck) return arm;
    const [depth, sign, root, elbow, hand] = arm;
    const [x, y] = pose.collar;
    const [ex, ey, hx, hy] = pocket[pose.view][sign > 0 ? 0 : 1];
    const tuck = ease(pose.tuck ?? 0);
    const side = pose.rear ? -sign : sign;
    const drive = pose.frontal ? 1 - tuck : 0;
    const lift = Math.min(1, Math.max(0, (root[1] + 24 - hand[1]) / 10));
    const spread = drive * (pose.rear ? 1.65 : 1.28);
    const reach = drive * (pose.rear ? 1.22 : -.94) * lift;
    const bend = [
        lerp(elbow[0] + side * spread, x + ex, tuck),
        lerp(elbow[1] + drive * (.9 - 1.1 * lift), y + ey, tuck),
    ];
    const tip = [
        lerp(hand[0] + side * reach, x + hx, tuck),
        lerp(hand[1] - drive * 1.55 * lift, y + hy, tuck),
    ];
    return [depth, sign, root, bend, tip];
}

function axis(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const span = Math.hypot(dx, dy);
    return span > .001 ? [dx / span, dy / span, span] : [0, 1, 0];
}

export function tailoredOutline(path, a, joint, b, start, middle, end) {
    const [x, y, upper] = axis(a, joint);
    const [u, v, lower] = axis(joint, b);
    const cross = x * v - y * u;
    const offset = (p, tx, ty, r, d = 0) => [p[0] + ty * r + tx * d, p[1] - tx * r + ty * d];
    const edge = (side, root, tip, dx, dy, span, fx, fy, length, r, s) => {
        const inner = side * cross < 0;
        const cut = Math.min(span * .54, length * .54, middle * (inner ? 1.35 : .47));
        const bulge = inner ? .48 : .95;
        const turn = middle + bulge * Math.abs(cross);
        path.quadraticCurveTo(...offset(root, dx, dy, (r + middle) * .52 + .28, span * .48),
            ...offset(joint, dx, dy, middle, -cut));
        path.bezierCurveTo(...offset(joint, dx, dy, turn, cut * .52),
            ...offset(joint, fx, fy, turn, -cut * .52), ...offset(joint, fx, fy, middle, cut));
        path.quadraticCurveTo(...offset(tip, fx, fy, (middle + s) * .55 + .54, -length * .38),
            ...offset(tip, fx, fy, s));
    };
    path.moveTo(...offset(a, x, y, start));
    edge(1, a, b, x, y, upper, u, v, lower, start, end);
    path.quadraticCurveTo(b[0] + u * 2.45, b[1] + v * 2.45, ...offset(b, u, v, -end));
    edge(-1, b, a, -u, -v, lower, -x, -y, upper, end, start);
    path.bezierCurveTo(...offset(a, x, y, -start, -start * 1.2),
        ...offset(a, x, y, start, -start * 1.2), ...offset(a, x, y, start));
    path.closePath();
}
