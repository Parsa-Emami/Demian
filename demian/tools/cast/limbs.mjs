import { bracePalm } from '../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { sleeveDetails } from './tailoring.mjs';
import { leftWrist } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { ink, gold, rim, seam, ivory, mix, angle, distance, stitch } from './cloth.mjs';
import { paintEffects } from './special.mjs';
import { heliaBoot, heliaWrist } from '../../resources/js/game/rendering2d/HeliaLandmarks.js';

function panel(shape,from,to,top,bottom,fullness,round) {
    const turn=angle(from,to), c=Math.cos(turn), s=Math.sin(turn);
    const [x,y]=mix(from,to,.59);
    const r=top*.41+bottom*.59+fullness;
    shape.moveTo(from[0]+top*c,from[1]+top*s);
    shape.quadraticCurveTo(x+r*c,y+r*s,to[0]+bottom*c,to[1]+bottom*s);
    if (round) shape.arc(...to,bottom,turn,turn+Math.PI);
    else shape.lineTo(to[0]-bottom*c,to[1]-bottom*s);
    shape.quadraticCurveTo(x-r*c,y-r*s,from[0]-top*c,from[1]-top*s);
    shape.arc(...from,top,turn+Math.PI,turn+2*Math.PI);
    shape.closePath();
}

function limb(box,from,bend,to,[r,t,u],color,far,puff,finish,rolled=false) {
    const {ctx,at,line,wash,mask,cloth}=box;
    const shape=new Path2D();
    panel(shape,from,bend,r,t,puff,to||!rolled);
    if (to) panel(shape,bend,to,t,u,puff,!rolled);
    line(shape,ink,1.66);
    wash(shape,color);
    mask(shape,()=>{
        const shade=(a,b,width,isUpper)=>{
            const h=distance(a,b);
            at(a,angle(a,b),()=>{
                const flipped=a[1]>b[1];
                ctx.fillStyle=cloth(width,color,flipped);
                ctx.fillRect(-width-2,-(isUpper?r:1.75),width*2+4,h+width+1+(isUpper?r:1.75));
                finish?.(isUpper,h,width);
                ctx.scale((flipped?-1:1)*width/5,Math.max(.09,h/16));
                line('M-4.47 .7Q-5.06 6 -4.25 11M-4.24 12l.18 1.75',rim,.58);
                line('M4.1 3Q4.87 8 3.93 14','#bfabff40',.54);
            });
        };
        shade(from,bend,Math.max(r,t),true);
        if(to) shade(bend,to,Math.max(t,u),false);
        if(far) wash(shape,'#0e0b2048');
    });
    return shape;
}

function tattoos({ctx,line,dot},a,left) {
    const tattoo='#2c222de0';
    if (a.slug==='pezhman') {
        if (left) {
            line('M-2 2L2 6M2 2L-2 6M-1 1Q.1 0 1 1L.8 2H-.7ZM-.6 8H.6',tattoo,.7);
        } else {
            for(const x of [-1.25,1.25]) for(const y of [2.4,4.8]) dot(x,y,1.22,tattoo);
            line('M-2 6Q0 9 2 6',tattoo,.85);
        }
    } else if (a.slug==='matin') {
        line(left?'M-3 .8L-.5 2 2 1 -1 4M-2 5l2 1 3-2M0 6v2':'M-3 1Q2 3 2 7M-2 3L0 1M-1 4L1 2M0 5L2 3M.6 6L3 5',tattoo,.58);
    } else if(a.shorts) {
        line('M-2 1L2 1 -2 6 2 8M-2 3L2 4 -2 5M0 0L1 8',tattoo,1.07);
    } else {
        ctx.rotate(-.08);
        line('M-2 6Q2 6 2 1Q-1 2 -1 5L.8 3M-1 6L2 7',tattoo,.72);
    }
}

