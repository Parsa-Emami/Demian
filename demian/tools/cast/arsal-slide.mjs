import { angle, ink, mix } from './cloth.mjs';

const flare = [.84,.92,1,.97,.88,.81,.76,.78];
const wave = [-.37,.36,.91,1,.41,-.34,-.86,-.95];
const glint = [0,.07,.41,.86,1,.46,.08,0];
const release = [1,.98,.88,.72,.54,.38,.21,.09,.02,0];
const cuff = '#ffe09b';

export function arsalSlide(p) {
    if (!p.runner || !p.action.startsWith('slide')) return p;
    const tick=Number(p.key.slice(-3));
    const exiting=p.action.startsWith('slide-exit');
    const enter=p.action==='slide-enter';
    const source=exiting ? Number(p.action.split('-')[2] ?? 7) : tick;
    const amount=exiting ? release[tick] : enter ? [.12,.4,.74,1][tick] : 1;
    const phase=enter ? 0 : source;
    return {
        ...p,
        arsalSlide:amount*(p.still ? .84 : flare[phase]),
        arsalDrift:p.still ? 0 : amount*wave[phase],
        shades:exiting ? release[tick] : amount,
        salute:amount*(exiting ? Math.max(0,1-tick/4) : 1),
        reflection:p.still || enter ? 0 : amount*glint[phase],
    };
}

export function shades({ctx,at,path,line,wash,mask},a,p) {
    if (!p.shades) return;
    const [[x,y]]=a.lids[p.facing];
    at([x,y],0,()=>{
        ctx.scale(p.side,1);
        ctx.globalAlpha*=Math.min(1,p.shades*1.8);
        if (!p.still) {
            ctx.translate(0,-25*(1-p.shades));
            ctx.rotate(-.16*(1-p.shades));
            ctx.scale(1,.38+.62*p.shades);
        }
        line('M-44 -10L-18 -7M16 -5Q21 -10 27 -7',ink,4.8);
        line('M-44 -11L-17 -8M16 -6Q21 -10 27 -8',cuff,1.6);
        for (const [offset,width] of [[0,1],[40,.74]]) at([offset,0],0,()=>{
            ctx.scale(width,1);
            const lens=path('M-19 -10Q-6 -14 17 -10L15 2Q14 12 3 13Q-13 14 -16 4Z','#161822',ink,3);
            mask(lens,()=>{
                wash('M-18 -8Q1 -13 18 -8L17 -3Q-3 -6 -19 4Z','#51424a');
                ctx.translate(10*p.reflection-6,0);
                wash('M-1 -13H9L-6 14H-14Z','#baa78acc');
                line('M14 -11L.2 11','#fae5bf',2);
            });
            line('M-18 -10Q-5 -14 17 -10','#e6ad62',2.4);
            line('M-15 3Q-14 10 -5 11','#985538',1.45);
        });
        if (p.reflection) at([50,-9],0,()=>{
            ctx.scale(p.reflection,p.reflection);
            wash('M0 -12L2 -2L11 0L2 2L0 11L-2 2L-10 0L-2 -2Z','#fff1cc');
        });
    });
}

export function salute({ctx,at,path,line},a,p) {
    if (!p.salute) return;
    const hand=p.arms.find(row=>row[0]<0)[4];
    at(hand,1.62-.28*p.arsalDrift,()=>{
        ctx.scale(1,p.salute);
        path('M-2 1L-4.3 8.1Q-4.3 10 -2.7 9.5L.1 4.9L2.3 9Q3.8 10.1 4 8.4L2.21 .9Z',a.skin,ink,1);
        line('M-2.4 4L-3 6.5M2 4.4L3 7',cuff,.68);
    });
}

export function cuffLight({ctx,at,path,line,wash},p) {
    if (!p.salute) return;
    const [, , ,elbow,wrist]=p.arms.find(row=>row[0]>0);
    at(mix(elbow,wrist,.63),angle(elbow,wrist),()=>{
        ctx.globalAlpha*=p.salute;
        path('M-3.8 -1Q.1 .4 3.9 -1L3.9 1.5Q0 2.8 -3.8 1.5Z','#473343',ink,.6);
        line('M-3.4 -.4Q0 .8 3.4 -.5','#e2a14f',.8);
        path('M-2 .4L0 -1.6L2 .4L0 2.4Z',cuff,'#6a3930',.55);
    });
    if (p.still || p.runnerPalm<.95) return;
    at([wrist[0]-1,wrist[1]+3.5],0,()=>{
        ctx.globalAlpha*=p.salute;
        for (const [x,y,scale] of [[-7,-.6,1],[-19,-1,.64],[-30,-2,.45]]) {
            at([x+3*p.arsalDrift,y-Math.abs(p.arsalDrift)],0,()=>{
                ctx.scale(scale,scale);
                wash('M1 0L-12 -.2L-3 -1.2L-1 -2.5Z','#edad52');
                line('M0 -.44L-4 -.83',cuff,.74);
            });
        }
    });
}
