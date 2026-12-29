import { leftWrist } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { headPlacement } from './poses.mjs';

const ink = '#1f1623', gold = '#edbe65', rim = '#ffefc152', seam = '#25151b77';
const mix = (a,b,t) => a.map((v,i) => v + (b[i]-v)*t);

export function paint(ctx, a, image, p, guide = false) {
    ctx.save();
    ctx.translate(p.x,p.y);
    ctx.scale(p.side,1);
    ctx.lineJoin = ctx.lineCap = 'round';
    const local = ([x,y],angle,fn) => {
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(angle);
        fn();
        ctx.restore();
    };
    const path = (d,fill,edge=ink,width=.85) => {
        const shape = new Path2D(d);
        if (fill) {
            ctx.fillStyle = fill;
            ctx.fill(shape);
        }
        if (edge) {
            ctx.lineWidth = width;
            ctx.strokeStyle = edge;
            ctx.stroke(shape);
        }
    };
    const line = (d,color=seam,w=.65) => path(d,null,color,w);
    const dot = (x,y,r,color,edge) => {
        ctx.beginPath();
        ctx.arc(x,y,r,0,Math.PI*2);
        ctx.fillStyle = color;
        ctx.fill();
        if (edge) {
            ctx.lineWidth = .55;
            ctx.strokeStyle = edge;
            ctx.stroke();
        }
    };
    const fabric = (r,color) => {
        const g = ctx.createLinearGradient(-r,0,r,0);
        const rgb = [1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
        for (const [t,f,l] of [[0,.66,0],[.22,.96,31],[.43,1,6],[.76,.94,0],[1,.54,0]]) {
            g.addColorStop(t,'rgb('+rgb.map(v=>v*f+l).join(',')+')');
        }
        return g;
    };
    const segment = (from,to,r,t,color,detail) => {
        const x=to[0]-from[0], y=to[1]-from[1], h=Math.hypot(x,y);
        local(from,-Math.atan2(x,y),()=>{
            path(`M${-r} 0 Q0 ${-r*1.6} ${r} 0 L${t} ${h} Q0 ${h+t*1.6} ${-t} ${h}Z`,fabric(r,color));
            line(`M${-r*.68} 0 L${-t*.72} ${h*.66}`,rim,.49);
            detail?.(t,h);
        });
    };
    const { hip,collar,axis,angle,follow=0,flutter=0 } = p;
    const frontal = p.frontal || p.view.length===2;
    const head = headPlacement(p,a);
    const arm = row => {
        const [, ,shoulder,elbow,hand] = row;
        const cuff = mix(elbow,hand,Math.min(.83,(a.sleeve-.5)*1.8));
        const wrist = mix(elbow,hand,.74);
        segment(shoulder,elbow,4.4*a.width,3.8,a.coat);
        segment(elbow,hand,3.25,2.52,a.skin,(_,h)=>{
            if (a.tattoo) line(`M-2 2l2 2 2 -2 -1 ${h*.36} -2 1z`,ink,1);
        });
        if (a.sleeve>.59) segment(elbow,cuff,4,3.4,a.coat,(t,h)=>{
            line(`M-3 ${h-1} q3 1 6 0`,rim);
        });
        if ((a.watch || a.bracelet) && leftWrist(p,row)) {
            const color = a.bracelet ? gold : a.watch==='black' ? ink : '#cdd2dc';
            local(wrist,-Math.atan2(hand[0]-elbow[0],hand[1]-elbow[1]),()=>{
                line('M-3 0H3',color,a.bracelet ? 1.1 : 2.6);
                if (a.watch) dot(0,0,1.76,ink,'#ccb984');
            });
        }
        local(hand,0,()=>{
            path('M-3.1 -1C-3 -4 3 -4.4 3.3 -1Q4.5 3.4 .3 3.8Q-4 3.4 -3.1 -1Z',fabric(3,a.skin));
            line('M2 -1Q0 -1.5 .4 .7L2 1',seam,.51);
        });
    };
    const leg = ([,sign,root,knee,ankle,turn]) => {
        const r = 5.2*a.leg;
        const plaid = (t,h) => {
            if (!a.plaid) return;
            for (let y=1;y<h;y+=4) line(`M${-t} ${y}h${2*t}`,seam,1.2);
            for (let x=-t+1;x<t;x+=4) line(`M${x} 0v${h}`,seam,1.5);
        };
        segment(root,knee,r*1.15,r,a.pants,(t,h)=>{
            plaid(t,h);
            if (a.cargo) path(`M-4 ${h*.42}h8v6l-4 1 -4 -1Z m0 2h8`,a.pants,seam);
            if (a.shorts) path(`M-4 ${h*.6}l3 -4 5 1 -2 3h-3l1 3z`,seam,null);
        });
        const t = a.shorts ? 3.6 : r;
        segment(knee,ankle,t,t*.93,a.shorts?a.skin:a.pants,(width,h)=>{
            plaid(width,h);
            if (!a.shorts) {
                line(`M${-width} ${h-3}q5 2 ${width*1.8} 0`,a.denim?rim:seam,1.3);
                line('M-3 2Q-1 4 3 3',seam,.8);
            }
        });
        local(ankle,turn/1000,()=>{
            if (p.frontal) ctx.scale(sign<0?-.7:.7,1);
            path('M-5 -2Q-2 0 3 -2L7 .4Q12 .6 12 4L11 6.4H-5.3Z',fabric(6,a.shoes));
            path('M-5 4Q6 5 12 3.5L11.8 6.5H-5.2Z',a.toe?'#fff1d2':'#433439',ink,.61);
            line('M2 0l-2 2m4 -1 -2 2',rim);
        });
    };
    const torso = () => local(collar,angle,()=>{
        ctx.scale(a.width * (frontal ? 1 : .86),axis/26);
        if (a.skirt) {
            path('M-10 22L-16 58Q-2 64 16 58L10 22Z',fabric(14,a.pants));
            for(let i=-2;i<=2;i++) line(`M${i*4} 25L${i*6} 58`,seam,1.7);
        }
        path('M-11 5Q-10 -1 0 -1T11 5L10 16L11 26Q3 30 -11 26L-10 16Z',fabric(11,a.coat));
        path('M-10 20L5 24L-7 23L9 26L-9 25Z',seam,null);
        if (a.rib) for (let i=-9;i<10;i+=2) line(`M${i} 24v3`,rim,.5);
        if (a.belt) {
            path('M-10 25h20v3h-20Z',ink);
            path('M-2 25h4v3h-4Z',null,'#baa897');
        }
        if (p.rear) {
            if (a.emblem) path('M0 5l1 3 4 1 -3 2 .3 4 -2.3 -2 -3 2 1 -4 -3 -2 4 -1Z',gold,seam);
            return;
        }
        ctx.translate(p.frontal?0:p.view==='e'?7:3,0);
        ctx.scale(p.view==='e'?.44:.95,1);
        if (a.jacket) for(const side of [-1,1]) {
            local([0,0],0,()=>{
                ctx.scale(side,1);
                path('M1 22L4 2L8 4 6 8 8 9Z','#'+a.jacket,seam);
                line('M3 19L7 18',rim);
            });
        }
        if (a.collar) {
            line('M0 4V26',rim);
            if (a.collar!=='zip') path('M-6 0L-4 7 0 4 4 7 6 0Z',a.collar==='ivory'?'#ffebc5':a.coat);
            if (a.collar==='shirt') for(let i=8;i<23;i+=4) dot(1,i,.54,'#efe0c8');
        }
        if (a.chain) {
            line('M-5 2Q0 21 5 2',gold,.69);
            if (a.chain==='cross') line('M0 11v5m-2 -3h4',gold,1.1);
        }
        if (a.chest==='demian') {
            ctx.font='bold 3px sans-serif';
            ctx.fillStyle='#eee1de';
            ctx.fillText('DEMIAN',-6,11);
        }
        if (a.chest==='patch') path('M2 7h5v6l-2 1 -3 -1Z','#924127',gold);
        if (a.chest==='gold') line('M-2 3L2 9 -2 14 2 19 -2 23',gold);
        if (a.chest==='strokes') line('M-6 6L5 14M-4 11L4 17','#a72535',1.8);
        if (a.bag) {
            line('M5 0L-8 22',gold,1.1);
            path('M-12 17h9v8h-9Z',a.coat,gold);
        }
    });
    const plumage = () => {
        const colors = {ember:['#ffce46','#dc3543','#a52268'],raven:['#4b454a','#373541','#201e23'],ivory:['#fffae9','#eddcca','#bfada8']}[a.wings];
        for (const side of frontal?[-1,1]:[-1]) local(collar,angle,()=>{
            ctx.scale(side,1);
            ctx.translate(4,8);
            ctx.rotate(.1*follow-.35*flutter);
            for (let i=0;i<6;i++) {
                const x=20+i*2, y=40-i*7;
                path(`M2 8Q${x} -25 ${x} ${y}Q${x-4} ${y-8} 2 8Z`,colors[i%3],seam);
                line(`M8 3Q${x-5} -8 ${x-1} ${y-5}`,rim);
            }
        });
    };
    const cat = () => {
        const color = '#342533';
        const bob = p.still?0:Math.abs(follow)*3;
        const seat = [-38,-14-bob-p.y];
        local(seat,follow*.1,()=>{
            line(`M0 10Q-13 12 -11 ${-5+flutter*6}`,ink,3.6);
            path('M-3 0Q-10 13 -4 14H4Q10 10 3 0Z',fabric(6,color));
            path('M-6 0L-6 -9 -2 -6H2L6 -9 6 0Q0 7 -6 0Z',fabric(6,color));
            for(const sign of [-1,1]) {
                dot(sign*2.7,-1.5,1.26,gold);
                dot(sign*2.7,-1.4,.63,ink);
                dot(sign*2.7,12.6,1.51,color,ink);
            }
            dot(0,.27,.68,'#ed939d');
        });
    };
    const hair = () => local(collar,angle+follow*.07,()=>{
        const h=a.hair;
        ctx.translate(p.frontal?0:-7,-10);
        path(`M-16 -3Q-18 17 ${-17-flutter*12} ${h}Q-5 ${h+6} 12 ${h-2}L13 0Z`,fabric(15,'#'+a.hairTone));
        for(let i=-13;i<9;i+=5) line(`M${i} 0Q${i+3} ${h/2} ${i-1-flutter*6} ${h-2}`,seam,1.4);
    });
    const face = () => local([head.x,head.y+head.h],head.pitch,()=>{
        ctx.scale(p.side,1);
        const { h,w } = head;
        if (a.wings) {
            ctx.beginPath();
            const shift = p.frontal ? 0 : p.side * (p.rear ? .025 : .05);
            const radius = a.wings==='ember' ? .415 : .485;
            ctx.ellipse(h*shift,-h*.55,h*radius,h*.576,0,0,Math.PI*2);
            ctx.clip();
        }
        const height = a.companion==='homayoun' ? 100 : a.chin;
        ctx.drawImage(image,p.facing*168,0,168,height,-w/2,-h,w,height*h/a.chin);
    });
    const far = row => p.frontal?p.rear:row[0]<0;
    if (a.wings && !p.rear) plumage();
    if (a.hair && !p.rear) hair();
    p.arms.filter(far).forEach(arm);
    [...p.legs].sort((a,b)=>a[0]-b[0]).forEach(leg);
    segment(collar,[head.x,head.y+head.h-9],4.6,5,a.skin);
    torso();
    if (a.wings && p.rear) plumage();
    if (a.hair && p.rear) hair();
    if (p.action==='arena') face();
    p.arms.filter(row=>!far(row)).forEach(arm);
    if (p.action!=='arena') face();
    if (a.companion && a.companion!=='homayoun') cat();
    if (guide) {
        for(const row of [...p.arms,...p.legs]) {
            line('M'+row.slice(2,5).join('L'),'#7cffea',.63);
            row.slice(2,5).forEach(([x,y])=>dot(x,y,1.4,'#e1fff5',ink));
        }
        dot(...collar,1.7,gold,ink);
        dot(...hip,1.7,gold,ink);
    }
    ctx.restore();
}
