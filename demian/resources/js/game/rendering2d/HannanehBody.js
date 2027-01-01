import { retargetHelia } from './MeshMotion.js';
import { bracePalm } from '../characters/motion/HeliaRunnerFit.js';
import { heliaBoot, heliaLayers, heliaWrist } from './HeliaLandmarks.js';
import { details, garment, fabricLight } from './ClassicDetails.js';
import { reaction } from './HeliaExpression.js';
import { fitClassicPose } from './HeliaJointFit.js';

const ink = '#100d15';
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
const drape = Array.from({ length: 15 }, (_, i) => {
    const x = (i - 7) * 1.68;
    return 'M' + x * .87 + ' -3 Q' + x * 1.14 + ' 8 ' + x + ' 15 T' + x * 1.08 + ' 25';
}).join('');

function knit(ctx, shape, relaxed = false) {
    ctx.save();
    ctx.clip(shape);
    paint(ctx, relaxed ? drape : ribs, null, relaxed ? '#0f0b1779' : '#0f0b1796', .76);
    ctx.translate(.51, 0);
    paint(ctx, relaxed ? drape : ribs, null, '#ae776f39', .36);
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

function cloth(ctx, a, joint, b, near, sleeve, flutter, pose) {
    const { runner, mirror } = pose;
    const shape = new Path2D();
    const [upper, middle, lower] = runner ? (sleeve ? [5.66, 6.14 + .3 * flutter, 4.93] : [5.96, 4.87, 4.1]) : sleeve ? [4.85, 5.32 + .3 * flutter, 4.12] : [5.15, 3.94 + .24 * flutter, 3.57 + .21 * flutter];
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
            ctx.translate(-.59, 0);
        }
        if (!runner) {
            const reverse = (end[1] < start[1]) !== !!mirror;
            ctx.scale((reverse ? -1 : 1) * radius / 5, Math.max(.25, extent / 16));
            paint(ctx, 'M-4.3 1 Q-5 5 -4.5 10 M-4.35 11 L-4.1 12.6', null, near ? '#ffd59b9c' : '#e5aa826c', .61);
            paint(ctx, 'M4.4 3 Q4.9 6 4.2 12.6', null, near ? '#bcbfff78' : '#aba3df48', .55);
        }
        ctx.restore();
    }
    local(ctx, joint, turn(joint, b));
    if (!runner) {
        const bend = Math.abs(Math.sin(turn(a, joint) - turn(joint, b)));
        ctx.scale(1, 1 - .27 * bend);
        paint(ctx, 'M-5 -3 Q0 -4 3 -9 Q1 -4 -2 -2 L-5 -1Z M3 3 Q2 6 -1 8 L4 5Z', '#0b08194a');
        paint(ctx, 'M-4.5 -3.2 Q-1 -4 1 -6 M2 4 L.2 6', null, '#d4977b65', .56);
    }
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

function leg(ctx, pose, limb) {
    const [depth, sign, root, knee, foot, roll] = limb;
    const near = pose.frontal || (pose.runner || pose.action === 'arena' ? depth >= 0 : sign < 0);
    const { pitch, cuff, cuffPitch } = pose.runner
        ? { pitch: roll / 1000, cuff: between(knee, foot, .88) }
        : heliaBoot(pose, limb);
    cloth(ctx, root, knee, cuff, near, false, garment(pose, length(knee, cuff), false), pose);
    boot(ctx, pose, knee, foot, pitch, near, sign);
    if (pose.runner || pose.view !== 'n') return;
    const support = Math.max(pose.legs[0][4][1], pose.legs[1][4][1]);
    const sole = pose.vertical ? (support - foot[1] - 3) / 10 : (31 - foot[1] + root[1]) / 6;
    if (sole <= 0) return;
    local(ctx, cuff, cuffPitch);
    ctx.globalAlpha *= Math.min(1, sole);
    paint(ctx, 'M-5 4 Q-5.3 .6 0 .4 Q5.3 .6 5 4 L4.4 6 Q0 7.6 -4.4 6Z',
        ramp(ctx, -5, 5, '#68463d', '#362932', '#1a1620', '#49333a'), ink, .85);
    paint(ctx, 'M-4 2.8 L-1 2 L0 2.8 L1 2 L4 2.8 M-3.7 4.8 L-1 4 L0 4.8 L1 4 L3.7 4.8', null, ink, .78);
    paint(ctx, 'M-4.5 3 Q-4 1.4 -1 1 M-3 5.7 L-1 6', null, '#cb967a9e', .55);
    ctx.restore();
}

