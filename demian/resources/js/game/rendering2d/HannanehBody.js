import { act } from './HeliaExpression.js';

const ink = '#100d15';
const rad = Math.PI / 180;
const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const turn = (a, b) => Math.atan2(a[0] - b[0], b[1] - a[1]);
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const paths = new Map();

function outline(d) {
    if (!paths.has(d)) paths.set(d, new Path2D(d));
    return paths.get(d);
}

function paint(ctx, shape, fill, line, width = 1) {
    const path = typeof shape === 'string' ? outline(shape) : shape;
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill(path);
    }
    if (line) {
        ctx.strokeStyle = line;
        ctx.lineWidth = width;
        ctx.stroke(path);
    }
}

function ramp(ctx, min, max, ...tones) {
    const color = ctx.createLinearGradient(min, 0, max, 0);
    for (let i = 0; i < tones.length; i++) color.addColorStop(i / (tones.length - 1), tones[i]);
    return color;
}

function local(ctx, point, angle) {
    ctx.save();
    ctx.translate(...point);
    ctx.rotate(angle);
}

const ribs = Array.from({ length: 19 }, (_, i) => 'M' + (i - 9) * 1.65 + ' -8 v48').join('');

function knit(ctx, shape, near) {
    ctx.save();
    ctx.clip(shape);
    paint(ctx, ribs, null, '#0f0b1796', .76);
    ctx.translate(.51, 0);
    paint(ctx, ribs, null, near ? '#ae776f39' : '#98706c2b', .36);
    ctx.restore();
}

function panel(shape, start, end, top, bottom, puff) {
    const angle = turn(start, end), x = Math.cos(angle), y = Math.sin(angle);
    const mid = between(start, end, .59);
    const r = .41 * top + .59 * bottom + puff;
    shape.moveTo(start[0] + top * x, start[1] + top * y);
    shape.quadraticCurveTo(mid[0] + r * x, mid[1] + r * y, end[0] + bottom * x, end[1] + bottom * y);
    shape.arc(...end, bottom, angle, angle + Math.PI);
    shape.quadraticCurveTo(mid[0] - r * x, mid[1] - r * y, start[0] - top * x, start[1] - top * y);
    shape.arc(...start, top, angle + Math.PI, angle + Math.PI * 2);
    shape.closePath();
}

function cloth(ctx, a, joint, b, near, sleeve, flutter) {
    const shape = new Path2D();
    const [upper, middle, lower] = sleeve ? [4.85, 5.32 + .3 * flutter, 4.12] : [5.15, 3.94, 3.57];
    panel(shape, a, joint, upper, middle, sleeve ? .93 : .17);
    panel(shape, joint, b, middle, lower, sleeve ? 1.14 : .78);
    paint(ctx, shape, null, ink, 1.64);
    paint(ctx, shape, near ? '#352831' : '#211b23');
    ctx.save();
    ctx.clip(shape);
    for (const [start, end, radius] of [[a, joint, upper], [joint, b, middle]]) {
        local(ctx, start, turn(start, end));
        const extent = length(start, end);
        const tones = sleeve ? ['#6c4a4b', '#48343a', '#2c212b', '#251e2a', '#1d1822', '#342733']
            : ['#6d4c49', '#402f37', '#382b34', '#2d242d', '#261e29'];
        ctx.fillStyle = ramp(ctx, -radius, radius, ...tones);
        ctx.fillRect(-8, -radius, 16, extent + 2 * radius);
        if (sleeve) {
            paint(ctx, ribs, null, '#0d0a158c', .78);
            ctx.translate(.59, 0);
            paint(ctx, ribs, null, '#ab7b6638', .39);
        }
        ctx.restore();
    }
    local(ctx, joint, turn(joint, b));
    if (sleeve) {
        paint(ctx, 'M-7 -3 Q-3 1 4 -3 L-1 1 L4 .1 L-4 3 L-6 2Z M6 1 L1 4 L3 3 L2 8Z', '#0d0a14af');
        paint(ctx, 'M-5 -3 Q-3 -.5 .3 -1.6 M-4 2 L.5 .2 M-4 5 L-3.5 9', null, '#ca866e59', .55);
    } else {
        paint(ctx, 'M-4 -.6 L3 -2 L1 .3 L4 3 L-3 1 L-4 3Z M4 3 L0 5 L3 5.5Z', '#18101e9e');
        paint(ctx, 'M-3 -1 L1 -2 M-3 2 L-.6 2 M-2 -4 L-3 -10', null, '#bf856656', .54);
        paint(ctx, 'M-2 -.8 L.5 -1.3', null, '#c287705f', .75);
    }
    ctx.restore();
    if (!near) paint(ctx, shape, '#0907166d');
    ctx.restore();
}

