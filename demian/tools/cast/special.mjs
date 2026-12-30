import { strikeWindow } from './acting.mjs';
import { sole } from './poses.mjs';
import { outline } from './cloth.mjs';

const tau = Math.PI * 2;
const clamp01 = value => Math.max(0, Math.min(1, value));
const phase = p => p.still ? 0 : (p.progress ?? (p.phase ?? 0) / 16) * tau;
const victory = /^(win|victory|record-break|celebrate)$/;

const ink = '#241529';
const gold = '#ffcb58';
const cream = '#fff6db';
const rose = '#fb4886';

function draw(c, d, fill, edge, width = .6) {
    const path = outline(d);
    if (fill) {
        c.fillStyle = fill;
        c.fill(path);
    }
    if (edge) {
        c.strokeStyle = edge;
        c.lineWidth = width;
        c.stroke(path);
    }
}

function oval(c,x,y,rx,ry,fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x,y,rx,ry,0,0,tau);
    c.fill();
}

function stamp(c,x,y,r,sx,sy,d,fill,edge,width) {
    c.save();
    c.translate(x,y);
    c.rotate(r);
    c.scale(sx,sy);
    draw(c,d,fill,edge,width);
    c.restore();
}

function gradient(c,y,height,colors) {
    const shade = c.createLinearGradient(0,y,0,y+height);
    for (let i=0;i<colors.length;i++) shade.addColorStop(i/(colors.length-1),colors[i]);
    return shade;
}

function halo(c,x,y,r,color) {
    const light = c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,color);
    light.addColorStop(1,color.slice(0,7)+'00');
    oval(c,x,y,r,r,light);
}

const spark = 'M0 -1.5Q.16 -.14 1 0Q.18 .08 0 1.5Q-.14 .14 -1 0Q-.08 -.22 0 -1.5Z';
const heart = 'M0 1C-2 -.4 -.65 -1.54 0 -.58C.66 -1.54 2 -.4 0 1Z';
const flame = 'M0 2C-6 2 -5 -4 -3 -5Q-4 -1 -2 -1C-4 -7 2 -6 -1 -12C5 -8 -.4 -4 1 -3Q2 -6 4 -5C2 -3 6 .5 0 2Z';
const wick = 'M-2 .4Q-4 -1 -3 -3Q-3 -1 -1 -1Q-.4 -4 .6 -5C-1 0 3 -3 1 -6C5 -2 1 2 -2 .4Z';

function fire(c,x,y,rotation,width,h,t) {
    c.save();
    c.translate(x,y);
    c.rotate(rotation);
    c.scale(width,h);
    c.transform(1,0,Math.sin(t)*.12,1,0,0);
    draw(c,flame,'#ff4328','#ffc259',.64);
    stamp(c,.1,0,.03,.77,.82,flame,'#ffb416');
    draw(c,wick,'#fffed0','#ffe444',.4);
    c.restore();
}

const plumage = {
    ember: { mid:['#32103c','#641146','#bd1b46','#f44912','#ffce46'], deep:['#2d133b','#471334','#841050','#d52754','#ff834e'],
        edge:'#74113d', quill:'#ff962d', tip:'#fff9ad', crest:'#ff5213', lining:'#e72649', flash:'#ff933a' },
    raven: { mid:['#171423','#282332','#393445','#4d4657','#231e2d'], deep:['#14111e','#1b1924','#27212f','#272638','#181623'],
        edge:'#130e1d', quill:'#564c64', tip:'#bfb1bc', crest:'#514855', lining:'#3e3449', flash:'#8a7e98' },
    ivory: { mid:['#a995a1','#c4b8b2','#efddd1','#fffdf4','#fffffe'], deep:['#aea0a7','#cac2c1','#e1d8ce','#fae6d3','#ffe8cb'],
        edge:'#65545c', quill:'#debeac', tip:'#fffeef', crest:'#fffcf0', lining:'#f9edda', flash:'#fffae9' },
};
const vane = 'M0 0C-6 7 -4.9 15 -2.3 18L-2.7 17.7Q-2 21 1.1 24C.2 18 2 17 3.6 12L2.3 13Q5.5 4 0 0Z';
const barb = 'M-.3 1Q-3.1 8 1.1 23.8Q-.4 19 -.1 16L-1.6 12.5L-.4 14Q-2 7 -.3 1Z';
const glint = 'M-3 12Q-2.9 19 1.1 24Q.4 20.5 2.85 14Q1.1 16.6 .8 20Q-1.6 16 -3 12Z';
const mantle = 'M-1 -1C9 -1 8 -14 18 -15Q27 -17 29 -6Q24 -10 23 -6Q17 5 7 11Q0 10 -1 -1Z';
function vaneMount([x,y,tx,ty,w]) {
    const dx = tx-x, dy = ty-y;
    return [x,y,-Math.atan2(dx,dy),w,Math.hypot(dx,dy)/24];
}