function arm(ctx, pose, limb) {
    const [depth, , shoulder, elbow, hand] = limb;
    const { angle, size, width, lip, cuff } = heliaWrist(pose, limb);
    const near = depth >= 0 || pose.frontal;
    const reach = length(elbow, hand);
    const tuck = pose.tuck ?? (pose.standing ? 1 : 0);
    const pocket = tuck * tuck * (3 - 2 * tuck);
    cloth(ctx, shoulder, elbow, cuff, near, true, pose.runner ? pose.fabric : garment(pose, reach, true), pose);
    local(ctx, hand, angle);
    if (pose.runnerPalm && near) {
        const { outline, crease } = bracePalm(pose.runnerPalm);
        ctx.save();
        ctx.rotate(-angle * .8 * pose.runnerPalm);
        paint(ctx, outline, ramp(ctx, -4, 10, '#e58a58', '#ffc68d', '#ffad70', '#bf623e'), ink, 1.05);
        paint(ctx, crease, null, '#9e482d', .69);
        ctx.restore();
    } else if (pocket < 1 || !pose.runner) {
        ctx.save();
        ctx.scale(width, size);
        if (lip !== null) {
            ctx.beginPath();
            ctx.moveTo(-6, -8);
            ctx.lineTo(6, -8);
            ctx.lineTo(6, lip - .9);
            ctx.quadraticCurveTo(0, lip + 1, -6, lip + .2);
            ctx.closePath();
            ctx.clip();
        }
        paint(ctx, 'M-2.75 -6.5 H2.72 L3 -2 L3.56 .3 L2.8 3 Q1.6 4.1 -.7 3.9 L-2.9 3 L-3.7 .3 L-2.84 -2Z',
            near ? ramp(ctx, -3.6, 3.6, '#e58a58', '#ffc68d', '#ffad70', '#bf623e') : '#d27a4d', ink, 1.13);
        paint(ctx, 'M-2.75 -1.5 Q-4.6 -.2 -3.2 1.24 Q-2 2 -1 -.64', near ? '#ffc58d' : '#da8559', '#883d30', .62);
        paint(ctx, 'M-1.6 3.1 L-1 1.6 M.2 3.4 L.57 1.71 M2 3 L2.36 1.35', null, '#9e482d', .56);
        paint(ctx, 'M-.78 -.79 Q1 -1.4 2.2 -.65', null, '#ffe4ba', .63);
        ctx.restore();
    }
    if (pocket < 1) ctx.translate(0, (pocket - 1) * (pose.runner ? 4.65 : 5.3 * size));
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
    knit(ctx, torso, !pose.runner);
    if (!pose.runner) fabricLight(ctx, torso, 0, 0, 13, pose.mirror, pose.fabric);
    paint(ctx, 'M-12 2 Q-11 12 -7 18 Q-10 14 -11 8 M11 7 Q9 15 4 20 L10 17 L12 10 M-12 18 L-6 22 L-11 21Z', '#100c16a8');
    local(ctx, [0, -.62 * (pose.fabric ?? pose.flutter)], (pose.swing ?? pose.follow) * .032);
    if (!pose.rear) {
        paint(ctx, 'M-11 20 L-7.5 16 M7.5 16 L11 20', null, '#150f1a', 1.16);
        paint(ctx, 'M-11 20.86 L-7.8 17 M7.8 17 L11 20.86', null, '#74535570', .48);
    }
    paint(ctx, 'M-12 23 Q-5.2 20.4 2 21.7 L11.54 20.1 L11.91 25 H-11.72Z', '#100e1891');
    const hem = outline('M-12 23.4 Q-3 24.7 12 23.4 L11.86 27.75 Q1.1 29.8 -11.85 27.75Z');
    paint(ctx, hem, ramp(ctx, -12, 12, '#432e35', '#30242c', '#211c27', '#251d29'), ink, 1.02);
    knit(ctx, hem);
    paint(ctx, 'M-11.3 26.4 Q-.5 28.9 11.4 26.4', null, '#96747366', .54);
    paint(ctx, 'M-10.6 24.4 L-10.4 26.3 M-8.9 24.5 L-8.6 26.6 M-7.3 24.8 L-7 26.8', null, '#d1977166', .48);
    paint(ctx, 'M-11.4 23.88 Q-5 24.6 0 24.3', null, '#9c69604d', .67);
    ctx.restore();
    ctx.restore();
}

