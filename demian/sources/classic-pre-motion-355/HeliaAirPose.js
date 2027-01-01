import { shapeTravel } from './HeliaTravel.js';
import { decodeContour, paintContour } from './HeliaContours.js';
import { projectWorldPose } from './HeliaWorldPose.js';

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const point = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const stride = /^(walk|run|sprint|dash|tiptoe|start|stop|skid|turn)(-|$)/;
const jump = /^(jump|fall|hover|hop|takeoff|land|hard-landing)(-|$)/;

function tangent(a, b) {
    return a * b > 0 ? 2 * a * b / (a + b) : 0;
}

export function sampleGait(prev, a, b, after, t) {
    const span = b - a;
    const enter = tangent(a - prev, span);
    const exit = tangent(span, after - b);
    return mix(a, b, t) + .66 * t * (1 - t) * ((1 - t) * (enter - span) - t * (exit - span));
}

function between(pose, next, t, prev, after, changing = false) {
    if (!next || next.view !== pose.view || pose.mirror !== next.mirror) return;
    if (!changing && next.action !== pose.action && pose.action !== 'land-' + next.action) return;
    if (!changing && pose.action === next.action) {
        const delta = next.phase - pose.phase;
        pose.phase += t * (delta < -30 ? delta + 32 : delta);
    }
    for (const prop of ['angle', 'axis', 'follow', 'flutter', 'tuck']) pose[prop] = mix(pose[prop], next[prop], t);
    for (const prop of ['collar', 'hip']) pose[prop] = point(pose[prop], next[prop], t);
    for (const group of ['arms', 'legs']) {
        for (const limb of pose[group]) {
            const target = next[group].find(other => other[1] === limb[1]);
            if (!target) continue;
            if (t >= .5) limb[0] = target[0];
            const before = prev?.[group].find(other => other[1] === limb[1]);
            const beyond = after?.[group].find(other => other[1] === limb[1]);
            for (let i = 2; i <= 4; i++) {
                limb[i] = before && beyond ? [
                    sampleGait(before[i][0], limb[i][0], target[i][0], beyond[i][0], t),
                    sampleGait(before[i][1], limb[i][1], target[i][1], beyond[i][1], t),
                ] : point(limb[i], target[i], t);
            }
            if (group === 'legs') {
                const radians = (target[5] - limb[5]) / 1000;
                limb[5] += 1000 * t * Math.atan2(Math.sin(radians), Math.cos(radians));
            }
        }
    }
    if (t >= .5) {
        pose.standing = next.standing;
        pose.stepping = next.stepping;
    }
}

function articulate(limb, arm, projection, drift, weight, transition) {
    const [, , root, joint, tip] = limb;
    const reach = Math.hypot(tip[0] - root[0], tip[1] - root[1]);
    const backward = arm ? 1.35 : 4.3;
    const x = tip[0] - root[0] - projection * weight * (backward + drift * .63);
    const y = tip[1] - root[1] - weight * (arm ? .52 : 1.4 + .65 * drift);
    const span = Math.hypot(x, y);
    const ax = span > .01 ? x / span : 0, ay = span > .01 ? y / span : 1;
    const upper = arm ? 14.5 : 20.2;
    const lower = arm ? 14 : 20;
    const length = clamp(span, arm ? 8 : 12, upper + lower - .18);
    const along = (upper * upper - lower * lower + length * length) / (2 * length);
    const flex = Math.sqrt(Math.max(0, upper * upper - along * along));
    const oldBend = (joint[0] - root[0]) * ay - (joint[1] - root[1]) * ax;
    const depth = clamp((reach - 9) / 28, 0, 1);
    const planar = clamp(oldBend, -2.3, 2.3) * (.78 + depth * .22);
    const bend = mix(planar, (arm ? -1 : 1) * flex, projection);
    limb[3] = point(joint, [root[0] + ax * along + ay * bend, root[1] + ay * along - ax * bend], transition);
    limb[4] = point(tip, [root[0] + ax * length, root[1] + ay * length], transition);
    if (!arm) limb[5] = clamp(limb[5] + projection * weight * transition * (140 + 42 * drift), -520, 1390);
}

