import { contactShade, finishRally, lightShaft, paintMaterial, rallyOn, rallySky, sunGlow } from './RallyLight.js';

export function boardSurround(ctx,w,h,night) {
    const radius = Math.min(w,h);
    const rail = Math.min(w*.22,h*.29);
    const skyHeight = Math.min(h*.54,rail*2.7);
    for (const sign of [-1,1]) {
        ctx.save();
        ctx.translate(sign<0 ? 0 : w,0);
        ctx.scale(-sign,1);
        ctx.beginPath();
        ctx.rect(0,0,rail,h);
        ctx.clip();
        const shade = ctx.createLinearGradient(0,0,rail,0);
        shade.addColorStop(0,'#2c1a17bd');
        shade.addColorStop(1,'#2c1a1700');
        if (rallyOn('noise')) {
            ctx.fillStyle = shade;
            ctx.fillRect(0,0,rail,h);
        }
        paintMaterial(ctx,0,0,rail,h,{kind:'wood',scale:radius/430,alpha:.7});
        ctx.restore();
    }
    rallySky(ctx,0,0,w,skyHeight,.15,night,true);
    for (const sign of [-1,1]) {
        const x = w*(.5+sign*.446);
        lightShaft(ctx,x,0,rail*1.35,skyHeight*1.56,-sign*rail*.45,.68,night);
        contactShade(ctx,x+sign*.22*rail,h*.61,rail*1.05,h*.5,.53,sign*.15);
        contactShade(ctx,x,h*.8,rail*.9,h*.31,.58);
        sunGlow(ctx,x,.145*h,rail*.85,skyHeight*.69,.51,night);
        if (rallyOn('reflection')) {
            ctx.save();
            ctx.fillStyle = night ? '#a1cdff' : '#ffd897';
            for (let n=0;n<11;n++) {
                const rx = rail*(.045+.08*Math.sin(n*17)**2);
                ctx.globalAlpha = .26*(1-n/11);
                ctx.fillRect(x-rx+rail*.022*Math.cos(n*72),h*(.67+n*.008),rx*2,h*.002);
            }
            ctx.restore();
        }
    }
    finishRally(ctx,w,h,0,night,true);
}

export function circuitLight(ctx,x,y,size,sign,dark,cinema=false) {
    contactShade(ctx,x,y,size*2.5,size,.4);
    contactShade(ctx,x-sign*size*.48,y+size*1.1,size*1.1,size*3.1,.42,-sign*.6);
    lightShaft(ctx,x+sign*size*2.5,y-size*6,size*6,size*10,-sign*size*4.8,.46,dark,cinema ? 'circuit' : null);
    sunGlow(ctx,x,y,size*2,size*1.3,.46,dark);
    if (rallyOn('reflection')) {
        ctx.save();
        ctx.fillStyle = dark ? '#93c8ff' : '#ffba6f';
        for (let i=1;i<=8;i++) {
            const w = (.26+.092*Math.cos(i*13.7))*size;
            ctx.globalAlpha *= .78;
            ctx.fillRect(x-w,y+size*.1*i,w*2,.054*size);
        }
        ctx.restore();
    }
}