function collar(ctx, pose) {
    local(ctx, pose.collar, pose.angle + pose.follow * .014);
    ctx.scale(pose.frontal ? 1.14 : 1, 1.15);
    const fold = outline('M-9 -4.4 Q0 -3 8.67 -4.4 Q10.8 -2.3 9.6 1.1 Q8.07 5.1 5.84 6.1 Q1.43 8.5 -4.4 6.64 Q-10.55 4.06 -9 -4.4Z');
    paint(ctx, fold, ramp(ctx, -10, 10, '#634245', '#362633', '#30242f', '#291e29', '#211824', '#453138'), ink, 1.17);
    knit(ctx, fold);
    paint(ctx, 'M-8 -1.1 Q-6.3 2 1.9 2.2 L6.7 1.7 Q1 5 -5.4 2.6Z', '#160f1b94');
    paint(ctx, 'M-7 -1.5 Q-4.4 .72 -1 .58 M4.5 4 L7.4 2.5', null, '#be8c7966', .56);
    paint(ctx, 'M-8.8 -3 Q-1 .9 7.94 -2.3 M-7.9 3.1 Q-.8 7.83 7.5 2.7', null, '#160f1daa', .89);
    paint(ctx, 'M-8 1.5 Q-5.5 3.4 -3.2 3.72', null, '#b073604c', .68);
    ctx.restore();
}

export function hannanehPose(fitted) {
    const pose = fitted.runner ? { ...fitted, mood: reaction(fitted.expression) } : fitClassicPose(fitted);
    const flow = details(pose, pose.still);
    pose.fabric = flow.cloth;
    pose.hair = flow.hair;
    pose.swing = flow.swing;
    return pose;
}

export function paintHannanehBody(ctx, fitted, drawHead) {
    const base = hannanehPose(fitted);
    const pose = base.runner ? base : retargetHelia(base);
    const { arms, legs } = pose;
    const { backStride, behind, headFirst } = heliaLayers(pose);
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    if (!backStride) for (const limb of arms) if (behind(limb)) arm(ctx, pose, limb);
    const first = legs[0][0] <= legs[1][0] ? 0 : 1;
    leg(ctx, pose, legs[first]);
    leg(ctx, pose, legs[1 - first]);
    if (backStride) for (const limb of arms) arm(ctx, pose, limb);
    sweater(ctx, pose);
    collar(ctx, pose);
    const raised = headFirst || (pose.runner && pose.action === 'record-break');
    if (raised) drawHead(ctx, pose);
    if (!backStride) for (const limb of arms) if (!behind(limb)) arm(ctx, pose, limb);
    if (!raised) drawHead(ctx, pose);
    ctx.restore();
}

export { classicRunnerPose as hannanehRunnerPose } from '../characters/motion/ClassicRunnerMotion.js';
