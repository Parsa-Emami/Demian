import { runnerKinetics } from '../../rendering2d/ClassicKinetics.js';
import { heliaRunnerLandmarks } from './HeliaRunnerLandmarks.js';
import { fitHeliaRunner } from './HeliaRunnerFit.js';

const rad = Math.PI / 180;
const unit = 160 / 96;
const pivotCorrection = 96 * .94 - 90;
const heliaGaze = [(192 - 161) * 41 / 384, (184.5 - 10) * 27 / 276];

export function runnerHeadAnchor(head, eyes, width, height) {
    const { center, top, view } = head;
    if (view === 'e') return [center, top - pivotCorrection];
    return [center + heliaGaze[0] - (192 - eyes[0]) * width / 384,
        top - pivotCorrection + heliaGaze[1] - eyes[1] * height / 276];
}
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const point = (x, y) => [unit * x, unit * y];
const blend = (a, b, t) => t <= 0 ? a : t >= 1 ? b : a.map((v, i) => v + (b[i] - v) * t);
const ease = value => {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
};
const recoveryLift = [0, 0, 0, 0, 1, 4, -1.5, 0];
const heelFold = {
    takeoff: [0, .08, .22, .48, .73, .86],
    jump: [.86, .91, .96, 1, 1, .98, .95, .9],
    fall: [.9, .77, .53, .32, .15, .04, 0, 0],
};
const recoil = {
    'run-start': [0, -.3, -.45, .16, .34, 0],
    takeoff: [0, -.32, -.48, -.22, .04, .26],
    jump: [.26, .43, .56, .65, .72, .78, .83, .86],
    fall: [.86, .99, 1.12, 1.18, 1.14, .96, .72, .41],
    land: [.41, .02, -.36, -.45, -.14, .15, .1, 0],
    'hard-landing': [.41, -.13, -.46, -.48, -.33, .24, .19, 0],
    'slide-exit': [0, -.12, -.29, -.39, -.26, .02, .21, .25, .1, 0],
};

function followThrough(pose, tick, slug) {
    const action = pose.action.startsWith('slide-exit') ? 'slide-exit' : pose.action;
    const keys = recoil[action];
    if (!keys) return pose;
    const force = keys[tick];
    const trail = tick === 0 || tick === keys.length - 1 ? 0 : keys[tick - 1] - force;
    const delay = slug === 'hannaneh' ? .46 : .22;
    pose.follow = clamp(pose.follow + force + delay * trail, -1, 1);
    pose.flutter = clamp(pose.flutter + .55 * force - .32 * trail, -1, 1);
    return pose;
}

const rest = [-2, 0, 0, -3, 0, 0];
const gather = [6, 0, 0, -6, 0, 24];
const rise = [-7, 0, 37, -2, 5, 65];
const tuck = [-7, 0, 48, -1, 5, 49];
const impact = [6, 0, 0, -6, 0, 7];
const low = [13, 0, -22, -16, 0, 70];
const reach = [4, 0, 0, -17, 0, 48];
const walk = [
    [0, 7,0,-12, -9,1,25], [2, 6,0,-3, -9,2,35], [5, 1,0,0, -6,3,46],
    [8, -3,0,4, -5,4,36], [11, -7,0,14, -2,5,21], [13, -9,0,24, 2,3,8],
    [15, -10,0,28, 6,1,-7], [16, -9,1,25, 7,0,-12],
];
const run = [
    [0, 15,0,-25, -19,1,50], [1, 13,0,-17, -18,3,57], [2, 1,0,0, -15,6,69],
    [4, -2,0,0, -14,7,76], [5, -5,0,8, -10,6,67], [6, -8,0,17, -4,5,49],
    [7, -15,0,29, 0,6,55], [8, -17,0,42, 1,6,52], [10, -17,0,52, 4,3,45],
    [12, -17,1,55, 6,0,18], [13, -17,8,65, 12,0,-15], [14, -17,11,70, 14,0,-23],
    [15, -18,6,61, 15,0,-25], [16, -19,1,50, 15,0,-25],
];
const sprint = [
    [0, 13,0,-4, -22,10,72], [1, 10,0,0, -21,10,69], [2, -2,0,2, -19,8,76],
    [4, -7,0,9, -18,9,80], [5, -15,0,27, -8,8,65], [6, -22,0,39, -2,12,60],
    [8, -28,0,45, 0,9,55], [9, -30,0,43, 3,5,25], [10, -34,1,47, 8,0,-14],
    [11, -33,3,52, 10,0,-21], [12, -31,6,61, 13,0,-24], [14, -26,9,63, 16,0,-18],
    [15, -24,6,57, 16,0,-11], [16, -22,10,72, 13,0,-4],
];
const westRun = [
    [0, 16,0,-22, -17,5,57], [2, 6,0,-6, -10,3,47], [4, -3,0,3, -6,3,44],
    [6, -7,0,19, -4,4,42], [8, -13,0,42, 2,6,51], [10, -16,1,48, 9,0,-10],
    [12, -15,4,59, 16,0,-24], [14, -15,9,75, 15,0,-24], [16, -17,5,57, 16,0,-22],
];
const westSprint = [
    [0, 23,0,-17, -26,1,50], [1, 13,0,-14, -21,3,53], [3, 2,0,2, -13,4,61],
    [5, -8,0,13, -2,7,59], [6, -14,0,27, 4,5,28], [8, -27,0,48, 22,0,-22],
    [10, -26,2,45, 22,0,-20], [12, -28,1,47, 20,0,-17], [14, -26,2,50, 21,0,-17],
    [16, -26,1,50, 23,0,-17],
];

