import { classicRunnerPose, hasRunnerExposure } from '../characters/motion/ClassicRunnerMotion.js';
import { heliaRunnerLandmarks } from '../characters/motion/HeliaRunnerLandmarks.js';
import { runnerFloor } from '../characters/motion/RunnerFloor.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (x, y, t) => x + (y - x) * t;
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const toCell = ([x, y]) => [48 + x * .6, 90 + y * .6];
const gait = /^(walk|run|sprint)$/;
const actions = /^(walk|run|sprint|idle|run-start|run-to-sprint(?:-b)?|takeoff|jump|fall|land|hard-landing|crouch)$/;
const ink = '#150f1a';

function ankle(x, floor, angle, left, right) {
    const s = Math.sin(angle), c = Math.cos(angle);
    const heel = (s < 0 ? -4.5 : 8) * s + 4 * c + .4;
    return {
        foot: [clamp(x, left + 4.9 * c + 4.8 * Math.abs(s) + .35,
            right - 8.6 * c - 4.8 * Math.abs(s) - .35), floor - heel],
        floor, angle,
    };
}

function leg(hip, boot, folded, reach = 12.9) {
    const { foot } = boot;
    const dx = foot[0] - hip[0], dy = foot[1] - hip[1];
    const d = Math.max(.01, Math.hypot(dx, dy));
    const bend = clamp(Math.sqrt(Math.max(0, reach * reach - d * d / 4)), 1.65, 10.1);
    const forward = Math.atan2(dx, Math.max(3, dy));
    const pole = mix(forward, .45, folded);
    const knee = [(hip[0] + foot[0]) / 2 + bend * Math.cos(pole),
        Math.min(boot.floor - 5.7, (hip[1] + foot[1]) / 2 - bend * Math.sin(pole))];
    const upper = Math.hypot(knee[0] - hip[0],knee[1] - hip[1]);
    if (upper < 8.5) knee[0] = hip[0] + Math.sqrt(8.5 ** 2 - (knee[1] - hip[1]) ** 2);
    return { ...boot, knee };
}

function slidingLegs(step, mirror, frame) {
    const left = mirror ? 96 - frame.trim.x - frame.w : frame.trim.x;
    const right = left + frame.w;
    const lift = step / 9;
    const roll = clamp((step - 1) / 5, 0, 1);
    const hip = [mix(39.2, mirror ? 44.6 : 45.3, lift),
        mix(80.6, mirror ? 66 : 65, lift) + Math.sin(lift * Math.PI) * .75];
    const lead = ankle(mix(60.2,61,lift), 90, mix(-.49,-.43,lift),left,right);
    const trail = ankle(mix(31,mirror ? 31 : 29,lift), 90 - roll * (mirror ? 5 : 1.9),
        mix(.04, mirror ? .99 : .88,roll * roll * (3 - 2 * roll)),left,right);
    const near = leg(hip,lead,0);
    const far = leg(hip,trail,0);
    far.knee = blend([45.2,84],far.knee,lift ** 1.6);
    near.knee = blend([50.6,76],near.knee,lift);
    return { hip, near, far };
}
const recovery = [
    [34.5,72,52,87.6,1], [35,72,52,87.4,1], [37.5,71,51.5,85,.84],
    [41.5,69,50,81,.60], [46,67.5,47,77,.32], [51,66,43.5,73,.1],
    [55,63.5,40.5,69,0], [58.5,60,38.5,65.5,0], [61,56.5,37.5,62.5,0], [62.5,54,37,60,0],
];

function arm(shoulder, hand, bend, watch) {
    const dx = hand[0] - shoulder[0], dy = hand[1] - shoulder[1];
    const span = Math.max(.01, Math.hypot(dx, dy));
    bend = Math.max(bend, Math.sqrt(Math.max(0, 36 - span * span / 4)));
    const elbow = [shoulder[0] + dx * .5 - dy * bend / span, shoulder[1] + dy * .5 + dx * bend / span];
    return { shoulder, elbow, hand, watch };
}