const primaries = [
    [16,-9,18,51,1.55],[12,-5,12,38,1.32],[19,-11,29,39,1.47],[11,-4,10,26,1.1],
    [20,-12,34,26,1.42],[20,-13,37,12,1.18],[19,-13,30,-1,1.04],
].map(vaneMount);
const coverts = [
    [7,-2,9,24,1],[9,-4,16,30,1.16],[13,-7,22,32,1.15],[15,-10,28,26,1.05],[19,-11,30,15,1.07],
    [5,-1,7,13,.83],[9,-5,14,17,.92],[12,-9,21,16,1.01],[15,-11,25,9,.99],[18,-13,30,4,.85],
    [2,0,7,7,.72],[6,-3,13,7,.76],[9,-6,19,3,.75],[13,-10,24,-2,.68],[17,-13,27,-7,.71],
].map(vaneMount);

function feather(c,palette,hot,deep,shade) {
    draw(c,vane,shade,palette.edge,.63);
    draw(c,barb,palette.quill);
    draw(c,glint,deep ? palette.flash : palette.tip);
    if (hot && !deep) draw(c,'M-2.5 10Q-3.1 13 -1.6 16Q-2 14 -2.5 10Z','#ffca23');
    if (hot) draw(c,'M.9 22.8Q2.6 12 3 10.1',null,deep?'#ef4e75':'#ffe34b',.62);
}

const plumageTiles=new Map();
export function clearPlumage() {
    for (const tile of plumageTiles.values()) tile.width=tile.height=0;
    plumageTiles.clear();
}

function plumageTile(kind,deep) {
    const key=kind+Number(deep);
    if (!plumageTiles.has(key)) {
        const palette=plumage[kind];
        const tile=document.createElement('canvas');
        tile.width=28;
        tile.height=deep?98:76;
        const c=tile.getContext('2d');
        c.scale(tile.width/12,tile.height/28);
        c.translate(6,2);
        c.lineJoin=c.lineCap='round';
        feather(c,palette,kind==='ember',deep,gradient(c,0,24,deep?palette.deep:palette.mid));
        plumageTiles.set(key,tile);
    }
    return plumageTiles.get(key);
}

function wing(c,kind,time,spread,air) {
    const palette = plumage[kind];
    const hot = kind === 'ember';
    const {a,b,c:skew,d}=c.getTransform();
    const stampable=Math.max(a*a+b*b,skew*skew+d*d)<=1.3**2 && c.globalAlpha===1
        && c.globalCompositeOperation==='source-over' && !c.shadowBlur && !c.shadowOffsetX && !c.shadowOffsetY
        && (!c.filter || c.filter==='none');
    if (stampable) {
        c.imageSmoothingEnabled=true;
        c.imageSmoothingQuality='high';
    }
    if (hot) {
        halo(c,18,-8,26,'#ff852a80');
        halo(c,19,19,30,'#ff433054');
    }
    const feathers = (rows,deep) => {
        const tile=stampable && plumageTile(kind,deep);
        const shade=!tile && gradient(c,0,24,deep?palette.deep:palette.mid);
        for (const [x,y,angle,w,h] of rows) {
            const sweep = air * (deep ? .37 : .17) + .043*Math.sin(time-x*.14);
            c.save();
            c.translate(x,y);
            c.rotate(angle - sweep*spread);
            c.scale(w,h);
            if (tile) c.drawImage(tile,-6,-2,12,28);
            else feather(c,palette,hot,deep,shade);
            c.restore();
        }
    };
    feathers(primaries,true);
    draw(c,mantle,palette.lining,palette.edge,1.2);
    feathers(coverts,false);
    draw(c,'M0 -1C9 0 8 -15 18 -15Q26 -16 29 -6C18 -17 15 3 0 1Z',palette.crest,palette.edge,.5);
    draw(c,'M.6 -1C12 -1 8 -20 25 -12C13 -16 12 -.1 .6 -.2Z',palette.tip);
    draw(c,'M1 0Q7 .7 11 -3M11 -5Q16 -9 19 -9',null,palette.flash,.87);
    if (!hot) return;
    fire(c,19,-14,-.27,1.41,1.19+.12*Math.sin(time),time);
    draw(c,'M19 -14Q24 -22 18 -25Q25 -22 21 -18Q27 -22 28 -19Q25 -21 19 -14Z','#ff9820',cream,.37);
    draw(c,'M12 -13C19 -19 11 -23 15 -27C14 -21 21 -22 14 -13Z','#ff6332',gold,.52);
    fire(c,24,-12,.27,.54,.67+.1*Math.cos(time),time+1);
    fire(c,10,-8,-.72,.47,.68+.13*Math.cos(time),time+.2);
    draw(c,'M0 -1C12 -.7 12 -23 28 -10Q23 -14 19 -13C14 -11 9 2 0 -.3Z','#fff498');
    if (!spread) return;
    stamp(c,24,29,.28,.66,1.11,flame,'#ed3553','#ffc857',.7);
    stamp(c,17,43,.22,.52,.7,flame,'#ff6332',gold,.67);
    for (let i=0;i<5;i++) {
        const y = 31-i*13;
        const x = (i === 0 || i === 4 ? 29 : 38) + Math.cos(time+i)*1.3;
        const r = .55+.26*Math.sin(time*2+i);
        stamp(c,x,y+1.4*Math.cos(time+i),.34,r,1.7*r,spark,'#ffca46','#ff5436',.4);
    }
}

