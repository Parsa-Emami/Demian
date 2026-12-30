import { followsHelia } from './motion-family.mjs';
import { eyelidClosure } from '../../resources/js/game/rendering2d/ClassicActing.js';

const lips = {
    negar:[95,95,119,95,132,96,9],
    mojtaba:[84,114,106,111,133,112,12],
    rez:[84,116,104,115,127,116,10],
    zohre:[85,101,109,102,131,102,9],
    sinoo:[82,119,110,120,133,121,8],
    matin:[79,103,121,102,143,103,16],
    pezhman:[85,113,102,112,133,111,15],
    darya:[94,113,96,112,130,113,8],
    arsal:[80,136,109,135,132,137,8],
    ainaz:[82,107,111,106,123,105,9],
    amin:[86,129,114,129,136,128,14],
    amirreza:[85,114,110,113,136,115,12],
    dandelox:[92,111,108,111,137,112,8],
    elaheh:[87,106,108,106,135,106,8],
    hanna:[86,94,100,94,130,94,8],
    hossein:[102,133,112,133,134,132,9],
    iman:[88,126,112,125,133,126,14],
    kiana:[91,89,108,89,126,89,7],
    marjan:[89,112,109,112,137,111,10],
    mobina:[87,104,107,104,133,105,9],
    mohana:[86,100,104,101,132,101,9],
    mori:[90,117,108,116,138,117,11],
    sadro:[86,120,107,118,136,119,9],
    setayesh:[81,103,100,103,122,103,9],
    tiam:[86,93,106,93,135,93,9],
    uzudi:[86,121,114,121,132,121,7],
    yalda:[90,107,115,107,136,107,10],
};
const shades = {
    hanna:[[68,78,13],[104,78,13]],
    hossein:[[78,103,14],[123,103,14]],
};
const glasses = new Set(['mojtaba','pezhman','mori','mohana','tiam']);
const silent = new Set(['uzudi','arsal','sinoo']);
const bright = new Set(['matin','iman','mojtaba','pezhman']);
const unit = value=>Math.max(0,Math.min(1,value));
const spring = t=>Math.sin(t*10)*Math.pow(1-t,2);
const tau = Math.PI*2;

const contacts = {
    'light-1':[5/16,8/16], 'light-2':[5/16,8/16], 'light-3':[8/24,12/24],
    heavy:[10/28,14/28], counter:[4/20,8/20], special:[10/34,16/34], 'jump-attack':[6/24,12/24],
    charged:[.6,.72], ultimate:[.43,.57], 'downward-attack':[.22,.39],
};
export function strikeWindow(action) {
    return contacts[action] ?? (/^arena-(jab|cross|power|aerial|vertical|backward)$/.test(action)?[.44,.61]:null);
}

export function accent(a,p) {
    const t=unit(p.progress??0);
    const action=p.actionKey??p.action;
    const contact=strikeWindow(action);
    const phase=t*tau;
    const walking=p.stepping || /^combat-(walk|run)$/.test(action);
    const settling=/^(hard-landing|land|landing|obstacle-hit|stumble|slide-exit|block-reaction)/.test(action);
    const idle=p.standing || /^(combat-idle|guard-idle|crawl-idle)$/.test(action);
    const light=a.sleeve<.61 || a.plaid;
    const drag=a.skirt?.95:a.hood?.82:a.jacket?.73:a.rib?.66:light?.35:.49;
    const force=p.still?0:contact?t<contact[0]?-.58*Math.sin(Math.PI*t/contact[0]):1.5*spring((t-contact[0])/(1-contact[0]))
        :settling||p.mood==='hurt'?1.5*spring(t):0;
    const lift=p.still?0:idle?.52*Math.sin(phase):walking?.58*Math.sin(phase*2-drag):.36*Math.sin(phase);
    const hem=p.still?0:lift+.52*p.fabric+.56*force;
    const sway=p.still?0:.75*p.swing+.72*force+Math.sin(phase-drag)*(walking?.48:idle?.16:.26);
    const shine=p.still?0:Math.pow(Math.max(0,Math.cos(phase-1.6)),4);
    if (followsHelia(a.slug)) {
        return { ...p, hem, sway, lift, shine, force, eyeClosure:eyelidClosure(p),
            hair:p.still?0:p.hair, swing:p.still?0:p.swing, fabric:p.still?0:p.fabric };
    }
    return { ...p, hem, sway, lift, shine, force,
        hair:p.still?0:p.hair+.38*sway+.37*force,
        swing:sway, fabric:hem };
}