const peace = new Set(['mojtaba','rez','arsal','kiana','mohana','marjan','sadro','tiam','mobina','elaheh','hanna']);
function grip(box,a,p,row,hand,near,wrist) {
    const {ctx,at,path,line,wash,dot,cloth}=box;
    const turn=wrist.angle;
    const cheer=/^(win|celebrate|victory|record-break)$/.test(p.actionKey??p.action);
    const high=hand[1]<p.collar[1]+3;
    const greeting=high && (p.action==='wave'||cheer);
    const tuck=p.tuck??(p.standing?1:0);
    const pocket=!a.hood && a.wings!=='raven' && wrist.lip!==null && !(p.runner && a.bag);
    const left=leftWrist(p,row);
    const wear=left && (a.watch || a.bracelet);
    const open=near && p.runnerPalm;
    const angleAtHand=open ? turn*(1-.8*open) : turn;
    at(hand,angleAtHand,()=>{
        if (open) {
            const {outline,crease}=bracePalm(open);
            path(outline,cloth(5,a.skin),ink,1.05);
            line(crease,'#843621bb',.69);
            return;
        }
        ctx.scale(wrist.width,wrist.size);
        if (pocket) {
            ctx.beginPath();
            ctx.moveTo(-6,-8);
            ctx.lineTo(6,-8);
            ctx.lineTo(6,wrist.lip-.9);
            ctx.quadraticCurveTo(0,wrist.lip+1,-6,wrist.lip+.2);
            ctx.closePath();
            ctx.clip();
        }
        if (a.sleeve>=.97) {
            path('M-2.65 -5.7H2.71L2.74 -2H-2.65Z',cloth(3.35,a.skin),ink,.75);
        }
        if (greeting) {
            if (cheer && peace.has(a.slug)) {
                path('M-2 1L-2.7 6.8Q-2.7 8.3 -1.43 7.55L.07 3.5L1.7 7.4Q3.1 8.53 3.2 6.9L2.2 1Z',a.skin);
            } else if(a.slug==='negar'||p.action==='wave') {
                path('M-2.9 1L-4.1 4Q-4.4 5.3 -3.1 5.1L-2 3.5L-2.6 6Q-2.7 7.9 -1 6.7L-.5 4L-.4 7Q0 8.5 1 7.1L1 3.8L2 6.3Q3.5 7.4 3.39 5.4L2.6 .8Z',a.skin);
            }
        }
        if(high&&p.action==='salute'){
            path('M-3 -1L-2.67 6.32Q-.3 8.31 2.24 6.27L2.79 .87Z',a.skin);
            line('M-1.11 6.47L-1.13 2.7M.63 6.34L.73 2.59','#863c2c',.48);
        }
        const fist=wash('M-2.63 -3.52L2.79 -3.45L3.43 -.67Q4 1.18 2.62 2.74Q.87 4.05 -1.88 3.05Q-3.63 2.22 -3.3 -.18Z',cloth(3.35,a.skin));
        line('M2.79 -2.54L3.43 -.67Q4 1.18 2.62 2.74Q.87 4.05 -1.88 3.05Q-3.63 2.22 -3.3 -.18L-2.72 -2.56',ink,.85);
        wash('M-2.86 .36Q-1.42 2.98 2.89 1.89Q1.58 4.38 -1.89 2.82Z','#89371b61');
        line('M3.08 -1.26Q1.43 -2.48 .34 -.96Q-.08 .69 1.46 .92L2.37 .85M-1.85 1.61l.31 1.33M-.36 1.67l.16 1.51M.96 1.69l.23 1.32','#783922bb',.59);
        line('M-2.57 -1.15Q-2.79 .3 -2 1.51M.67 -.92l.68 -.31','#ffeedacc',.54);
        if (!near) wash(fist,'#39082030');
    });
    if (pocket) at(hand,turn,()=>{
        ctx.scale(wrist.width,wrist.size);
        ctx.globalAlpha*=Math.min(1,4*tuck);
        ctx.translate(0,wrist.lip);
        line('M-3.59 -.32Q-.13 1.02 3.57 -.3',ink,1.08);
        line('M-3.12 .31Q-.05 1.52 3.15 .5',rim,.48);
    });
    if (wear) at(hand,turn,()=>{
        ctx.scale(wrist.width,wrist.size);
        ctx.translate(0,-3.5);
        const metal=a.watch==='silver'?'#dcd3c6':a.bracelet?gold:'#16121a';
        path('M-3.38 -1.53Q-.32 -.4 3.33 -1.5L3.18 .99Q0 2.2 -3.16 1.09Z',metal,ink,.64);
        line('M-2.94 -.91Q-.9 -.25 .5 -.6',ivory,.42);
        if(a.watch) {
            const face=a.watch==='silver'||a.slug==='amirreza';
            dot(.32,0,1.87,face?'#f4dfc8':'#252432','#b08e6d');
            line('M.41 -1.04V-.03L1.18 -.42',face?ink:ivory,.48);
            dot(-.58,-.71,.26+.46*p.shine,'#fff7dd');
            line('M-3.08 .09L-2.18 .23M2.46 .26L3.13 .05',rim,.51);
        }
    });
}

