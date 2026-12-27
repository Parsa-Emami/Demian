import { heliaRunnerLandmarks } from '../characters/motion/HeliaRunnerLandmarks.js';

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
    return { rear, front, neck, mirror, step, open };
}

const ink = '#190f19';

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
    ctx.rotate(angle * (1 - open * .8));
    const skin = ctx.createLinearGradient(-2.2,0,3,0);
    skin.addColorStop(0,'#a45439');
    skin.addColorStop(.32,front ? '#ffbc80' : '#efa569');
    skin.addColorStop(.69,front ? '#ffd39b' : '#ffc587');
    skin.addColorStop(1,'#e79763');
    const palm = new Path2D();
    palm.moveTo(-1.85,-cuff - 1);
    palm.lineTo(1.9,-cuff - 1);
    palm.lineTo(2,-1.1);
    palm.quadraticCurveTo(2.5 + 4 * open, -.6, 2.4 + 4 * open, 1.5);
    palm.quadraticCurveTo(2.1 + 3.4 * open, 2.55, -1.85, 2.05);
    palm.quadraticCurveTo(-3.15,.8,-2,-1.45);
    palm.closePath();
    draw(palm,skin,.61);
    stroke(new Path2D('M-2.1 -1.55 Q-.6 -1.2 -.3 -.35 M.2 1.9 L.45 1.1 M1.4 1.85 L1.45 1.15'), '#aa573e', .49);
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

