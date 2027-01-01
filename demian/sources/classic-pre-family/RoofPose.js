import { clamp, hangDepth, ladder, smooth, wall, wallRails } from './RoofCourse.js';

const tau = 2 * Math.PI;
const one = n => clamp(n, 0, 1);
const mix = (a,b,t) => a + (b-a)*t;
const fraction = n => n - Math.floor(n);

function limb(depth, side, root, target, length, bend, roll = 0) {
    const dx = target[0]-root[0], dy = target[1]-root[1];
    const d = Math.max(.01,Math.hypot(dx,dy));
    const h = bend*Math.sqrt(Math.max(0,length*length-d*d/4));
    const joint = [root[0]+dx*.5+dy*h/d,root[1]+dy*.5-dx*h/d];
    return [depth, side, root, joint, target, roll];
}

function rung(y, surface, offset, side) {
    const step = (y + offset - surface.top) / (2 * surface.pitch) + side;
    const progress = one((fraction(step)-.53)/.47);
    const index = Math.floor(step) + smooth(progress) - side;
    return [surface.top + index * 2 * surface.pitch - y, Math.sin(Math.PI*progress)];
}

function wallGrip(state, side, dx) {
    const rail = side > 0 ? wallRails.left : wallRails.right;
    const room = side * (rail - state.x);
    const rise = (wallRails.bottom + hangDepth - state.y) / wall.pitch;
    const weight = smooth(one(room / wall.pitch)) * smooth(one(rise + 1.5));
    const reach = Math.min(side * dx, Math.max(wall.pitch, room));
    return mix(dx, side * reach, weight);
}

function climbPose(state, still) {
    const { y,age,mode,platforms,deck,phase } = state;
    const attached = mode === 'ladder' || mode === 'wall';
    const surface = mode === 'wall' ? wall : ladder;
    const pull = mode === 'mantle' || mode === 'descend';
    const t = pull ? (mode === 'mantle' ? age : 32-age)/32 : 0;
    const swing = still ? 0 : Math.sin(phase*tau);
    const shelf = attached ? -hangDepth : platforms[deck].y - y;
    const lift = Math.sin(Math.PI*t);
    const hip = [swing*1.5*(1-t), (attached ? -38 : -41.7) + 9*lift];
    const collar = [hip[0] - swing*1.7, hip[1] - 25];
    const arms = [], legs = [];
    for (const s of [-1,1]) {
        const offset = s < 0 ? .5 : 0;
        const [hand, reach] = attached ? rung(y,surface,-65,offset) : [shelf,0];
        const [sole, step] = attached ? rung(y,surface,-2,.5-offset) : [0,0];
        const free = smooth(one((t-.36)/.32));
        const vertical = mode === 'ladder' || (pull && deck === 6);
        const handX = mix(vertical ? 17 + 3*reach : 24 + 2*reach, 12, free);
        const handY = mix(hand, -32+4*s, free);
        const shoulder = [collar[0]+s*8.8, collar[1]+5.5];
        const travel = fraction((state.x - (attached ? surface.left ?? ladder.x : platforms[deck].x)) / 24 + offset);
        const swap = one((travel - .5) * 2);
        const shift = 24 * (.25 + smooth(swap) - travel) * (1-free);
        const wrist = [s*handX, handY];
        if (mode === 'wall' || state.wallPull) {
            const contact = pull ? 1 - smooth(one(age/8)) : 1;
            const edge = clamp(wrist[0]+shift, wall.left-state.x, wall.right-state.x);
            wrist[0] = wallGrip(state, s, mix(wrist[0], edge, contact));
            wrist[1] += contact * ((pull && s < 0 ? wall.pitch : 0) - 2.5 * Math.sin(Math.PI*swap));
        } else if (mode === 'hang' || (pull && deck !== 6)) {
            wrist[0] += shift;
            wrist[1] -= 2.5 * Math.sin(Math.PI * swap) * (1-free);
            wrist[0] = clamp(wrist[0], platforms[deck].x-state.x, platforms[deck].end-state.x);
        }
        const root = [hip[0]+s*5,hip[1]];
        const kneeLift = 12*lift*(s<0?1:.6);
        const foot = [s*(9+step*5+lift*5), (attached ? sole : -kneeLift) - 6.85];
        arms.push(limb(-1,-s,shoulder,wrist,15.5,-s));
        legs.push(limb(s,-s,root,foot,18,s));
    }
    return { view:'n', mirror:false, rear:true, frontal:true, hip, collar, action:'climb', arms, legs,
        angle:Math.atan2(collar[0]-hip[0],25), axis:Math.hypot(collar[0]-hip[0],25), tuck:0,
        phase, follow:.2*swing, flutter:lift*.38, still, stepping:false, inFlight:true };
}

