const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const point = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const rest = /^(idle|breathe|blink|ready)$/;
const locomotion = /^(walk|run|sprint|start|stop|turn|land|skid|tiptoe|dash)(-|$)/;

export const cuts = {
    s:  { slot: 0, cx: 96, cy: 142, side: 1,  waist: 28, floor: 66.9, shoulder: [8.8, -8.8], eyes: [[78,91,11], [117,91,11]] },
    se: { slot: 1, cx: 90, cy: 142, side: -1, waist: 28, floor: 67.7, shoulder: [4.1, -8.9], eyes: [[55,91,8], [91,91,11]] },
    e:  { slot: 2, cx: 94, cy: 143, side: -1, waist: 26, floor: 66,   shoulder: [-1.6, -1.6], eyes: [[61,90,8]] },
    n:  { slot: 3, cx: 96, cy: 144, side: 1,  waist: 26, floor: 64.9, shoulder: [-8.8, 8.8], eyes: [] },
    ne: { slot: 4, cx: 97, cy: 143, side: 1,  waist: 24, floor: 63.7, shoulder: [-8.4, 5.7], eyes: [] },
};

export const sheetUnit = .282;

export function projectWorldPose(pose, name, lateral) {
    const [, action, tick] = /^world_[a-z]+_(.+)-v\d+-(\d+)/.exec(name);
    return project(pose, action, Number(tick) + (name.endsWith('~') ? .5 : 0), lateral);
}

export function projectArenaPose(pose, key = '') {
    const fitted = project(pose, 'arena', 0);
    const [, action, frame, half] = /^([a-z0-9-]+)_(\d+)(~?)$/.exec(key) ?? [];
    if (!action) return fitted;
    const tick = Number(frame) + (half ? .5 : 0);
    fitted.phase = tick;
    fitted.actionKey = action;
    if (action === 'combat-run' || action === 'combat-walk') {
        return Object.assign(fitted, cadence(action === 'combat-run' ? .85 : .45,
            tick * 4 * Math.PI / (action === 'combat-run' ? 16 : 12)));
    }
    const recoil = /hit-reaction|knock|guard-break|stagger|defeat/.test(action);
    if (!recoil && !/^(light-|heavy|charged|jump|counter|special|ultimate|air-dash|ground-dash|dodge|landing|recovery|settle)/.test(action)) return fitted;
    const span = action === 'landing' ? 3 : /settle|recovery/.test(action) ? 5 : 7;
    const t = Math.min(1, tick / span);
    const envelope = Math.sin(t * Math.PI) * (1 - t) * 1.5;
    fitted.follow = (recoil ? -1 : 1) * envelope * Math.sin(2 * Math.PI * t + .75);
    fitted.flutter = envelope * (recoil ? .9 : .72);
    return fitted;
}

function cadence(speed, phase) {
    return { follow: speed * Math.sin(phase - .68), flutter: speed * (.5 - .5 * Math.cos(phase - .84)) };
}

function drape(action, tick) {
    const [gait, change, next] = action.split('-');
    const pace = name => name === 'sprint' ? 1 : name === 'run' ? .77 : .42;
    const speed = pace(gait);
    if (change === 'stop' || gait === 'stop') {
        const t = clamp(tick / (gait === 'sprint' ? 7 : 5), 0, 1);
        const initial = cadence(speed, 0);
        const spring = (1 - t) ** 2 * Math.exp(-1.2 * t);
        return {
            follow: spring * (initial.follow * Math.cos(8 * t) + speed * 1.35 * Math.sin(8 * t)),
            flutter: (1 - t) ** 2 * (initial.flutter + speed * 4 * t),
        };
    }
    if (change === 'start' || gait === 'start' || change === 'to') {
        const t = clamp(tick / 5, 0, 1);
        const force = change === 'to' ? mix(speed, pace(next), t) : t * speed;
        return cadence(force, (tick - 5) * Math.PI / 8);
    }
    return /^(walk|run|sprint)$/.test(action) ? cadence(speed, tick * Math.PI / 8) : { follow: 0, flutter: 0 };
}

function strideStep(action, tick) {
    const last = action.startsWith('sprint') ? 7 : 5;
    if (action.endsWith('start')) return tick;
    if (action.includes('stop')) return last - tick;
    return 5;
}