export function paintRunnerSlide(ctx, pose, frame, factor) {
    const { rear, front, neck: [x,y], mirror, open, step } = pose;
    ctx.save();
    ctx.scale(factor, factor);
    ctx.translate(-frame.trim.x, -frame.trim.y);
    if (mirror) {
        ctx.translate(96, 0);
        ctx.scale(-1, 1);
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    const belt = [40,41,42,43,44,45,46,46,46,46][step];
    const height = [77,76,75,72,70,68,65,63,61,60][step];
    const stride = step < 3 ? 0 : (step - 2) / 7;
    ctx.clearRect(0,0,96,96);
    const left = mirror ? 96 - frame.trim.x - frame.w : frame.trim.x;
    const ground = 90;
    const rearBoot = [left + (step < 3 ? 8.6 : 6.8), ground - (step < 3 ? 5.8 : 8.2)];
    const rearKnee = step < 3 ? [39,81] : [42 - 2 * stride, 83 - 10 * stride];
    const frontKnee = step < 3 ? [51,79] : [53.5,73 - 4.5 * stride];
    const frontBoot = [left + frame.w - 11.7, ground - 6];
    function boot(point, far) {
        ctx.save();
        const [u,v] = point;
        ctx.translate(u,v);
        const profile = far && step < 3 ? 'M-8 1 L-5 -3 L2 -4 L7 1 L7.35 4 Q6 6 -6 5.5 L-8 4Z'
            : far ? 'M-6 -1 Q-3 -8 0 -7 L4 -3 L4 1 L-.9 7.6 L-4 7 Q-7 5 -6 -1Z'
            : 'M-5 -2 L1 -4 L4.5 -4.3 Q8.5 -8 10 -4 L11 -2 Q6 3.4 -.8 5.7 L-3.4 5Z';
        ctx.lineWidth = .85;
        ctx.strokeStyle = ink;
        const shape = new Path2D(profile);
        const leather = ctx.createLinearGradient(0,-5,0,5);
        leather.addColorStop(0,'#966f51');
        leather.addColorStop(.3,'#473338');
        leather.addColorStop(.6,'#302632');
        leather.addColorStop(1,'#191622');
        ctx.fillStyle = leather;
        ctx.fill(shape);
        ctx.stroke(shape);
        ctx.clip(shape);
        const sole = new Path2D(far && step < 3 ? 'M-8 3.4 Q0 4 8 3.3' : far ? 'M-2 -8 Q-6 -2 -3.9 7' : 'M-3 4 Q6 1 11 -5');
        ctx.lineWidth = 2.8;
        ctx.stroke(sole);
        ctx.strokeStyle = '#ad8b70';
        ctx.lineWidth = .54;
        ctx.stroke(sole);
        if (!far) {
            ctx.strokeStyle = '#eac599';
            ctx.stroke(new Path2D('M6 -4.5 Q7 -6 9 -4.7 M3 -3 L4.6 -1.9 M1 -2 L2.8 -.9'));
        }
        ctx.restore();
    }
    boot(rearBoot, true);
    boot(frontBoot, false);
    const hip = [belt,height + 3.2];
    const pants = (knee, boot, near) => {
        const shape = new Path2D();
        shape.moveTo(...hip);
        shape.lineTo(...knee);
        shape.lineTo(knee[0] * .16 + boot[0] * .84, knee[1] * .16 + boot[1] * .84);
        const fabric = ctx.createLinearGradient(knee[0] - 4, knee[1] - 5, knee[0] + 3, knee[1] + 4);
        fabric.addColorStop(0, near ? '#3b2d30' : '#281d25');
        fabric.addColorStop(.45, near ? '#4a3738' : '#31232a');
        fabric.addColorStop(1,'#201a20');
        ctx.strokeStyle = ink;
        ctx.lineWidth = 9.1;
        ctx.stroke(shape);
        ctx.lineWidth = 7.9;
        ctx.strokeStyle = fabric;
        ctx.stroke(shape);
        ctx.save();
        ctx.translate(...knee);
        const turn = Math.atan2(knee[0] - boot[0], boot[1] - knee[1]);
        const span = Math.hypot(knee[0] - boot[0], boot[1] - knee[1]);
        ctx.rotate(turn);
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
    pants(rearKnee, rearBoot, false);
    pants(frontKnee, frontBoot, true);
    armLayer(ctx, rear, 0, false);
    ctx.fillStyle = '#ee995d';
    ctx.beginPath();
    ctx.ellipse(x + .3, y - 1, 2.8, 3.1, 0, 0, 2 * Math.PI);
    ctx.fill();
    const blouse = new Path2D();
    blouse.moveTo(x - 2,y - 2);
    blouse.quadraticCurveTo(x - 8,y - 1,belt - 5,height - 1.6);
    blouse.lineTo(belt + 5,height + 1.8);
    blouse.quadraticCurveTo(x + 5,y + 6,x + 3,y - 1);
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
    ctx.strokeStyle = '#be946431';
    ctx.lineWidth = .41;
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

export function finishRunner(ctx, name, frame, factor) {
    const match = /^(side_([a-z0-9-]+)_([ew])_(?:v169_)?)(\d+)$/.exec(name);
    if (!match || !frame.trim) return;
    const [, stem, action, side, number] = match;
    const tick = Number(number);
    const sample = heliaRunnerLandmarks[stem]?.[tick];
    if (!sample) return;
    const [center, top, , bx, by, fx, fy] = sample;
    const mirror = side === 'w';
    const stride = /^(run|sprint|walk)$/.test(action);
    const swinging = stride && (tick + 10) % 32 >= 16;
    const behind = mirror !== swinging;
    const [x, y] = behind ? [bx, by] : [fx, fy];
    ctx.save();
    ctx.scale(factor, factor);
    ctx.clearRect(0,0,frame.w,action === 'sprint' ? 13 : 22.5);
    ctx.translate(-frame.trim.x, -frame.trim.y);
    if (mirror) {
        ctx.translate(96,0);
        ctx.scale(-1,1);
    }
    if (y && (stride || /^(takeoff|jump|fall|land|hard-landing|run-start)$/.test(action))) {
        const wrist = [48 + x / 2, 90 + y / 2];
        const shoulder = [48 + center / 2 - (behind ? 6 : 2), 90 + top + 27];
        if (Math.hypot(wrist[0] - shoulder[0], wrist[1] - shoulder[1]) < 8) {
            ctx.restore();
            return;
        }
        const { elbow } = arm(shoulder,wrist,behind ? 2.4 : 4.2,true);
        const turn = Math.atan2(elbow[0] - wrist[0], wrist[1] - elbow[1]);
        ctx.globalCompositeOperation = 'source-atop';
        ctx.translate(...wrist);
        ctx.rotate(turn);
        ctx.translate(0,-3.8);
        timepiece(ctx);
    }
    ctx.restore();
}