export function paintArm(box,a,p,row,far) {
    const {ctx,at,path,line,wash,cloth}=box;
    const [, ,shoulder,elbow,hand]=row;
    const left=leftWrist(p,row);
    const long=a.sleeve>.61&&!a.apron;
    const wrist=heliaWrist(p,row);
    const cuff=a.sleeve>=.97 ? wrist.cuff
        : mix(elbow,hand,Math.min(.8,(a.sleeve-.51)*1.75,Math.max(.24,1-4.45/Math.max(1,distance(elbow,hand)))));
    const roll=mix(shoulder,elbow,a.apron?.91:Math.max(.59,a.sleeve*1.41));
    const r=(p.runner?5.11:4.54)*a.width;
    const t=r*(a.rib||a.hood||!long?1.13:.95);
    const sleeve=a.apron?a.coat:a.jacket?'#'+a.jacket:a.coat;
    const knit=a.slug==='zohre'||a.slug==='mohana'||a.slug==='mori';
    const armWidth=p.runner?3.29:3.01;
    if (a.sleeve<.97) {
        const joint=long?mix(elbow,hand,.23):elbow;
        const bareWrist=mix(elbow,hand,Math.max(.49,1-1.42/Math.max(1,distance(elbow,hand))));
        limb(box,long?elbow:roll,joint,bareWrist,[armWidth,armWidth,armWidth*.88],a.skin,far,.12,(upper,h)=>{
            if (!upper && a.tattoo) {
                ctx.save();
                ctx.scale(1,Math.min(1,h/10));
                tattoos(box,a,left);
                ctx.restore();
            }
        },true);
    }
    limb(box,shoulder,long?elbow:roll,long?cuff:null,[r,t,t*.78],sleeve,far,(a.hood||a.slug==='zohre'||a.bag?1.95:a.rib?1.46:1.04)+p.hem*.36,(upper,h,width)=>{
        if (knit) stitch(box,false);
        ctx.save();
        ctx.scale(width/5,Math.max(.15,h/13));
        if (upper) {
            sleeveDetails(box,a,p);
            wash('M4 .3L.1 10L.7 7.4L-3.8 10.1Q1 8.62 4 .3Z M-5 7Q-3 9 -1 9L-4.6 8.8Z');
            line('M-.23 11.03L3.48 9.38M-3.79 6L-1.48 7.1','#fdbe9c45');
        } else {
            wash('M-6 -1Q-2 1.2 3 -2L-2 2.3L1.1 2L-3 4L-5 3Z M5 1L.83 7L4 5Z');
            line('M-4 -.9Q-2 0 .45 -.75M-3.97 4.74L.64 2.74',rim,.57);
        }
        ctx.restore();
    },true);
    const cuffPoint=long?cuff:roll;
    at(cuffPoint,angle(long?elbow:shoulder,cuffPoint),()=>{
        const gathered=a.apron||a.slug==='marjan'||a.slug==='amirreza'||a.slug==='ainaz';
        ctx.scale((long?t*.8:t)/4*(gathered?1.13:1),gathered?1.12:long?.89:.64);
        ctx.rotate(.09*p.hem);
        path('M-4.33 -1.28Q-1.5 .02 4.23 -1.14L4.1 2.5Q.65 4.18 -4.16 2.64Z',cloth(4.5,sleeve),ink,.76);
        if(gathered) {
            path('M-4.29 -2.35Q-.6 -.81 4.18 -2.01L4.66 .23Q.28 2.23 -4.59 .42Z',cloth(4.5,sleeve),seam,.69);
            line('M-3.57 .48Q-1.08 1.57 3.64 .43',rim,.62);
            box.dot(2.61,-.65,.53,ivory,seam);
        } else if(a.collar==='shirt'&&a.sleeve>.9) box.dot(2.25,1.14,.6,ivory,ink);
        if(a.rib||a.hood) line('M-3 -.14v2.23M-1.5 .28v2.4M0 .48v2.21M1.5 .29v2.18M3 -.02v2.16',seam,.5);
        line('M-3.54 -1.04Q-2.26 -.12 -.27 -.31',rim,.64);
    });
    grip(box,a,p,row,hand,!far,wrist);
    paintEffects(ctx,a,p,'hand',row);
}