function boot(ctx, pose, knee, foot, pitch, near, sign) {
    const side = pose.view === 'e', rear = pose.rear;
    const toe = side ? 12 : pose.frontal ? 5.25 : 9.2;
    local(ctx, foot, pitch);
    if (pose.frontal && sign < 0) ctx.scale(-1, 1);
    const boot = side ? 'M-5.3 -4 H4 L6 -.9 Q12 -1 12 3.4 V6.3 H4 L2 5.5 H-.5 L-1 6.3 H-5.4Z'
        : pose.frontal ? 'M-4 -5 H4 Q5.6 1 5.2 3.2 L5 6.3 H-5 L-5.2 3.2 Q-5.4 1 -4 -5Z'
            : 'M-5 -5 H4 L6 -.8 Q9.2 0 9.2 3 V6.3 H1 L0 5.6 L-1 6.3 H-5.3Z';
    paint(ctx, boot, ramp(ctx, -5, toe, '#47343b', '#1a1620', '#30242a', '#15121b'), ink, 1.12);
    ctx.fillStyle = '#100e16';
    ctx.fillRect(-4.9, 3.38, toe + 4.45, 2.45);
    ctx.fillStyle = near ? '#866452' : '#514046';
    ctx.fillRect(-4.62, 3.61, toe + 4.05, .57);
    ctx.fillStyle = '#2c232c';
    for (let x = -4; x < toe - 1.6; x += 2.1) ctx.fillRect(x, 4.92, 1.1, 1.04);
    ctx.translate(toe - 5, 0);
    if (!rear) {
        paint(ctx, 'M-4 1 Q-.8 -2.2 3.8 1.9 L1 1.4 L-3 2Z', '#75524c');
        paint(ctx, 'M-.4 .55 L2 .86', null, near ? '#edb384' : '#986e59', .78);
    } else {
        paint(ctx, 'M-3 .2 L3 .4 M-3 1.5 L0 1.6', null, '#8a6552', .73);
    }
    ctx.restore();
    local(ctx, foot, turn(knee, foot));
    const show = side ? 1 : pose.frontal ? 0 : .68;
    paint(ctx, 'M-4.8 -10 L4.8 -10 L4.4 -7 L4.9 -4 L4.2 .1 Q-1 -1.8 -4.8 1 L-4.2 -5Z',
        ramp(ctx, -5, 5, '#68463d', '#2d2027', '#19141d', '#15121a', '#3d3036'), ink, .91);
    paint(ctx, 'M-5 -10.5 Q-1 -9.1 5 -10.5 L4.9 -8.7 Q-1 -7.3 -4.9 -8.7Z', '#382b33', ink, .8);
    paint(ctx, 'M-4 -9.7 L-1 -9.2 M-4 -7.3 L-4.1 -4', null, '#cb8d69', .56);
    if (!rear) {
        ctx.translate(2.84 * show, 0);
        ctx.scale(1 - show * .38, 1);
        paint(ctx, 'M-2.6 -8 L-2 -2 L-2.2 -.1 M2.6 -8 L2.1 -2 L2.3 -.1', null, ink, 1.45);
        paint(ctx, 'M-2.4 -7.4 L2.3 -5.3 L-2.1 -3.4 L2 -.9 M2.4 -7.4 L-2.3 -5.3 L2.1 -3.4 L-2 -.9',
            null, near ? '#b28671' : '#6f534e', .55);
        ctx.fillStyle = near ? '#ffd59f' : '#937264';
        for (const x of [-2.49, 1.8]) for (const y of [-7.6, -5.6, -3.5]) ctx.fillRect(x, y, .76, .68);
    } else {
        paint(ctx, 'M-1 -9 L-.6 -1 H.6 L1 -9Z', '#433035', ink, .51);
        paint(ctx, 'M-2 -11 L-1 -8 H1 L2 -11Z', '#554039', ink, .63);
    }
    ctx.restore();
}