function ground(p) {
    return p.groundY ?? (p.runner || p.y ? -p.y : Math.max(sole(p.legs[0]),sole(p.legs[1])));
}

function wings(c,kind,p) {
    const side = p.view === 'e', slant = p.view.length === 2;
    const action = p.actionKey ?? p.action;
    const angle = p.angle;
    const rootX = p.collar[0] - 6*Math.sin(angle) - (side?7:slant?4:0)*Math.cos(angle);
    const rootY = p.collar[1] + 6*Math.cos(angle) - (side?7:slant?4:0)*Math.sin(angle);
    const clearance = ground(p) - rootY;
    const fold = clamp01((48-clearance)/30);
    const tuck = clamp01((22-clearance)/14);
    const t = phase(p) * (p.stepping ? 2 : 1);
    const air = p.inFlight || /^(jump|takeoff|fall|hover|hop|jump-attack|air-dash)$/.test(action);
    const moving = p.stepping || /^(dash|slide|crawl|combat-run|combat-walk)/.test(action);
    const lift = p.still ? 0 : (air?.46:moving?.19:.06) * (1+.64*Math.sin(t)) + .07*(p.flutter??0);
    const width = kind === 'ember' ? .94 : kind === 'ivory' ? .9 : .77;
    const height = kind === 'ember' ? 1 : kind === 'ivory' ? .81 : .93;
    c.save();
    c.translate(rootX,rootY);
    for (const sign of [1,-1]) {
        const far = sign===1 && (side || slant);
        const dir = side?-1:sign;
        const dx = side?0:4.7;
        c.save();
        c.translate(dx*sign,far?-2:0);
        c.scale(dir,1);
        c.rotate(-(lift + fold*.68 + tuck*.38 + (side ? .16 + .28*Math.max(0,angle) : 0)) + (far&&side ? -.19 : 0));
        c.scale(width*(far?(side?.86:.62):1),height*(1-fold*.43)*(far?.87:1));
        wing(c,kind,t + (far?.46:0),p.still?0:1,lift);
        c.restore();
    }
    c.restore();
}

function fists(c,p,row) {
    const [x,y] = row[4];
    const t = phase(p)*2 + row[1];
    const flow = (p.stepping && !p.frontal ? -.32 : 0) - .32*(p.force??0);
    c.save();
    c.translate(x,y);
    halo(c,0,-1,12,'#ffac3394');
    if (row[1]<0) c.scale(-1,1);
    fire(c,-3,1,-.38+flow,.61,.8+.12*Math.sin(t),t);
    fire(c,3,1,.29+flow,.68,1.25+.15*Math.cos(t),t+1);
    draw(c,'M-4 -1Q-1 5 3 -2Q5 4 0 4Q-5 5 -4 -1Z','#ffe340','#ff4b11',.64);
    draw(c,'M-3 .8Q-1 4 3 .1',null,'#fffbd9',.77);
    if (!p.still) {
        stamp(c,-6,-10-Math.sin(t)*2,.1,.76,1.4,spark,'#ffa126');
        stamp(c,5,-15-Math.cos(t),.4,.61,.92,spark,'#ffdf67','#f4510f',.45);
    }
    c.restore();
}