function firstStep(pose, tick) {
    if (!/^(run-|sprint-)?start$/.test(pose.action) || tick <= 0 || tick >= 5) return;
    const [front, rear] = pose.legs;
    const ground = Math.max(front[4][1], rear[4][1]);
    const sweep = pose.frontal && pose.action === 'start' ? clamp((tick - 1) / 3, 0, 1) : clamp(tick / 2.75, 0, 1);
    const push = clamp((tick - 1.8) / 2.75, 0, 1);
    const release = push * (2 - push);
    const lift = (pose.frontal ? 5.5 : 4.4) * Math.sin(Math.PI * sweep) ** 2;
    front[4][1] -= lift;
    front[3][1] -= lift * .5;
    const dy = (ground - rear[4][1]) * (1 - release);
    rear[4][1] += dy;
    rear[3][1] += dy * .5;
    if (!pose.frontal) {
        const dx = (rear[2][0] - rear[4][0]) * .32 * (1 - release);
        rear[4][0] += dx;
        rear[3][0] += dx * .5;
    }
}

export function refineAirPose(pose, next, t, flight, reduced, prev, after, source) {
    let still = next ? mix(Number(pose.standing), Number(next.standing), t) : Number(pose.standing);
    between(pose, next, t, prev, after);
    if (source) {
        const { weight } = flight.handoff;
        between(pose, source, weight, null, null, true);
        still = mix(still, Number(source.standing), weight);
    }
    if (still === 1 || !(stride.test(pose.action) || jump.test(pose.action))) return;
    pose.standing = false;
    firstStep(pose, pose.phase);
    const transition = 1 - still * still * (3 - 2 * still);
    const drive = pose.action === 'start' || pose.action.endsWith('-start')
        ? transition * (1 - .84 * pose.tuck * pose.tuck) : transition;
    const projection = pose.frontal ? 0 : pose.view === 'e' ? 1 : .69;
    const lift = !flight.airborne ? 0 : source && flight.handoff.launch ? 1 - flight.handoff.weight : 1 - (flight.approach ?? 0);
    const weight = flight.amount * (1 - .45 * lift);
    const drift = reduced ? 0 : flight.drift;
    const landing = !flight.airborne && /^land(?:-|$)/.test(pose.action);
    const settle = landing ? clamp(pose.phase / 5, 0, 1) : 0;
    const cushion = 27 * settle * (1 - settle) ** 2;
    for (const leg of pose.legs) {
        leg[4][1] += cushion;
        articulate(leg, false, projection, drift, lift * weight, drive);
    }
    for (const arm of pose.arms) articulate(arm, true, projection, drift, weight, transition);
    if (lift < 1) {
        const support = Math.max(...pose.legs.map(leg => leg[4][1]));
        for (const leg of pose.legs) {
            const rise = clamp((support - leg[4][1]) / 10, 0, 1);
            leg[5] *= mix(rise * rise * (3 - 2 * rise), 1, lift);
        }
    }
    if (reduced) return;
    const beat = flight.clock % 4.1;
    if (beat > 3.98 && !jump.test(pose.action)) {
        pose.blink = true;
        pose.blinkPhase = (beat - 3.98) * (5 / .12);
    }
    const wind = transition * weight * (.54 + drift * .21);
    pose.follow = clamp(.79 * pose.follow + wind * .55, -1, 1);
    pose.flutter = clamp(.68 * pose.flutter + wind * .62, 0, 1);
    pose.nod = -projection * (.095 * pose.angle + .017 * drift * weight);
}

export function soleHeight(pose) {
    return 6.85 + (pose.standing ? pose.legs[0][4][1] : Math.max(pose.legs[0][4][1], pose.legs[1][4][1]));
}

function exposure(atlas, name) {
    const frame = atlas.frames[name];
    if (!frame || (!frame.neck && !(frame.face && frame.trim))) return null;
    const { data } = atlas.contours;
    const row = data.joints[data.world[name]];
    const lateral = data.joints[data.world[name.replace(/^world_[a-z]+_/, 'world_e_')]];
    if (!row || !lateral) return null;
    if (atlas.contours.paintWorld && frame.neck) {
        const [x, y, side] = frame.neck;
        return { name, row, lateral, side, x: x / 16000, y: y / 16000 };
    }
    const { face, trim } = frame;
    if (!face || !trim) return null;
    return { name, row, lateral, side: face.side, x: (trim.x + face.x) / trim.w, y: (trim.y + face.y) / trim.h };
}

const neighbours = new WeakMap();

function gaitNeighbour(atlas, name, delta) {
    const match = /^(world_[a-z]+_(?:walk|run|sprint)-v\d+-)(\d\d)(~?)$/.exec(name);
    if (!match) return;
    const index = (2 * Number(match[2]) + (match[3] ? 1 : 0) + delta + 64) % 64;
    const key = match[1] + String(index >> 1).padStart(2, '0') + (index % 2 ? '~' : '');
    const data = atlas.contours.data;
    let cache = neighbours.get(data);
    if (!cache) neighbours.set(data, cache = new Map());
    if (!cache.has(key)) {
        const row = data.joints[data.world[key]];
        const lateral = data.joints[data.world[key.replace(/^world_[a-z]+_/, 'world_e_')]];
        if (!row || !lateral) return;
        cache.set(key, projectWorldPose(decodeContour(row), key, lateral));
    }
    return cache.get(key);
}