function leg(ctx, pose, [depth, sign, root, knee, foot, roll], support) {
    const near = depth >= 0 || pose.frontal;
    const delta = turn(knee, foot) - roll / 1000;
    const bend = Math.atan2(Math.sin(delta), Math.cos(delta));
    const lift = Math.min(1, (support - foot[1]) / 9);
    const pitch = roll / 1000 + (pose.runner ? 0 : lift) * Math.sign(bend) * Math.max(0, Math.abs(bend) - .65);
    cloth(ctx, root, knee, between(knee, foot, .88), near, false, 0);
    boot(ctx, pose, knee, foot, pitch, near, sign);
}

function arm(ctx, pose, [depth, sign, shoulder, elbow, hand]) {
    const near = depth >= 0 || pose.frontal;
    if (pose.view === 'n' && pose.stepping) hand = [hand[0] - sign * 1.24, hand[1]];
    const reach = length(elbow, hand);
    const angle = turn(elbow, hand);
    const pocket = pose.standing;
    const cuff = between(hand, elbow, pocket ? .22 : Math.min(.72, 6.2 / Math.max(1, reach)));
    cloth(ctx, shoulder, elbow, cuff, near, true, pose.flutter);
    local(ctx, hand, angle);
    if (!pocket) {
        ctx.save();
        const size = pose.frontal ? 1.075 : 1;
        ctx.scale(size * (pose.rear ? -sign : sign), size);
        paint(ctx, 'M-2.75 -6.5 H2.72 L3 -2 L3.56 .3 L2.8 3 Q1.6 4.1 -.7 3.9 L-2.9 3 L-3.7 .3 L-2.84 -2Z',
            near ? ramp(ctx, -3.6, 3.6, '#e58a58', '#ffc68d', '#ffad70', '#bf623e') : '#d27a4d', ink, 1.13);
        paint(ctx, 'M-2.75 -1.5 Q-4.6 -.2 -3.2 1.24 Q-2 2 -1 -.64', near ? '#ffc58d' : '#da8559', '#883d30', .62);
        paint(ctx, 'M-1.6 3.1 L-1 1.6 M.2 3.4 L.57 1.71 M2 3 L2.36 1.35', null, '#9e482d', .56);
        paint(ctx, 'M-.78 -.79 Q1 -1.4 2.2 -.65', null, '#ffe4ba', .63);
        ctx.restore();
    }
    if (!pocket) ctx.translate(0, -Math.min(3.2, reach * .41));
    paint(ctx, 'M-5.4 -4 Q.3 -2.55 5.15 -4 L4.2 .7 Q.2 2.1 -4.29 .7Z',
        ramp(ctx, -5, 5, '#594042', '#382731', '#231d29', '#19141e'), ink, .85);
    paint(ctx, 'M-3.8 -3 L-3.2 .42 M-2.3 -3 L-1.8 .69 M-.6 -2.9 L-.3 1 M1 -2.9 L1 .88 M2.5 -3 L2.2 .6 M4 -3.2 L3.44 .35',
        null, '#120f19bc', .7);
    paint(ctx, 'M-4 -3.7 L-1.56 -3.23 M-3.58 -.17 L-2.4 .3', null, '#b67c6559', .53);
    ctx.restore();
}

