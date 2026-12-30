import { shoe } from './footwear.mjs';
import { bracePalm } from '../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { tailoredOutline } from '../../resources/js/game/rendering2d/HeliaTailoring.js';
import { trouserFolds } from './silhouettes.mjs';
import { sleeveDetails } from './tailoring.mjs';
import { leftWrist } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { ink, gold, rim, seam, ivory, mix, angle, distance, stitch } from './cloth.mjs';
import { paintEffects } from './special.mjs';
import { followsHelia } from './motion-family.mjs';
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
    if (to && rolled) tailoredOutline(shape,from,bend,to,r,t+puff*.33,u);
    else {
        panel(shape,from,bend,r,t,puff,to||!rolled);
        if (to) panel(shape,bend,to,t,u,puff,true);
    }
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

const peace = new Set(['mojtaba','rez','kiana','mohana','marjan','sadro','tiam','mobina','elaheh','hanna']);
function grip(box,a,p,row,hand,elbow,near,wrist) {
    const {ctx,at,path,line,wash,dot,cloth}=box;
    const turn=angle(elbow,hand);
    const cheer=/^(win|celebrate|victory|record-break)$/.test(p.actionKey??p.action);
    const high=hand[1]<p.collar[1]+3;
    const greeting=high && (p.action==='wave'||cheer);
    const tuck=p.tuck??(p.standing?1:0);
    const pocket=!a.hood && a.wings!=='raven' && (wrist ? wrist.lip!==null : tuck>.05 && !a.bag);
    const left=leftWrist(p,row);
    const wear=left && (a.watch || a.bracelet);
    const scale=p.runner?1.13:p.frontal?1.06:1;
    const open=near && p.runnerPalm;
    const angleAtHand=open ? turn*(1-.8*open) : wrist ? wrist.angle : turn+(greeting?.23*p.sway:.08*p.force);
    at(hand,angleAtHand,()=>{
        if (open) {
            const {outline,crease}=bracePalm(open);
            path(outline,cloth(5,a.skin),ink,1.05);
            line(crease,'#843621bb',.69);
            return;
        }
        if (wrist) ctx.scale(wrist.width,wrist.size);
        else ctx.scale((left!==!!p.mirror?-1:1)*scale,scale);
        if (pocket) {
            ctx.beginPath();
            if (wrist) {
                ctx.moveTo(-6,-8);
                ctx.lineTo(6,-8);
                ctx.lineTo(6,wrist.lip-.9);
                ctx.quadraticCurveTo(0,wrist.lip+1,-6,wrist.lip+.2);
                ctx.closePath();
            } else ctx.rect(-5,-7,10,11.43-4.9*tuck);
            ctx.clip();
        }
        if (wrist && a.sleeve>=.97) {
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
        if (wrist) ctx.scale(wrist.width,wrist.size);
        ctx.globalAlpha*=wrist?Math.min(1,4*tuck):tuck;
        ctx.translate(0,wrist?wrist.lip:4.43-4.9*tuck);
        line('M-3.59 -.32Q-.13 1.02 3.57 -.3',ink,1.08);
        line('M-3.12 .31Q-.05 1.52 3.15 .5',rim,.48);
    });
    if (wear) at(wrist?hand:mix(elbow,hand,Math.max(.3,1-4.2/Math.max(1,distance(elbow,hand)))),turn,()=>{
        if (wrist) {
            ctx.scale(wrist.width,wrist.size);
            ctx.translate(0,-3.5);
        }
        const metal=a.watch==='silver'?'#dcd3c6':a.bracelet?gold:'#16121a';
        path('M-3.38 -1.53Q-.32 -.4 3.33 -1.5L3.18 .99Q0 2.2 -3.16 1.09Z',metal,ink,.64);
        line('M-2.94 -.91Q-.9 -.25 .5 -.6',ivory,.42);
        if(a.watch) {
            const face=a.watch==='silver'||a.slug==='amirreza';
            if(a.slug==='matin'||a.slug==='negar') {
                path('M-1.69 -1.1Q-1.68 -2.1 -.62 -2H1.74Q2.48 -2 2.38 -.7V1.2Q2.37 2.05 1.3 2.02H-1.11Q-1.67 2 -1.69 1Z',face?'#f4dfc8':'#252432','#b08e6d',.64);
            } else dot(.32,0,1.87,face?'#f4dfc8':'#252432','#b08e6d');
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
    const wrist=!p.runner && followsHelia(a.slug) ? heliaWrist(p,row) : null;
    const cuff=wrist && a.sleeve>=.97 ? wrist.cuff
        : mix(elbow,hand,Math.min(.8,(a.sleeve-.51)*1.75,Math.max(.24,1-4.45/Math.max(1,distance(elbow,hand)))));
    const roll=mix(shoulder,elbow,a.apron?.91:Math.max(.59,a.sleeve*1.41));
    const r=(p.runner?5.11:4.54)*a.width*box.cut.shoulder;
    const t=r*(a.rib||a.hood||!long?1.19:1.04);
    const sleeve=a.apron?a.coat:a.jacket?'#'+a.jacket:a.coat;
    const knit=a.slug==='zohre'||a.slug==='mohana';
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
    grip(box,a,p,row,hand,elbow,!far,wrist);
    paintEffects(ctx,a,p,'hand',row);
}

export function paintLeg(box,a,p,row,far) {
    const {ctx,at,path,wash,line,cloth}=box;
    const [,sign,root,knee,ankle]=row;
    const width=a.skirt?3.6:5.25*a.leg*box.cut.leg;
    const loose=box.cut.folds==='drape'||a.cargo;
    const flare=box.cut.folds==='flare';
    const fold=loose?1.08:flare?1.2:box.cut.folds==='roll'?.94:1;
    const t=a.shorts?3.44:width;
    const boot=!p.runner && followsHelia(a.slug) ? heliaBoot(p,row) : null;
    const cuff=boot ? boot.cuff : mix(knee,ankle,Math.max(.22,1-4.25/Math.max(1,distance(knee,ankle))));
    if(a.skirt) limb(box,root,knee,ankle,[5.46,4.27,2.86],a.pants,far,.54);
    else if(a.shorts) limb(box,knee,ankle,null,[t,2.77],a.skin,far,.2);
    if(!a.skirt) {
        limb(box,root,knee,a.shorts?null:cuff,[width*1.11,width*.97,width*.92*fold],a.pants,far,loose?1.62+p.hem*.5:.83,(upper,h,r)=>{
            if(a.plaid) stitch(box,true);
            ctx.save();
            ctx.scale((sign>0?1:-1)*r/5,Math.max(.08,h/17));
            if (upper) {
                const press=box.cut.folds==='press'||flare;
                wash(press?'M3.3 1Q.6 6 1.5 12L.21 16L2.39 14L2.43 7ZM-4 1L-2 9L-4 7Z'
                    :'M-5 0Q-4 9 2 15L-1 13L.26 16L-4 14Z M4 3L1 12L4 7Z',a.slug==='ainaz'?'#6339243a':'#12091d48');
                line('M4 3L3.4 11M-3.6 4Q-2 9 .4 12.3',a.denim?rim:'#e3ae932f',.57);
                if(p.rear&&!a.shorts&&p.frontal) {
                    path('M-2.63 3.46H3.44V8.21L.17 9.04L-2.68 8.33Z',a.pants,seam,.62);
                    line('M-2.22 4.42H2.96M-1.8 6.18L.37 7.01L2.4 6.21',rim,.47);
                } else if(a.denim||loose) {
                    wash('M-4.9 .05Q-2 2.63 4 2.76L.94 3.27L4.32 4.97L-2 3.36L-3.56 7.58Z',seam);
                    line('M2.96 1.68L1.37 3.79M3.08 4.35L3.34 6.77',rim,.46);
                }
                if(a.cargo && (!p.rear || !p.frontal)) {
                    path('M-.7 5H5V12L.26 13Z',cloth(4,a.pants),ink,.72);
                    path('M-1 4.66H5L4.62 7.38L-.8 7.11Z','#b38b69',ink,.68);
                    line('M1.17 8L1.91 12.1M.06 5.35H4.2',rim);
                }
                if(!p.rear && (a.slug==='elaheh'||a.slug==='yalda')) {
                    const distress=a.slug==='yalda'?'#ccb6a4a8':'#dbb5afae';
                    line(sign===1?'M-.15 8H3M1 9.36H3':'M-2.7 6H2M-2 7.25H.26M-2 8.4H-.8',distress,.86);
                    line(sign===1?'M.59 7.5V9M1.77 9V10.3':'M-1.3 5.62V8.99M.8 5.61V6.71',distress,.46);
                }
                if(a.shorts) {
                    wash('M-5 4L-2 7 1 6 3 8 0 12 -3 10 -5 12ZM2 0H5V3H4L2 5Z','#483622');
                    wash('M-.6 8.03L3.2 6 5 9.11 1.2 11 -2 10Z M-5 3L-3 1 0 2 -2 5Z','#af9054');
                    line('M-4 15Q0 16 4 15',ink,1.14);
                    path('M1.1 5.5H4.9V12.03H1.29Z','#72604395',seam,.64);
                    line('M1.47 7.7L3.67 8.56L4.94 7.8',ink,.57);
                }
            } else {
                trouserFolds(box,box.cut);
                if(a.denim) line('M3.7 2L4.16 14M3.08 2.11L3.54 13.97','#e6c19a80',.49);
                if(loose||flare) {
                    ctx.translate(-.4,p.hem*1.1);
                    wash('M4.65 3.58L.58 8.81L1.31 7.56L-3.49 11.22L-1.05 7.11L-3.75 9.21L-.36 4.61L-.6 6.83Z','#fee1c11f');
                    line('M-3.98 8.49Q-.32 6.76 .4 5.46',rim,.53);
                }
            }
            ctx.restore();
        },true);
    }
    shoe(box,a,p,row,far,boot);
    if(!a.shorts&&!a.skirt) at(cuff,boot ? boot.cuffPitch : angle(knee,ankle),()=>{
        const hem=box.cut.folds;
        ctx.scale(width/5*fold,1);
        ctx.translate(0,boot?-1.37:-.07);
        if (!boot) ctx.rotate((loose?.12:.044)*p.hem*sign);
        if (hem==='roll'||hem==='canvas') {
            path('M-5.22 -2.53Q-.61 -1.17 5.08 -2.34L5.35 2.29Q.1 3.8 -5.29 2.17Z',cloth(5,a.pants),ink,.82);
            line('M-4.54 -1.14Q.16 -.03 4.4 -1.11M-4.61 1.14Q-2.1 2.1 .9 1.87',rim,.65);
            line('M3.59 -1.92V2.07',seam,1.02);
        } else if(loose) {
            path('M-4.76 -5.5L-5.67 -3.8L-4.88 -2.02L-5.58 .5L-4.68 2.44Q-.7 3.73 4.54 2.04L5.33 -.4L4.68 -2L5.31 -3.41L4.68 -5.28',cloth(5,a.pants),ink,.84);
            if(a.plaid) {
                line('M-3 -5V2M.9 -5V2M-4.6 -3.3H4.3M-4.44 .66H4.7','#24102cc0',2.15);
            }
            wash('M-5.17 -3.04Q-.5 -1.85 4.72 -4.7L1.82 -2.61L4.83 -2L-3 -.3L-.5 -1.78Z',seam);
            line('M-4.25 -2.82L-2.35 -2.34M.26 -1.23L3.4 -2.2M-3.8 1.52L-.62 1.83',rim,.55);
        } else {
            path(flare?'M-4.2 -5.66L-5.65 2.6Q-1 3.64 5.45 2.4L4.57 -5.62'
                :'M-4.9 -4.53L-5.2 1.6Q-.2 3.32 5.03 1.74L4.67 -4.78',cloth(5,a.pants),ink,.8);
            line(flare?'M-5 1.5Q-.46 2.17 4 .97M2.11 -4.2L2.97 -.63'
                :'M-4.37 .7Q.25 1.98 4.5 .6M-1 -3.67L-1.6 -.63',rim,.54);
        }
    });
}
