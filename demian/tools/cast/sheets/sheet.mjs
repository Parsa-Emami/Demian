import { paintReference } from '../pair.mjs';
import { paint } from '../paint.mjs';
import { label, logo, persian } from './lettering.mjs';
import { profiles } from './profiles.mjs';

const navy='#050e26',pink='#ff599f',gold='#ffcb42',ivory='#ffefd9',purple='#31214f';

function panel(c,x,y,w,h,fill,edge,r=10,width=3) {
    const p=new Path2D();
    p.moveTo(x+r,y);
    p.lineTo(x+w-r,y);
    p.lineTo(x+w,y+r);
    p.lineTo(x+w,y+h-r);
    p.lineTo(x+w-r,y+h);
    p.lineTo(x+r,y+h);
    p.lineTo(x,y+h-r);
    p.lineTo(x,y+r);
    p.closePath();
    c.fillStyle=fill;
    c.fill(p);
    c.lineWidth=width;
    c.strokeStyle=edge;
    c.stroke(p);
    return p;
}

function heart(c,x,y,step) {
    const pattern=[54,127,127,127,62,28,8];
    for(let i=0;i<7;i++) for(let j=0;j<7;j++) {
        if (!(pattern[i]&(1<<j))) continue;
        c.fillStyle=i===1&&j===1?'#fff3d2':i<3?'#ff76ae':'#f94187';
        c.fillRect(x+step*j,y+step*i,step,step);
    }
}

function star(c,x,y,r,color=gold) {
    c.fillStyle=color;
    c.fillRect(x-r,y-1,r*2,3);
    c.fillRect(x-1,y-r,3,r*2);
    const k=Math.ceil(r*.35);
    c.fillRect(x-k,y-k,2*k+1,2*k+1);
    c.fillStyle='#fffbd4';
    c.fillRect(x-1,y-1,3,3);
}

function shadow(c,x,y,w,h,fill) {
    c.fillStyle=fill;
    c.beginPath();
    c.ellipse(x,y,w/2,h/2,0,0,Math.PI*2);
    c.fill();
}

function header(c,actor,number) {
    panel(c,33,32,265,130,'#0c1531','#704880');
    label(c,'NAME',48,47,gold);
    label(c,actor.slug.toUpperCase(),119,47,ivory,162);
    label(c,'PLAYER',48,76,gold);
    label(c,'1',154,76,ivory);
    label(c,'HP',48,105,gold);
    for(let i=0;i<3;i++) heart(c,117+31*i,101,3);
    label(c,'PWR',48,134,gold);
    for(let i=0;i<4;i++) panel(c,117+i*24,133,16,16,gold,'#ffeb7f',2,1);
    logo(c,actor.slug.toUpperCase(),687,37);
    label(c,'>  INSERT COIN  <',592,177,pink,296,17,true);
    label(c,'NO. '+String(number).padStart(2,'0')+'/29',849,177,ivory,169,16,true);
    for(const [x,y,r,color] of [[347,107,14,gold],[363,75,6,pink],[363,133,5,gold],
        [1021,113,13,gold],[1038,72,5,pink],[1047,139,5,pink],[1403,93,6,pink]]) {
        star(c,x,y,r,color);
    }
    persian(c,actor.name,1222,99);
}

function dossier(c,actor,wide) {
    const [height,role,abilities,special,motto,accent]=profiles[actor.slug];
    const colors=[actor.coat??'#221a24',actor.skin??'#f7ac72','#ffe5bf',
        '#392529','#c97346','#'+accent,'#181424',actor.pants??'#342e32',
        '#735476',actor.shoes??'#141118','#907157','#f7e7d2'];
    c.save();
    if (wide) c.translate(4,336);
    label(c,'PALETTE',36,518,purple,102,15);
    panel(c,34,543,102,134,'#ffe9ca',purple,2,3);
    colors.forEach((color,i)=>{
        c.fillStyle=color;
        c.fillRect(37+i%3*32,546+Math.floor(i/3)*32,32,32);
    });
    c.restore();
    if (wide) {
        panel(c,151,845,284,166,navy,purple,10,6);
        panel(c,152,846,282,164,navy,'#d23785',9,2);
        const info=(txt,y,shade)=>label(c,txt,166,y,shade,119,14);
        info(height?'HEIGHT':'CAST',863,gold);
        info(height?height+' CM':'DEMIAN',886,ivory);
        info('ROLE',910,gold);
        info(role,933,ivory);
        info('SPECIAL',958,gold);
        label(c,special,166,981,ivory,249,14);
        label(c,'ABILITIES',302,863,gold,118,14);
        abilities.split(' ').forEach((trait,i)=>label(c,trait,302,886+i*24,ivory,118,14));
        star(c,407,969,10);
    } else {
        panel(c,29,694,148,313,navy,purple,10,6);
        panel(c,30,695,146,311,navy,'#d23785',9,2);
        const draw=(txt,y,color)=>label(c,txt,44,y,color,119,14);
        draw(height?'HEIGHT':'CAST',714,gold);
        draw(height?height+' CM':'DEMIAN',736,ivory);
        draw('ROLE',768,gold);
        draw(role,790,ivory);
        draw('ABILITIES',821,gold);
        abilities.split(' ').forEach((trait,i)=>{
            const y=844+i*20;
            c.fillStyle=pink;
            c.fillRect(44,y+3,6,6);
            label(c,trait,56,y,ivory,107,13);
        });
        draw('SPECIAL',913,gold);
        const lines=special.length>10?special.split(/ (?=[^ ]+$)/):[special];
        lines.forEach((line,i)=>draw(line,935+i*19,ivory));
        star(c,103,986,10);
    }
    const w=Math.max(531,Math.min(893,16*motto.length+159));
    panel(c,939-w/2,1032,w,36,'#10142e','#6b3f77',5,2);
    for(const sign of [-1,1]) for(const i of [21,49]) heart(c,932+sign*(w/2-i),1043,2);
    label(c,motto,939,1043,'#ffb3cf',w-146,15,true);
}