function sweater(ctx, pose) {
    local(ctx, pose.hip, pose.angle);
    ctx.scale(pose.frontal ? .95 : pose.view === 'e' ? .86 : .92, pose.axis / 25);
    ctx.translate(0, -25);
    const torso = outline('M-7 -1.6 C-13 -.7 -13.1 4.6 -12.3 13 L-12.14 17 Q-13.6 20 -12.45 23.8 L-11.82 27.1 Q-.8 29.45 11.78 27.1 L12.34 22 C13.6 18.4 11.8 15 12.35 11 Q13 1.3 7 -1.6Z');
    paint(ctx, torso, ramp(ctx, -13, 13, '#684346', '#382932', '#30232e', '#261d27', '#1e1821', '#221a27', '#332531'), ink, 1.3);
    knit(ctx, torso, true);
    paint(ctx, 'M-12 2 Q-11 12 -7 18 Q-10 14 -11 8 M11 7 Q9 15 4 20 L10 17 L12 10 M-12 18 L-6 22 L-11 21Z', '#100c16a8');
    local(ctx, [0, -.62 * pose.flutter], pose.follow * .032);
    if (!pose.rear) {
        paint(ctx, 'M-11 20 L-7.5 16 M7.5 16 L11 20', null, '#150f1a', 1.16);
        paint(ctx, 'M-11 20.86 L-7.8 17 M7.8 17 L11 20.86', null, '#74535570', .48);
    }
    paint(ctx, 'M-12 23 Q-5.2 20.4 2 21.7 L11.54 20.1 L11.91 25 H-11.72Z', '#100e1891');
    const hem = outline('M-12 23.4 Q-3 24.7 12 23.4 L11.86 27.75 Q1.1 29.8 -11.85 27.75Z');
    paint(ctx, hem, ramp(ctx, -12, 12, '#432e35', '#30242c', '#211c27', '#251d29'), ink, 1.02);
    knit(ctx, hem, true);
    paint(ctx, 'M-11.4 23.88 Q-5 24.6 0 24.3', null, '#9c69604d', .67);
    ctx.restore();
    ctx.restore();
}

function collar(ctx, pose) {
    local(ctx, pose.collar, pose.angle + pose.follow * .014);
    ctx.scale(pose.frontal ? 1.14 : 1, 1.15);
    const fold = outline('M-9 -4.4 Q0 -3 8.67 -4.4 Q10.8 -2.3 9.6 1.1 Q8.07 5.1 5.84 6.1 Q1.43 8.5 -4.4 6.64 Q-10.55 4.06 -9 -4.4Z');
    paint(ctx, fold, ramp(ctx, -10, 10, '#634245', '#362633', '#30242f', '#291e29', '#211824', '#453138'), ink, 1.17);
    knit(ctx, fold, true);
    paint(ctx, 'M-8.8 -3 Q-1 .9 7.94 -2.3 M-7.9 3.1 Q-.8 7.83 7.5 2.7', null, '#160f1daa', .89);
    paint(ctx, 'M-8 1.5 Q-5.5 3.4 -3.2 3.72', null, '#b073604c', .68);
    ctx.restore();
}

export function paintHannanehBody(ctx, fitted, drawHead) {
    const pose = act(fitted);
    const { arms, legs, frontal, rear } = pose;
    const support = Math.max(legs[0][4][1], legs[1][4][1]);
    const behind = a => frontal ? rear : a[0] < 0;
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    const backStride = pose.stepping && pose.view === 'n';
    if (!backStride) for (const limb of arms) if (behind(limb)) arm(ctx, pose, limb);
    const first = legs[0][0] < legs[1][0] ? 0 : 1;
    leg(ctx, pose, legs[first], support);
    leg(ctx, pose, legs[1 - first], support);
    if (backStride) for (const limb of arms) arm(ctx, pose, limb);
    sweater(ctx, pose);
    collar(ctx, pose);
    if (pose.action === 'arena') drawHead(ctx, pose);
    for (const limb of arms) if (!behind(limb)) arm(ctx, pose, limb);
    if (pose.action !== 'arena') drawHead(ctx, pose);
    ctx.restore();
}