function stride(action, tick, west) {
    const table = action === 'walk' ? walk : action === 'run' ? west ? westRun : run : west ? westSprint : sprint;
    const phase = tick % 16;
    const upper = table.findIndex(key => key[0] > phase);
    const a = table[upper - 1], b = table[upper];
    const pose = blend(a, b, (phase - a[0]) / (b[0] - a[0])).slice(1);
    const lift = action !== 'walk' && phase >= 10 && phase <= 14 ? 1 : 0;
    const delta = lift - Math.min(pose[1], pose[4]);
    pose[1] += delta;
    pose[4] += delta;
    return tick < 16 ? pose : [...pose.slice(3), ...pose.slice(0, 3)];
}

function slide(tick) {
    return [13 + Math.min(tick, 7 - tick) * .75, 0, -18 - tick * .85, -16 + tick * .14, 0, 70];
}

function feet(action, tick, west, legacy) {
    const running = (i = 0) => stride('run', i, west);
    if (action.startsWith('slide-exit')) {
        const from = slide(Number(action.split('-')[2] ?? 7));
        if (tick < 3) return blend(from, low, tick / 2);
        return tick < 5 ? blend(low, reach, (tick - 2) / 2) : blend(reach, running(), (tick - 5) / 4);
    }
    switch (action) {
        case 'walk': return stride(action, legacy ? tick * 2 : tick, west);
        case 'run': case 'sprint': return stride(action, tick, west);
        case 'dash': return stride('sprint', tick * 4, west);
        case 'slide-enter': case 'slide': return slide(tick);
        case 'run-start': return blend(rest, running(), Math.max(0, tick - 3) / 2);
        case 'run-to-sprint': case 'run-to-sprint-b': {
            const start = action.endsWith('-b') ? 16 : 0;
            return blend(running(start), stride('sprint', start, west), tick / 5);
        }
        case 'crouch': return blend(gather, impact, tick / 3);
        case 'takeoff': return tick < 2 ? blend(gather, rise, tick / 2) : blend(rise, tuck, (tick - 2) / 3);
        case 'jump': return tick < 2 ? tuck : blend([-11,0,65, 0,3,50], [-8,0,60, 2,1,46], (tick - 2) / 5);
        case 'fall': return tick < 2 ? blend([-8,0,60, 2,1,46], [2,0,24, -4,3,69], tick / 2)
            : blend([9,0,-13, -5,5,54], impact, (tick - 2) / 5);
        case 'land': case 'hard-landing': case 'recover':
            return tick < 5 ? blend(impact, gather, tick / 4) : blend(gather, running(), (tick - 5) / 2);
        case 'turn': return tick < 3 ? blend(rest, gather, tick / 2) : blend(gather, running(), (tick - 3) / 2);
        case 'skid': return blend(running(), rest, tick / 7);
        case 'obstacle-hit': case 'defeat': return blend(reach, impact, tick / 4);
        case 'stumble': return tick < 4 ? blend(reach, impact, tick / 3) : blend(impact, running(), (tick - 4) / 3);
        case 'record-break': return blend(rest, [8,0,-6,-10,0,6], Math.min(1, (tick - 3) / 2, (14 - tick) / 2));
        default: return rest;
    }
}

function joint(from, to, radius, bend, pole) {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    const distance = Math.max(.001, Math.hypot(dx, dy));
    const offset = pole * Math.min(bend, Math.sqrt(Math.max(0, radius * radius - distance * distance / 4)));
    return [(from[0] + to[0]) / 2 + offset * dy / distance, (from[1] + to[1]) / 2 - offset * dx / distance];
}

