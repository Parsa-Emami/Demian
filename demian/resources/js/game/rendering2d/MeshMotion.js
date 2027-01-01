import library from './MeshClips.js';

const rad = Math.PI / 180;
const limit = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const unit = t => limit(t, 0, 1);
const wrap = t => t - Math.floor(t);
const weights = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const actions = new Map();
function use(clip, names, last, loop = false) {
    for (const name of names.split(' ')) actions.set(name, { clip, last, loop });
}

use('idle-a','idle ready blink',8,true);
use('idle-subtle','breathe rest',8,true);
use('walk-female','walk',32,true);
use('walk','combat-walk',12,true);
use('crouch-walk','tiptoe',16,true);
use('jog','combat-run',16,true);
use('run-female','run stride',32,true);
use('sprint','sprint',32,true);
use('jog','run-start start-run run-to-walk walk-to-run walk-to-run-b',5);
use('walk','start start-walk stop stop-b settle turn',5);
use('sprint','sprint-start run-to-sprint run-to-sprint-b walk-to-sprint walk-to-sprint-b',5);
use('dodge-back','run-stop run-stop-b',5);
use('dodge-back','sprint-stop sprint-stop-b skid dodge knockback',7);
use('shield-dash-rm','dash',15);
use('shield-dash-rm','ground-dash',7);
use('shield-dash-rm','air-dash',9);
use('jump-start','takeoff',5);
use('jump-running','jump leap',7);
use('jump-2','hop',7);
use('jump-2','vertical forward backward arena-vertical arena-backward',11);
use('jump-air','hover fall',7);
use('jump-land','land land-run land-walk land-sprint',7);
use('jump-land','landing',3);
use('land-three-point','hard-landing',7);
use('slide-start','slide-enter',3);
use('slide','slide',8,true);
use('slide-exit','slide-exit',9);
use('crouch-idle','crouch crawl-idle',5);
use('crawl','crawl',8,true);
use('greeting','wave salute',7);
use('interact','recover',7);
use('pick-up','get-up',9);
use('pickup-table','heal',11);
use('cheer-two-arms','celebrate',11);
use('victory','win',11);
use('victory','record-break victory',15);
use('hit-chest','obstacle-hit stumble hit-reaction block-reaction',7);
use('hit-chest','heavy-hit-reaction stagger knockdown',9);
use('hit-chest','guard-break defeat',11);
use('hit-chest','arena-recoil',3);
use('fighting-idle','combat-idle guard-idle',8,true);
use('fighting-idle','arena-guard',4);
use('fighting-idle','recovery',5);
use('fighting-left-jab','light-1 arena-jab',9);
use('fighting-right-jab','light-2 arena-cross',9);
use('fighting-left-jab','parry',7);
use('fighting-right-jab','perfect-parry',9);
use('fighting-right-jab','counter jump-attack light-3',13);
use('power-burst','heavy charged',15);
use('power-burst','arena-power arena-aerial downward-attack',9);
use('power-burst','special',19);
use('power-burst','ultimate',23);
use('roll','dodge-roll',9);
use('climb-wall','climb wall',1,true);
use('climb-ladder','ladder descend',1,true);
use('ledge-hang','hang',1,true);
use('ledge-climb-up','mantle',1);
use('driving','driving',1,true);

export function sampleClip(clip, progress, loop) {
    const { frames } = library.clips[clip];
    const x = (loop ? wrap(progress) : unit(progress)) * (frames.length - 1);
    const i = Math.floor(x);
    const a = frames[i], b = frames[loop ? (i+1) % (frames.length-1) : Math.min(i+1,frames.length-1)];
    return weights.map(k => {
        const delta = b[k] - a[k];
        return a[k] + (x - i) * (k < 10 ? delta - Math.round(delta / 360) * 360 : delta);
    });
}

export function motionTime(pose) {
    const action = (pose.meshMode ?? pose.actionKey ?? pose.action).replace(/^slide-exit-\d+$/, 'slide-exit');
    const row = actions.get(action);
    if (!row) return null;
    const { clip, loop } = row;
    const last = pose.runner && action === 'dash' ? 7 : pose.runner && action === 'crouch' ? 3
        : pose.action === 'arena' && action === 'jump' ? 9 : row.last;
    const t = pose.meshTime ?? ((pose.phase ?? 0) / last);
    return { action, clip, loop, t: loop ? wrap(t) : unit(t) };
}

