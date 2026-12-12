const ink = '#170f18';
const shade = (hex, amount) => {
    const n = parseInt(hex,16);
    const component = shift => Math.min(255, Math.round(((n>>shift)&255)*amount));
    return 'rgb(' + [component(16),component(8),component(0)].join(',') + ')';
};

function stroke(ctx, from, to, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.stroke();
}

function patch(ctx, points, color, edge=ink, border=1.6) {
    ctx.beginPath();
    for (const point of points) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (border) { ctx.lineWidth=border; ctx.strokeStyle=edge; ctx.stroke(); }
}

function segment(ctx, a,b,width,material,light) {
    stroke(ctx,a,b,width+3,ink);
    stroke(ctx,a,b,width,shade(material,light*.73));
    stroke(ctx,[a[0]+1,a[1]-1],[b[0]+1,b[1]-1],width*.73,shade(material,light));
    stroke(ctx,[a[0]+2,a[1]-1],[(a[0]+b[0])/2+2,(a[1]+b[1])/2-1],width*.22,shade(material,1.34*light));
}

function leg(ctx, actor, limb) {
    const { joint,knee,ankle,foot,angle,near } = limb;
    const light = near ? 1 : .72;
    const [,cloth,shoe] = actor.palette;
    const width = actor.build * (actor.cut==='plaid' || actor.cut==='wrap' ? 19 : 15);
    segment(ctx,joint,knee,width,cloth,light);
    segment(ctx,knee,ankle,width*.83,cloth,light);
    ctx.save();
    ctx.translate(...knee);
    ctx.rotate(Math.atan2(knee[0]-ankle[0],ankle[1]-knee[1]));
    if (actor.cut==='cargo') patch(ctx,[[-7,-7],[3,-8],[4,1],[-6,2]],shade(cloth,light*1.2));
    if (actor.cut==='plaid') {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-7,-11,15,Math.min(24,11+Math.hypot(knee[0]-ankle[0],knee[1]-ankle[1])),5);
        ctx.clip();
        for (let i=-14;i<=14;i+=7) stroke(ctx,[-7,i],[7,i-1],2,shade(cloth,light*.57));
        for (const i of [-4,3]) stroke(ctx,[i,-14],[i,14],2,shade(cloth,light*1.55));
        ctx.restore();
    }
    stroke(ctx,[-4,4],[4,2],1.5,shade(cloth,light*1.42));
    ctx.restore();
    ctx.save();
    ctx.translate(...foot);
    const pitch = foot[1]===0 ? 0 : angle;
    ctx.translate(0,-Math.abs(Math.sin(pitch))*13);
    ctx.rotate(pitch);
    patch(ctx,[[-7,-10],[4,-10],[8,-7],[14,-5],[15,-2],[12,-1],[-7,-1]],shade(shoe,light));
    stroke(ctx,[-5,-3],[12,-3],1.8,shade(shoe,1.45*light));
    stroke(ctx,[3,-8],[6,-6],1.5,shade(shoe,.51));
    ctx.restore();
}

function arm(ctx, actor, limb, facing) {
    const { shoulder,elbow,wrist,near } = limb;
    const [cloth,,,skin] = actor.palette;
    const light = near ? 1 : .77;
    const width = 10*actor.build;
    const split = Math.max(0,actor.sleeve*2-1);
    const cuff = elbow.map((v,i)=>v+(wrist[i]-v)*split);
    segment(ctx,shoulder,elbow,width+1,cloth,light);
    segment(ctx,elbow,wrist,width*.79,split>.74?cloth:skin,light);
    if (split>0) segment(ctx,elbow,cuff,width*.96,cloth,light);
    if (actor.watch && (near === (facing < 0))) {
        const band = wrist.map((v,i)=>v+(elbow[i]-v)*.32);
        stroke(ctx,band,[band[0]+.1,band[1]],width+2,ink);
        stroke(ctx,band,[band[0]+1,band[1]],width*.54,'#e6c281');
    }
    ctx.save();
    ctx.translate(...wrist);
    ctx.rotate(Math.atan2(wrist[1]-elbow[1],wrist[0]-elbow[0])*.55);
    patch(ctx,[[-4,-4],[1,-6],[6,-4],[7,1],[4,5],[-3,4]],shade(skin,light));
    stroke(ctx,[0,-3],[4,-2],2,shade(skin,light*1.32));
    stroke(ctx,[0,1],[4,2],1.4,shade(skin,light*.66));
    ctx.restore();
}

function wings(ctx, actor, pose) {
    const [x,y] = pose.neck;
    ctx.save();
    ctx.translate(x-9,y+13);
    const fold=Math.max(.18,Math.min(1,(-y-14)/52));
    ctx.scale(.7+fold*.3,fold);
    ctx.rotate(.96*pose.wing);
    const color=actor.wings;
    const reach=1+pose.wing*.43;
    ctx.scale(reach,1);
    patch(ctx,[[4,0],[-16,-19],[-30,-15],[-42,3],[-36,36],[-22,51],[-17,22],[-5,14]],shade(color,.7));
    for (let i=0;i<8;i++) {
        const x=-33+i*3.6, y=-4-i*.8;
        const depth=52-i*4;
        patch(ctx,[[x,y],[x-5,y+17],[x+3,y+depth],[x+7,y+18],[x+6,y+3]],
            shade(color,.68+i*.055),shade(color,.41),1);
        stroke(ctx,[x+1,y+5],[x+2,y+depth*.76],1.5,shade(color,1.32));
    }
    stroke(ctx,[-29,-10],[-16,-15],4,shade(color,1.25));
    ctx.restore();
}

