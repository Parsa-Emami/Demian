const clamp = x => Math.max(0,Math.min(x,1));
const ink = 0x19161e, steel = 0xcbb9a7, gold = 0xf3b754;
const sides = [-1,1];
const sin = Math.sin, cos = Math.cos, pi = Math.PI;
const ease = (start,end) => y => clamp((y-start)/(end-start));

function portrait(p,{bind,loft,line,oval,detail},uv) {
    bind(2);
    const r = p.radius, skin = p.skin;
    const rings = [[22,.04],[38,.74],[54,.95],[68,1],[84,1],[92,1],[99,.97],[107,.93],
        [115,.84],[121,.69],[126,.54],[130,.35],[133,.1],[133,.001]];
    loft(rings.map(([y,w])=>[y,r*w,r*w*.91,0,Math.max(0,y-95)*.32]),skin,48,(x,y,z,t)=>({
        dz: r*.083*Math.exp(-((x*x)/57+((y-102)**2)/45)),
        light: 1 - .12*clamp((72-y)/28),
        map:uv(64+58*x/r,clamp((y-38)/95)*111,clamp((cos(t)-.14)*3.2)*clamp((y-40)/16)*clamp((133-y)/4)),
    }));
    for (const s of sides) {
        oval(s*r*.978,99,1,8,11,7,skin);
        oval(s*r,100,6,5,7,3,0xda8055,9);
        if (p.frames) line([[s*r*.8,87,r*.55],[s*r*.98,85,r*.26],[s*r,91,-1]],p.frames,1.9);
        if (p.hoops) line(Array.from({length:13},(_,i)=>[s*(r+sin(i*pi/6)*6),112+cos(i*pi/6)*8,5]),steel,1.3,6);
        if (p.plugs) oval(s*r,105,6,5.1,5.1,3,ink);
        if (p.beard || p.stubble) {
            line([[s*r*.9,93,r*.19],[s*r*.84,110,r*.4],[s*r*.58,123,r*.49],[s*r*.22,130,r*.44],[0,131,r*.4]],
                p.stubble?0x664334:ink,d=>(p.stubble?3.2:p.slug==='hossein'?2.4:5.7)*(.5+sin(d*2.7)),9);
        }
        if (p.moustache) {
            const thick = p.plugs ? 5.2 : p.slug==='rez' ? 1.2 : 2.6;
            line([[0,112,r*.85],[s*r*.17,113,r*.83],[s*r*.4,116,r*.72]],p.hair,d=>thick*(1.15-d*.55));
        }
    }
}