export function arrivalSample(sample, approach) {
    if (!(approach > 0)) return sample;
    const [, prefix, tick] = /^(world_[a-z]+_fall-v\d+-)(\d+)$/.exec(sample.frameName) ?? [];
    if (!prefix) return sample;
    const index = n => prefix + String(n).padStart(2, '0');
    const phase = Math.min(7, Number(tick) + (sample.progress ?? 0));
    const position = mix(phase, 7, approach);
    const start = Math.floor(position);
    return { frameName: index(start), nextFrameName: index(Math.min(7, start + 1)), progress: position - start };
}

function resolveExposure(atlas, sample) {
    let { frameName, nextFrameName, progress = 0 } = sample;
    if (atlas.frames[frameName]?.intermediateTo === nextFrameName && atlas.frames[frameName + '~']) {
        progress *= 2;
        if (progress < 1) nextFrameName = frameName + '~';
        else { frameName += '~'; progress--; }
    }
    const a = exposure(atlas, frameName);
    if (!a) return null;
    const b = progress > 0 && nextFrameName !== frameName && exposure(atlas, nextFrameName);
    const blend = b && b.side === a.side && a.row[0] === b.row[0] ? clamp(progress, 0, 1) : 0;
    const next = blend ? projectWorldPose(decodeContour(b.row), b.name, b.lateral) : null;
    return { a, b, next, blend, x: 160 * (blend ? mix(a.x, b.x, blend) : a.x),
        y: 160 * (blend ? mix(a.y, b.y, blend) : a.y) };
}

function handoffPose(atlas, sample, change, face) {
    if (!change) return null;
    const match = name => name?.replace(/_(walk|run|sprint)-v/, '_' + change.action + '-v');
    const prior = resolveExposure(atlas, change.launch ? change : {
        frameName: match(sample.frameName), nextFrameName: match(sample.nextFrameName), progress: sample.progress,
    });
    if (!prior || prior.a.side !== face.side || prior.a.row[0] !== face.view) return null;
    const { a, next, blend } = prior;
    const source = projectWorldPose(decodeContour(a.row), a.name, a.lateral);
    between(source, next, blend);
    firstStep(source, source.phase);
    face.x = mix(face.x, prior.x, change.weight);
    if (change.launch) face.y = mix(face.y, 160 * (atlas.pivot?.y ?? .94) - soleHeight(source), change.weight);
    return source;
}

export function drawHeliaAirPose(ctx, atlas, sample, flight, x, y, width, height, reduced) {
    if (!flight || !sample || !atlas.meta?.classicRevision || !atlas.contours?.turnaround) return false;
    const paint = atlas.meta.slug === 'helia' ? paintContour : atlas.contours.paintWorld;
    if (!paint) return false;
    const preview = arrivalSample(sample, flight.approach);
    const current = resolveExposure(atlas, preview) ?? (preview !== sample && resolveExposure(atlas, sample));
    if (!current) return false;
    const { a, b, next, blend } = current;
    const face = { side: a.side, view: a.row[0], scale: 1 / 2.25, x: current.x, y: current.y };
    const source = handoffPose(atlas, sample, flight.handoff, face);
    ctx.save();
    try {
        ctx.translate(x, y);
        ctx.scale(width / 160, height / 160);
        paint(ctx, a.row, face, 1, null, { name: a.name, lateral: a.lateral,
            art: atlas.contours.turnaround, reducedMotion: reduced,
            refine(pose) {
                const curve = next && !reduced && pose.action === next.action && pose.mirror === next.mirror;
                refineAirPose(pose, next, blend, flight, reduced,
                    curve ? gaitNeighbour(atlas, a.name, -1) : null,
                    curve ? gaitNeighbour(atlas, b.name, 1) : null, source);
                const shift = shapeTravel(pose, flight, face, between);
                if (shift) ctx.translate(shift, 0);
                const dy = 160 * (atlas.pivot?.y ?? .94) - face.y - soleHeight(pose);
                const contact = flight.airborne ? (flight.approach ?? 0) : 1;
                if (flight.airborne && pose.action === 'takeoff' && dy < 0) ctx.translate(0, dy);
                else if (contact && (pose.standing || pose.stepping || /^(idle|ready|blink|breathe|slide)$/.test(pose.action)
                    || stride.test(pose.action) || jump.test(pose.action))) ctx.translate(0, contact * dy);
            } });
    } finally {
        ctx.restore();
    }
    return true;
}