export function runnerSlidePose(name, frame, center) {
    if (center === null || !frame.trim) return null;
    const match = /^side_slide(-enter|-exit(?:-\d)?)?_([ew])_v169_(\d+)$/.exec(name);
    if (!match) return null;
    const mirror = match[2] === 'w';
    const tick = Number(match[3]);
    const step = match[1]?.startsWith('-exit') ? tick : 0;
    if (!recovery[step]) return null;
    const crown = frame.trim.x + center;
    const neck = [(mirror ? 96 - crown : crown) - 3, frame.trim.y + 25.2];
    const [x, y, u, v, open] = recovery[step];
    const sink = step ? 0 : frame.trim.y - (mirror ? 44 : 43);
    const drive = step / 9;
    const rear = arm([neck[0] - 4.4 + 5 * drive, neck[1] + 1.4], [x - sink * .25, y + sink * .47], 3.4 + 1.2 * drive, !mirror);
    const front = arm([neck[0] + .6 - 5 * drive, neck[1] + 2], [u, v], 2.6 + 1.3 * drive, mirror);
    return { rear, front, neck, mirror, step, open, ...slidingLegs(step, mirror, frame) };
}

function fittedArm(neck, hand, drive, watch, left, right) {
    const shoulder = [neck[0] - 1.9 + drive * 2.5, neck[1] + 1.8];
    const [x,y] = hand;
    const dx = clamp(x,left + 4.5,right - 4.5) - shoulder[0], dy = Math.max(3, y - shoulder[1]);
    const d = Math.hypot(dx, dy);
    const length = clamp(d, 9.2, 18.5);
    const target = [clamp(shoulder[0] + dx * length / d,left + 4.5,right - 4.5), shoulder[1] + dy * length / d];
    const bend = Math.sqrt(Math.max(5, 9.45 ** 2 - length ** 2 / 4));
    const limb = arm(shoulder,target,bend,watch);
    limb.elbow[0] = Math.max(left + 3.6,limb.elbow[0]);
    limb.elbow[1] = Math.max(shoulder[1] + .7,limb.elbow[1]);
    if (Math.hypot(target[0] - limb.elbow[0],target[1] - limb.elbow[1]) < 7.25)
        target[1] = limb.elbow[1] + Math.sqrt(7.25 ** 2 - (target[0] - limb.elbow[0]) ** 2);
    return limb;
}

function swing(pose, tick, near, index) {
    const { action, arms, collar } = pose;
    const moving = gait.test(action);
    const change = action.startsWith('run-to-sprint');
    const start = action === 'run-start';
    const landing = action === 'land' || action === 'hard-landing';
    const neck = toCell(collar);
    const reach = action === 'walk' ? .56 : action === 'sprint' ? 1.14 : change ? 1 + .14 * tick / 5 : 1;
    const phase = moving ? tick : action.endsWith('-b') ? 16 : 0;
    const drive = (near ? -1 : 1) * Math.cos(phase * Math.PI / 16);
    const stride = [neck[0] + 1.25 + 12.75 * drive * reach,
        neck[1] + 17.7 - (7.5 + drive * 2.8) * drive ** 2 * reach];
    const parked = [near ? 43 : 46, neck[1] + 17.8];
    if (action === 'idle') return [parked, 0];
    if (start) {
        const rise = tick / 5;
        return [blend(parked,stride,rise), drive * rise];
    }
    if (moving || change) return [stride,drive];
    const hand = toCell(arms[index][4]);
    hand[0] = mix(hand[0],stride[0],.26);
    hand[1] = mix(hand[1],stride[1],.26);
    if (action === 'jump' || action === 'takeoff' || action === 'fall' && tick < 2) {
        const rise = action === 'takeoff' ? tick / 5 : 1;
        return [blend(hand, [neck[0] + (near ? -14.2 : 14),neck[1] + (near ? 8.7 : 4.8)],rise), drive];
    }
    return [landing ? blend(hand, stride, clamp((tick - 4) / 3, 0, 1)) : hand, drive];
}