function hair(p,{line,oval,detail,loft}) {
    const { cut, hair:tint, radius:r, length:h } = p;
    const curly = ['curls','crop','mane'].includes(cut);
    const close = h < 110;
    const w = r*(p.cut==='mane'?1.68:curly&&!close?1.32:1.12);
    const lock = (path,size,color=tint) => line(path,color,d=>.08+size*(.6+.5*sin(pi*d))*clamp((1-d)*5),detail?10:7,true);
    oval(0,46,-7,w,39,r*1.03,tint,28);
    oval(0,71,-r*.36,w*.93,close?53:63,r*.82,tint,24);
    if (cut==='updo') oval(-22,81,-r,34,32,32,0x38201c,18);
    if (h>165) {
        loft([[64,w*.88,20,0,-r*.62],[107,w,30,0,-r*.67],[143,w*.94,29,0,-45],
            [h*.88,w*.93,19,0,-39],[h,w*.78,2,0,-41]],tint,24,
        (x,y,z,t)=>({dy:sin(t*9)*5,light:.9+.24*sin(t*16+y*.048)}));
    }
    const count = detail ? 13 : 9;
    for (let i=0;i<count;i++) {
        const a = i*pi/(count-1),varnish = sin(i*14.37);
        const strand = [13,27,51,78,100,h-15,h+varnish*9].map((y,j)=>{
            const size = [ .17,.76,1,1,.97,.94,.87 ][j];
            const wave = cut==='part'?2:close?3:7;
            const x = w*cos(a)*size + wave*sin(j*1.82+i);
            const z = -r*sin(a)*size-(j<4?9:12)+wave*cos(j*2.23+i);
            return [x,y,z];
        });
        if (close) strand.splice(4,2);
        lock(strand,close?9:13);
    }
    if (curly) {
        const loops = cut==='mane' ? 3 : close ? 1 : 2;
        for (let k=0;k<loops;k++) {
            const number = detail ? 13 : 8;
            for (let i=0;i<number;i++) {
                const a = (i+.3*k)*pi/(number-1)-pi*.5;
                const x = sin(a)*w*(.87+.05*k), y = 31+33*(1-cos(a))+6*sin(i*8.6)+k*27;
                const z = r*(.19+.57*cos(a))-.12*r*k;
                if (k && Math.abs(x)<r*.93) continue;
                lock(Array.from({length:7},(_,j)=>[x+sin(j*1.14+i)*12,y+j*4+cos(j+i*.45)*9,z+8*sin(j*1.11)]),
                    cut==='mane'?13:10.3);
            }
        }
        if (cut==='mane') for(const s of sides) {
            for(let i=0;i<5;i++) lock(Array.from({length:8},(_,j)=>[s*(w-i*6+sin(j*2+i)*11),74+j*12-i*3,i*9+cos(j*1.72)*12]),14);
        }
    } else if (close) {
        for(let i=-4;i<=4;i++) {
            const x = i*r*.19;
            lock([[x-r*.17,51+3*cos(i),r*.68],[x,36+4*sin(i*1.7),r*.85],[x+17,20+6*sin(i*.88),r*.56],
                [x+19,18+sin(i)*5,0],[x,38,-r*.8]],12);
        }
        if (cut==='sweep') lock([[31,23,19],[-5,35,53],[-38,53,52],[-51,94,34]],12);
    } else {
        for(const s of sides) {
            for(let i=0;i<(detail?5:3);i++) {
                const part = cut==='part'?-6:6;
                const wave = cut==='part'?0:sin(i*1.32)*9;
                const y = Math.min(163,h)+sin(i*3.94)*9;
                const t = r*(.97+i*.04);
                lock([[part,20+i*3,15],[s*r*.48,28+i*4,r*(.62-i*.1)],
                    [s*r*.79,55+i*3,r*(.75-i*.135)],[s*t+wave,77,r*(.48-i*.15)],
                    [s*t-wave,99,r*(.27-i*.135)],[s*t+wave,y-15,11-i*4],[s*(t+(cut==='part'?0:10)),y-6,9-i*2],[s*t,y,12-i*3]],
                    i===0?9:12,p.streak && i===0?0xf9cb95:tint);
            }
            if (cut==='waves'||cut==='bob'||cut==='updo') lock([[0,24,r*.46],[s*18,39,r*.82],[s*(r-8),66,r*.77],
                [s*(r+8),75,r*.46],[s*(r+17),68,r*.26]],7,p.streak?0xeabc90:tint);
        }
        if (cut!=='fringe' && !p.streak) {
            for (const s of sides) {
                lock([[0,15,12],[s*16,26,r*.75],[s*r*.43,42,r*.94],[s*r*.78,62,r*.71],[s*r,74,r*.5]],10);
                if (detail) line([[0,15,r*.35],[s*16,29,r*.93],[s*r*.55,45,r*1.03],[s*r*.85,59,r*.76]],
                    p.slug==='kiana'?0x653349:0x935336,d=>.1+sin(pi*d)*1.9,6,true);
            }
        }
        if (cut==='fringe') for(let i=-2;i<=2;i++) lock([[5,21,24],[9*i,40,r*.89],[13*i,72+sin(i*2)*8,r*.91]],7);
    }
    if (p.band) {
        const arc = a => [r*1.16*sin(a),80-66*cos(a),r*(.73-.43*Math.abs(sin(a)))];
        line(Array.from({length:15},(_,i)=>arc((i-7)*.21)),0xffddbc,8,12);
        for(let i=-3;i<=3;i++) {
            const [x,y,z]=arc(i*.32);
            oval(x,y,z+7,3.8,3.6,2,0xe66a8d,8);
        }
    }
}

