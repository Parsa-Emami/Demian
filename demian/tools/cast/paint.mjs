import { fitHeliaRunner } from '../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { silhouettes } from './silhouettes.mjs';
import { accent, acting } from './acting.mjs';
import { headPlacement } from './poses.mjs';
import { paintEffects } from './special.mjs';
import { paintBox, ink, gold, angle, distance } from './cloth.mjs';
import { paintArm, paintLeg } from './limbs.mjs';
import { paintTorso, paintBag, skirt } from './wardrobe.mjs';
import { followsHelia } from './motion-family.mjs';
import { heliaLayers } from '../../resources/js/game/rendering2d/HeliaLandmarks.js';

function streamingHair(a,p,head) {
    if(!a.hair || p.standing) return false;
    const support=Math.max(p.legs[0][4][1],p.legs[1][4][1]);
    return !p.frontal || head.y+head.h+a.hair>support;
}

function hair(box,a,p,head) {
    const {ctx,at,path,line,cloth}=box;
    const straight=a.slug==='kiana'||a.slug==='ainaz';
    const movement=p.hair??0;
    const slide=!p.frontal&&p.action.startsWith('slide');
    const waving=!p.frontal&&(p.stepping||p.inFlight||p.runner||p.action==='jump'||slide)&&!p.standing;
    const sway=p.still?0:p.stepping?.47:p.inFlight?.61:p.runner?.34:.24;
    const flow=movement*.129+(waving?sway*(1-(p.tuck??0)):0)+(slide?.31:0);
    const color='#'+a.hairTone;
    const radius=p.frontal?17:p.view==='e'?12.4:15.5;
    const bottom=head.y+head.h;
    const room=Math.min(a.hair,Math.max(7,Math.max(...p.legs.map(row=>row[4][1]))-bottom+(waving?16:0)));
    const home=p.frontal?0:p.view==='e'?8:5.7;
    const fly=p.angle*.43+flow;
    const scale=(room+8)/31*(1+.029*p.lift);
    at([head.x-home,bottom-9],fly,()=>{
        ctx.scale(radius/16,scale);
        ctx.transform(1,0,-.071*p.sway,1,0,0);
        const mass=path(straight?'M-5 -9Q-14 -8 -15 5C-17.7 11 -19 20 -15 29L-14 25Q-12 30 -9 29L-10 26Q-1 32 .68 31L3 28L4 31Q13 30 14 23L14.2 28Q18 22 15 9L11 -7Z'
            :'M-12 -7C-20 1 -11 10 -20 16Q-17 16 -16 13C-17 20 -23 28 -12 29Q-8 32 -4 28Q1 33 8 28Q17 31 16 22Q20 23 19 18C14 17 20 1 11 -7Z',cloth(16,color),ink,.94);
        box.mask(mass,()=>{
            if(a.slug==='kiana') {
                path('M-12 -1C-11 13 -19 22 -11 31C-15 18 -7 12 -12 -1ZM5 4C-.61 14 8 21 3 31C13 20 1 11 5 4Z','#a2579261',null);
                line('M-11 4Q-12 15 -13 21M3 8C1 15 8 17 4.49 27','#d59ab9a8',.72);
            }
            for(let i=-13;i<=14;i+=6) at([i,0],(i%5)*.021+movement*.031,()=>{
                path(straight?'M-.4 3C-3 15 3 19 -.69 30Q-3 19 -.4 3Z':'M0 4C-9 16 7 19 -3 29C3 23 -4 17 0 4Z','#130b17c6',null);
                line(straight?'M-.77 1Q-1.11 10 .68 17L.8 24':'M-1.41 3C-6 10 .92 13 0 19Q0 24 -4 26','#f7a97948',.66);
                line(straight?'M-2.69 11L-2.65 15':'M-2.67 13L-1.5 16','#ffd7a531',.76);
            });
        });
        if(waving) {
            line(straight?'M-13 3Q-23 11 -15 27':'M-14 4C-13 10 -25 17 -17 23',color,1.19);
            line(straight?'M-15 17Q-14 27 -8 29':'M-12 5C-11 13 -19 15 -13 26','#e3b18d48',.75);
        }
    });
}

const kianaEnds=[
    'M49 81Q29 122 24 191L31 171Q33 196 41 204L42 178Q45 186 54 189L69 147L134 165Q141 191 147 193L146 174L152 179Q140 130 118 86Z',
    'M52 83Q31 113 20 165L25 158Q20 184 27 196L30 183L35 191Q42 175 44 148L122 129Q129 171 140 193L139 179Q145 196 151 198L148 182L155 190Q141 145 112 72Z',
    'M39 70Q22 117 27 176L30 165Q28 182 35 194L36 177Q39 192 45 197L46 189L50 195Q54 147 94 112L94 72Z',
];

function longLocks({at,ctx,path,line},a,p,head) {
    const slot=Math.min(p.facing,8-p.facing);
    const scale=head.h/a.chin;
    at([head.x,head.y+head.h],head.pitch,()=>{
        ctx.scale((p.facing>4?-p.side:p.side)*scale,scale);
        ctx.translate(-84,-a.chin);
        path(kianaEnds[slot],'#21151f',ink,2);
        line('M35 133Q31 164 34 178M41 127Q44 152 40 171M47 154Q45 176 43 186','#774557',1.6);
        if(slot!==2) line('M131 118Q130 166 145 183M136 120Q139 153 146 174','#664154',1.8);
    });
}