function cat(c,p,tuxedo) {
    const t = phase(p), action = p.actionKey ?? p.action;
    const airborne = /^(jump|takeoff|fall|hover|hop|air-dash|downward-attack)/.test(action);
    const step = airborne || p.stepping || /^(combat-walk|combat-run|crawl|dash|slide|start|run|sprint|land)/.test(action);
    const progress = p.progress ?? 0;
    const arc = !airborne || p.still ? 0 : action==='takeoff' ? progress : action==='fall' ? 1-progress
        : action==='hop' ? Math.sin(progress*Math.PI) : 1;
    const moving = !p.still && !!step;
    const profile = p.view==='e';
    const rear = p.view==='n';
    const breeze = p.still?0:Math.sin(t);
    const bob = moving ? -1.65*breeze*breeze : -.29*breeze;
    const reach = moving ? Math.cos(t)*4.3 : 0;
    const fur = tuxedo?'#65554e':'#382b39';
    const shade = tuxedo?'#3e3434':'#211827';
    const rim = tuxedo?'#aa917b':'#a37875';
    const paw = tuxedo?'#fff5df':'#403141';
    const skin = tuxedo?'#ffa393':'#cd776a';
    const eyes = tuxedo?'#cdd452':'#ffb928';
    c.save();
    const distance = p.frontal ? 35 : profile ? 51 : 43;
    const crouch = clamp01((43-ground(p)+p.collar[1])/20);
    c.translate(-distance - 4*crouch - p.x*p.side,ground(p));
    if (!p.runner || !airborne) oval(c,0,.2,12-arc*3,1.8-arc*.4,'#180f2e53');
    if (arc) {
        c.translate(0,-arc*(6+1.5*breeze));
        c.rotate(arc*(action==='takeoff'?-.24:action==='fall'?.17:-.12));
    }
    c.scale(.97,.97);
    c.save();
    c.translate(step?-6:-3,-5+bob);
    c.rotate(.18*breeze);
    const tail = step?'M0 0C-9 0 -12 -8 -9 -12Q-7 -14 -6.5 -11C-6 -15 -10 -14 -12 -11Q-16 -2 -5 2L0 3Z':
        'M0 4Q-9 5 -10 -3C-11 -7 -7 -13 -6 -9C-4 -6 -10 -5 -7 0Q-5 2 0 1Z';
    draw(c,tail,fur,ink,.96);
    draw(c,step?'M-10 -2Q-13 -6 -11 -10':'M-9 -3Q-9 -8 -7.5 -8',null,rim,.74);
    c.restore();
    if (step) {
        for (const sign of [-1,1]) {
            for (const fore of [-1,1]) {
                const end = sign*fore;
                const flex = Math.max(arc,breeze*end);
                const x = fore*5, length = 6 - bob - 3.2*flex;
                const dx = end*reach*(1-arc) + arc*fore*(3+1.5*sign);
                const size = Math.hypot(dx,length);
                c.save();
                c.translate(x,-6+bob);
                c.rotate(-Math.atan2(dx,length));
                c.scale(1,size/6);
                draw(c,fore>0?'M-1 0Q-2 2 -1 5L1.3 5L1.5 0Z':'M-2 0Q0 3 -2 5L0 5Q2 3 2 0Z',sign<0?shade:fur,ink,.8);
                oval(c,fore>0?.5:-.5,5,1.9,1,sign<0?shade:paw);
                c.restore();
            }
        }
        c.translate(0,bob);
        draw(c,'M-7 -4C-12 -14 1 -11 4 -12L7 -15Q11 -12 7 -4Q5 -7 1 -6Q-3 -7 -7 -4Z',fur,ink,.95);
        draw(c,'M-7 -9Q-4 -11 1 -10',null,rim,.72);
        c.translate(profile?7:4,-15);
    } else {
        draw(c,'M-5 -2Q-9 -7 -4 -9L-3 -15L4 -15Q7 -9 6 -3C6 1 -4 1 -5 -2Z',gradient(c,-14,14,[shade,fur,shade]),ink,.88);
        draw(c,'M-5 -2Q-8 -7 -4 -7',null,rim,.68);
        if (!rear) {
            if (tuxedo) draw(c,'M-4 -11L-3 -9H-4L0 -5L4 -9L3 -9L4 -11Z',cream);
            for (const sign of [-1,1]) {
                stamp(c,sign*2,-1,0,sign,1,'M-1.6 -6L-1.3 0L1.5 0L1.9 -6',fur,ink,.67);
                oval(c,sign*2,-1.2,1.8,.99,paw);
                oval(c,sign*2,-1.7,.94,.18,tuxedo?'#fffcf0':rim);
            }
        }
        c.translate(profile?2:0,-16+bob);
    }
    c.rotate((moving?.063:.096)*breeze+(p.still?0:(p.force??0)*.13));
    if (!tuxedo) {
        draw(c,'M-4 4Q0 6 4 4L4 5.3Q0 7.3 -4 5.3Z','#af3279',ink,.35);
        if (!rear) {
            oval(c,profile?2:0,6.6,1.31,1.28,gold);
            oval(c,profile?2:0,6.6,.59,.65,'#743926');
        }
    }
    draw(c,'M-7 -.8L-6.7 -7Q-6 -8.7 -2.6 -4.7Q0 -5.3 2.6 -4.7Q6 -8.7 6.7 -7L7 -.8L7.8 1.8L6.6 1.6Q5 4.9 .1 4.9Q-5 4.9 -6.6 1.6L-7.8 1.8Z',gradient(c,-6,11,[shade,fur,shade]),ink,.88);
    draw(c,'M-6.3 -.5L-6.3 -6.7L-4.8 -4.9M-2 -4.3L-1 -4.5M-.4 -4.5Q1 -4.7 3 -4.2L5.8 -6.8',null,rim,.51);
    draw(c,'M-7 0L-7.6 1.6L-6.5 1.5Q-4.9 4.5 .2 4.9',null,rim,.48);
    if (!rear) {
        for (const side of [-1,1]) stamp(c,0,0,0,side,1,'M4 -4L6 -6.3L6 -2Z',skin);
        c.translate(profile?2.45:p.frontal?0:1,0);
        if (tuxedo) draw(c,'M0 -3L1.3 1L4 2Q3 4.7 0 4.7Q-3 4.7 -4 2L-1.5 1Z',cream);
        for (const side of [-1,1]) {
            const x = side*2.85;
            if (!(profile&&side>0)) {
                if (p.still || !p.blink) {
                    oval(c,x,-.36,1.86,2.38,ink);
                    oval(c,x,-.16,1.56,1.78,eyes);
                    oval(c,x+.2,-.37,.78,1.47,ink);
                    oval(c,x-.5,-1,.59,.59,'#fffef9');
                } else stamp(c,x,0,0,side,1,'M-1 .5Q0 -.8 1.5 0',null,ink,.88);
            }
            stamp(c,0,0,0,side,1,'M3.3 1.9L7.7 1.1M3.3 2.4L6.9 2.9',null,'#fcedd38f',.31);
        }
        draw(c,'M-.8 1.2H.8L0 2Z',skin);
        draw(c,'M-1.3 2.6Q-.4 3 0 2Q.5 3 1.3 2.6',null,tuxedo?ink:'#ad9394',.43);
    }
    c.restore();
}

