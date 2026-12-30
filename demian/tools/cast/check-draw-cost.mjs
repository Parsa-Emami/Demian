import { chromium } from 'playwright';
import { build } from 'vite';
import { resolve,join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';

const root=resolve(process.argv[2] ?? 'storage/app/qa/ensemble/Practice');
const entry=join(import.meta.dirname,'measure-entry.mjs');
const bundle=await build({configFile:false,publicDir:false,logLevel:'error',plugins:[{
    name:'cast-measure',enforce:'pre',
    resolveId(id){if(id===entry)return id;},
    load(id){
        if(id===entry)return ['paint','poses','pair'].map(file=>
            'export * from '+JSON.stringify(join(import.meta.dirname,file+'.mjs'))+';').join('\n');
    },
}],build:{target:'es2022',write:false,lib:{entry,name:'DrawCost',formats:['iife']}}});
const browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,args:['--disable-gpu']});
try {
    const page=await browser.newPage({reducedMotion:'reduce'});
    await page.goto(pathToFileURL(join(root,'index.html')).href);
    await page.waitForSelector('#cast button');
    await page.addScriptTag({content:bundle[0].output.find(a=>a.type==='chunk').code});
    const result=await page.evaluate(async()=>{
        const {paint,samplePose,paintReference}=window.DrawCost;
        const {motion,cast,references,runner}=JSON.parse(document.getElementById('payload').textContent);
        const load=async texture=>{
            const image=new Image();
            image.src=texture;
            await image.decode();
            return image;
        };
        const actors=[...references,...cast];
        runner.image=await load(runner.texture);
        const art=await Promise.all(actors.map(a=>load(a.texture)));
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=256;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        const samples=[], rows=[];
        const stats=times=>{
            const sorted=times.slice().sort((a,b)=>a-b);
            const q=p=>Number(sorted[Math.ceil(sorted.length*p)-1].toFixed(2));
            return {count:times.length,p50:q(.50),p95:q(.95),p99:q(.99)};
        };
        for (const [family,action] of [['world','run'],['runner','sprint'],['combat','light-1']]) {
            const clips=motion.groups[family].clips.filter(c=>c.name===action);
            for (const [index,actor] of actors.entries()) {
                const times=[];
                for(let i=0;i<36;i++){
                    const clip=clips[i%clips.length];
                    const ordinal=Math.floor(i/clips.length)%clip.frames.length;
                    const start=performance.now();
                    const p=samplePose(motion,clip,ordinal);
                    ctx.setTransform(1,0,0,1,0,0);
                    ctx.clearRect(0,0,256,256);
                    ctx.setTransform(1.6,0,0,1.6,128,256*motion.groups[family].spec.pivot[1]);
                    if(actor.baseline)paintReference(ctx,actor.slug,art[index],motion,clip,p,runner);
                    else paint(ctx,actor,art[index],p);
                    ctx.getImageData(128,128,1,1);
                    const elapsed=performance.now()-start;
                    if(i>=4){times.push(elapsed);samples.push(elapsed);}
                }
                rows.push({slug:actor.slug,family,action,...stats(times)});
            }
        }
        return {unit:'ms', scope:'single Canvas 2D actor and pose at 256px with synchronous readback',
            physical:false,includesEnvironment:false,includesUI:false,summary:stats(samples),rows};
    });
    writeFileSync(resolve(root,'../draw-cost.json'),JSON.stringify(result,null,2)+'\n');
    console.log(result.summary);
} finally {await browser.close();}
