import { ink, gold, ivory, seam } from './cloth.mjs';

export const tieGold = gold;

function tieFit(a,p) {
    const slide=1-(1-(p.arsalSlide??0))**2;
    const drift=p.still?0:p.arsalDrift??0;
    const profile=p.view==='e';
    const across=(p.frontal?0:profile?6:3.34)*a.width*(profile?.91:1)*(p.runner?1.1:1);
    const down=p.axis*4.5/26;
    const c=Math.cos(p.angle), s=Math.sin(p.angle);
    const knot=[p.collar[0]+across*c-down*s,p.collar[1]+across*s+down*c];
    const flow=p.still?0:(p.sway??0)*.16+(p.fabric??0)*.08;
    const angle=(p.angle+flow)*(1-slide)-(1.26+.1*drift)*slide;
    let length=p.axis*.91*(1-slide)+21*slide;
    if (p.runner && p.action.startsWith('slide')) {
        length=Math.min(length,Math.max(1,-knot[1]-3)/Math.max(.01,Math.cos(angle)));
    }
    const bend=flow*3*(1-slide)+(1.8+1.6*drift)*slide;
    const width=profile?.76+.21*slide:p.frontal?1:.91;
    return { knot, angle, length, bend, width };
}

export function arsalTiePoint(a,p,t=1) {
    const {knot,angle,length,bend}=tieFit(a,p);
    const x=4*t*(1-t)*bend, y=t*length;
    const c=Math.cos(angle), s=Math.sin(angle);
    return [knot[0]+x*c-y*s,knot[1]+x*s+y*c];
}

export function arsalTie(box,a,p) {
    const {at,ctx,line,path,mask,wash}=box;
    const {knot,angle,length,bend,width}=tieFit(a,p);
    const bow=t=>4*t*(1-t)*bend;
    at(knot,angle,()=>{
        const blade=new Path2D();
        blade.moveTo(-1.22*width,0);
        blade.quadraticCurveTo(1.76*bend-2.05*width,length*.44,bow(.88)-2.85*width,length*.88);
        blade.lineTo(0,length);
        blade.lineTo(bow(.88)+2.85*width,length*.88);
        blade.quadraticCurveTo(1.76*bend+2.05*width,length*.44,1.22*width,0);
        blade.closePath();
        path(blade,'#681d27',ink,.86);
        mask(blade,()=>{
            ctx.scale(1,length/24);
            for (const t of [.26,.54,.82]) at([bow(t),24*t],0,()=>{
                ctx.transform(width,0,(1-2*t)*bend/6,1,0,0);
                line('M-4 -.75L.14 -4.19L4 -.75M-4 .75L.14 4.19L4 .75','#f1cc94',.68);
                path('M0 -2.81L2.55 0L0 2.81L-2.55 0Z','#da9f63',ink,.54);
                wash('M-.39 -1.52H.39V-.42H1.31V.42H.39V1.52H-.39V.42H-1.31V-.42H-.39Z',ink);
                line('M-1.57 -.24L-.25 -1.8',ivory,.49);
            });
        });
        path('M-2.19 -1.42Q-.19 -2.02 2.19 -1.42L1.38 1.67L0 2.12L-1.38 1.67Z','#80352c',ink,.73);
        line('M-1.37 -1L.86 1.07M1.37 -1L-.86 1.07',tieGold,.69);
    });
}

const pixels=rows=>rows.flatMap((row,y)=>Array.from(row,(v,x)=>
    v==='1'?'M'+(x-row.length/2)+' '+y+'h1v1h-1Z':'')).join('');

const lettering=pixels([
    '1100111011101100111',
    '1010100001001010101',
    '1100110001001100101',
    '1010100001001010101',
    '1010111001001010111',
    '0000000000000000000',
    '0100010111010010110',
    '0110110010011010101',
    '0101010010010110101',
    '0100010010010010101',
    '0100010111010010110',
]);

const badge=pixels([
    '00100000100',
    '00010001000',
    '00111111100',
    '01101110110',
    '11111111111',
    '10111111101',
    '10100000101',
    '00011011000',
]);

export function retroMind({ctx,at,wash,line},p) {
    at([0,7.24],0,()=>{
        ctx.scale(.76*p.side,.76);
        wash(lettering,'#efe3d1');
        ctx.translate(0,12.74);
        ctx.scale(1.17,1.06);
        wash(badge,'#f4dfbc');
        line('M-3.2 8.35H-1M1 8.35H3.2',seam,.59);
    });
}