export function roofPose(state, slug, still = false) {
    const { mode,phase,facing,age,vy,landing,impact,vx } = state;
    if (['hang','wall','ladder','mantle','descend'].includes(mode)) return climbPose(state, still);
    const jump = mode==='air';
    const win = mode==='finish';
    const speed = one(Math.abs(vx)/231);
    const move = win ? 0 : state.blend;
    const stride = Math.sin(tau*phase);
    const recoil = landing ? Math.sin(Math.PI*one((14-landing)/14))**2*impact : 0;
    const coil = mode==='coil' ? (age+1)/3 : 0;
    const flight = jump ? one(age/6)*one((510-vy)/360) : 0;
    const reach = jump ? one(age/4) : 0;
    const crouch = 9*coil + 10*recoil + 4*flight;
    const even = still ? 0 : Math.cos(2*tau*phase);
    const lean = .035 + .21*speed + .25*coil + .19*recoil - .09*flight;
    const hip = [-crouch*.28,-42.5+crouch+move*(5.5+1.7*even)];
    const collar = [hip[0]+25*Math.sin(lean),hip[1]-25*Math.cos(lean)];
    const arms = [], legs = [];
    const knit = slug==='hannaneh';
    for (const s of [-1,1]) {
        const footPhase = fraction(phase+(s<0?.5:0));
        const past = one((footPhase-.4)/.6);
        const swing = Math.sin(past*Math.PI);
        const dx = footPhase<.4 ? 17.2-86*footPhase : mix(-17.2,17.2,smooth(past));
        const footX = mix(mix(s*6,dx,move), s*(11+10*flight),reach);
        const lift = mix((9+9*speed)*swing*move,(s<0?8:3)+flight*(s<0?17:13),reach);
        const foot = [footX,-6.85-lift];
        const shoulder = [collar[0]-2+s*stride*2,collar[1]+5.7-2*coil];
        const root = [hip[0]+s*2.7,hip[1]];
        const drive = -s*Math.cos((phase+.05)*tau)*move;
        const palm = [shoulder[0]+mix(4+20*drive-9*coil,s>0?-17:17,reach),
            shoulder[1]+mix(26-15*move-6*drive, s>0?16:(knit?0:-4),reach)];
        if (win && s<0) { palm[0]=shoulder[0]+17; palm[1]=shoulder[1]-21; }
        arms.push(limb(-s,s,shoulder,palm,14.7,-1));
        legs.push(limb(-s,s,root,foot,18.6,1,Math.round(420*swing*(1-reach)*move)));
    }
    const flutter = still ? 0 : .43*speed+.22*stride*move+flight*.32;
    return { view: win?'se':'e', mirror:facing<0, rear:false, frontal:false,
        action:win?'win':jump?'leap':move?'stride':'rest', mood:win?'win':null,
        angle:lean, axis:25, phase, hip, collar, arms, legs, still, tuck:0,
        stepping:!!move && !jump, inFlight:jump, follow:still?0:flutter*(knit?.76:.92)-.73*recoil,
        flutter, nod:still?0:clamp(vy*.00026,-.1,.11), blink:!still&&!move&&!jump&&state.tick%216<5 };
}
