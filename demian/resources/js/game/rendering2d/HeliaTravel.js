import { cuts } from './HeliaWorldPose.js';

const clamp = t => Math.max(0, Math.min(1, t));
const ease = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const histories = new WeakMap();
const steps = /^(walk|run|sprint|start|stop|turn|skid|tiptoe)(-|$)/;
const supported = /^(idle|breathe|ready|blink|walk|run|sprint|start|stop|turn|skid|tiptoe|takeoff|jump|fall|land|hard-landing|hover|slide|dash|crawl|crouch)(-|$)/;
const reach = limb => Math.hypot(limb[4][0] - limb[2][0], limb[4][1] - limb[2][1]);

function sockets(pose) {
    const [x,y] = pose.hip;
    const c = Math.cos(pose.angle), s = Math.sin(pose.angle);
    const neck = pose.collar = [x + pose.axis * s, y - pose.axis * c];
    for (const arm of pose.arms) {
        const d = cuts[pose.view].shoulder[arm[1] > 0 ? 0 : 1];
        arm[2] = [neck[0] + d * c - 5.8 * s, neck[1] + d * s + 5.8 * c];
    }
}

function hinge(limb, upper, lower, pole, weight = 1) {
    const [, , root, joint, tip] = limb;
    const distance = reach(limb);
    if (distance < .001) return;
    const ux = (tip[0] - root[0]) / distance;
    const uy = (tip[1] - root[1]) / distance;
    const span = Math.min(upper + lower - .08, distance);
    const along = (span * span + upper * upper - lower * lower) / (2 * span);
    const flex = pole * Math.sqrt(Math.max(0, upper * upper - along * along));
    limb[3] = [mix(joint[0],root[0] + ux * along + uy * flex,weight),
        mix(joint[1],root[1] + uy * along - ux * flex,weight)];
    if (distance > span) limb[4] = [root[0] + ux * span, root[1] + uy * span];
}

export function slidingPose(pose) {
    const side = pose.frontal ? 0 : pose.view === 'e' ? 1 : .72;
    const wave = Math.sin(Math.PI * clamp(pose.phase / 7));
    const [x,y] = pose.hip = [-6 * side, 26];
    pose.angle = -side * (.29 + .09 * wave);
    pose.nod = .06 * side;
    pose.stepping = true;
    pose.standing = false;
    pose.follow = .48 + .2 * wave;
    pose.flutter = .36 + .14 * wave;
    sockets(pose);
    for (const leg of pose.legs) {
        const sign = leg[1];
        const lead = sign > 0;
        const outward = pose.rear ? -sign : sign;
        const offset = (1 - side) * outward;
        leg[2] = [x + offset * 5.6, y];
        leg[4] = [x + offset * 11 + side * (lead ? 38.2 : 12.8 - 1.8 * wave),
            y + (lead ? 10.2 : 9.2) + (1 - side) * (lead ? 6.2 : 1.1) - 1.2 * wave];
        leg[5] = 0;
        if (pose.frontal) {
            leg[3] = [x + outward * (lead ? 10 : 14), y + (lead ? 3 : -5) - 1.5 * wave];
        } else hinge(leg,20.2,20,1);
    }
    for (const arm of pose.arms) {
        const sign = arm[1];
        const trail = sign < 0;
        const outward = pose.rear ? -sign : sign;
        const [ax,ay] = arm[2];
        const forward = pose.view === 'ne' && !trail ? 26.8
            : side * (trail ? -8.8 : 25.8) + (1 - side) * outward * 9.5;
        arm[4] = [ax + forward,
            ay + (trail ? 26.4 : -4 + 2 * wave) + (1 - side) * (trail || pose.view === 'ne' ? 0 : 21)];
        hinge(arm,14.5,14,pose.frontal ? outward : -1);
    }
}

function carryWeight(pose) {
    if (pose.standing || !steps.test(pose.action)) return;
    const support = Math.max(pose.legs[0][4][1],pose.legs[1][4][1]);
    const depth = support - pose.hip[1];
    const drive = 1 - ease(pose.tuck);
    const gain = pose.frontal ? .22 : pose.view === 'e' ? .61 : .39;
    const rise = Math.min(5.4, Math.max(0, 38.2 - depth)) * gain * drive;
    if (!rise) return;
    for (const leg of pose.legs) {
        const lift = clamp(1 - (support - leg[4][1]) / 19);
        const delta = rise * ease(lift);
        leg[4][1] += delta;
        leg[3][1] += delta * .5;
        if (!pose.frontal) {
            const span = reach(leg);
            if (span > 40.12) {
                const [x,y] = leg[2];
                const dy = Math.min(40.1, leg[4][1] - y);
                leg[4][0] = x + Math.sign(leg[4][0] - x) * Math.sqrt(40.12 ** 2 - dy ** 2);
            }
            hinge(leg,20.2,20,1,delta / 3.4);
        }
    }
}

function duration(previous, next) {
    if (!previous || previous === next) return 0;
    if (previous === 'slide' || next === 'slide') return .175;
    if (next === 'takeoff') return .067;
    if (/^(idle|ready|breathe|blink)$/.test(next) && !previous.includes('stop')) return .112;
    if (/^(land|hard-landing|fall|dash|crawl|crouch)/.test(previous)) return .092;
    if (next === 'dash' || next === 'crawl' || next === 'crouch') return .084;
    return 0;
}

export function shapeTravel(pose, flight, face, blend) {
    if (pose.action === 'slide') slidingPose(pose);
    else carryWeight(pose);
    const { track, time } = flight;
    if (!track || !Number.isFinite(time)) return 0;
    if (!supported.test(pose.action)) {
        histories.delete(track);
        return 0;
    }
    let history = histories.get(track);
    if (history && (time < history.time || time - history.time > .18)) history = null;
    if (history && (pose.view !== history.pose.view || pose.mirror !== history.pose.mirror)) {
        const source = history.action === 'slide' ? history : history.transfer?.from.action === 'slide' ? history.transfer : null;
        if (source && pose.action !== 'slide') {
            const from = { ...pose, action:'slide', phase:7, tuck:0, arms:pose.arms.map(a=>a.slice()), legs:pose.legs.map(l=>l.slice()) };
            slidingPose(from);
            history = { ...history, action:pose.action, transfer:{from,x:face.x,start:source.start ?? history.time,length:.175} };
        } else history = null;
    }
    const action = pose.action;
    if (history?.time === time && history.action !== action) history = null;
    let transfer = history?.transfer;
    if (history && history.action !== action) {
        const length = duration(history.action,action);
        transfer = length ? { from:history.pose, x:history.x, start:history.time, length } : null;
    }
    let x = face.x;
    if (transfer) {
        const t = clamp((time - transfer.start) / transfer.length);
        if (t >= 1) transfer = null;
        else {
            const weight = 1 - ease(t);
            const { from } = transfer;
            blend(pose,from,weight,null,null,true);
            pose.nod = mix(pose.nod ?? 0, from.nod ?? 0, weight);
            x = mix(x,transfer.x,weight);
            sockets(pose);
            const arc = 4 * weight * (1 - weight);
            if (!pose.frontal) {
                const projection = pose.view === 'e' ? 1 : .61;
                for (const leg of pose.legs) hinge(leg,20.2,20,1,projection * arc);
                for (const arm of pose.arms) hinge(arm,14.5,14,-1,projection * arc);
            }
        }
    }
    histories.set(track,{time,action,pose,transfer,x});
    return (x - face.x) * face.side;
}
