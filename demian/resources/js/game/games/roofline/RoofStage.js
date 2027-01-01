import { clamp, ladder, smooth, wall, wallRails } from './RoofCourse.js';

const ink = '#10192b';
const brass = '#d29252';
const glow = '#ffe5a2';

function rect(c,x,y,w,h,color) {
    c.fillStyle = color;
    c.fillRect(x,y,w,h);
}

function line(c,x,y,a,b,color,width=1) {
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(a,b);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
}

function halo(c,x,y,radius,light) {
    const g=c.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,light);
    g.addColorStop(1,'#ffba5000');
    rect(c,x-radius,y-radius,radius*2,radius*2,g);
}

function lantern(c,x,y,size,lit) {
    c.save();
    c.translate(x,y);
    c.scale(size,size);
    line(c,0,-3,0,-55,ink,4);
    line(c,-1,-5,-1,-54,brass);
    if (lit) halo(c,0,-47,70,'#ffbf48c9');
    for(const [w,h,dy] of [[16,5,-5],[10,6,-10],[13,3,-35],[19,3,-59],[8,5,-64]]) {
        rect(c,-w/2,dy,w,h,ink);
        rect(c,-w/2,dy,w,1.3,brass);
    }
    c.translate(0,-47);
    c.rotate(Math.PI/4);
    rect(c,-9,-9,18,18,ink);
    rect(c,-7,-7,14,14,lit?'#ff9a38':'#91654b');
    rect(c,-5,-5,10,10,lit?'#fff6ae':'#494656');
    if(lit) rect(c,-3,-3,6,6,'white');
    c.restore();
}

function railing(c,p) {
    c.save();
    c.translate(p.x,p.y);
    const width = p.end - p.x;
    for(let x=10;x<width-10;x+=40) {
        line(c,x,-2,x,-38,'#352c37',3);
        line(c,x,-38,Math.min(width-4,x+40),-38,'#382a30',3);
        line(c,x,-40,Math.min(width-4,x+40),-40,'#f5bd74');
        c.beginPath();
        c.arc(x+16,-19,13,0,Math.PI*2);
        c.strokeStyle='#503945';
        c.lineWidth=2;
        c.stroke();
        rect(c,x+13,-22,6,6,brass);
    }
    c.restore();
}

function deck(c,p,bridge) {
    const w = p.end-p.x;
    c.save();
    c.translate(p.x,p.y);
    if (bridge) {
        for(let x=12; x<w; x+=68) {
            const r = Math.min(30,(w-x)/2);
            c.beginPath();
            c.arc(x+r,50,r,Math.PI,2*Math.PI);
            c.strokeStyle=ink;
            c.lineWidth=6;
            c.stroke();
            c.strokeStyle=brass;
            c.lineWidth=1.5;
            c.stroke();
            rect(c,x-4,22,8,33,ink);
            rect(c,x-2,23,2,26,brass);
        }
    } else if (!p.moving) {
        const color=c.createLinearGradient(0,0,0,200);
        color.addColorStop(0,'#503345');
        color.addColorStop(.23,'#26304a');
        color.addColorStop(1,'#0a1830');
        rect(c,0,0,w,800,color);
        for(let x=0; x<=w-63; x+=68) {
            const a=x+33;
            c.fillStyle=ink;
            c.beginPath();
            c.arc(a,67,24,Math.PI,2*Math.PI);
            c.lineTo(a+24,310);
            c.lineTo(a-24,310);
            c.fill();
            c.strokeStyle='#865544';
            c.lineWidth=2;
            c.stroke();
            rect(c,a-18,69,36,141,'#22324a');
            for(let i=0; i<3; i++) {
                rect(c,a-15+11*i,72,8,91,'#13233d');
                rect(c,a-15+11*i,72,8,17,'#c7744044');
            }
            rect(c,x+2,44,2,152,'#b8765544');
            rect(c,x+5,42,1,151,'#f7ab6844');
        }
    } else {
        for(const x of [7,w-7]) {
            line(c,x,-400,x,0,ink,2);
            line(c,x+1,-400,x+1,0,brass);
        }
    }
    rect(c,-3,0,w+6,23,ink);
    rect(c,-3,1,w+6,6,'#ab6251');
    rect(c,-4,-1,w+8,3,glow);
    for(let x=0;x<w-2;x+=18) {
        rect(c,x,2,1,5,'#562d37');
        rect(c,x,10,Math.min(16,w-x),7,'#265462');
        rect(c,x,11,Math.min(9,w-x),2,'#55827e');
        rect(c,x+1,20,Math.min(7,w-x),1,brass);
    }
    for(const x of [1,w-12]) {
        rect(c,x,0,11,23,'#c28445');
        rect(c,x+2,0,1.5,20,glow);
        rect(c,x+4,9,4,4,ink);
    }
    c.restore();
}