function expression(box,a,p) {
    const {ctx,at,line}=box;
    if(!(p.eyeClosure===undefined ? p.blink&&!p.still : p.eyeClosure>=.95)&&!p.mood) return;
    if(!a.lids[p.facing].length) return;
    const glasses=/^(mojtaba|pezhman|mori|mohana|tiam)$/.test(a.slug);
    for(const [x,y,r,skin] of a.lids[p.facing]) {
        at([x,y],0,()=>{
            ctx.scale(r,r);
            const sx=glasses?1.01:1.26;
            const sy=glasses?.97:1.14;
            const shade=ctx.createRadialGradient(0,0,.61,0,0,sx+.05);
            shade.addColorStop(0,skin);
            shade.addColorStop(.72,skin);
            shade.addColorStop(1,skin+'6a');
            ctx.fillStyle=shade;
            ctx.beginPath();
            ctx.ellipse(0,0,sx,sy,0,0,Math.PI*2);
            ctx.fill();
            if(p.mood==='hurt') {
                ctx.scale(x<a.lids[p.facing].reduce((n,eye)=>n+eye[0],0)/a.lids[p.facing].length?1:-1,1);
                line('M-.81 -.5L.64 .03L-.81 .32','#331319',.34);
                line('M-.72 .57L-.28 .52','#aa5636',.18);
            } else if(p.mood==='win') {
                line('M-.86 .2Q-.1 -1.08 .92 .14','#260f16',.33);
                line('M-.67 .63L-.5 .39M-.29 .62L-.14 .45','#d16052',.14);
            } else if(p.mood==='loss') {
                line('M-.81 .04Q-.12 .57 .82 -.02','#27151d',.29);
                line('M-.65 -.37Q.03 -.42 .66 -.74','#4b2824',.16);
            } else line('M-.91 -.06Q-.11 .45 .88 -.07','#291414',.33);
        });
    }
}

function paintFace(box,a,p,image,head) {
    const {ctx,at}=box;
    const {x,y,h,w,pitch}=head;
    at([x,y+h],pitch,()=>{
        const height=a.faceHeight??a.chin;
        const flow=streamingHair(a,p,head);
        if (flow) {
            const profile=p.heading==='e'||p.heading==='w';
            ctx.beginPath();
            ctx.moveTo(-44,-54);
            ctx.lineTo(44,-54);
            ctx.lineTo(44,-19);
            if(profile) {
                ctx.bezierCurveTo(26,-8,26,-1,17,1.5);
                ctx.lineTo(9,1);
                ctx.bezierCurveTo(2,-3,-9,-6,-17,2);
            } else {
                ctx.bezierCurveTo(21,-10,28,-6,20,-1.5);
                ctx.lineTo(21,-5);
                ctx.bezierCurveTo(19,-1,14,2,7,1);
                ctx.bezierCurveTo(1,2,-5,-5,-10,-1);
                ctx.bezierCurveTo(-17,-2,-18,1,-21,1);
                ctx.lineTo(-19,-3);
                ctx.quadraticCurveTo(-24,0,-28,-1);
            }
            ctx.lineTo(-44,-21);
            ctx.closePath();
            ctx.clip();
        }
        ctx.scale(p.side*w/168,h/a.chin);
        ctx.translate(-84,-a.chin);
        ctx.drawImage(image,p.facing*168,0,168,height,0,0,168,height);
        expression(box,a,p);
        acting(box,a,p);
    });
}

function looseStrands(box,p,a,head) {
    const {at,ctx,line,path,cloth}=box;
    const {x,y,h,pitch}=head;
    const color='#'+a.hairTone;
    const wave=a.slug!=='ainaz'&&a.slug!=='kiana';
    const side=p.view==='e';
    const wind=p.hair??0;
    const curl=(p.stepping?.26:.03)+p.sway*.18+p.lift*.09;
    const length=Math.min(a.hair,Math.max(7,Math.max(...p.legs.map(row=>row[4][1]))-y-h+4));
    const r=side?15:16;
    at([x-r,y+h-5],pitch+.08*wind+curl,()=>{
        ctx.scale(1,(length+1)*.044);
        path(wave?'M-4 -1C-5 5 -10 8 -5 14Q-9 13 -9 10Q-9 18 -15 17C-10 21 -3 15 -5 10Q-1 16 -3 20Q2 18 -1 11Q-2 8 2 4'
            :'M-4 -1C-7 14 -14 11 -10 22Q-9 18 -7 17L-8 21Q-.1 15 .2 3',cloth(10,color),null);
        line(wave?'M-3.5 .02C-6.8 7 -8.6 7 -6.4 12M-2 5Q-4 9 -3 13M-4 15Q-7 19 -11 18':'M-3 1Q-5 10 -8 12.31L-8.8 15.3',wave?'#e7a5735a':'#d99eb44d',.64);
        line(wave?'M-5 3Q-9 9 -6 15M-3 14Q-6 21 -12 19':'M-4 3C-8 14 -11 10 -11 21',ink,.68);
    });
}