function costume(p,{bind,loft,line,oval,buckle,detail},uv) {
    const { build:b, shirt, pants, skin } = p;
    const w = p.chunky ? 1.14 : p.tee ? 1.04 : 1;
    bind(1);
    loft([[117,14,12],[139,11,12],[153,15,14]],skin,18);
    if (p.hoodie) oval(0,151,-17,41,23,17,shirt,20);
    bind(1,0,ease(202,225));
    const torso = [[140,11,11],[144,22,17],[149,30,19],[158,35,22],[171,34,23],[185,32,22],
        [201,29,21],[211,31,22],[217,32,22],[223,30,20],[227,28,19]];
    loft(torso.map(([y,x,z])=>[y,x*b*w,z*Math.sqrt(b)*w]),shirt,36,(x,y,z,t)=>({
        light:.95+.055*cos(t*(p.knit?27:9)+y*.055),
        map:uv(64+56*x/(34*b*w),113+76*clamp((y-142)/80),.95*clamp((cos(t)-.27)*2.7)),
    }));
    bind(1);
    if (p.collar) loft([[130,15,14],[135,20,19],[146,21,19],[155,15,18]],shirt,24,(x,y,z,t)=>({light:.94+.11*cos(t*18)}));
    if (p.gold || p.cross) {
        line([[-12,140,6],[-10,151,19],[0,157,24],[10,151,19],[12,140,6]],p.cross?steel:gold,1.3);
        if (p.cross) {
            line([[0,157,25],[0,171,25]],steel,1.3);
            line([[-5,162,25],[5,162,25]],steel,1.3);
        }
    }
    if (p.tie) loft([[145,6,6,0,18],[158,3,2,0,24],[195,9,3,0,24],[209,1,1,0,24]],0x774632,10);
    if (p.jacket || p.slug==='ainaz') for(const s of sides) {
        line([[s*13,143,14],[s*24,158,17],[s*18,164,22],[s*15,179,21],[s*9,205,20],[s*11,225,19]],
            p.band?0xffd05a:p.slug==='ainaz'?0xffe6c1:0x50312b,3.8,8);
    }
    if (p.buttons) for (let i=0;i<4;i++) oval(1,156+16*i,24,1.6,1.6,1.5,steel,8);
    if (p.bag) {
        line([[24,151,-5],[28,158,17],[30,198,23],[34,243,21]],gold,1.6);
        oval(36,247,20,18,24,11,ink);
        buckle(36,243,31,6,3,gold,1);
    }
    bind(0);
    loft([[214,26,17],[229,34,22],[246,38,23],[260,34,17],[270,13,9],[271,1,1]].map(([y,x,z])=>[y,x*(.81+.19*b),z]),pants,22);
    if (p.belt) {
        loft([[217,31*b,23],[227,32*b,23]],ink,20);
        buckle(0,222,24,7.5,4,steel,1.2);
    }
    if (p.dress) {
        loft([[205,28,20],[223,33,23],[253,40,33],[308,52,48],[p.dress,73,62],[p.dress+1,1,1]],shirt,40,
            (x,y,z,t)=>({light:.91+.17*sin(13*t),dx:sin(12*t)*2,dy:sin(7*t)*2}));
    }
}

function arms(p,{bind,loft,line,oval,detail},s,id) {
    const { build:b, shirt, skin } = p;
    const w = (p.chunky?1.35:1)*Math.sqrt(b);
    const wrist = 43*s*b;
    const sleeve = p.tee?183:p.cuff?195:218;
    const path = [[145,2,28],[148,10,31],[155,14,34],[166,13,37],[179,13,40],[186,13,42],
        [193,12,43],[204,14,43],[209,15,43],[214,12,43]].filter(([y])=>y<sleeve-3);
    path.push([sleeve-2,p.tee?14:12,43],[sleeve,11,43],[sleeve+1,6,43]);
    bind(id,id+1,ease(181,205));
    loft(path.map(([y,a,x])=>[y,a*w,a*w,s*x*b]),shirt,18,(x,y,z,t)=>({light:.97+.08*cos(t*5+.09*y),dy:1.6*sin(t*2+y*.11)}));
    loft([[sleeve-7,8,42],[sleeve,9,43],[218,7,43],[230,7,43],[236,7,43]].map(([y,a,x])=>[y,a*w,a*w,s*x*b]),skin,14);
    bind(id+1);
    const hw = Math.sqrt(b);
    oval(wrist,235,2,8*hw,12,9*hw,skin);
    oval(wrist-s*5*hw,234,8,4,7,4,skin,10);
    if(detail) for(let j=0;j<4;j++) oval(wrist,241-j*.32,7-j*3.4,6*hw,4,2.4,skin,8);
    if(s===1 && (p.watch||p.gold)) {
        loft([[218,9*w,9*w,wrist],[224,9*w,9*w,wrist]],p.watch?ink:gold,16);
        if (p.watch) {
            oval(wrist+8*w,221,2,2.5,6,6,steel);
            oval(wrist+9*w,221,2,2.2,4.7,4.7,ink);
            line([[wrist+12*w,218,2],[wrist+12*w,221,2],[wrist+12*w,221,5]],steel,.6,5);
        }
    }
    if (p.wings==='ember') {
        for(let i=0;i<4;i++) line([[wrist,240,2],[wrist+s*(9+i*2),233,4*i-5],[wrist+s*(12+i*2),219+i%2*9,1]],
            i%2?0xffad29:0xfb4920,d=>5*(1-d)+.04);
    }
}