const gaits = {
    walk: { support: 16, speed: 3.4, contact: 23, height: 35.45, bounce: 1.55, lean: 4, swing: 23, bend: 25, drive: 0,
        arc: [[16,-27.77,0,34], [18,-29,2,37], [21,-20,6,37], [24,-3,8,22], [28,18,6,-4], [30,25.5,3.5,-12], [32,23,0,-10]] },
    run: { support: 9, speed: 6, contact: 23.7, height: 34.25, bounce: 2.25, lean: 13, swing: 40, bend: 60, drive: 17,
        arc: [[9,-26.7,0,34], [12,-33,8,59], [16,-27,17,78], [20,-13,12,63], [24,5,10,33], [28,23,10,3], [30,28,6,-6], [32,23.7,0,-6]] },
    sprint: { support: 8, speed: 6.4, contact: 23.5, height: 34, bounce: 2.65, lean: 21, swing: 51, bend: 73, drive: 21,
        arc: [[8,-24.29,0,34], [11,-34,10,59], [15,-31,19,80], [19,-17,12,65], [23,3,10,40], [27,23,14,17], [30,29,8,-4], [32,23.5,0,-3]] },
};
const idle = [0, 0, 46.85, 0,0,0, 0,0,0, -12,39, -12,39];
const spring = [28,-5,29, 13,0,0, -21,0,29, 29,45, -66,39];
const climb = [13,0,39, 20,11,-6, -23,3,47, -58,55, 36,77];
const apex = [14,0,27, 24,11,-28, -26,0,56, -67,39, 48,76];
const descend = [8,0,34, 26,0,-17, -19,6,35, -54,45, 37,60];
const touch = [14,-2,34, 21,0,-3, -19,0,21, -48,42, 25,48];
const absorb = [27,-5,28, 16,0,1, -22,0,28, -59,42, 8,66];
const hit = [-18,-1,35, 18,0,-12, -16,2,21, -27,89, 39,68];
const slides = [[39,79,38,18,-10], [38,79,40,20,-14], [38,79,45,22,-20], [38,80,49,23,-25],
    [38,80,51,23,-28], [38,80,48,23,-25], [38,79,44,22,-22], [39,79,40,20,-16]];
const rise = [[40,78,35,18,-18], [40,77,34,17,-12], [42,76,28,14,-7], [43,74,22,12,-5],
    [44,72,18,11,-3], [45,70,13,11,-2], [46,68,8,12,-1], [46,66,4,13,0]];

function blend(a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    return a.map((v, i) => v + (b[i] - v) * t);
}

function stride(gait, frame) {
    const { support, speed, contact, height, bounce, lean, swing, bend, drive, arc } = gaits[gait];
    const phase = frame % 16;
    const wave = phase * Math.PI / 8;
    const lift = drive && phase >= 10 && phase <= 14 ? 160 / 96 : 0;
    const pitch = lean + 1.5 * Math.sin(wave);
    const values = [pitch, -.19 * pitch, 6.85 + height - bounce * Math.cos(wave - .82) + .45 * lift];
    const arms = [];
    for (const tick of [frame % 32, (frame + 16) % 32]) {
        const swingPhase = -Math.cos((tick - 1.4) * Math.PI / 16);
        const shoulder = swing * swingPhase - .38 * bend;
        const flexion = bend * (1 + .18 * swingPhase) + 3 * Math.sin((tick - 2) * Math.PI / 16);
        arms.push(shoulder, flexion + drive * (.5 + .5 * Math.sin((shoulder + 35) * rad)));
        if (tick <= support) {
            const roll = tick < 3 ? arc.at(-1)[3] * (1 - tick / 3) : tick < support - 3
                ? 3 * (tick - 3) / (support - 6) : 34 - 31 * (support - tick) / 3;
            values.push(contact - speed * 14 / 15 * tick + .19 * (pitch - lean), lift, roll);
        } else {
            const i = arc.findIndex(row => row[0] >= tick);
            const a = arc[i - 1], b = arc[i];
            const t = (tick - a[0]) / (b[0] - a[0]);
            const [, reach, clearance, roll] = blend(a, b, t * t * (3 - 2 * t));
            values.push(reach + .19 * (pitch - lean), clearance + lift, roll);
        }
    }
    const clearance = Math.min(values[4], values[7]) - lift;
    values[4] -= clearance;
    values[7] -= clearance;
    return [...values, ...arms];
}