function scarf(box,p,head) {
    const {ctx,at,path,line,dot}=box;
    const profile=p.view==='e';
    const tilt=(p.hair??0)*.24+(p.stepping?.47:.09)+p.sway*.17;
    at([head.x-(p.frontal?0:profile?13:10.4),head.y+head.h-1.42],tilt+p.angle*.36,()=>{
        ctx.transform(1,0,-.18*p.sway,1+.11*p.lift,0,0);
        path('M0 0Q-7 1 -7.52 8.53Q-4.2 6.03 -2.57 6.68L-.45 2Z','#d4a0b7');
        path('M-1 0Q-1.6 6.19 1.67 10.77Q2.21 7 4.1 8Q5.75 4 .47 -.07Z','#f1c8b3');
        line('M-5 5.2L0 0L1.56 6.73','#90607b',.61);
        dot(.04,.04,2.1,'#fed4cd',ink);
        for(const [x,y] of [[-.5,.69],[2.62,5.63],[-3.21,3.98]]) {
            dot(x,y,.88,'#e27b9c');
            dot(x+.21,y+.09,.31,'#fee6b1');
        }
    });
}

function neck(box,a,p,head) {
    const {ctx,at,path,cloth}=box;
    const root=[head.x,head.y+head.h-9];
    const join=[p.collar[0],p.collar[1]+4];
    at(root,angle(root,join),()=>{
        ctx.scale(a.width,Math.max(.5,distance(root,join)/12));
        path('M-4.1 -.2H4.1L3.71 7.16L5.5 11Q-.11 14 -5.7 11L-3.68 7.12Z',cloth(4,a.skin),ink,.61);
        path('M-4.1 -.2H4.1L3.7 8Q.2 11 -3.8 8Z','#79412663',null);
    });
}

function bones(box,p) {
    const {line,dot}=box;
    for(const row of [...p.arms,...p.legs]) {
        const guide=new Path2D();
        guide.moveTo(...row[2]);
        guide.lineTo(...row[3]);
        guide.lineTo(...row[4]);
        line(guide,'#7cffea',.63);
        row.slice(2,5).forEach(([x,y])=>dot(x,y,1.4,'#e1fff5',ink));
    }
    dot(...p.collar,1.7,gold,ink);
    dot(...p.hip,1.7,gold,ink);
}

export function paint(ctx,a,image,p,guide=false) {
    if (p.runner && followsHelia(a.slug)) p=fitHeliaRunner(p);
    p=accent(a,p);
    const box=paintBox(ctx);
    box.cut=silhouettes[a.slug];
    const head=headPlacement(p,a);
    const layers=!p.runner && followsHelia(a.slug) ? heliaLayers(p) : null;
    const torso=layers ? {
        ...p, lift:0, collar:[p.hip[0]+p.axis*Math.sin(p.angle),p.hip[1]-p.axis*Math.cos(p.angle)],
    } : p;
    const back=a.wings ? torso : p;
    const far=layers ? layers.behind : row=>p.frontal?p.rear:row[0]<0;
    const backStride=layers ? layers.backStride : p.frontal&&p.rear;
    const [leg0,leg1]=p.legs;
    const swap=leg0[0]>leg1[0];
    const raised=layers ? layers.headFirst : p.action==='arena'||p.action==='record-break'||p.action==='wave'||p.mood==='win';
    ctx.save();
    ctx.translate(p.x,p.y);
    ctx.scale(p.side,1);
    ctx.lineJoin=ctx.lineCap='round';
    paintEffects(ctx,a,back,'back');
    const movingHair=streamingHair(a,p,head);
    if(movingHair&&!p.rear) hair(box,a,p,head);
    else if(a.slug==='kiana'&&!p.rear) longLocks(box,a,p,head);
    if(!backStride) for(const row of p.arms) if(far(row)) paintArm(box,a,p,row,!p.frontal);
    paintLeg(box,a,p,swap?leg1:leg0,!p.frontal);
    paintLeg(box,a,p,swap?leg0:leg1,false);
    if(a.skirt) skirt(box,a,p);
    if(backStride) for (const row of p.arms) paintArm(box,a,p,row,!layers);
    neck(box,a,p,head);
    paintTorso(box,a,torso);
    if(a.bag) paintBag(box,a,p);
    paintEffects(ctx,a,back,'rear');
    if(movingHair&&p.rear) hair(box,a,p,head);
    if(a.slug==='negar'&&(!p.frontal||p.rear)) scarf(box,p,head);
    const face=()=>{
        paintFace(box,a,p,image,head);
        if(movingHair && a.hair>16 && !p.rear && !p.frontal) looseStrands(box,p,a,head);
    };
    if(raised) face();
    if(!backStride) for(const row of p.arms) if(!far(row)) paintArm(box,a,p,row,false);
    if(!raised) face();
    paintEffects(ctx,a,p,'front');
    if(guide) bones(box,p);
    ctx.restore();
}