function ankle(x, lift, angle) {
    const pitch = angle * rad;
    const sole = 6.85 * Math.cos(pitch) + (pitch < 0 ? -5.4 : 12) * Math.sin(pitch);
    return [x * unit, -lift * unit - sole, pitch * 1000];
}

function leg(hip, foot, i, sign, folded, airborne, straight) {
    const dy = foot[1] - hip[1];
    const span = Math.sqrt(Math.max(0, 41.98 ** 2 - dy ** 2));
    const end = [clamp(foot[0], hip[0] - span, hip[0] + span), foot[1]];
    const knee = joint(hip, end, 21, straight ? 2 : folded ? 15 : 12, 1);
    if (airborne) {
        const reach = jointY => Math.sqrt(Math.max(0, 21 ** 2 - (knee[1] - jointY) ** 2));
        for (let lift = 7; lift >= 0; lift--) {
            knee[1] = (hip[1] + end[1]) / 2 - lift;
            knee[0] = Math.min(hip[0] + reach(hip[1]), end[0] + reach(end[1]));
            if (Math.hypot(knee[0] - hip[0], knee[1] - hip[1]) > 8.5) break;
        }
    }
    knee[1] = Math.min(-6, knee[1]);
    return [i ? 1 : -1, sign, hip, knee, end, foot[2]];
}

function arm(pose, i, sign, target, rear) {
    const { collar, angle, standing } = pose;
    const shoulder = [collar[0] - Math.sin(angle) * 5 + 3.2 - 6.4 * rear, collar[1] + 4];
    const wrist = standing ? [pose.hip[0] + 1, pose.hip[1]] : point(...target);
    const distance = Math.hypot(wrist[0] - shoulder[0], wrist[1] - shoulder[1]);
    const ratio = Math.min(1, 40 / Math.max(distance, .01));
    const hand = shoulder.map((n, k) => n + (wrist[k] - n) * ratio);
    const elbow = joint(shoulder, hand, 20, standing ? 8.2 : 10 + rear * Math.max(-4.8, 2 - distance * .25), -1);
    if (elbow[1] > -7.5) elbow[1] = Math.min(-7.5, 2 * shoulder[1] - elbow[1]);
    return [i ? 1 : -1, sign, shoulder, elbow, hand, false];
}

function easeWrist(target, previous, next, x) {
    const delta = (key, i) => key[x + 1] ? key[x + i] / 2 - target[i] : 0;
    for (let i = 0; i < 2; i++) target[i] += .26 * (delta(previous, i) + delta(next, i));
}

function passingArms(pose, sign, cycle, near, far) {
    const pass = pose.action === 'dash' ? cycle % 16 / 12 : ease((cycle % 16 - 2) / 7);
    const t = cycle < 16 ? pass : 1 - pass;
    const swing = 4 * t * (1 - t);
    const drop = pose.action === 'walk' ? 2 : pose.action === 'run' ? 4 : 10;
    const wrist = (a, b, offset) => t === 0 ? a : t === 1 ? b
        : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + swing * (drop + offset)];
    return [arm(pose, 0, sign, wrist(near, far, 1), t), arm(pose, 1, -sign, wrist(far, near, -1), 1 - t)];
}

export function hasRunnerExposure(name) {
    const [, stem, number] = /^(.*?)(\d+)$/.exec(name) ?? [];
    return Array.isArray(heliaRunnerLandmarks[stem]?.[Number(number)]);
}