function towards(from, to, weight, cap) {
    const x = to[0] - from[0], y = to[1] - from[1];
    const k = Math.min(weight, cap / Math.max(.001, Math.hypot(x,y)));
    return [from[0] + x*k, from[1] + y*k];
}

function project(origin, length, pitch, side, width) {
    const x = length * Math.sin(pitch * rad);
    return [origin[0] + width*x + side * Math.abs(x) * (1-width) * .24,
        origin[1] + length*Math.cos(pitch*rad) - x * (1-width) * .31];
}

function bend(limb, joint, end, weight, cap) {
    const [depth, sign, base, old, tip, tag] = limb;
    const mid = towards(old, joint, weight, cap);
    const delta = [end[0]-tip[0], end[1]-tip[1]];
    const pivot = [mid[0]+delta[0]*.34, mid[1]+delta[1]*.34];
    return [depth,sign,base,pivot,end,tag];
}

export function retargetHelia(pose) {
    const timing = motionTime(pose);
    if (!timing || pose.still) return pose;
    const { action, clip, t, loop } = timing;
    const gait = /^(walk|run|sprint|stride|combat-run|combat-walk|tiptoe)$/.test(action);
    const locked = pose.action === 'climb' || pose.action === 'arena' || action.startsWith('arena-');
    const slide = action.startsWith('slide');
    const phase = gait && (clip === 'sprint' || clip === 'walk') ? t+.5 : t;
    const row = sampleClip(clip, phase, loop);
    const envelope = loop ? 1 : Math.sin(Math.PI*t);
    const weight = pose.standing ? .13 : locked ? .23 : gait ? .48 : .36;
    const width = pose.frontal ? 0 : pose.view === 'e' ? 1 : .69;
    const support = Math.max(...pose.legs.map(leg => leg[4][1]));
    const opposite = Boolean(pose.runner && pose.mirror);
    const legs = pose.legs.map(leg => {
        const [,sign,root,,foot] = leg;
        const index = Number((sign > 0) !== opposite);
        const lift = row[11+index];
        const angle = row[6+index*2], flex = row[7+index*2];
        const dir = pose.rear ? -sign : sign;
        const thigh = project(root, 19, angle, dir, width);
        const ankle = project(thigh, 19, angle-flex, dir, width);
        const clearance = unit((support-foot[1]-3)/12);
        const free = gait && !locked && !pose.standing ? clearance : 0;
        const end = free ? towards(foot, [ankle[0],support-unit(lift/350)*25], .34*free, 3.5*free) : foot;
        return bend(leg, thigh, end, weight*envelope, (gait ? 4.1 : 2.35)*envelope);
    });
    const arms = pose.arms.map(arm => {
        const [,sign,root,,hand] = arm;
        const index = Number((sign > 0) !== opposite) ^ Number(!!pose.runner && gait);
        const pitch = row[2+index*2], flex = row[3+index*2];
        const dir = pose.rear ? -sign : sign;
        const elbow = project(root, 14.8, pitch, dir, width);
        const wrist = project(elbow, 14, pitch+flex, dir, width);
        const free = locked || pose.standing || slide || pose.tuck ? 0 : (gait ? 5.5 : 3.2)*envelope;
        const end = free ? towards(hand, wrist, weight*envelope, free) : hand;
        return bend(arm, elbow, end, weight*envelope, (gait ? 3.6 : 2.3)*envelope);
    });
    const lean = limit(row[0]*rad - pose.angle,-.42,.42);
    const shift = envelope * (pose.runner ? .45 : 1);
    const displacement = [width * lean * 4 * shift, limit((row[10]-533)*.018,-1.45,1.45)*shift];
    const hip = pose.hip.map((v,i)=>v-displacement[i]);
    for (const leg of legs) leg[2] = leg[2].map((v,i)=>v-displacement[i]);
    const dx = pose.collar[0]-hip[0], dy = hip[1]-pose.collar[1];
    const pitch = limit(row[1] - row[0],-25,25) * rad;
    const nod = (pose.nod ?? 0) + (slide ? lean : pitch)*.17*width*shift;
    return { ...pose, legs, arms, hip, angle:Math.atan2(dx,dy), axis:Math.hypot(dx,dy), nod,
        follow: (pose.follow ?? 0) + lean*.3*shift, flutter:(pose.flutter ?? 0)+Math.abs(lean)*.33*shift };
}
