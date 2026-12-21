const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + t * (b - a);
const point = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const rest = /^(idle|breathe|blink|ready)$/;
const locomotion = /^(walk|run|sprint|start|stop|turn|land|skid|tiptoe)(-|$)/;

export function projectWorldPose(pose, name, lateral) {
    const [, action, tick] = /^world_[a-z]+_(.+)-v\d+-(\d+)/.exec(name);
    const { view, hip, arms, legs } = pose;
    const frontal = view === 'n' || view === 's';
    const rear = view[0] === 'n';
    const stepping = locomotion.test(action);
    const planted = legs.every(([, , a, , b, turn]) => Math.abs(a[0] - b[0]) <= 2 && b[1] - a[1] > 37 && !turn);
    const standing = rest.test(action) || (stepping && !pose.angle && planted && arms.every(a => a[4][1] > 34));
    const tuck = standing ? 1 : /start|stop/.test(action)
        ? clamp(1 - Math.abs(lateral[11] / 32 + 2) / 10, 0, 1) : 0;
    for (const [i, arm] of arms.entries()) {
        const [, sign, shoulder, elbow, hand] = arm;
        const k = 5 + i * 9;
        const swing = clamp((lateral[k + 6] - lateral[k + 2]) / 576, -1, 1);
        const side = rear ? -sign : sign;
        if (frontal && (stepping || standing)) {
            const toward = rear ? -swing : swing;
            shoulder[0] = side * (9.2 + .75 * toward);
            shoulder[1] = 5.2 - .7 * toward;
            elbow[0] = side * (13.7 + 1.7 * Math.abs(swing) + .6 * toward);
            elbow[1] = clamp(elbow[1] - 1 - 1.1 * toward, 12, 21);
            hand[0] = side * (12.6 - 4.6 * Math.max(0, swing) + 2.6 * Math.max(0, -swing));
            hand[1] = clamp(hand[1] - .8, elbow[1] + 5.2, elbow[1] + 14);
            if (rear) {
                hand[0] = side * (13.7 - 7.7 * Math.max(0, swing) + 1.65 * Math.max(0, -swing));
                hand[1] -= 4 * Math.max(0, toward);
            }
            arm[0] = toward;
        } else {
            shoulder[0] = mix(shoulder[0], hip[0] * .17, .14);
            shoulder[1] -= .9;
            if (stepping && view !== 'e') {
                hand[0] = mix(hand[0], elbow[0] + (lateral[k + 6] - lateral[k + 4]) / 45, .55);
                hand[1] = Math.max(elbow[1] - 3.8, hand[1]);
            }
        }
        if (tuck) {
            const width = view === 'e' ? 0 : view.length === 2 ? 8 : 11;
            arm[3] = point(elbow, [hip[0] + width * side * 1.16 - (frontal ? 0 : 2), hip[1] - 10], tuck);
            arm[4] = point(hand, [hip[0] + width * side + (frontal ? 0 : 2), hip[1] + 2], tuck);
        }
    }
    for (const leg of legs) {
        const [, , root, knee, foot] = leg;
        const neutral = point(root, foot, .5);
        if (frontal && stepping) {
            const separation = clamp((root[1] + 38 - foot[1]) / 26, 0, 1);
            const outward = Math.sign(root[0] - hip[0]);
            knee[0] += outward * separation * 1.65;
            foot[0] += outward * separation * 2.35;
            knee[1] = clamp(knee[1], root[1] + 3, foot[1] - 3);
        }
        if (planted) leg[3] = neutral;
        else if (tuck) leg[3] = point(knee, neutral, tuck);
    }
    return { ...pose, standing, rear, frontal, action, blink: action === 'blink' && tick >= 2 && tick <= 4 };
}