function low([hipX, hipY, lean, reach, heel]) {
    const fold = Math.min(1, Math.max(0, (lean - 8) / 26));
    return [lean, (hipX - 48) * 1.64, (90 - hipY) * 1.64,
        reach * 1.64, 0, heel, -27 + 4 * fold, 10 * (1 - fold), 68 * fold,
        -62 + 12 * fold, 45, 32 - 51 * fold, 77 - 59 * fold];
}

function runnerKeys(action, tick, variant) {
    if (action === 'walk' || action === 'run' || action === 'sprint') {
        return stride(action, action === 'walk' && !variant ? 2 * tick : tick);
    }
    if (action.startsWith('slide-exit')) {
        const index = Math.min(7, Number(action.split('-')[2] ?? 7));
        if (!tick) return low(slides[index]);
        if (tick === 1 && [3, 4, 5].includes(index)) return low([39,79,42,20,-20]);
        return tick < 9 ? low(rise[tick - 1]) : stride('run', 0);
    }
    switch (action) {
        case 'run-start': return blend(idle, stride('run', 0), tick / 5);
        case 'run-to-sprint':
        case 'run-to-sprint-b': {
            const start = action.endsWith('-b') ? 16 : 0;
            return blend(stride('run', start), stride('sprint', start), tick / 5);
        }
        case 'slide-enter':
        case 'slide': return low(slides[tick % 8]);
        case 'takeoff': return tick < 3 ? blend(spring, climb, tick / 2)
            : blend(climb, blend(climb, apex, .34), (tick - 2) / 3);
        case 'jump': return tick < 5 ? blend(climb, apex, .34 + .66 * tick / 4) : blend(apex, descend, (tick - 4) / 9);
        case 'fall': return tick < 5 ? blend(apex, descend, (tick + 2) / 6) : blend(descend, touch, (tick - 4) / 3);
        case 'land':
        case 'hard-landing': {
            const lowPoint = action === 'land' ? absorb : spring;
            return tick < 3 ? blend(touch, lowPoint, tick / 3) : blend(lowPoint, stride('run', 0), (tick - 3) / 4);
        }
        case 'crouch': return blend(spring, absorb, tick / 3);
        case 'dash': return stride('sprint', 4 * tick);
        case 'turn': return tick < 3 ? blend(stride('walk', 0), spring, tick / 3) : blend(spring, stride('walk', 2), (tick - 3) / 2);
        case 'skid': return blend(touch, low(slides[0]), tick / 7);
        case 'stumble':
        case 'obstacle-hit': return tick < 4 ? blend(stride('run', 0), hit, tick / 3) : blend(hit, absorb, (tick - 3) / 4);
        case 'recover': return blend(absorb, stride('run', 0), tick / 7);
        case 'defeat': return blend(hit, [27,-7,22, 18,0,0, -26,0,30, -12,22, -9,27], tick / 11);
        case 'record-break': {
            const peak = [-6,0,46, 7,0,0, -7,0,0, 2,12, 133,31];
            return tick < 10 ? blend(idle, peak, tick / 10)
                : blend(peak, [-2,1.3,44, 7,0,0, -7,0,0, 7,18, 110,38], (tick - 10) / 5);
        }
        default: {
            const phase = tick * Math.PI / 4;
            return [1.65 * Math.sin(phase), 0, 46.14 + .71 * Math.cos(phase), ...idle.slice(3)];
        }
    }
}