function surface(width,height) {
    const canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=height;
    return canvas.getContext('2d',{willReadFrequently:true});
}

function silhouette(g) {
    const {width,height}=g.canvas;
    const pixels=g.getImageData(0,0,width,height).data;
    const rows=[];
    for (let y=0;y<height;y++) {
        const base=4*y*width+3;
        let left=0,right=width-1;
        while (left<=right && pixels[base+4*left]<16) left++;
        if (left>right) continue;
        while (pixels[base+4*right]<16) right--;
        rows.push([y,left,right]);
    }
    if (!rows.length) throw Error('Empty pose');
    return rows;
}

function contactShadow(c,rows,x,y,w,h,wide) {
    const floor=rows.at(-1)[0];
    const boots=rows.filter(([v])=>v>floor-29);
    const left=Math.min(...boots.map(row=>row[1]));
    const right=Math.max(...boots.map(row=>row[2]));
    const reach=(right-left)*.36;
    const front=boots.findLast(row=>row[1]<=left+reach)[0];
    const back=boots.findLast(row=>row[2]>=right-reach)[0];
    const center=x+w*(left+right)/400;
    const width=(right-left)*w/200;
    const slope=(back-front)*h/300/Math.max(width*.56,1);
    c.save();
    c.translate(center,y+h*(front+back+2)/600-6);
    c.transform(1,Math.max(-.28,Math.min(.28,slope)),0,1,0,0);
    shadow(c,0,0,Math.min(width+36,2*(445-center),2*(center-(wide?26:185))),21,'#271d4377');
    c.restore();
}

function hero(c,image) {
    const g=surface(200,300);
    g.drawImage(image,0,0,200,300);
    const rows=silhouette(g);
    for(const wide of [false,true]) {
        const foot=wide?828:1014;
        for(let h=foot-158;h>=(wide?502:700);h-=4) {
            const w=h*image.naturalWidth/image.naturalHeight;
            const top=foot-h;
            let min=20,max=482-w;
            for (const [row,l,r] of rows) {
                const y=top+row*h/300;
                const limit=wide||y<510?26:y>680?185:144;
                min=Math.max(min,limit-l*w/200);
                if (y>680) max=Math.min(max,448-r*w/200);
            }
            if (min>max) continue;
            const x=Math.round(Math.min(max,Math.max(min,(wide?243:295)-w/2)));
            if (x>112 || wide) {
                star(c,wide?56:76,wide?262:334,wide?14:23,pink);
                star(c,wide?82:101,wide?286:358,7,pink);
            }
            contactShadow(c,rows,x,top,w,h,wide);
            c.drawImage(image,x,top,w,h);
            return wide;
        }
    }
    throw Error('No room for hero');
}

function referenceFX(c,p) {
    if (p.actionKey==='light-1') {
        c.save();
        c.translate(...p.arms[0][4]);
        c.translate(p.x,p.y);
        c.fillStyle=pink;
        c.fill(new Path2D('M0 -19Q49 0 1 19Q68 1 0 -19Z'));
        c.fillStyle='#ffe7eb';
        c.fill(new Path2D('M8 -15Q46 0 8 16Q56 0 8 -15Z'));
        for (const [x,y] of [[8,-20],[35,-5],[20,13]]) star(c,x,y,2,pink);
        c.restore();
    }
    if (p.action==='win') for (const [x,y] of [[-34,-105],[-21,-122],[23,-121],[34,-96]]) star(c,x,y,4);
}