function fitJoint(limb, arm, frontal, stride, maxFlex) {
    const [, , root, joint, end] = limb;
    const dx = end[0] - root[0], dy = end[1] - root[1];
    const span = Math.hypot(dx, dy);
    if (span < .01) return;
    const x = dx / span, y = dy / span;
    const u = joint[0] - root[0], v = joint[1] - root[1];
    const along = (u * x + v * y) / span;
    const bend = v * x - u * y;
    let offset = bend;
    let split = clamp(along, .35, .65);
    if (frontal && !arm) {
        split = .5 + .13 * Math.tanh((along - .5) * 2);
        offset = clamp(bend, -1.6, 1.6);
    } else if (stride && !frontal) {
        split = mix(split, .5 + .08 * Math.tanh((along - .5) * 3), stride);
        if (arm) {
            offset = Math.hypot(3, .88 * Math.max(0, bend));
        } else {
            const flex = Math.max(0, -bend);
            offset = -Math.min(18, Math.hypot(5.5, .92 * flex));
        }
        offset = mix(arm ? Math.max(0, bend) : Math.min(0, bend), offset, stride);
    }
    if (arm && span < 11) {
        const closed = clamp((11 - span) / 5, 0, 1);
        const guard = closed * closed * (3 - 2 * closed);
        const pole = frontal ? Math.sign(bend || 1) : 1;
        split = mix(split, .5, guard);
        offset = mix(offset, pole * (3.4 + .67 * span), guard);
    }
    const limit = arm ? Math.max(3.4, 1.35 * span) : maxFlex * span;
    offset = clamp(offset, -limit, limit);
    joint[0] = root[0] + dx * split - y * offset;
    joint[1] = root[1] + dy * split + x * offset;
}