function homayoun(c,p) {
    const t = phase(p);
    const [x,y] = p.arms.reduce((a,b)=>a[2][0]<b[2][0]?a:b)[2];
    c.save();
    c.translate(x-(p.frontal?5:7),y-2.7);
    c.rotate(.14*(p.follow??0)+.16*(p.sway??0));
    draw(c,'M4 3Q6 4 5 5M1 3Q3 4 2 5M-2 3Q0 5 -2 5',null,ink,.73);
    draw(c,'M-4 2C-6 -.8 -2 -4 1 -3Q6 -3 5 2Q2 5 -4 2Z','#90402e',ink,.79);
    draw(c,'M-3.5 .2Q-3.4 -1 0 -1.9',null,'#f7894b',.64);
    for (const sign of [-1,1]) {
        stamp(c,1,-1,.1*Math.sin(t+sign),sign,1,'M0 0Q4 -6 6 -4',null,ink,.64);
        oval(c,1.6+sign*1.65,-.25,1.55,1.91,cream);
        oval(c,2+sign*1.65,-.17,.9,1.34,ink);
        oval(c,2+sign*1.65,-.91,.37,.38,cream);
    }
    draw(c,'M.9 1.7Q2 3 3 1.8',null,ink,.42);
    c.restore();
}

function paw(c,x,y,size,color) {
    c.save();
    c.translate(x,y);
    c.rotate(-.27);
    c.scale(size,size);
    draw(c,'M-3.5 2Q0 -4.7 3.5 2Q5 6 0 4Q-5 6 -3.5 2Z',color,cream,.46);
    for (const sign of [-1,1]) {
        oval(c,sign*1.7,-2.8,1.3,1.98,color);
        oval(c,sign*4.5,-.75,1.1,1.61,color);
        oval(c,sign*1.7,-3.6,.47,.54,cream);
    }
    c.restore();
}

function bloom(c,x,y,size,color,rotation) {
    c.save();
    c.translate(x,y);
    c.scale(size,size);
    c.rotate(rotation);
    for (let i=0;i<5;i++) {
        c.rotate(tau/5);
        oval(c,0,-.7,.58,.72,color);
    }
    oval(c,0,0,.51,.51,cream);
    c.restore();
}