function mouth(box,a,p) {
    if(p.rear||!p.mood||silent.has(a.slug)) return;
    const {at,ctx,path,line,wash}=box;
    const points=lips[a.slug];
    const slot=Math.min(p.facing,8-p.facing);
    const x=points[slot*2], y=points[slot*2+1];
    const width=points[6]*(slot===2?.54:slot===1?.83:1);
    const teeth=bright.has(a.slug);
    at([p.facing>4?167-x:x,y],0,()=>{
        ctx.scale(width,Math.min(width,10));
        if(p.mood==='win') {
            ctx.scale(1,.84+p.lift*.21);
            path('M-1.03 -.24Q0 .09 1.03 -.24Q.79 .82 .01 .79Q-.79 .77 -1.03 -.24Z','#782732','#501e23',.16);
            wash('M-.85 -.12Q0 .12 .85 -.12L.64 .18Q-.08 .39 -.68 .15Z','#fff2dd');
            wash('M-.5 .49Q0 .24 .5 .5Q-.07 .88 -.5 .49Z','#fe8f89');
        } else if(p.mood==='hurt'||teeth) {
            path('M-1 .08Q-.17 -.57 .99 .05L.83 .37Q.03 .2 -.81 .4Z','#fff2dc','#622029',.16);
        } else {
            wash('M-1.12 -.23H1.12V.41H-1.12Z',a.skin+'ce');
            line('M-.76 .22Q.09 -.21 .78 .21','#6c2e20',.19);
        }
    });
}

function eyelid(ctx, closure, skin, glass) {
    ctx.save();
    ctx.globalAlpha *= unit(closure * 5);
    ctx.beginPath();
    ctx.ellipse(0, 0, glass ? 1 : 1.2, glass ? .96 : 1.11, 0, 0, tau);
    ctx.clip();
    const top = (-6 + 7 * closure) / 11;
    const arc = (-18 + 25 * closure) / 11;
    const lower = (13 - 12 * closure) / 11;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-1.25, top - .09);
    ctx.quadraticCurveTo(0, arc, 1.25, top);
    ctx.lineTo(1.25, -1.2);
    ctx.lineTo(-1.25, -1.2);
    ctx.closePath();
    ctx.moveTo(-1.25, lower);
    ctx.quadraticCurveTo(0, lower + .55, 1.25, lower);
    ctx.lineTo(1.25, 1.2);
    ctx.lineTo(-1.25, 1.2);
    ctx.fill();
    ctx.fillStyle = '#28141c';
    ctx.beginPath();
    ctx.moveTo(-1.14, top - .22);
    ctx.quadraticCurveTo(-.25, arc - .22, 1, top);
    ctx.quadraticCurveTo(-.33, arc + .33, -1.14, top + .08);
    ctx.fill();
    ctx.restore();
}

export function acting(box,a,p) {
    if(p.rear) return;
    const {ctx,at,line,dot}=box;
    const dark=shades[a.slug];
    const glass=dark||glasses.has(a.slug);
    const eyes=a.lids[p.facing];
    const shared=p.eyeClosure!==undefined;
    const closure=shared?p.eyeClosure:eyelidClosure(p);
    const focus=!p.still&&!p.mood&&(strikeWindow(p.actionKey??p.action) || /^(dash|sprint|skid|sprint-start)$/.test(p.action));
    for (const [x,y,r,skin] of eyes) at([x,y],0,()=>{
        ctx.scale(r,r);
        if (!p.mood) {
            if (shared) {
                if (closure<.55) dot(-.22+.072*p.hair,-.26-.061*unit(p.flutter??0),.135,'#fffbeadf');
                if (closure>0 && closure<.95) eyelid(ctx,closure,skin,glass);
            } else if (focus || (closure>0&&closure<.95)) {
                const flip=eyes.length===1?p.side:x===eyes[0][0]?1:-1;
                ctx.save();
                ctx.scale(flip,1);
                const drop=focus?.38+.15*p.force:closure;
                ctx.translate(0,-.83+drop*.86);
                line('M-.83 -.21Q-.1 -.42 .91 .12','#281317',.28);
                ctx.restore();
            }
            if(!shared&&(!p.blink||p.still)&&closure<.55) dot(-.22,-.26,.105+.096*p.shine,'#fff6dfcf');
        } else if (p.mood==='loss'&&!p.still) {
            const fall=unit((p.progress-.25)*2);
            if(fall>0) {
                ctx.globalAlpha*=Math.sin(fall*Math.PI);
                dot(.2,.35+fall*.66,.23,'#96cdfa','#f7ffff');
            }
        }
        if(glass&&p.shine>.05) {
            ctx.globalAlpha*=.7*p.shine;
            line('M-.65 -.06L-.23 -.66M-.23 -.27L-.02 -.55','#fff3dc',.14);
        }
    });
    if (dark&&p.frontal) for(const [x,y,r] of dark) at([x,y],0,()=>{
        ctx.scale(r,r);
        ctx.translate(.54*p.lift,0);
        ctx.globalAlpha*=.32+.54*p.shine;
        line('M-.6 .19L-.08 -.56M-.23 .35L.04 -.05','#ffdfb6',.18);
    });
    mouth(box,a,p);
}
