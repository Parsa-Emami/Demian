const techniques = {
    straight: [13,6,.21,40,-30,13,-32],
    flick: [10,3,.13,37,-40,16,-25],
    palm: [16,11,.32,36,-21,12,-43],
    hook: [13,8,.27,27,-46,15,-21],
    cross: [18,8,.35,10,-28,39,-31],
    pivot: [19,14,.49,12,-40,36,-18],
    rising: [11,1,-.12,10,-22,24,-57],
    rise: [12,2,-.07,26,-55,16,-24],
    drive: [20,18,.56,37,-14,13,-32],
    slam: [19,20,.69,31,-6,28,-10],
    arc: [17,12,.39,36,-36,29,-40],
    sweep: [5,24,-.36,24,-34,-10,-22,49,-14,-.18],
    round: [9,13,-.46,21,-25,-12,-40,51,-49,-.39],
    highkick: [8,10,-.61,15,-38,-19,-16,43,-69,-.75],
    dive: [14,10,.56,33,-7,10,-31,34,-16,-.6],
    drop: [7,5,-.24,18,-37,-5,-47,39,-6,-.78],
    thrust: [11,6,.32,38,-25,13,-37,29,-23,-.51],
    spear: [22,16,.49,42,-23,4,-17],
    burst: [18,11,.37,35,-39,36,-22],
    double: [17,15,.38,38,-21,38,-31],
    wave: [15,7,.27,29,-49,35,-19],
    comet: [19,17,.62,37,-12,-7,-52],
    fan: [10,3,.04,39,-35,-22,-45],
};

export const STRIKE_PHASES = Object.freeze({
    'light-1':[3,2,5], 'light-2':[3,2,5], 'light-3':[4,3,7], heavy:[5,3,8],
    'jump-attack':[4,3,7], counter:[3,3,8], special:[6,4,10], charged:[10,3,3], ultimate:[11,6,7],
});

const smooth = t => t*t*(3-2*t);
const mix = (a,b,t) => a.map((v,i) => v+(b[i]-v)*smooth(t));

export function validChoreography(actor) {
    const limits = {lead:[18,34],step:[11,18],sink:[1,8],pivot:[0,4],lift:[-3,4],
        sweep:[4,13],line:[-8,8],drive:[6,16],evade:[1,14],recoil:[3,9],tuck:[11,21],rise:[3,9],finish:[0,2]};
    return Object.entries(limits).every(([key,[lo,hi]])=>Number.isInteger(actor.form?.[key])
        && actor.form[key]>=lo && actor.form[key]<=hi)
        && Object.keys(STRIKE_PHASES).every(id=>Object.hasOwn(techniques,actor.score?.[id]));
}

function stance(f, side) {
    return [0, f.sink+2, f.lift*.018, f.step,0,0,-f.step,0,0,
        f.lead+side*2,-31+f.lift,12+f.pivot,-35-side*2];
}