function runnerLeg(hip, i, sign, reach, lift, roll) {
    const pitch = roll * rad;
    const sole = 6.85 * Math.cos(pitch) + (pitch < 0 ? -5.4 : 12) * Math.sin(pitch);
    const dy = -lift - sole - hip[1];
    const span = Math.hypot(reach, dy);
    if (span > 41) {
        const extension = 41 + .55 * (1 - .55 / (span - 41 + .55));
        reach = Math.sign(reach) * Math.sqrt(Math.max(0, extension ** 2 - dy ** 2));
    }
    const distance = Math.hypot(reach, dy);
    const bend = Math.sqrt(Math.max(0, 21 ** 2 - distance ** 2 / 4)) / Math.max(distance, 1);
    const knee = [hip[0] + reach * .5 + dy * bend, Math.min(-5.4, hip[1] + dy * .5 - reach * bend)];
    return [i ? 1 : -1, sign, hip, knee, [hip[0] + reach, -lift - sole], 1000 * pitch];
}

export function hannanehRunnerPose(frameName, { state, reducedMotion = false } = {}) {
    const match = /^side_([a-z0-9-]+)_([ew])(_v169_|_|-[a-z0-9]+-)?(\d+)$/.exec(frameName);
    const [, action, direction, variant, frame] = match ?? ['', 'idle', 'e', null, 0];
    const tick = Number(frame);
    const mirror = direction === 'w';
    const keys = runnerKeys(action, tick, variant === '_v169_');
    const angle = keys[0] * rad;
    const clearance = action === 'takeoff' || action === 'jump' || action === 'fall' ? Math.min(keys[4], keys[7]) : 0;
    const hip = [keys[1], -keys[2] + clearance];
    const axis = 24.5;
    const collar = [hip[0] + axis * Math.sin(angle), hip[1] - axis * Math.cos(angle)];
    const standing = action === 'idle' || (action === 'run-start' && !tick);
    const legs = [], arms = [];
    for (const i of [0, 1]) {
        const sign = mirror === Boolean(i) ? 1 : -1;
        const offset = 3 + 3 * i;
        legs.push(runnerLeg(hip, i, sign, keys[offset], keys[offset + 1] - clearance, keys[offset + 2]));
        const shoulder = [collar[0] - 1.6, collar[1] + 5.8];
        const upper = keys[9 + 2 * i] * rad;
        const lower = upper + keys[10 + 2 * i] * rad;
        const elbow = [shoulder[0] + Math.sin(upper) * 15, shoulder[1] + Math.cos(upper) * 15];
        const hand = [elbow[0] + Math.sin(lower) * 14, elbow[1] + Math.cos(lower) * 14];
        const brace = i ? Math.min(1, Math.max(0, (keys[0] - 26) / 8)) : 0;
        const tuck = action === 'idle' ? 1 : action === 'run-start' ? Math.max(0, 1 - tick / 3) : 0;
        const wrist = between(hand, [hip[0] + 17, -4.6], brace);
        wrist[1] = Math.min(-4.8, wrist[1]);
        arms.push([i ? 1 : -1, sign, shoulder, between(elbow, [hip[0] - 2, hip[1] - 8], tuck),
            between(wrist, [hip[0] + 2, hip[1]], tuck), false]);
    }
    const stepping = action === 'walk' || action === 'run' || action === 'sprint';
    const returning = action.startsWith('slide-exit') && tick >= 9 || action === 'run-start' && tick === 5
        || ['land', 'hard-landing', 'recover'].includes(action) && tick === 7;
    const changing = action.startsWith('run-to-sprint');
    const phase = returning || changing ? 0 : tick * Math.PI / 8;
    const speed = reducedMotion ? 0 : changing ? .77 + .23 * tick / 5
        : action === 'sprint' ? 1 : returning || action === 'run' ? .77 : action === 'walk' ? .42 : 0;
    return { view: 'e', runner: true, mirror, angle, hip, legs, arms, collar, axis, action, expression: state ?? action,
        standing, stepping, frontal: false, rear: false, blink: state === 'blink' && tick >= 2 && tick <= 4,
        flutter: speed * (.5 - .5 * Math.cos(phase - .84)), follow: speed * Math.sin(phase - .68) };
}