function floorOffset(leg) {
    const pitch = leg[5] / 1000;
    return Math.max(0, -.6 * (leg[4][1] + 6.85 * Math.cos(pitch) + (pitch < 0 ? -5.4 : 12) * Math.sin(pitch)));
}

function contacts(name, rig, tick) {
    const { legs, action } = rig;
    if (!gait.test(action)) return legs.map(limb => [toCell(limb[4])[0],floorOffset(limb),limb[5] / 1000]);
    const length = action === 'walk' && !name.includes('v169') ? 16 : 32;
    const sample = offset => classicRunnerPose(name.replace(/\d+$/, String((tick + offset + length) % length).padStart(3,'0'))).legs;
    const prev = sample(-1), next = sample(1);
    return legs.map((limb,i) => {
        const x = l => toCell(l[4])[0];
        const filtered = read => .5 * read(limb) + .25 * (read(prev[i]) + read(next[i]));
        return [filtered(x), filtered(floorOffset), filtered(l => l[5]) / 1000];
    });
}

function softenCollar(name, rig, tick) {
    const { action, collar } = rig;
    if (!gait.test(action) && !/^(takeoff|jump|fall|hard-landing|land|run-start)$/.test(action)) return;
    const rows = heliaRunnerLandmarks[name.replace(/\d+$/, '')];
    if (!gait.test(action) && (!tick || tick === rows.length - 1)) return;
    const before = rows[(tick + rows.length - 1) % rows.length];
    const after = rows[(tick + 1) % rows.length];
    for (let i=0; i<2; ++i) {
        const correction = (before[i] + after[i] - 2 * rows[tick][i]) * (i ? .25 : .125);
        const delta = clamp(correction,-2.35,2.1) / .6;
        collar[i] += delta;
        rig.hip[i] += delta * (i ? .68 : .24);
    }
}

export function runnerProfile(name, frame) {
    const [,stem,tick] = /^(side_(?:sprint|run-to-sprint(?:-b)?)_w_)(\d+)$/.exec(name) ?? [];
    const sample = heliaRunnerLandmarks[stem]?.[Number(tick)];
    if (!sample || !frame.trim) return null;
    return { center: 48 - sample[0] / 2 - frame.trim.x,
        extra: Math.max(0,runnerFloor(name) - frame.trim.y - frame.h) };
}