function legs(p,{bind,loft,line,oval,detail},s,id) {
    const { leg:k, pants } = p;
    const f = s*(.8+.2*k), mid = f*25;
    bind(id,id+1,ease(283,323));
    const rows = [[231,9,16],[243,20,17],[259,22,18],[271,22,19],[287,21,20],[297,22,21],
        [304,20,22],[312,21,22],[330,21,24],[343,22,25],[348,23,25],[356,20,25],[362,22,25],[371,18,25]];
    loft(rows.filter(([y])=>!p.shorts||y<=304).map(([y,r,x])=>[y,r*k,r*k,f*x]),pants,28,
        (x,y,z,t)=>{
            const fold = sin(6*t+y*.054*s), check = sin(y*.39) > 0;
            const variation = p.plaid ? .95-.34*Number(check)-.32*Number(cos(10*t)>0)
                : p.shorts ? .91+.22*sin(t*7+y*.34)*cos(t*3-y*.15) : .93+.12*fold+.064*sin(2*t-y*.09);
            return {light:variation,dx:fold,dy:1.8*sin(t*2+y*.11)};
        });
    if (p.cargo) oval(34*f,279,7,10,18,11,pants,12);
    if (p.shorts) loft([[290,13,14,21*f],[312,12,13,22*f],[338,11,12,mid],[370,9,11,mid]],p.skin,16);
    if (p.rip) for (let i=0;i<3;i++) {
        const y = 288+i*5+10*s;
        line([[mid-8,y,17],[mid,y+1,21],[mid+8,y-2,17]],i===1?p.skin:0x958684,1.45,6);
    }
    if (detail) {
        line([[s*26,250,20],[s*17,274,21],[s*12,291,18]],p.pants,d=>.2+1.7*sin(d*pi),6);
        if (p.plaid) line([[s*33,247,19],[s*22,275,26],[s*26,321,25],[s*33,359,23]],0x211c2b,2.1,6);
    }
    bind(id+1);
    const boot = p.boots || p.shorts;
    loft([[boot?333:363,18,19,mid],[boot?338:366,19,20,mid],[375,18,20,mid]],ink,18);
    if (boot) for(let i=0;i<4;i++) line([[mid-8,342+i*7,18],[mid+8,344+i*7,18]],0x675451,1.1,5);
    bind(id+2);
    loft([[365,15,16,mid],[373,19,22,mid,3],[381,21,28,mid,9],[391,21,28,mid,9]],p.slug==='ainaz'?0xeacdac:0x28232a,20);
    loft([[385,21,28,mid,9],[388,22,29,mid,9],[394,22,29,mid,9],[396,1,1,mid,9]],p.sole??ink,20);
    if(detail) for (let i=0;i<3;i++) line([[mid-10,373+i*3,21+i*4],[mid,374+i*3,25+i*4],[mid+10,373+i*3,21+i*4]],p.sole??0x574843,1.2,6);
}

function ornaments(p,{line,oval,bind,detail},s) {
    bind(1);
    if (p.bird && s===1) {
        oval(49,151,19,11,14,10,0xdb681a);
        oval(50,140,22,12,10,10,0x743118);
        for(const a of sides) oval(50+a*5,140,31,3,4,2,ink,8);
        oval(50,145,32,2.8,3,3,gold,8);
    }
    if (!p.wings) return;
    const palette = { ember:[0x9b1740,0xff4832,0xff9a22,0xffdc51], onyx:[0x171820,0x28303e,0x323542,0x252633],
        ivory:[0xbfb5ac,0xe3d6c3,0xfff3d9,0xeee7d9] }[p.wings];
    if (p.wings==='ember') {
        for (let j=0;j<8;j++) {
            const x = 65+j*10, base = 205-j*12, sign = j%2===0 ? -1:1;
            line([[s*(x-30),base+31,-17],[s*(x-8),base,-18],[s*(x+sign*11),base-20,-20],
                [s*x,base-36,-21],[s*(x+sign*4),base-50,-21]],j%2?0xff7022:0xffba39,d=>.1+9*(1-d),7,true);
        }
    }
    const rows = detail?4:3;
    for(let i=0;i<rows;i++) for(let j=0;j<6;j++) {
        const width = 138-j*12+i*2, height = 167+j*27-i*23;
        line([[s*15,165,-15],[s*59,128+j*8,-29+i*3],[s*(width-19),height*.66+26,-36+i*5],
            [s*width,height,-40+i*6],[s*(width-6),height+34,-31+i*5]],palette[i],t=> .12+13*sin(t*pi),detail?10:7,true);
    }
}

export function sculptResident(p,tools) {
    const left = p.slot%5*128, top = Math.floor(p.slot/5)*192;
    const uv = (u,v,mix) => [left+Math.max(1,Math.min(127,u)),top+v,mix];
    portrait(p,tools,uv);
    hair(p,tools);
    costume(p,tools,uv);
    for(const s of sides) {
        const id = s<0?3:8;
        arms(p,tools,s,id);
        legs(p,tools,s,id+2);
        ornaments(p,tools,s);
    }
}