function coffee(c,slug,t) {
    c.save();
    const splash = slug==='pezhman';
    c.translate(slug==='elaheh'?15:11,-2);
    c.rotate(splash?-.16:0);
    draw(c,'M-5 -3Q-11 -5 -8 2Q-7 4 -4 3',null,ink,3.54);
    draw(c,'M-5 -3Q-11 -5 -8 2Q-7 4 -4 3',null,cream,2.1);
    draw(c,'M-6 -5Q0 -7 6 -5L5 5Q0 7 -5 5Z',gradient(c,-5,11,['#fffef7','#fff5dc','#eab799']),ink,1);
    oval(c,0,-4.55,5.25,.84,'#753423');
    stamp(c,.1,.77,0,2.74,2.77,heart,splash?'#c16b2d':'#ed477d','#92374e',.24);
    if (splash) {
        c.rotate(-.09*Math.sin(t));
        draw(c,'M-3 -5C4 -7 4 -20 17 -13Q7 -16 8 -11L17 -8Q12 -9 7 -7Q9 -12 4 -8L2 -5Z','#b7642d','#813b1e',.48);
        draw(c,'M2 -9Q8 -17 13 -14M6 -11L9 -10',null,'#ffd578',.88);
        oval(c,18,-10,1.16,.85,'#d67531');
        oval(c,11,-18,.92,.72,'#b85521');
    } else {
        for (const side of [-1,1]) {
            stamp(c,side*2,-6.8,.12*Math.sin(t+side),side,.94,'M0 0C3 -5 -4 -4 1 -11',null,'#fff0cfd3',1.2);
        }
    }
    c.restore();
}

function spirit(c,t) {
    draw(c,'M2 0Q15 -4 13 -11Q21 0 8 2Q14 2 17 6Q10 1 2 1Z','#ba5afb');
    c.save();
    c.translate(19,1.6*Math.sin(t));
    halo(c,0,0,17,'#d55cffd6');
    c.rotate(-.16);
    draw(c,'M-4 -5C-1 -8 -2 -12 -3 -12Q4 -11 4 -6L8 -9Q11 -2 6 1Q6 6 0 7Q-8 7 -7 -1Q-11 -6 -8 -8Z',gradient(c,-11,19,['#fbabff','#b44af9','#491776','#dc43e1']),'#f8a5ff',.82);
    draw(c,'M-6 -1Q-2 -7 5 -2Q8 4 0 5Q-4 5 -6 -1Z','#32104a');
    draw(c,'M-4 -1L-1 0Q-2 2 -4 -1M1 0L4 -1Q2 2 1 0',cream,cream,.45);
    draw(c,'M-1 2Q.5 3.8 2 1.7',null,'#ffb3eb',.52);
    c.restore();
}

function tome(c,t) {
    c.save();
    c.translate(14,11+Math.sin(t)*1.3);
    c.rotate(.14);
    draw(c,'M-10 -6Q-4 -7 0 -4Q4 -7 10 -6L8 5L0 8L-11 5Z','#533165',gold,1.2);
    draw(c,'M-8 -5Q-4 -5 0 -3Q4 -5 9 -5L7 3L0 6L-10 4Z',null,gold,.46);
    draw(c,'M-10 -6Q-7 -10 0 -6Q4 -10 10 -6Q4 -7 0 -4Q-5 -7 -10 -6Z',cream,ink,.6);
    draw(c,'M0 -4V7',null,gold,.76);
    stamp(c,4.2,-.25,.18,2,2,spark,gold);
    c.restore();
    halo(c,15,-9,16,'#fc5df784');
    draw(c,'M6 -7C16 -30 37 2 12 -1C33 -4 13 -24 6 -7Z','#ee75fa','#ffdeff',.8);
    stamp(c,14,-8,t*.25,2,2,spark,cream);
}

function idea(c,t) {
    halo(c,0,-1,18,'#ffb91dcd');
    draw(c,'M-3 5C-3 2 -8 0 -5 -6C-2 -12 9 -8 6 -1Q4 1 3 5Z',gradient(c,-9,14,[cream,'#ffe841','#ffac17']),'#a44916',.92);
    draw(c,'M-1 4L-1 -1L-3 -3L0 -2L3 -3L1 -1L1 4',null,'#f6881c',.85);
    draw(c,'M-3 4H3L2 8H-2Z','#918693',ink,.73);
    draw(c,'M-2 5H2M-2 6.7H1',null,cream,.72);
    for (let i=-2;i<=2;i++) stamp(c,0,0,i*.73,.8,1+Math.sin(t+i)*.04,'M0 -11V-14',null,'#ffc635',1.3);
}