export function classicRunnerPose(frameName, { state, reducedMotion = false, slug } = {}) {
    const [, stem, number] = /^(.*?)(\d+)$/.exec(frameName) ?? [];
    const tick = Number(number);
    const samples = heliaRunnerLandmarks[stem];
    const sample = samples?.[tick];
    if (!sample) throw Error('Missing Helia runner exposure: ' + frameName);
    const [, action, side] = /^side_([a-z0-9-]+)_([ew])/.exec(stem);
    const mirror = side === 'w';
    const [center, top, profile, backX, backY, frontX, frontY] = sample;
    const stepping = ['walk', 'run', 'sprint'].includes(action);
    const standing = action === 'idle' || (action === 'run-start' && !tick);
    const slide = action.startsWith('slide') && (!action.includes('exit') || tick < 3);
    const cheer = action === 'record-break' && tick >= 5 && tick <= 12;
    const moving = action === 'run-to-sprint-b' ? 16 : 0;
    const legacy = !stem.includes('v169');
    const gaitTick = action === 'walk' && legacy ? tick * 2 : tick;
    const cycle = action === 'dash' ? tick * 4 : stepping ? gaitTick : moving;
    const phase = (action === 'record-break' ? tick : cycle) * Math.PI / 8;
    const sway = reducedMotion || standing ? 0 : action.startsWith('run-to-sprint') ? .77 + .23 * tick / 5
        : action === 'sprint' ? 1 : action === 'walk' ? .42 : .77;
    const pins = feet(action, tick, mirror, legacy);
    const fold = heelFold[action]?.[tick] ?? 0;
    const a = ankle(...pins.slice(0, 3));
    const b = ankle(pins[3] - 11 * fold, pins[4] + 2.5 * fold, pins[5] + 19 * fold);
    const centerX = center / 2;
    const neckX = centerX - (profile ? 3 : 2.95);
    const collar = point(neckX, top + 25.65);
    const airborne = action === 'jump' || action === 'takeoff' && tick > 0 || action === 'fall' && tick < 2;
    const exiting = action.startsWith('slide-exit');
    const landing = action === 'land' || action === 'hard-landing';
    const striding = stepping || action === 'dash';
    const passing = striding && cycle % 16 !== 0;
    const previous = samples[tick - 1], next = samples[(tick + 1) % samples.length];
    const launch = action === 'run-start' && tick > 0 && tick < samples.length - 1;
    const rise = landing ? recoveryLift[tick] : passing || launch ? .2 * (2 * top - previous[1] - next[1]) : 0;
    const hipHeight = clamp(-top - 44, slide ? 8 : airborne ? 14 : 11, 28.5) + rise;
    const atRest = standing || action === 'skid' && tick === 7;
    const stance = atRest ? -2.7 : cheer ? 0 : clamp(neckX * .24 - 2.8, -7, 0);
    const drive = stepping ? Math.sin(phase / 2) ** 2 * (action === 'sprint' ? 1.5 : action === 'run' ? .9 : .35) : 0;
    const hipX = exiting && tick < 6 ? -9 + (stance + 9) * ease(tick / 6) : slide ? -9 : stance - drive;
    const hip = point(hipX, -hipHeight);
    const angle = Math.atan2(collar[0] - hip[0], hip[1] - collar[1]);
    const axis = Math.hypot(collar[0] - hip[0], collar[1] - hip[1]);
    const pose = { view: 'e', runner: true, mirror, angle, hip, collar, axis, action, expression: state ?? action,
        standing, stepping, frontal: false, rear: false, blink: state === 'blink' && tick >= 2 && tick <= 4,
        head: { center: centerX, top, view: profile ? 'e' : 'se', pitch: 0 },
        flutter: sway * (.5 - .5 * Math.cos(phase - .84)), follow: sway * Math.sin(phase - .68) };
    const sign = mirror ? -1 : 1;
    const rear = !slide && ((cycle + 10) % 32 < 16);
    const straight = atRest || cheer || action === 'record-break' && (tick < 3 || tick > 12)
        || action === 'run-start' && tick < 4;
    const far = backY ? [backX / 2, backY / 2] : [neckX - 13, top + 32];
    const near = frontY ? [frontX / 2, frontY / 2] : [neckX + 9, top + 33];
    if (cheer) {
        far[0] = -22;
        far[1] = top + 8;
    }
    if (slide) near[1] = -3.2;
    if (striding && !backY) {
        const sprinting = action === 'sprint' || action === 'dash';
        far[0] = sprinting ? -15 : neckX - 1;
        far[1] = top + (sprinting ? 28 : 36);
    }
    if (straight && !cheer && (action !== 'run-start' || tick === 0)) {
        far[0] = hipX - 2;
        far[1] = -hipHeight;
        near[0] = hipX + 2;
        near[1] = -hipHeight;
    }
    if (passing || launch || ((landing || fold) && tick > 0 && tick < samples.length - 1)) {
        easeWrist(far, previous, next, 3);
        easeWrist(near, previous, next, 5);
    }
    pose.arms = striding ? passingArms(pose, sign, cycle, near, far)
        : [arm(pose, 0, sign, rear ? near : far, !rear), arm(pose, 1, -sign, rear ? far : near, rear)];
    pose.legs = [leg(hip, a, 0, sign, slide, airborne, straight), leg(hip, b, 1, -sign, slide, airborne, straight)];
    const animated = runnerKinetics(pose, tick, samples.length, reducedMotion);
    return reducedMotion ? animated : followThrough(animated, tick, slug);
}

export function paintClassicRunner(ctx, texture, name, x, y, width, height, paint, options) {
    const pose = classicRunnerPose(name, options);
    ctx.save();
    ctx.translate(x + width * .5, y + height * .94);
    ctx.scale((pose.mirror ? -1 : 1) * width / 160, height / 160);
    paint(ctx, fitHeliaRunner(pose, name), texture);
    ctx.restore();
}