function torso(ctx, actor, pose) {
    const [cloth,pants] = actor.palette;
    const half = 14.5*actor.build;
    const h = Math.hypot(pose.neck[0]-pose.hip[0],pose.neck[1]-pose.hip[1]);
    ctx.save();
    ctx.translate(...pose.hip);
    if (['dress','pleat'].includes(actor.cut)) {
        const length = Math.min(42, -pose.hip[1]-4);
        const flare = 21 + Math.abs(pose.limbs[0].foot[0]-pose.limbs[1].foot[0])*.22;
        patch(ctx,[[-half,-9],[half,-7],[flare,length-4],[0,length],[-flare,length-3]],shade(pants,.92));
        for (let i=-2;i<=2;i++) stroke(ctx,[i*4,0],[i*flare*.38,length-5],2.4,shade(pants,i%2 ? 1.32 : .62));
    }
    ctx.rotate(pose.lean);
    if (['hood','bomber'].includes(actor.cut)) patch(ctx,[[-9,-h-1],[-half-9,-h+4],[-half-4,-h+16],[0,-h+12]],shade(cloth,.74));
    patch(ctx,[[-half,-h+8],[-8,-h-3],[7,-h-3],[half,-h+6],[half+1,-8],[half-1,3],[-half,3],[-half-2,-8]],shade(cloth,.88));
    patch(ctx,[[-3,-h+2],[half-4,-h+4],[half-1,-8],[6,-4],[-5,-9]],shade(cloth,1.13),ink,0);
    stroke(ctx,[-half+2,0],[half-1,-1],3,shade(cloth,.62));
    stroke(ctx,[1,-5],[half-3,-8],1.6,shade(cloth,1.45));
    if (['button','polo','zip','pullover','wrap','bomber'].includes(actor.cut)) {
        const accent=actor.cut==='pullover' ? '#fff5e4' : shade(cloth,1.55);
        stroke(ctx,[-5,-h+1],[7,-h+8],3,accent);
        stroke(ctx,[8,-h+8],[actor.cut==='wrap'?-8:9,-3],1.5,shade(cloth,.52));
        if (actor.cut==='button') for(let i=12;i<h;i+=7) stroke(ctx,[8,-h+i],[9,-h+i],1.7,'#dbc5aa');
    }
    if (actor.cut==='print' || actor.cut==='plaid') {
        stroke(ctx,[0,-h+13],[11,-h+12],3,'#dfc4ad');
        stroke(ctx,[7,-h+14],[4,-h+22],2,'#a34339');
    }
    if (actor.cut==='dress') {
        stroke(ctx,[-9,-h+4],[-14,-5],2,'#c2975c');
        patch(ctx,[[-21,-14],[-9,-13],[-7,-2],[-22,-1]],'#211e24','#bc9658',1.4);
    }
    ctx.restore();
}

function portrait(ctx, image, actor, pose, direction, trailing) {
    const [sx,sy,w,h,anchor,neck,bottom] = actor[direction];
    const factor=140/h;
    ctx.save();
    ctx.translate(...pose.neck);
    ctx.rotate(pose.lean * (trailing ? .47 : .69));
    ctx.scale(pose.facing*factor,factor);
    if (trailing) {
        const x=pose.facing===1 ? 0 : anchor+actor.hair;
        const width=pose.facing===1 ? anchor-actor.hair : w-x;
        if (width>0 && bottom>neck) ctx.drawImage(image,sx+x,sy+neck-4,width,bottom-neck+4,x-anchor,-4,width,bottom-neck+4);
    } else {
        if (actor.wings) {
            ctx.beginPath();
            ctx.rect(-w,-neck,w*2,neck*.64);
            ctx.rect(-16,-neck*.38,32,neck*.4);
            ctx.clip();
        }
        ctx.drawImage(image,sx,sy,w,neck+1,-anchor,-neck,w,neck+1);
    }
    ctx.restore();
}

export function paintRosterFrame(ctx, image, actor, pose, direction) {
    ctx.lineJoin='round';
    ctx.lineCap='round';
    ctx.scale(pose.facing,1);
    if (actor.wings) wings(ctx,actor,pose);
    if (actor.hair) portrait(ctx,image,actor,pose,direction,true);
    arm(ctx,actor,pose.limbs[1],pose.facing);
    leg(ctx,actor,pose.limbs[1]);
    leg(ctx,actor,pose.limbs[0]);
    torso(ctx,actor,pose);
    portrait(ctx,image,actor,pose,direction,false);
    arm(ctx,actor,pose.limbs[0],pose.facing);
}