function shoe(box,a,p,row,far,boot) {
    const {ctx,at,path,line,wash,cloth}=box;
    const [,sign,,,foot,turn]=row;
    const light=a.toe||a.cargo?'#f5e1c4':'#382e34';
    const heel=a.slug==='hanna';
    const dress=a.slug==='ainaz'||a.slug==='arsal'||a.slug==='hossein'||a.slug==='dandelox'||a.slug==='zohre';
    const rear=p.rear;
    at(foot,boot ? boot.pitch : turn/1000,()=>{
        if (p.frontal) ctx.scale(sign<0?-1:1,1);
        if(heel) {
            path('M-3.1 -3L3 -3L4.1 2L-3 1Z',a.skin);
            path(p.frontal?'M-4 -.7Q-.2 1.92 4 -.7L4.2 4L1 6.42H-3L-4 4Z':'M-5 -1L1 .52L5 -.7L11.8 4.4L10.3 6.36H4.4L-2 2.2L-2.7 6.35H-4.35Z',cloth(6,a.shoes));
            line(p.frontal?'M-2 2l1 2':'M2 .57L6 3.07',rim,.72);
            return;
        }
        const front=p.frontal;
        if(dress) {
            const shape=path(front?'M-4 -3.58H4L5.47 2Q5.64 6.24 2.74 6.29H-3.42Q-5.67 5.84 -5.21 1Z':'M-5.22 -4H2.43Q5.34 .24 9.51 1.07Q12.74 1.62 11.55 5.96H3.5L-.77 5.13L-1.33 6.31H-5.27Z',cloth(7,a.shoes),ink,1.06);
            if(a.slug==='arsal') {
                wash(front?'M-4.85 3.77Q0 4.79 5.03 3.72L4.44 5.65Q.42 6.36 -4.42 5.73Z':'M-4.9 3.46Q2.85 4.19 11.48 3.71L11.17 5.68H3.65L-.83 4.83L-1.65 5.99H-4.88Z','#0f0d12');
                line(front?'M-4.31 3.98Q0 4.74 4.35 3.98':'M-4.6 3.82Q5.3 4.62 11.02 3.95','#a48c72',.58);
                line(front?'M-3.52 1.86Q-2.13 .56 -.85 .91M.11 .96L1.1 1.16':'M5.5 1.08L4.89 3.68M-3.49 .15L-.28 2.73',seam,.68);
                if(!rear) {
                    line(front?'M-2.97 1.64Q-1.73 .81 -.68 1.05M.02 1.18L.73 1.33':'M6.78 1.83Q7.64 1.58 9.3 2.19M9.94 2.37L10.33 2.67',ivory,.69);
                    line(front?'M-2.23 -.94L2.2 .09M2.23 -.94L-2.2 .09':'M.89 -1.6L.08 .41M2.4 -.94L1.69 1.11M3.76 .28L3.17 1.85',rim,.58);
                }
                if(far) wash(shape,'#100e253a');
                return;
            }
            line(front?'M-4.55 4.54Q0 5.43 4.86 4.49':'M-4.72 4.23Q1.03 5.27 1.8 4.44L11.26 4.63',seam,1.2);
            line(front?'M-3.09 2.36Q-1.04 .67 1.29 1.41':'M5.51 1.56L8.47 2.08',rim,.82);
            if(!rear)line(front?'M-3.32 -.61Q.14 .41 3.61 -.66':'M1.12 -1.02L-.49 2.41M2.85 .27L2.06 2.71',a.slug==='ainaz'?'#f7d99a':rim,.74);
            if(far) wash(shape,'#100e253a');
            return;
        }
        const body=front?'M-4.55 -3H4.3L5.74 1Q6.04 4.29 4.97 6.32H-4.8Q-5.83 4 -5.42 1Z'
            :'M-5.3 -4L3.38 -4L6.94 -.28Q12 -.05 11.86 3.62L11.44 6.33H-5.24Z';
        const shoe=path(body,cloth(7,a.shoes),ink,1.06);
        if(!rear) {
            if(front&&a.toe) {
                wash('M-3.29 -2.81H3.11L3.51 .26H-3.58Z',seam);
                line('M-2.39 -2.5L2.27 -.82M2.39 -2.54L-2.23 -.86',ivory,.82);
            }
            if(a.toe||a.cargo) wash(front?'M-4.9 1.95Q.3 -1.8 5.19 1.94V4.1H-5Z':'M6 -.24Q11.7 .16 11.47 3.29L5 3.72Z',ivory);
            line(front?'M-2 -.7L2 .22M2 -.7L-2 .22':'M2.21 -.95L.68 .82M4 -.56L2.76 1.24M5.28 .1L4.6 1.57',a.toe?'#e1caa9':rim,.74);
            line(front?'M-3 1.5Q-1 .52 2 1.2':'M6.38 .62Q8.52 .34 10.49 1.76','#ffffff87',.8);
        } else line('M-3 .15H3M-3 1.18H3',rim,.74);
        path(front?'M-5.23 3.1Q-.3 4.2 5.51 3.24L4.76 6.45H-4.78Z':'M-5.04 3.06Q3.18 4.1 11.76 3L11.37 6.45H-5.1Z',light,ink,.77);
        if(!rear) {
            line(front?'M-3.5 .61Q.53 -.55 3.86 .71':'M3.74 2.76L6.76 .51',seam,.58);
            line(front?'M-2.73 -.81L1.99 .31M-1.73 .09L2.18 -1':'M-3.83 1.86L-1.64 .11L.64 .77',rim,.56);
        }
        line(front?'M-4 4.38H2.15':'M-4.18 4.36H8.71',rim,.5);
        line(front?'M-3 5.36H3.42':'M-3 5.38H9.76',seam,.57);
        if(front&&rear) {
            path('M-2.54 -2.66H2.49L2.18 1.64H-2.37Z',a.shoes,seam,.68);
            line('M-1.76 -.55H1.65',a.toe?ivory:rim,.66);
        } else if(!front) {
            line('M-4.32 -.45L-2.13 .91L-.74 .94M-4.08 1.65L-2.73 2.48',a.toe?ivory:rim,.82);
            line('M-3.62 5.72L-3.24 6.15M-1.56 5.72L-1.36 6.16M7.58 5.65L7.98 6.11M9.3 5.67L9.57 6.09',seam,.53);
        }
        if(far) wash(shoe,'#0f10284e');
    });
}

