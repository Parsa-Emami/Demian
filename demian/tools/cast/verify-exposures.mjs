import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { build } from 'vite';
import { buildMotion } from './timeline.mjs';
import { samplePose } from './poses.mjs';
import { subjects } from './released-subjects.mjs';

const motion=buildMotion();
const poses=[
    ['world','idle','s',0],['world','run','e',3],['world','jump','nw',1],
    ['combat','combat-idle','left',0],['combat','combat-idle','left',1],['combat','special','right',4],
    ['combat','knockdown','left',1],
].map(([family,name,direction,tick])=>{
    const clip=motion.groups[family].clips.find(c=>c.name===name && c.direction===direction);
    assert.ok(clip?.frames[tick]!==undefined,name);
    return {...samplePose(motion,clip,tick),x:0,y:0};
});
const cast=subjects.map(actor=>({...actor,texture:'data:image/webp;base64,'+
    readFileSync(join(import.meta.dirname,'../..',actor.source)).toString('base64')}));
const entry=join(import.meta.dirname,'verify-entry.mjs');
const bundle=await build({configFile:false,publicDir:false,logLevel:'error',plugins:[{
    name:'verify-exposures',
    resolveId(id) {if (id===entry) return id;},
    load(id) {
        if (id===entry) return ['paint','practice/exposures'].map(name=>
            'export * from '+JSON.stringify(join(import.meta.dirname,name+'.mjs'))+';').join('\n');
    },
}],build:{target:'es2022',write:false,lib:{entry,name:'Exposures',formats:['iife']}}});
const browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,args:['--disable-gpu']});
try {
    const page=await browser.newPage();
    await page.addScriptTag({content:bundle[0].output.find(item=>item.type==='chunk').code});
    const report=await page.evaluate(async({poses,cast})=>{
        const {paint,paintExposure,clearExposures}=window.Exposures;
        const canvas=document.createElement('canvas');
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        const tiles=new Set();
        const mask=document.createElement('canvas');
        mask.width=128;
        mask.height=256;
        const ink=mask.getContext('2d');
        ink.setTransform(.8,0,0,.8,64,64);
        const direct=[],cached=[];
        let count=0;
        function check(test,reason) { if (!test) throw Error(reason); }
        function render(actor,image,p,zoom,mode,live) {
            const w=240*zoom,h=208*zoom;
            if (canvas.width!==w) { canvas.width=w; canvas.height=h; }
            const x=120*zoom,y=88*zoom;
            ctx.resetTransform();
            ctx.clearRect(0,0,w,h);
            ctx.setTransform(zoom,0,0,zoom,x,y);
            ctx.imageSmoothingQuality='high';
            const start=performance.now();
            if (mode==='direct') paint(ctx,actor,image,p);
            else paintExposure(ctx,actor,image,p,live);
            ctx.getImageData(x,y,1,1);
            const elapsed=performance.now()-start;
            if (zoom===1 && mode==='direct') direct.push(elapsed);
            if (mode==='repeat') cached.push(elapsed);
            const transform=ctx.getTransform();
            check(transform.e===x && transform.f===y && transform.a===zoom && transform.d===zoom,'Leaked transform');
            return ctx.getImageData(0,0,w,h).data;
        }
        for (const actor of cast) {
            const image=new Image();
            image.src=actor.texture;
            await image.decode();
            const compare=(p,zoom,live,shared=false)=>{
                const label=actor.slug+' '+p.key;
                const ref=render(actor,image,p,zoom,'direct',live);
                const initial=render(actor,image,p,zoom,'first',live);
                const repeat=zoom===1 || shared ? render(actor,image,{...p},zoom,'repeat',live) : initial;
                let area=0,error=0,colorError=0;
                for (let i=3;i<ref.length;i+=4) {
                    if (ref[i]>64) area++;
                    if (ref[i]>64 && !initial[i]) throw Error('Clipped '+label+' at '+(i>>2)%canvas.width+','+Math.floor(i/4/canvas.width));
                    error+=Math.abs(initial[i]-ref[i]);
                    for (let j=i-3;j<=i;j++) {
                        if (initial[j]!==repeat[j]) throw Error('Stale exposure '+label);
                        if (shared) colorError+=Math.abs(initial[j]*initial[i]-ref[j]*ref[i])/255;
                        else if (zoom>1 && initial[j]!==ref[j]) throw Error('Zoom lost detail '+label);
                    }
                }
                check(area>800 && error/area<1,'Coverage changed '+label+' '+error/area);
                if (shared) check(colorError/area<2,'Changed cast colors '+label+' '+colorError/area);
                count++;
            };
            for (const p of poses) compare(p,1,p.key.startsWith('world_'));
            paintExposure(ink,actor,image,poses[1],true);
            compare(poses[1],1.25,true,true);
            compare({...poses[1],progress:.321},1.25,true);
            compare(poses[1],3,true);
            if (actor.wings || actor.companion || actor.slug==='sinoo') {
                const p=poses[1];
                compare({...p,progress:.333},1,true);
                compare({...p,progress:.334},1,true);
                compare({...p,blink:true},1,true);
                compare({...p,still:true},1,true);
            }
        }
        clearExposures();
        const actor=cast[0],image=new Image();
        image.src=actor.texture;
        await image.decode();
        const draw=ctx.drawImage;
        ctx.drawImage=function(tile,...args) {
            tiles.add(tile);
            return draw.call(this,tile,...args);
        };
        ctx.resetTransform();
        for (let i=0;i<96;i++) {
            paintExposure(ctx,actor,image,{...poses[3],progress:i/96},false);
            paintExposure(ctx,actor,image,{...poses[0],phase:i/96},true);
        }
        paintExposure(ink,actor,image,poses[1],true);
        ctx.setTransform(1.075,0,0,1.075,120,88);
        let shared=false;
        ctx.drawImage=function(tile,...args) {
            shared=tiles.has(tile) && tile.width===260 && tile.height===220 && args.join(',')==='-104,-76,208,176';
            return draw.call(this,tile,...args);
        };
        paintExposure(ctx,actor,image,{...poses[1]},true);
        check(shared,'The cast mask and live body did not share the supersampled exposure');
        const pixels=[...tiles].reduce((n,t)=>n+t.width*t.height,0);
        check(tiles.size===49 && pixels<=2*1024*1024,'Surface budget exceeded '+pixels);
        clearExposures();
        check([...tiles].every(t=>!t.width && !t.height),'Surfaces survived game exit');
        const median=times=>Number(times.sort((a,b)=>a-b)[times.length>>1].toFixed(2));
        return {actors:cast.length,comparisons:count,pixels,directMedianMs:median(direct),repeatMedianMs:median(cached)};
    },{poses,cast});
    console.log(report);
} finally {
    await browser.close();
}