function trinket(c,slug,t) {
    switch (slug) {
    case 'ainaz':
        for(const sign of [-1,1]) {
            stamp(c,8,0,.33*Math.sin(t),1,sign,'M0 0Q15 -16 19 -4Q17 -8 13 -7Q9 -5 0 0Z','#f4be77',cream,.62);
        }
        stamp(c,18,0,t,3.8,4.6,spark,cream,gold,.34);
        break;
    case 'amin':
        for(let i=0;i<3;i++) stamp(c,14,0,.23*t+i*tau/3,1,1,'M0 -1Q12 -4 5 -10Q17 -4 0 -1Z','#58f3d9',cream,.71);
        stamp(c,14,0,.22*t,2.4,2.42,spark,cream);
        break;
    case 'amirreza':
        stamp(c,16,-3,.29*t,1,1,'M0 -9L2.51 -3.2L9 -2.72L4 1.24L5.7 8.44L0 4.5L-5.7 8.44L-4 1.24L-9 -2.72L-2.51 -3.2Z',cream,gold,1);
        stamp(c,15,-3,-.24*t,2.73,2.26,spark,gold);
        break;
    case 'hanna':
        stamp(c,15,-1,.42*t,1,1,'M0 -9L8 0L0 9L-8 0ZM0 -5L-4 0L0 5L4 0Z','#fdc765',cream,.78);
        stamp(c,21,-8,0,1.8,2,spark,cream);
        break;
    case 'kiana':
        stamp(c,13,0,.22*t,1,1,'M-5 -10C10 -9 12 7 -6 11C15 12 17 -8 -5 -10Z','#b340cd','#ff97e0',1.2);
        for(let i=0;i<3;i++)stamp(c,17-i*5,Math.sin(t+i)*4,.16*t,1.42,1.27,spark,'#ffb6e2');
        break;
    case 'zohre':
        for(const sign of [-1,1]) stamp(c,12+5*sign,-5+sign*3,-.31*sign+.15*t,3.5,3.5,heart,rose,cream,.21);
        break;
    case 'tiam':
        coffee(c,slug,t);
        stamp(c,22,-9,.35,3.3,3.1,heart,rose,cream,.26);
        break;
    case 'matin':
    case 'sadro':
        for(let i=0;i<3;i++)stamp(c,4,i*3-5,.12*t+.19*i,1,.71,'M1 0Q16 0 20 -8Q20 1 1 0Z',gold,cream,.65);
        break;
    case 'arsal':
    case 'rez':
        c.save();
        c.rotate(.2+.27*Math.sin(t));
        draw(c,'M2 -1L20 -3L25 0L20 3L2 1Z','#962534',ink,.69);
        draw(c,'M4 -.9L6 1.2L9 -1.3L12 1.7L15 -1.9L19 2.4L22 -1.7M7 1L11 -1L15 1L18 -2',null,gold,.87);
        c.restore();
        break;
    case 'iman':
        draw(c,'M2 0H19',null,'#9b93a5',3);
        for (const i of [4,7,14,17]) {
            const h = i===4||i===17?.84:1;
            stamp(c,i,0,0,1,h,'M-1 -7Q-3 0 -1 7H1Q2 0 1 -7Z','#3e3a44',gold,.67);
        }
        break;
    case 'hossein':
        draw(c,'M1 0Q12 -6 3 -18L-8 0L3 18Q12 6 1 0M-8 0H22',null,gold,1);
        draw(c,'M19 -2L26 0L19 2Z',cream,gold,.47);
        break;
    case 'yalda':
        c.translate(14,0);
        draw(c,'M-7 -10H7V10H-7Z','#193251','#5eeeff',1.06);
        draw(c,'M-5 -7H5V6H-5ZM-3 -4H3M-3 -1H1M-3 2H3',null,'#55e4ff',.81);
        oval(c,0,8,1,.6,cream);
        break;
    case 'setayesh':
        c.translate(14,0);
        c.rotate(t);
        draw(c,'M0 0C-4 -1 -2 -6 3 -4C8 -2 6 6 -2 6C-12 5 -10 -12 4 -9',null,rose,2.6);
        draw(c,'M0 0C-4 -1 -2 -6 3 -4C8 -2 6 6 -2 6C-12 5 -10 -12 4 -9',null,'#ffb3d4',.81);
        break;
    case 'sinoo':
        for (let i=0;i<3;i++) fire(c,13+i*4,3-i*5,.7+i*.36,.82,1.1,t+i);
        break;
    case 'uzudi':
        for (let i=0;i<3;i++) stamp(c,0,0,-1.2-i*.31,1,1.12,vane,'#241729','#998596',.77);
        break;
    case 'mobina':
    case 'mohana':
    case 'darya': paw(c,12,-8,1.34,rose); break;
    case 'negar':
        stamp(c,13,-4,.23,4,4,heart,rose,cream,.18);
        bloom(c,8,3,2,gold,t);
        bloom(c,18,-11,1.81,'#ff92ba',t);
        break;
    case 'marjan':
    case 'elaheh':
    case 'pezhman': coffee(c,slug,t); break;
    case 'dandelox': tome(c,t); break;
    case 'mojtaba': spirit(c,t); break;
    case 'mori':
        c.translate(16,-9);
        idea(c,t);
        break;
    }
}