export function paintLeg(box,a,p,row,far) {
    const {ctx,at,path,wash,line,cloth}=box;
    const [,sign,root,knee,ankle]=row;
    const width=a.skirt?3.6:5.25*a.leg;
    const loose=a.leg>=1.09||a.hood||a.slug==='sadro'||a.slug==='mori';
    const flare=a.slug==='ainaz'||a.slug==='zohre'||a.slug==='kiana';
    const fold=loose?1.19:flare?1.14:1;
    const t=a.shorts?3.44:width;
    const boot=p.runner ? null : heliaBoot(p,row);
    const cuff=boot ? boot.cuff : mix(knee,ankle,Math.max(.22,1-4.25/Math.max(1,distance(knee,ankle))));
    if(a.skirt) limb(box,root,knee,ankle,[5.46,4.27,2.86],a.pants,far,.54);
    else if(a.shorts) limb(box,knee,ankle,null,[t,2.77],a.skin,far,.2);
    if(!a.skirt) {
        limb(box,root,knee,a.shorts?null:cuff,[width*1.11,width*.97,width*.92*fold],a.pants,far,loose?1.62+p.hem*.5:.83,(upper,h,r)=>{
            if(a.plaid) stitch(box,true);
            ctx.save();
            ctx.scale((sign>0?1:-1)*r/5,Math.max(.08,h/17));
            if(a.slug==='arsal') {
                wash(upper?'M-1.4 2L.48 15L1.42 6Z':'M.53 1L-.69 15L2.46 7Z','#09081354');
                line(upper?'M-1.42 2.11L.01 12.8':'M.17 3.12L-.68 11.02','#decdb151',.6);
            }
            if (upper) {
                wash('M-5 0Q-4 9 2 15L-1 13L.26 16L-4 14Z M4 3L1 12L4 7Z','#12091d48');
                line('M4 3L3.4 11M-3.6 4Q-2 9 .4 12.3',a.denim?rim:'#e3ae932f',.57);
                if(p.rear&&!a.shorts&&p.frontal) {
                    path('M-2.63 3.46H3.44V8.21L.17 9.04L-2.68 8.33Z',a.pants,seam,.62);
                    line('M-2.22 4.42H2.96M-1.8 6.18L.37 7.01L2.4 6.21',rim,.47);
                } else if(a.denim||loose) {
                    wash('M-4.9 .05Q-2 2.63 4 2.76L.94 3.27L4.32 4.97L-2 3.36L-3.56 7.58Z',seam);
                    line('M2.96 1.68L1.37 3.79M3.08 4.35L3.34 6.77',rim,.46);
                }
                if(a.cargo) {
                    path('M-.7 5H5V12L.26 13Z',cloth(4,a.pants),ink,.72);
                    path('M-1 4.66H5L4.62 7.38L-.8 7.11Z','#b38b69',ink,.68);
                    line('M1.17 8L1.91 12.1M.06 5.35H4.2',rim);
                }
                if(a.slug==='elaheh') {
                    line(sign===1?'M-.15 8H3M1 9.36H3':'M-2.7 6H2M-2 7.25H.26M-2 8.4H-.8','#d6ae9f9e',.86);
                }
                if(a.shorts) {
                    wash('M-5 4L-2 7 1 6 3 8 0 12 -3 10 -5 12ZM2 0H5V3H4L2 5Z','#483622');
                    wash('M-.6 8.03L3.2 6 5 9.11 1.2 11 -2 10Z M-5 3L-3 1 0 2 -2 5Z','#af9054');
                    line('M-4 15Q0 16 4 15',ink,1.14);
                }
            } else {
                wash('M-5 1Q-1 3 4 .5L1 3L3.7 4L.2 3.9L-5 6Z M-5 10Q-2 13 4 12L-1 14L2 15L-4 15ZM5 5L.14 11L4 9Z','#130b1a66');
                line('M-3 1.18L.24 1.56M-3 10.6Q-1 12.06 2 11.62M3 9.7L-.6 11',rim,.58);
                if(a.denim) line('M3.7 2L4.16 14M3.08 2.11L3.54 13.97','#e6c19a80',.49);
                if(loose||flare) {
                    ctx.translate(-.4,p.hem*1.1);
                    wash('M4.65 3.58L.58 8.81L1.31 7.56L-3.49 11.22L-1.05 7.11L-3.75 9.21L-.36 4.61L-.6 6.83Z','#fee1c11f');
                    line('M-3.98 8.49Q-.32 6.76 .4 5.46',rim,.53);
                }
            }
            ctx.restore();
        },a.shorts);
    }
    shoe(box,a,p,row,far,boot);
    if(!a.shorts&&!a.skirt) at(cuff,boot ? boot.cuffPitch : angle(knee,ankle),()=>{
        ctx.scale(width/5*fold,1);
        if (!boot) ctx.rotate((loose?.12:.044)*p.hem*sign);
        if(loose||flare) {
            path('M-4.36 -4.55L-5.45 -2.1Q-6.02 -.92 -4.97 .43Q-.68 2.22 5.13 .04L5.26 -2.84L4.62 -4.44',cloth(5,a.pants),seam,.76);
            wash('M-4.62 -2.43Q.27 -.43 4.92 -4.11L2.41 -1.69L4.17 -1.32L-.42 -.57Z',seam);
            line('M-4.44 -2.86L-2.79 -2.34M1.12 -2.61L3.28 -3.5',rim,.44);
        }
        path('M-5 -1.55Q-.1 .5 5.04 -1.45L5.12 2.23Q-.2 3.95 -5.19 2.18Z',cloth(5,a.pants),ink,.82);
        if(a.slug==='arsal') {
            wash('M-5.09 -.46L-4.37 -3.44L-1.89 -2.51L4.63 -4.57L5.07 -.31L.98 .97Z',a.pants);
            line('M-4.49 -1.26L-2.79 -1.61L-1.61 -1.31L3.49 -3.24','#b59d854d',.54);
        }
        if(a.denim||a.cargo||a.plaid) line('M-4.53 .19Q.02 1.49 4.44 .12',a.plaid?seam:rim,a.plaid?1.53:.59);
        line('M-4.27 1.52L-.4 2.06',rim,.47);
    });
}