function project(pose, action, tick, lateral) {
    const { view, hip, arms, legs } = pose;
    const frontal = view === 'n' || view === 's';
    const rear = view[0] === 'n';
    const inFlight = /^(jump|fall|hover|hop|takeoff|hard-landing)(-|$)/.test(action);
    const stepping = locomotion.test(action) || (frontal && inFlight);
    const planted = legs.every(([, , a, , b, turn]) => Math.abs(a[0] - b[0]) <= 2 && b[1] - a[1] > 37 && !turn);
    const standing = rest.test(action) || (stepping && !pose.angle && planted && arms.every(a => a[4][1] > 34));
    const fit = cuts[view];
    const axis = fit.waist - (fit.floor + 6.85 - (396 - fit.cy) * sheetUnit);
    const step = strideStep(action, tick);
    const drive = !frontal || standing || !action.includes('sprint') ? 0
        : clamp(action.includes('stop') ? step / 7 : /start|to-sprint|land-sprint/.test(action) ? tick / 5 : 1, 0, 1);
    const support = Math.max(legs[0][4][1], legs[1][4][1]);
    const balance = inFlight && frontal ? clamp((36 - support + hip[1]) / 15, 0, 1) : 0;
    const transfer = clamp((legs[0][4][1] - legs[1][4][1]) / 19, -1, 1);
    const angle = pose.angle + drive * transfer * (rear ? -.045 : .045);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const mount = (x, y) => [hip[0] + x * cos - (y - axis) * sin, hip[1] + x * sin + (y - axis) * cos];
    const collar = mount(0, 0);
    let tuck = standing ? 1 : 0;
    if (!standing && /start|stop/.test(action)) {
        const extension = frontal ? step / 5 : Math.abs(lateral[29] - lateral[38]) / (32 * 33);
        tuck = 1 - clamp(extension, 0, 1);
    }
    const stride = stepping ? 1 - tuck : 0;
    for (const [i, arm] of arms.entries()) {
        const [, sign, , elbow, hand] = arm;
        const k = 5 + i * 9;
        const swing = lateral ? clamp((lateral[k + 6] - lateral[k + 2]) / 576, -1, 1) : 0;
        const side = rear ? -sign : sign;
        const socket = fit.shoulder[sign > 0 ? 0 : 1];
        const shoulder = mount(socket, 5.8);
        arm[2] = shoulder;
        if (frontal && stepping && !standing) {
            const toward = rear ? -swing : swing;
            const lift = swing * swing;
            elbow[0] = hip[0] + side * (12.55 + 1.55 * lift + .7 * toward);
            elbow[1] = shoulder[1] + (rear
                ? 11.6 - 1.8 * swing - 1.25 * lift
                : 12.2 + 1.25 * swing - 1.4 * lift);
            const reach = rear ? 14.65 + swing - 1.85 * lift : 12.9 - 3.9 * swing - 1.95 * lift;
            hand[0] = hip[0] + side * reach;
            hand[1] = shoulder[1] + (rear
                ? 22.5 - 4.1 * swing - .9 * lift
                : 22.25 - 4.8 * swing - 1.4 * lift);
            elbow[1] -= drive * 1.65;
            hand[1] -= drive * 3.45;
            hand[0] += side * (balance * 6.3 - drive * (rear ? -.86 : 1));
            elbow[0] += side * balance * 1.7;
            hand[1] -= balance * 2.1;
            arm[0] = toward;
        } else if (stepping && !standing && view !== 'e') {
            elbow[0] += .9 * side;
            hand[0] = mix(hand[0], elbow[0] + (lateral[k + 6] - lateral[k + 4]) / 45, .55);
            hand[1] = Math.max(elbow[1] - 3.8, hand[1]);
        }
        if (tuck) {
            const width = view === 'e' ? -1.8 : socket * 1.28;
            arm[3] = point(elbow, mount(width, 17.4), tuck);
            arm[4] = point(hand, mount(width + (view === 'e' ? 4.1 : -1.1 * side), 24.7), tuck);
        }
        if (!standing) fitJoint(arm, true, frontal, stride);
        if (drive) {
            const tip = arm[4];
            const reach = tip[1] - shoulder[1];
            const bend = 3.4 + 2.8 * clamp((20 - reach) / 8, 0, 1);
            arm[3] = point(arm[3], [(shoulder[0] + tip[0]) / 2 + side * bend, shoulder[1] + reach * .48], drive);
        }
    }
    if (tuck && !standing && view.length === 2) {
        const [front, back] = legs[0][4][1] > legs[1][4][1] ? [legs[0], legs[1]] : [legs[1], legs[0]];
        for (const [, , root, knee, foot] of legs) {
            const spread = Math.sign(root[0] - hip[0]) * 4 * tuck;
            foot[0] += spread;
            knee[0] += spread * .5;
        }
        const lift = clamp(1 - Math.abs(front[4][0] - back[4][0]) / 14, 0, 1) * 20 * tuck * (1 - tuck);
        back[4][1] -= lift;
        back[3][1] -= lift * .5;
    }
    const maxFlex = step < 5 ? .5 * Math.tan(Math.max(0, step) * .24) : 1.49;
    for (const [index, leg] of legs.entries()) {
        const [, , root, knee, foot] = leg;
        if (frontal && stepping && !standing) {
            const airborne = clamp((support - foot[1]) / 12, 0, 1);
            const rise = drive * airborne * clamp(foot[1] - root[1] - 14, 0, 3.8);
            foot[1] -= rise;
            if (inFlight) {
                const k = 23 + 9 * index;
                const trail = lateral ? clamp((lateral[k + 2] - lateral[k + 6]) / 672, 0, 1) : 0;
                const compression = clamp((33 + root[1] - foot[1]) / 17, 0, 1);
                foot[1] += compression * (5.2 + 6.4 * trail);
            }
            knee[1] -= rise * .65;
            const lift = clamp((root[1] + 38 - foot[1]) / 26, 0, 1);
            const outward = Math.sign(root[0] - hip[0]);
            knee[0] += outward * (1.65 + .3 * lift);
            foot[0] += outward * ((rear ? 1.7 : 2.67) - .55 * lift);
            knee[1] = clamp(knee[1], root[1] + 3, foot[1] - 3);
        }
        const neutral = point(root, foot, .5);
        if (planted) leg[3] = neutral;
        else {
            if (tuck && frontal) leg[3] = point(knee, neutral, tuck);
            fitJoint(leg, false, frontal, stride, maxFlex);
        }
    }
    const { follow, flutter } = drape(action, tick);
    return { ...pose, phase: tick, angle, follow, flutter, standing, rear, frontal, action, collar, axis, tuck, inFlight, stepping: stepping && !standing,
        blink: action === 'blink' && tick >= 2 && tick <= 4 };
}