function tower(c) {
    rect(c,wall.left,wall.top,wall.right-wall.left,wall.bottom-wall.top,'#192839');
    for(let y=wall.top;y<wall.bottom;y+=wall.pitch) {
        for(let x=wall.left;x<wall.right-20;x+=34) {
            rect(c,x+1,y,32,15,'#305462');
            rect(c,x+1,y,32,2,'#c9a66d');
            rect(c,x+3,y+3,28,4,'#213847');
        }
    }
    const {left,right,top,bottom}=wallRails;
    rect(c,left-4,top-4,right-left+8,bottom-top+8,ink);
    for(let y=top;y+wall.pitch<=bottom;y+=wall.pitch) {
        rect(c,left+4,y,right-left-8,15,'#77363f');
        rect(c,left+4,y,right-left-8,2,'#e56b58');
        line(c,left+12,y+4,left+17,y+11,'#ffad86',1.8);
    }
    for(const x of [left,right]) {
        rect(c,x-2,top-4,4,bottom-top+8,brass);
        rect(c,x-1,top-4,1,bottom-top+8,glow);
    }
    for(const x of [wall.left,wall.right]) rect(c,x-3,wall.top,6,196,'#a06a4d');
    for (const x of [ladder.x-16,ladder.x+16]) {
        rect(c,x-4,ladder.top,8,160,ink);
        rect(c,x-2,ladder.top,3,160,brass);
    }
    for(let y=ladder.top;y<=ladder.bottom;y+=ladder.pitch) {
        rect(c,ladder.x-18,y-2,36,6,ink);
        rect(c,ladder.x-16,y-2,32,3,glow);
    }
}

function portal(c) {
    for(let n=0;n<4;n++) {
        const r=64-5*n;
        c.beginPath();
        c.moveTo(1760-r,-216);
        c.lineTo(1760-r,-296);
        c.arc(1760,-296,r,Math.PI,2*Math.PI);
        c.lineTo(1760+r,-216);
        c.strokeStyle=[ink,brass,'#304157','#d7924b'][n];
        c.lineWidth=n===0?10:5;
        c.stroke();
    }
    for(let a=0;a<=Math.PI;a+=Math.PI/8)
        line(c,1760,-296,1760+48*Math.cos(a),-296-48*Math.sin(a),ink,2);
    line(c,1712,-296,1808,-296,brass,4);
    lantern(c,1696,-216,.75,true);
    lantern(c,1824,-216,.75,true);
}

function scene(c, state, left, right) {
    const onScreen = p => p.end >= left-15 && p.x <= right+15;
    const floors=state.platforms;
    for (const i of [0,2,7]) if(onScreen(floors[i])) railing(c,floors[i]);
    for (const i of [0,1,2,3,4,5,6,7]) if(onScreen(floors[i])) deck(c,floors[i],[1,2,6,7].includes(i));
    tower(c);
    rect(c,wall.left-3,wall.top-1,wall.right-wall.left+6,3,glow);
    portal(c);
    for(const [i,x] of [[0,25],[1,321],[2,744],[3,1023],[5,1383],[6,1565],[7,2035]]) {
        if (x<left-70 || x>right+70) continue;
        lantern(c,x,floors[i].y,i===7?1.8:.84,state.checkpoint>=i || i===7);
    }
}

export function paintRoof(c,state,actor,images,camera,w,h,reduced) {
    const left=camera.x,top=camera.y;
    const night=smooth(clamp((state.x-660)/1070,0,1));
    rect(c,0,0,w,h,'#6c6583');
    for (const [i,img] of images.entries()) {
        if (!img?.naturalWidth) continue;
        const width=Math.max(w*1.22,h*16/9);
        const height=width*9/16;
        c.globalAlpha=i===0?1:night;
        c.drawImage(img,-(width-w)*(reduced?.5:.15+clamp(left/2900,0,.75)),(h-height)*.46,width,height);
    }
    c.globalAlpha=1;
    const shade=c.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#0b163648');
    shade.addColorStop(.43,'#fbc5a01a');
    shade.addColorStop(1,'#07162bc4');
    rect(c,0,0,w,h,shade);
    c.save();
    c.translate(-left,-top);
    scene(c,state,left,left+w);
    if (!reduced) for(let i=0;i<40;i++) {
        const p=state.tick*.008+i;
        rect(c,left+w*((i*.618+Math.sin(p)*.025)%1),top+h*((i*.257+Math.cos(p)*.04)%1),1.8,1.8,'#ffe59fbb');
    }
    const { x,y,mode,landing }=state;
    const support=state.platforms.filter(s=>s.x<=x&&s.end>=x&&s.y>=y-1).sort((a,b)=>a.y-b.y)[0];
    if(support && support.y-y<120) {
        c.globalAlpha=.55*(1-clamp((support.y-y)/120,0,1));
        c.fillStyle=ink;
        c.beginPath();
        c.ellipse(x,support.y,21,3,0,0,Math.PI*2);
        c.fill();
        c.globalAlpha=1;
    }
    if (!reduced && landing) {
        const t=1-landing/14;
        for(const sign of [-1,1]) for(let j=0;j<6;j++) {
            c.globalAlpha=1-t;
            rect(c,x+sign*(9+t*(j+2)*4),y-2-4*(j%4)*Math.sin(t*Math.PI),3,2,glow);
        }
        c.globalAlpha=1;
    }
    if (mode==='finish') halo(c,x,y-45,100,'#ffd58499');
    c.translate(x,y);
    actor(c,state,reduced);
    c.restore();
}
