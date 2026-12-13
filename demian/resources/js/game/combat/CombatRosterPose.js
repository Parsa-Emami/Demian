import { choreography, STRIKE_PHASES } from './CombatChoreography.js';
import { REFERENCE_CLIPS, frameDurations } from './CombatReferenceContract.js';
import { JUMP_VARIANTS, JUMP_FRAME_DURATIONS } from './CombatAirMotion.js';

export const ROSTER_PROFILES = Object.freeze({ lite:60, compact:72, runtime:88, mobile:96, desktop:104, detail:120 });
export const ROSTER_TIMING = Object.freeze(Object.fromEntries([
    ...Object.entries(REFERENCE_CLIPS).map(([id, clip]) => [id, { durations:frameDurations(clip), loop:clip.loop }]),
    ...JUMP_VARIANTS.map(id => [id, { durations:JUMP_FRAME_DURATIONS, loop:false }]),
].map(([id, timing]) => [id, { ...timing, ticks:timing.durations.reduce((a,b) => a+b, 0) }])));

const styles = {
    high: { stride:1.02, palm:-4, lean:-.025, drop:0 },
    spring: { stride:1.11, palm:1, lean:.04, drop:2 },
    close: { stride:.92, palm:-1, lean:.08, drop:3 },
};

function bend([x,y], [a,b], length, sign) {
    const dx = a-x, dy = b-y, distance = Math.max(.01, Math.hypot(dx,dy));
    const offset = sign * Math.sqrt(Math.max(0, length*length - distance*distance/4)) / distance;
    return [(x+a)/2 + dy*offset, (y+b)/2 - dx*offset];
}

export function rosterPose(actor, direction, id, frame, keys) {
    const count=ROSTER_TIMING[id].durations.length;
    const [shift, drop, tilt, x1, y1, angle1, x2, y2, angle2, dx1, dy1, dx2, dy2] = choreography(actor,direction,id,frame,keys,count);
    const style = styles[actor.stance];
    const airborne = JUMP_VARIANTS.includes(id) || ['jump','jump-attack','air-dash','downward-attack'].includes(id);
    const facing = direction === 'right' ? 1 : -1;
    const armed = ['combat-idle','guard-idle','parry','ready','combat-walk','combat-run'].includes(id);
    const adjustment = armed ? (id === 'ready' ? frame/4 : 1) : 0;
    const lean = tilt + adjustment*style.lean;
    const trunk = 91-actor.crown;
    const hip = [shift, Math.min(-17, -49+drop+style.drop*adjustment)];
    const lowerHead = Math.abs(Math.sin(lean*.69))*actor.crown*.73+5;
    if (!airborne) hip[1]=Math.min(hip[1],trunk*Math.cos(lean)-lowerHead-2);
    const neck = [hip[0]+trunk*Math.sin(lean), hip[1]-trunk*Math.cos(lean)];
    const limbs = [];
    const contacts = [];
    const sockets = {};
    const drive = Object.hasOwn(STRIKE_PHASES,id);
    for (let i=0; i<2; i++) {
        const side = i ? -1 : 1;
        const [x, y, angle] = i ? [x2,y2,angle2] : [x1,y1,angle1];
        const foot = [side*3 + x*(1+adjustment*(style.stride-1)), Math.min(0,y)];
        const joint = [hip[0]+side*3, hip[1]];
        const ankle = [foot[0],foot[1]-Math.max(8,actor.build*8.3)];
        const knee = bend(joint,ankle,21.5,1);
        if (!airborne) knee[1]=Math.min(knee[1],-12);
        const shoulder = [neck[0]-Math.sin(lean)*8+side*2,neck[1]+Math.cos(lean)*8];
        const [dx,dy] = i ? [dx2,dy2] : [dx1,dy1];
        const extension = drive && dx>30 ? (dx-30)*.17 : 0;
        const guard = i && (armed || drive) && dx>0 && dx<27;
        const wrist = [shoulder[0]+dx+extension+(guard ? 5 : 1),
            shoulder[1]+31+dy+style.palm*adjustment-(guard ? 6 : 0)];
        if (!airborne) wrist[1]=Math.min(-9,wrist[1]);
        const elbow = bend(shoulder,wrist,18,-1);
        if (!airborne) elbow[1]=Math.min(elbow[1],-10);
        sockets[i ? 'farHand' : 'nearHand'] = [wrist[0]*facing,wrist[1]];
        if (!airborne && foot[1] === 0) contacts.push([foot[0]*facing,0]);
        limbs.push({ joint, knee, ankle, foot, angle, shoulder, elbow, wrist, near:i===0 });
    }
    const phase = frame/Math.max(1, ROSTER_TIMING[id].durations.length-1);
    const wing = airborne ? .57+.42*Math.sin(Math.PI*phase)
        : id==='dodge-roll' ? .04 : .17+.09*Math.sin(phase*2*Math.PI);
    const [wind,active]=STRIKE_PHASES[id] ?? [0,0];
    const expression = (id==='defeat' || (id.includes('hit-reaction') && phase<.67)) ? 2
        : drive && frame>=wind-1 && frame<wind+active ? 1 : 0;
    const footStrike=['highkick','round','sweep','drop'].includes(actor.score[id]);
    sockets.effect=footStrike ? [limbs[0].foot[0]*facing,limbs[0].foot[1]-5]
        : sockets.nearHand[0]*facing>=sockets.farHand[0]*facing ? sockets.nearHand : sockets.farHand;
    return { hip, neck, lean, facing, limbs, contacts, sockets, wing, airborne, phase, expression };
}