export function runnerBodyPose(name, frame) {
    if (!frame.trim || !hasRunnerExposure(name)) return null;
    const rig = classicRunnerPose(name);
    const { mirror, action } = rig;
    if (!actions.test(action)) return null;
    const tick = Number(/\d+$/.exec(name)[0]);
    const left = (mirror ? 96 - frame.trim.x - frame.w : frame.trim.x) - 5;
    const right = left + frame.w + 10;
    softenCollar(name,rig,tick);
    const neck = toCell(rig.collar);
    neck[0] -= .05;
    neck[1] -= .45;
    const hip = toCell(rig.hip);
    const [a,b] = contacts(name,rig,tick);
    const low = Math.min(a[1],b[1]);
    const floor = runnerFloor(name);
    const air = action === 'jump' || action === 'takeoff' && tick > 0 || action === 'fall' && tick < 2;
    const rest = action === 'idle' ? 1 : action === 'run-start' ? clamp(1 - tick / 5,0,1) : 0;
    const recovery = action === 'land' || action === 'hard-landing';
    const tuck = action === 'takeoff' ? tick / 5 : action === 'jump' ? 1 : action === 'fall' ? clamp(1 - tick / 3, 0, 1) : 0;
    hip[0] = mix(hip[0] - 1.8 * tuck, 44, rest);
    hip[1] = mix(hip[1] - 1.25 * tuck, 65.2, rest);
    const opening = action === 'run-start' ? tick / 5 : recovery ? clamp((tick - 3) / 4,0,1) : 0;
    if (opening) {
        a[0] = mix(a[0],60.6,opening);
        b[0] = mix(b[0],mirror ? 31.7 : 30.1,opening);
        b[1] = mix(b[1],mirror ? 5.3 : 2.75,opening);
    }
    a[0] = mix(mix(a[0],43,rest),35.6,tuck);
    b[0] = mix(mix(b[0],47.2,rest),53.5,tuck);
    b[1] = mix(b[1],5.8,tuck);
    b[2] = mix(b[2],.64,tuck);
    const fit = ([x,y,pitch]) => {
        const foot = ankle(x,floor - Math.max(0,y - low),pitch,left,right);
        const result = leg(hip,foot,air ? .4 : 0,12.9);
        if (rest) result.knee = blend(result.knee,[(hip[0]+x)/2 + .75,75.2],rest);
        return result;
    };
    const [first,drive] = swing(rig,tick,true,1);
    const [second,returning] = swing(rig,tick,false,0);
    const front = fittedArm(neck,first,drive,mirror,left,right);
    const rear = fittedArm(neck,second,returning,!mirror,left,right);
    if (rest) {
        for (const limb of [front,rear]) {
            limb.shoulder[0] = mix(limb.shoulder[0],neck[0]+.5,rest);
            limb.elbow = blend(limb.elbow,[limb.shoulder[0] - 1.1,neck[1] + 10],rest);
        }
    }
    return {rear,front,neck,mirror,hip,far:fit(b),near:fit(a),open:0};
}

function armLayer(ctx, limb, open, front) {
    const { shoulder, elbow, hand, watch } = limb;
    const angle = Math.atan2(elbow[0] - hand[0], hand[1] - elbow[1]);
    const length = Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1]);
    const cuff = Math.min(5.4, .71 * length);
    const fabric = ctx.createLinearGradient(0, shoulder[1] - 3, 0, elbow[1] + 4);
    fabric.addColorStop(0,'#705046');
    fabric.addColorStop(.2,'#423036');
    fabric.addColorStop(.55,'#2f252c');
    fabric.addColorStop(1,'#1e1b23');
    const path = new Path2D();
    path.moveTo(...shoulder);
    path.quadraticCurveTo(shoulder[0] * .35 + elbow[0] * .65, shoulder[1] * .6 + elbow[1] * .4, ...elbow);
    path.lineTo(hand[0] + cuff * Math.sin(angle), hand[1] - cuff * Math.cos(angle));
    const stroke = (shape, color, width) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke(shape);
    };
    const draw = (shape, fill, width) => {
        ctx.fillStyle = fill;
        ctx.fill(shape);
        stroke(shape, ink, width);
    };
    stroke(path, ink, 6.7);
    stroke(path, fabric, 5.35);
    ctx.save();
    ctx.translate(...shoulder);
    ctx.rotate(Math.atan2(shoulder[0] - elbow[0], elbow[1] - shoulder[1]));
    stroke(new Path2D('M-2 3 Q-2.7 .8 -1 -1.6 Q.3 -2.5 1.8 -.9'), '#da93616e', .6);
    stroke(new Path2D('M-2 5 Q-.5 4 1.6 2.4 M-.6 6.1 L2 4.8'), '#130f19b8', .73);
    ctx.restore();
    ctx.save();
    ctx.translate(...hand);
    ctx.rotate(angle);
    const skin = ctx.createLinearGradient(-2.2,0,3,0);
    skin.addColorStop(0,'#a45439');
    skin.addColorStop(.32,front ? '#ffbc80' : '#efa569');
    skin.addColorStop(.69,front ? '#ffd39b' : '#ffc587');
    skin.addColorStop(1,'#e79763');
    const wrist = new Path2D();
    wrist.moveTo(-1.85,-cuff - 1);
    wrist.lineTo(1.9,-cuff - 1);
    wrist.lineTo(2,.2);
    wrist.lineTo(-2,.2);
    wrist.closePath();
    draw(wrist,skin,.61);
    ctx.rotate(-angle * open);
    const palm = new Path2D();
    palm.moveTo(1.75,-1.7);
    palm.quadraticCurveTo(2.6 + 4 * open, -.75, 2.4 + 4 * open, 1.5);
    palm.quadraticCurveTo(2.1 + 3.4 * open, 2.55, -1.85, 2.05);
    palm.quadraticCurveTo(-3.15,.8,-1.95,-1.7);
    ctx.fillStyle = skin;
    ctx.fill(palm);
    stroke(palm,ink,.61);
    stroke(new Path2D('M-2.1 -1.55 Q-.6 -1.2 -.3 -.35 M.2 1.9 L.45 1.1 M1.4 1.85 L1.45 1.15'), '#aa573e', .49);
    stroke(new Path2D('M-.85 .5 L.4 .3'), '#ffdfab',.5);
    ctx.restore();
    ctx.save();
    ctx.translate(...hand);
    ctx.rotate(angle);
    ctx.translate(0,-cuff);
    draw(new Path2D('M-3 -1.6 Q-.5 -2.45 3 -1.4 L2.6 .6 Q0 1 -2.85 .6Z'), '#31232a', .65);
    stroke(new Path2D('M-2.2 -.8 Q-.9 -1.1 1.9 -.65'), '#946a53', .47);
    if (watch) timepiece(ctx);
    ctx.restore();
}