const highlights = {
    ainaz:'#ffe9b6', amin:'#7befd6', amirreza:'#fff4ce', arsal:gold,
    dandelox:'#d88aff', darya:rose, elaheh:rose, hanna:'#f8c175',
    hossein:gold, iman:gold, kiana:'#ff56a7', marjan:'#ff9d74',
    matin:gold, mobina:rose, mohana:rose, mojtaba:'#cd72ff', mori:gold,
    negar:rose, pezhman:'#ff9c40', rez:gold, sadro:gold, setayesh:rose,
    sinoo:'#ff8224', tiam:'#ff58a4', uzudi:'#978bb1', yalda:'#51d6ff', zohre:rose,
};
function strike(c,p,slug,action,window) {
    const [target,end]=window;
    const age=(p.progress??target)-target;
    const duration=end-target;
    if (age<-.18 || age>duration+.19) return;
    const t=p.still?0:age*8;
    const near = action==='light-2'||action.startsWith('arena-')&&action!=='arena-cross';
    const arm = p.arms[near?1:0];
    const x = Math.max(arm[4][0],p.collar[0]+12);
    const y = arm[4][1];
    const color = highlights[slug];
    c.save();
    if(age<0) {
        if(!p.still) {
            const windup=clamp01(1+age/.18);
            c.translate(...arm[4]);
            c.globalAlpha*=windup;
            halo(c,0,0,7+windup*5,color+'9b');
            for(let i=0;i<3;i++) {
                const a=t*.5+i*tau/3, r=12-8*windup;
                stamp(c,r*Math.cos(a),r*Math.sin(a),a,.87,1.13,spark,cream,color,.35);
            }
        }
        c.restore();
        return;
    }
    c.translate(x,y);
    c.globalAlpha*=p.still?1:clamp01(1-(age-duration)/.19);
    if(!p.still) {
        const flare=clamp01(1-age/duration);
        const recoil=1-flare;
        c.save();
        c.scale(.81+.19*recoil,.71+.29*recoil);
        for(let i=0;i<5;i++){
            const arc=(i-2)*.58;
            const reach=7+recoil*(i%2?17:10);
            stamp(c,7+reach*Math.cos(arc),reach*Math.sin(arc),arc,.61+flare,.55+flare*.55,'M-3.1 0L0 -.78L4.1 .03L0 .72Z',i%2?cream:color);
        }
        c.restore();
        c.save();
        c.rotate(.33*t);
        c.translate(4*clamp01(age*4),0);
        halo(c,16,0,20,color+'75');
        draw(c,'M2 -14Q32 -5 2 14C38 11 31 -10 2 -14Z',color);
        draw(c,'M6 -12Q32 -1 2 14Q41 -3 6 -12Z',cream);
        draw(c,'M15 -15Q34 -9 23 7',null,color,.87);
        stamp(c,27,6,.24,1.54,1.54,spark,cream,color,.44);
        c.restore();
    }
    if(!p.still) {
        const scale=.76+.24*clamp01(age*22);
        c.scale(scale,scale);
    }
    trinket(c,slug,t);
    c.restore();
}

function celebrate(c,p,slug) {
    if (p.still) return;
    const t = phase(p), color = highlights[slug];
    const progress = p.progress??.5;
    const wave = p.action==='wave'||p.action==='salute';
    if (wave&&!['mori','mobina','negar','dandelox','pezhman','marjan','elaheh'].includes(slug)) return;
    c.save();
    c.translate(p.collar[0],p.collar[1]);
    c.globalAlpha *= clamp01(Math.min(progress,1-progress)*5);
    for (let i=0;i<8;i++) {
        const a = i*tau/8+.15*Math.sin(t);
        const size = 1.4+.46*Math.cos(t+2*i);
        const x = 33*Math.cos(a);
        const y = 30*Math.sin(a)-19;
        if (slug==='negar') {
            if (i%2===0) bloom(c,x,y,size*1.23,gold,a+t);
            else stamp(c,x,y,a*.1,size*1.62,size*1.62,heart,rose,cream,.21);
        } else if (slug==='mobina' && i%3===0) paw(c,x,y,size*.56,rose);
        else stamp(c,x,y,.13*Math.sin(t+i),size,size,spark,i%2?gold:color,cream,.21);
    }
    if (slug==='mori') {
        c.translate(29,-34);
        idea(c,t);
    }
    c.restore();
}

export function paintEffects(c,a,p,layer,row) {
    if (layer==='back' && (a.companion==='onyx'||a.companion==='pishi')) cat(c,p,a.companion==='pishi');
    if (layer==='front') {
        if (a.companion==='homayoun') homayoun(c,p);
        const action = p.actionKey ?? p.action;
        const window=strikeWindow(action);
        if(window)strike(c,p,a.slug,action,window);
        if (victory.test(action) || action==='wave' || action==='salute') celebrate(c,p,a.slug);
    }
    if (a.wings && layer===(p.rear?'rear':'back')) wings(c,a.wings,p);
    if (a.slug==='sinoo' && layer==='hand') fists(c,p,row);
}