function poseBounds(g,draw) {
    g.clearRect(0,0,208,192);
    g.save();
    g.translate(104,157);
    draw(g);
    g.restore();
    const rows=silhouette(g);
    const left=Math.min(...rows.map(row=>row[1])),right=Math.max(...rows.map(row=>row[2]));
    if (left===0||right===207||rows[0][0]===0||rows.at(-1)[0]===191) throw Error('Pose exceeds stage');
    return {draw,offset:104-(left+right)/2,width:right-left+1,height:157-rows[0][0],bottom:rows.at(-1)[0]-157};
}

function motionMarks(c,x,y,label) {
    if (label==='RUN' || label==='SLIDE') {
        for (const [dx,dy,size] of [[0,0,4],[9,-7,7],[19,-3,5],[31,-3,3],[40,0,2],[5,-20,2]]) {
            c.fillStyle='#e2b29999';
            c.fillRect(x+dx-size,y+dy-size+3,size*2,size*2);
            c.fillStyle='#ffebd5';
            c.fillRect(x+dx-size,y+dy-size,size*2,size*1.6);
        }
    } else if (label==='JUMP') {
        star(c,x+19,y-8,5,ivory);
        star(c,x+34,y-16,3,gold);
        star(c,x+43,y-5,2,ivory);
    }
}

function row(c,poses,action) {
    const x0=480,x1=1416;
    const baseline=action?961:656;
    const gap=action?8:11;
    const available=x1-x0;
    const width=poses.reduce((sum,p)=>sum+p.width,0);
    const scale=Math.min((available-(poses.length-1)*gap)/width,...poses.map((p,i)=>
        (action?(i===3?181:207):384)/p.height));
    const centers=[];
    let edge=x0;
    for (const [i,p] of poses.entries()) {
        const radius=scale*p.width/2;
        const x=Math.max(edge+radius,x0+available*(i+.5)/poses.length);
        centers.push(x);
        edge=x+radius+gap;
    }
    edge=x1;
    for(let i=poses.length-1;i>=0;i--) {
        const radius=scale*poses[i].width/2;
        centers[i]=Math.min(centers[i],edge-radius);
        edge=centers[i]-radius-gap;
    }
    poses.forEach((p,i)=>{
        const x=Math.round(centers[i]);
        const jump=action&&i===3;
        shadow(c,x,baseline+1,action?(jump?63:99):166,action?10:17,action?'#00051ad9':'#31234880');
        if (action) motionMarks(c,Math.max(x0+8,Math.round(x-p.width*scale*.45)),baseline-5,p.label);
        c.save();
        c.translate(x+p.offset*scale,baseline-(jump?24:Math.max(0,p.bottom-1)*scale));
        c.scale(scale,scale);
        p.draw(c);
        c.restore();
        if (action) label(c,p.label,x,982,ivory,117,15,true);
        else {
            label(c,p.label,x,235,purple,137,16,true);
            label(c,'+',x-p.label.length*8-23,234,'#dc317b',14,14,true);
        }
    });
}

export function sheet(c,book,actor,figure,strip) {
    const bg=c.createLinearGradient(0,0,1448,1086);
    bg.addColorStop(0,'#11132e'); bg.addColorStop(.6,'#010a21'); bg.addColorStop(1,'#151029');
    c.fillStyle=navy;
    c.fillRect(0,0,1448,1086);
    panel(c,8,8,1432,1070,bg,'#973e83',15,4);
    header(c,actor,book.cast.indexOf(actor)+1);
    const paper=c.createLinearGradient(0,0,1448,0);
    paper.addColorStop(0,'#f7e2d0'); paper.addColorStop(.45,'#ffecd6'); paper.addColorStop(1,'#f6e0ca');
    c.save();
    c.clip(panel(c,18,206,1412,824,paper,'#644573',14,4));
    c.fillStyle='#93604812';
    for(let x=20;x<1440;x+=29) c.fillRect(x,206,1,824);
    for(let y=208;y<1030;y+=29) c.fillRect(18,y,1412,1);
    c.restore();
    panel(c,456,700,980,343,navy,'#3b225c',15,5);
    panel(c,468,715,960,302,navy,'#db368f',12,3);
    label(c,'> ACTION SPRITES <',947,728,pink,306,17,true);
    const wide=hero(c,figure);
    dossier(c,actor,wide);
    const g=surface(208,192);
    const poses=book.frames.slice(0,10).map((frame,i)=>{
        if (i===8 && actor.slug==='hanna') frame=book.frames[10];
        const draw=ctx=>{
            if (actor.baseline) {
                paintReference(ctx,actor.slug,strip,book,frame,frame.pose);
                referenceFX(ctx,frame.pose);
            } else paint(ctx,actor,strip,frame.pose);
        };
        const label=i===8?({mori:'THINK',yalda:'INTERACT',negar:'ABILITY'}[actor.slug]??frame.label):frame.label;
        return {...poseBounds(g,draw),label};
    });
    row(c,poses.slice(0,4),false);
    row(c,poses.slice(4),true);
}