function boot(ctx, {foot,angle}, near) {
    ctx.save();
    ctx.translate(...foot);
    ctx.rotate(angle);
    const shoe = new Path2D('M-4.5 4 L-4.5 -1.6 Q-3.8 -4.1 -.7 -4.1 L2.6 -3.1 L4 -.9 Q8 -1.1 8 2.2 V4Z');
    const leather = ctx.createLinearGradient(0,-4,0,4);
    leather.addColorStop(0,'#84634d');
    leather.addColorStop(.28,'#423036');
    leather.addColorStop(.56,near ? '#463339' : '#2a2129');
    leather.addColorStop(1,'#191622');
    ctx.fillStyle = leather;
    ctx.strokeStyle = ink;
    ctx.lineWidth = .8;
    ctx.fill(shoe);
    ctx.stroke(shoe);
    ctx.clip(shoe);
    ctx.fillStyle = '#17131c';
    ctx.fillRect(-5,1.9,14,2.4);
    ctx.lineWidth = .52;
    ctx.strokeStyle = near ? '#be9b78' : '#866958';
    ctx.stroke(new Path2D('M-4.5 2.25 Q1 2.8 8 1.8 M-4 .2 L-2 -.7'));
    ctx.strokeStyle = near ? '#eac599' : '#9d7965';
    ctx.stroke(new Path2D('M5 0 Q7 -.2 7.4 1 M2 -1.8 L3 -.6 M.6 -1 L1.7 .1'));
    ctx.restore();
}