function strike(actor, side, id, frame) {
    const f=actor.form;
    const [wind,active,returnFrames]=STRIKE_PHASES[id];
    const name=actor.score[id];
    const [shift,drop,lean,ax,ay,bx,by,fx,fy,angle]=techniques[name];
    const kick=fx !== undefined && id!=='jump-attack';
    const rest=stance(f,side);
    const back=['cross','pivot','rising'].includes(name);
    const raised=['slam','arc','comet','wave'].includes(name);
    const airborne=id==='jump-attack';
    const high=raised ? -52 : -19-f.lift;
    const winding=[-f.sweep, f.sink+(kick?7:4), raised?-.45:-.11-f.pivot*.025,
        kick?6:f.step,kick?-23:0,.14, -f.step,0,.12,
        back?18:raised?8:-12,back?-35:high,back?-13:17,raised?-47:-26-f.lift];
    const contact=[shift+(f.drive-11)*.58,drop+f.sink*.32,lean+f.lift*.012,
        fx??f.step,fy??0,angle??0, -f.step,0,.06,
        ax+side*f.pivot*.55,ay+f.line*.7,bx-side*f.pivot*.4,by+f.lift];
    const carry=contact.slice();
    carry[0]+=kick?-2:3;
    carry[1]+=f.rise*.45;
    carry[2]+=kick?-.08:.08;
    carry[back?12:10]+=raised?11:f.line*.4+4;
    carry[back?11:9]-=4;
    if (kick) {
        carry[3]-=5;
        carry[4]=Math.min(-4,fy+7);
        carry[5]+=.24;
    }
    if (airborne) {
        rest.splice(3,6,18,-15,0,-18,-22,.3);
        winding.splice(3,6,7,-f.tuck-11,-.2,-10,-19,.4);
        for (const k of [contact,carry]) k.splice(6,3,-15,-f.tuck,.45);
    }
    if (frame<wind) {
        const draw=frame/(wind-1);
        if (draw<.68) return mix(rest,winding,draw/.68);
        return mix(winding,contact,.46*(draw-.68)/.32);
    }
    if (frame<wind+active) return mix(contact,carry,(frame-wind)/(active-1));
    const recovery=(frame-wind-active+1)/returnFrames;
    const gathered=mix(rest,winding,.33);
    gathered[0]=f.drive*.42;
    gathered[1]+=f.rise;
    if (kick) gathered.splice(3,3,12,-f.tuck,.22);
    return recovery<.48 ? mix(carry,gathered,recovery/.48) : mix(gathered,rest,(recovery-.48)/.52);
}

export function choreography(actor, direction, id, frame, keys, count) {
    const f=actor.form;
    const side=direction==='left'?-1:1;
    if (Object.hasOwn(STRIKE_PHASES,id)) return strike(actor,side,id,frame);
    const k=keys.slice();
    const t=frame/(count-1);
    const accent=Math.sin(Math.PI*t);
    const pulse=Math.sin(2*Math.PI*frame/count);
    if (id==='combat-idle' || id==='guard-idle') {
        const idle=stance(f,side);
        idle[1]+=pulse*(1+f.sink*.15);
        idle[2]+=pulse*.02;
        idle[10]+=pulse*2;
        idle[12]-=pulse*f.rise*.25;
        if (id==='guard-idle') {
            idle[1]+=4;
            idle[9]=14+f.pivot;
            idle[10]-=8;
            idle[11]=20+f.lift;
        }
        return idle;
    }
    if (['ready','settle','landing','get-up','recovery'].includes(id)) return mix(k,stance(f,side),t*t);
    if (['combat-walk','combat-run','start-walk','start-run','walk-to-run','run-to-walk'].includes(id)) {
        k[2]+=.013*f.lift;
        k[9]+=pulse*f.sweep*.45;
        k[11]-=pulse*f.sweep*.45;
        k[4]+=k[4]<0?-f.rise*.4:0;
        k[7]+=k[7]<0?-f.rise*.4:0;
    } else if (['vertical','forward','backward','jump','air-dash','downward-attack'].includes(id)) {
        k[0]+=accent*(f.drive-11);
        k[2]+=accent*f.lift*.025;
        k[4]-=accent*(f.tuck-10);
        k[7]-=accent*f.rise;
        k[9]+=accent*(f.lead-20);
        k[12]+=accent*f.line;
    } else if (id==='dodge-roll') {
        k[0]+=accent*(f.evade-7);
        k[1]-=accent*f.rise;
        k[2]+=accent*(f.evade-7)*.036;
        k[10]-=accent*f.tuck*.4;
        k[11]+=accent*f.sweep;
    } else if (id==='victory') {
        k[9]+=accent*(f.finish===1?16:-9);
        k[10]-=accent*f.rise;
        if (f.finish===2) k[12]-=accent*30;
    } else {
        k[0]-=accent*f.recoil*.58;
        k[2]-=accent*f.recoil*.013;
        k[10]+=accent*f.line;
        k[11]+=accent*f.pivot;
    }
    k[9]+=side*(f.pivot+1)*.48;
    k[12]-=side*.8;
    return k;
}
