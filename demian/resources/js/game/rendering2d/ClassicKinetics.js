const clamp = (x, limit = 1) => Math.min(limit, Math.max(-limit, x));
const shift = ([x,y], dx, dy) => [x + dx, y + dy];
const bell = (t, center, width) => {
    const u = Math.min(1, Math.abs(t - center) / width);
    return 1 - u * u * (3 - 2 * u);
};
const stride = /^(?:combat-)?(?:walk|run|sprint|tiptoe)(?:-|$)/;
const attack = /^(?:light-|arena-(jab|cross|power|aerial)|counter|heavy$|charged|jump-attack|downward-attack|ultimate|special)/;
const impact = /hit-reaction|knock|guard-break|stagger|obstacle-hit|stumble|recoil/;
const landing = /^(?:land|hard-landing|landing)(?:-|$)/;

export function impulse(action, tick) {
    if (impact.test(action)) {
        const t = Math.min(8, tick);
        return -Math.sin(t * 1.18) * Math.exp(-t * .46) * 2.45 * (1 - t / 8);
    }
    if (attack.test(action)) {
        const beat = /charged|heavy|ultimate/.test(action) ? 5 : 2.8;
        return bell(tick, beat, beat * .8) - .5 * bell(tick, beat * .35, beat * .35);
    }
    if (landing.test(action)) return (action === 'hard-landing' ? 1.28 : .84) * bell(tick, 1, 2.65);
    if (/turn|stop|recover|settle|skid/.test(action)) return Math.sin(tick * 1.3) * Math.exp(-tick * .48);
    if (/takeoff|start/.test(action)) return -.75 * bell(tick, 1, 1.9);
    return 0;
}

export function twoBone(limb, root, target, bias = 0) {
    const [depth, side, origin, joint, tip, tag] = limb;
    const dx = target[0] - root[0], dy = target[1] - root[1];
    const reach = Math.hypot(dx, dy);
    if (reach < .01) return [depth, side, root, joint, target, tag];
    const a = Math.hypot(joint[0] - origin[0], joint[1] - origin[1]);
    const b = Math.hypot(tip[0] - joint[0], tip[1] - joint[1]);
    const projection = (a * a + reach * reach - b * b) / (2 * reach);
    const bend = Math.sign((joint[0] - origin[0]) * (tip[1] - origin[1]) -
        (joint[1] - origin[1]) * (tip[0] - origin[0])) || side;
    const arc = bend * Math.sqrt(Math.max(0, a * a - projection * projection));
    const x = root[0] + (dx * projection + dy * arc) / reach;
    const y = root[1] + (dy * projection - dx * arc) / reach;
    const weight = Math.min(1, 2.1 / Math.max(.001, Math.hypot(x - joint[0], y - joint[1])));
    return [depth, side, root, shift(joint, weight * (x - joint[0]) + bias, weight * (y - joint[1])), target, tag];
}

export function kineticPose(pose, tick = pose.phase ?? 0) {
    if (pose.still || pose.standing || !pose.legs || !pose.arms) return pose;
    const action = pose.actionKey ?? pose.action ?? '';
    const gait = stride.test(action);
    const force = impulse(action, tick);
    const airborne = /^(jump|hover|hop|fall)$/.test(action);
    const slide = pose.runner && action === 'slide';
    if (!gait && !force && !airborne && !slide) return pose;
    const [a,b] = pose.legs;
    const profile = pose.frontal ? 0 : pose.view === 'e' ? 1 : .65;
    const span = profile ? a[4][0] - b[4][0] : b[4][1] - a[4][1];
    const twist = gait ? clamp(span / 31) * a[1] * (action.includes('sprint') ? 1.16 : .87) : 0;
    if (gait && !pose.runner && !pose.actionKey) {
        return { ...pose, angle:pose.angle + twist*.016,
            follow:clamp((pose.follow ?? 0) + twist*.17 - force*.19),
            flutter:clamp((pose.flutter ?? 0) - twist*.14 + force*.09) };
    }
    const crouch = landing.test(action) ? force * 1.26 : action === 'takeoff' ? -force * 1.42 : 0;
    const hipDrive = profile * (force * 1.08 + (gait ? .34 * Math.abs(twist) : 0));
    const hip = shift(pose.hip, hipDrive, crouch);
    const tilt = Math.atan2(pose.collar[0] - hip[0], hip[1] - pose.collar[1]);
    const lean = clamp(tilt - pose.angle, .046);
    const support = Math.max(a[4][1], b[4][1]);
    const legs = pose.legs.map(leg => {
        const lift = Math.min(1, (support - leg[4][1]) / 14);
        const drive = gait ? lift * (action.includes('sprint') ? 1.24 : .54) : 0;
        const root = shift(leg[2], hipDrive + profile * twist * leg[1] * .42, crouch);
        const foot = drive ? shift(leg[4], profile * drive * Math.sign(leg[4][0] - hip[0]), 0) : leg[4];
        return twoBone(leg, root, foot, (profile || leg[1]) * (crouch * .36 + (airborne ? lift * .69 : 0)));
    });
    let brace;
    if (slide) brace = pose.arms[0][4][1] > pose.arms[1][4][1] ? pose.arms[0] : pose.arms[1];
    const arms = pose.arms.map(arm => {
        const rotation = twist * arm[1];
        const root = shift(arm[2], profile * (force * 1.33 - rotation), rotation * .56 + crouch * .3);
        const hand = arm === brace ? [arm[4][0], arm[4][1] + clamp(-5.3 - arm[4][1], .75)] : arm[4];
        return twoBone(arm, root, hand, -rotation * .42);
    });
    const tail = clamp((pose.follow ?? 0) + twist * .17 - force * .19);
    return { ...pose, legs, arms, hip, angle:pose.angle + lean * .6,
        axis:Math.hypot(pose.collar[0] - hip[0], pose.collar[1] - hip[1]),
        follow:tail, flutter:clamp((pose.flutter ?? 0) + tail * .21 + crouch * .18) };
}

export function runnerKinetics(pose, tick, count, reduced) {
    const action = pose.action;
    const slide = action === 'slide' || (tick === 0 && action.startsWith('slide-exit'));
    const distance = pose.stepping ? Math.min(tick%16, 16-tick%16) : Math.min(tick,count-1-tick);
    if (!slide && distance === 0) return pose;
    const sample = kineticPose(slide ? { ...pose, action:'slide' } : pose, tick);
    if (sample === pose) return pose;
    const t = slide ? 1 : Math.min(1,distance/2);
    const mix = (x,y) => x + (y-x)*t;
    const point = (a,b) => [mix(a[0],b[0]),mix(a[1],b[1])];
    const join = (original,posed) => original.map((row,i)=>{
        const root = point(row[2],posed[i][2]);
        const joint = point(row[3],posed[i][3]);
        const tip = point(row[4],posed[i][4]);
        for (const end of [root,tip]) {
            const length = Math.hypot(joint[0]-end[0],joint[1]-end[1]);
            if (length <= 8 || length >= 21.01) return row;
        }
        return [row[0],row[1],root,joint,tip,row[5]];
    });
    return { ...pose, arms:join(pose.arms,sample.arms), legs:join(pose.legs,sample.legs),
        angle:mix(pose.angle,sample.angle), hip:point(pose.hip,sample.hip), axis:mix(pose.axis,sample.axis),
        follow:reduced ? 0 : mix(pose.follow,sample.follow), flutter:reduced ? 0 : mix(pose.flutter,sample.flutter) };
}