function paintBody(ctx, pose, frame, factor) {
    const { rear, front, neck: [x,y], mirror, open, hip, near, far } = pose;
    const [belt, seat] = hip;
    const height = seat - 3.2;
    ctx.save();
    ctx.scale(factor, factor);
    ctx.translate(-frame.trim.x, -frame.trim.y);
    if (mirror) {
        ctx.translate(96, 0);
        ctx.scale(-1, 1);
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.clearRect(0,0,96,96);
    const pants = (knee, boot, near) => {
        const shape = new Path2D();
        shape.moveTo(...hip);
        shape.lineTo(...knee);
        shape.lineTo(knee[0] * .16 + boot[0] * .84, knee[1] * .16 + boot[1] * .84);
        const fabric = ctx.createLinearGradient(knee[0] - 4, knee[1] - 5, knee[0] + 3, knee[1] + 4);
        fabric.addColorStop(0, near ? '#393039' : '#281d25');
        fabric.addColorStop(.45, near ? '#352a30' : '#29222a');
        fabric.addColorStop(1,'#201a20');
        ctx.strokeStyle = ink;
        ctx.lineWidth = 9.45;
        ctx.stroke(shape);
        ctx.lineWidth = 8.15;
        ctx.strokeStyle = fabric;
        ctx.stroke(shape);
        ctx.save();
        ctx.translate(...hip);
        ctx.rotate(Math.atan2(hip[0]-knee[0],knee[1]-hip[1]));
        const length = Math.hypot(knee[0]-hip[0],knee[1]-hip[1]);
        ctx.strokeStyle = '#b78c7355';
        ctx.lineWidth = .52;
        ctx.beginPath();
        ctx.moveTo(-2.2,1.7);
        ctx.quadraticCurveTo(-3.4,length*.6,-2.4,length-.6);
        ctx.stroke();
        ctx.strokeStyle = '#100a1377';
        ctx.stroke(new Path2D('M2 -1 Q.1 3 -2 4 M2 1 L.4 3.2'));
        ctx.restore();
        ctx.save();
        ctx.translate(...knee);
        const turn = Math.atan2(knee[0] - boot[0], boot[1] - knee[1]);
        const span = Math.hypot(knee[0] - boot[0], boot[1] - knee[1]);
        ctx.rotate(turn);
        ctx.strokeStyle = '#ecc37855';
        ctx.lineWidth = .53;
        ctx.stroke(new Path2D('M3 2 L3.6 6.3 M-1 4 Q1.6 5 3.2 4 M3.1 1.2 L1.5 2.1'));
        ctx.strokeStyle = '#0c09154d';
        ctx.lineWidth = 1.2;
        ctx.stroke(new Path2D('M-3.1 3.9 L1 5 M-3.3 6 Q-2 7 2.2 6.7'));
        ctx.save();
        ctx.translate(0,span * .81);
        ctx.fillStyle = '#231e25';
        const welt = new Path2D('M-4 -1.6 Q-2 -2 4 -1.6 L3.85 1.45 Q0 .7 -3.9 1.15Z');
        ctx.fill(welt);
        ctx.lineWidth = .58;
        ctx.strokeStyle = ink;
        ctx.stroke(welt);
        ctx.lineWidth = .44;
        ctx.strokeStyle = '#a17557';
        ctx.stroke(new Path2D('M-3 -.5 Q-2 -1.4 1 -.55'));
        ctx.restore();
        ctx.fillStyle = '#17121b96';
        ctx.fill(new Path2D('M-4 -2 Q-2 1 3 -2 Q.5 1 -3 1 L2 3 Q-1 3 -4 2Z'));
        ctx.strokeStyle = '#b688694a';
        ctx.lineWidth = .57;
        ctx.stroke(new Path2D('M-3 1 Q-.6 .8 2 -.5 M-3.7 3 Q-4.1 4 -3.7 6'));
        ctx.restore();
    };
    boot(ctx,far,false);
    pants(far.knee, far.foot, false);
    boot(ctx,near,true);
    pants(near.knee, near.foot, true);
    armLayer(ctx, rear, 0, false);
    ctx.fillStyle = '#ee995d';
    ctx.beginPath();
    ctx.ellipse(x + .3, y - 1.3, 2.8, 4.1, 0, 0, 2 * Math.PI);
    ctx.fill();
    const blouse = new Path2D();
    blouse.moveTo(x - 2,y - 2);
    blouse.bezierCurveTo(x - 9,y - 1,belt - 5.4,height - 4,belt - 5.2,height - 1.6);
    blouse.quadraticCurveTo(belt - 6.7,height + 2.6,belt - 4.7,height + 5.2);
    blouse.quadraticCurveTo(belt + 1.3,height + 6.7,belt + 5.3,height + 1.6);
    blouse.bezierCurveTo(belt + 4.5,height - 4,x + 6.6,y + 7.3,x + 3,y - 1);
    blouse.closePath();
    const fabric = ctx.createLinearGradient(x - 6,y,x + 2,height);
    fabric.addColorStop(0,'#241c21');
    fabric.addColorStop(.53,'#39292d');
    fabric.addColorStop(1,'#18141c');
    ctx.fillStyle = fabric;
    ctx.fill(blouse);
    ctx.lineWidth = .8;
    ctx.strokeStyle = ink;
    ctx.stroke(blouse);
    ctx.save();
    ctx.clip(blouse);
    ctx.beginPath();
    for (let line = -4; line <= 4; line += 1.45) {
        ctx.moveTo(x + line, y);
        ctx.quadraticCurveTo(belt + line + 1, height - 3, belt + line, height);
    }
    ctx.strokeStyle = '#ceaa7d3b';
    ctx.lineWidth = .41;
    ctx.stroke();
    ctx.strokeStyle = '#130e18a1';
    ctx.lineWidth = 1.12;
    ctx.beginPath();
    ctx.moveTo(belt - 6,height - 5.7);
    ctx.quadraticCurveTo(belt - 2,height - 2.7,belt + 1.5,height - 3.8);
    ctx.moveTo(belt - 6,height - 2);
    ctx.quadraticCurveTo(belt,height - .4,belt + 5.2,height - 2.6);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(belt - 4,height - 1.6);
    ctx.lineTo(belt + 5,height + 1.5);
    ctx.strokeStyle = '#14111a';
    ctx.lineWidth = 2.3;
    ctx.stroke();
    ctx.fillStyle = '#c49065';
    ctx.fillRect(belt + 1.8,height - .2,2.8,2.2);
    ctx.fillStyle = '#24161a';
    ctx.fillRect(belt + 2.3,height + .2,1.8,1.4);
    ctx.strokeStyle = '#dfaa70';
    ctx.lineWidth = .64;
    ctx.beginPath();
    ctx.moveTo(x - 3,y + .3);
    ctx.lineTo(x - 2,y + 4.1);
    ctx.lineTo(x + 1,y + 1.2);
    ctx.stroke();
    ctx.fillStyle = '#f6c680';
    ctx.save();
    ctx.translate(x-.75,y + 4.7);
    ctx.rotate(.7854);
    ctx.fillRect(-.83,-.83,1.66,1.66);
    ctx.fillStyle = '#a0553d';
    ctx.fillRect(-.4,-.4,.8,.8);
    ctx.restore();
    armLayer(ctx,front,open,true);
    ctx.restore();
}

function timepiece(ctx) {
    ctx.fillStyle = '#181420';
    ctx.fillRect(-2.55,.7,5.1,1.75);
    ctx.fillStyle = '#e4b481';
    ctx.fillRect(-1.21,.38,2.4,2.43);
    ctx.fillStyle = '#362a36';
    ctx.fillRect(-.76,.78,1.54,1.62);
    ctx.fillStyle = '#ffefcd';
    ctx.fillRect(-.54,.97,.63,.64);
}

export function paintRunnerSlide(ctx, pose, frame, factor) {
    paintBody(ctx, pose, frame, factor);
}

export function finishRunner(ctx, name, frame, factor) {
    const body = runnerBodyPose(name,frame);
    if (body) return paintBody(ctx,body,frame,factor);
    if (!frame.trim || !hasRunnerExposure(name) || !/_([ew])_(?:v169_)?\d+$/.test(name)) return;
    ctx.clearRect(0,0,frame.w * factor,22.5 * factor);
}
