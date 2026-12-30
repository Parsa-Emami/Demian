import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { build } from 'vite';
import { buildMotion } from './timeline.mjs';
import { samplePose } from './poses.mjs';
import { subjects } from './subjects.mjs';

const full = process.argv.includes('--full');
const motion = buildMotion();
const samples = [];
for (const group of Object.values(motion.groups)) {
    for (const clip of group.clips) {
        const every = /^(slide|knockdown|defeat|get-up|record-break|special|light-1|arena-jab)$/;
        if (!full && !every.test(clip.name) && !['idle','run','sprint','jump','win','celebrate'].includes(clip.name)) continue;
        for (let i=0;i<clip.frames.length;i++) {
            if (!full && !every.test(clip.name) && i!==0 && i!==Math.floor(clip.frames.length*.5)) continue;
            samples.push(samplePose(motion,clip,i));
        }
    }
}

const bundle = await build({ configFile:false, publicDir:false, logLevel:'error', build:{
    write:false, target:'es2022', lib:{entry:join(import.meta.dirname,'special.mjs'), name:'ClassicEffects', formats:['iife']},
}});
const browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE || undefined,
    args:['--disable-dev-shm-usage','--disable-gpu']});
try {
    const page = await browser.newPage();
    await page.addScriptTag({content:bundle[0].output.find(item=>item.type==='chunk').code});
    const result = await page.evaluate(json=>{
        const { frames, cast } = JSON.parse(json);
        const { paintEffects } = window.ClassicEffects;
        const canvas = document.createElement('canvas');
        const w=198,h=196,cx=99,cy=166;
        canvas.width=w;
        canvas.height=h;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        const draw=(actor,p,stage,row)=>{
            ctx.clearRect(0,0,w,h);
            ctx.save();
            ctx.translate(cx+p.x,cy+p.y);
            ctx.scale(p.side,1);
            ctx.lineJoin=ctx.lineCap='round';
            const layer=(name,arm)=>paintEffects(ctx,actor,p,name,arm);
            if (stage) layer(stage,row);
            else {
                layer('back');
                layer('rear');
                for (const arm of p.arms) layer('hand',arm);
                layer('front');
            }
            ctx.restore();
            if (!ctx.getTransform().isIdentity || ctx.globalAlpha!==1) throw Error('Canvas state leaked by '+actor.slug+' '+p.key);
            const bytes=ctx.getImageData(0,0,w,h).data;
            let count=0,hash=0;
            for (let i=3;i<bytes.length;i+=4) {
                if (bytes[i]<60) continue;
                const x=(i>>2)%w-cx,y=((i>>2)/w|0)-cy;
                if (Math.abs(x)>=80 || y>=9 || y<=-150) throw Error('Clipped '+actor.slug+' '+p.key+' at '+x+','+y);
                count++;
                hash=Math.imul(hash,31)+bytes[i-3]+bytes[i-2]*3+bytes[i-1]*5;
            }
            return { count,hash };
        };
        const actor=slug=>cast.find(row=>row.slug===slug);
        const idle=frames.find(p=>p.action==='idle'&&p.heading==='s');
        const attack=frames.find(p=>p.key==='right/special_4');
        const runner=frames.find(p=>p.runner&&p.action==='run'&&p.side===1);
        const fail=(subject,reason)=>{throw Error(subject.slug+' '+reason);};
        let paintCount=0;
        for (const a of cast) {
            const attached=a.wings||a.companion||a.slug==='sinoo';
            for (const p of frames) {
                if (!attached&&!/^(arena-|light-|heavy|charged|counter|special|ultimate|jump-attack|downward-attack|record-break|victory|celebrate|salute|wave|win)/.test(p.actionKey??p.action)) continue;
                const {count}=draw(a,p);
                if (attached&&!count) fail(a,'invisible attachment at '+p.key);
                paintCount++;
            }
            if (!draw(a,attack).count) fail(a,'missing strike');
            if (!attached && draw(a,idle).count) fail(a,'unwanted idle effect');
            if (attached) {
                const still={...runner,still:true,follow:0,flutter:0};
                if (draw(a,still).hash!==draw(a,{...still,progress:.25}).hash) fail(a,'unrequested motion');
                if (draw(a,runner).hash===draw(a,{...runner,progress:.28}).hash) fail(a,'no secondary motion');
            }
            if (a.wings) {
                for (const p of frames.filter(p=>p.action==='idle'&&!p.runner)) {
                    const rear=draw(a,p,'rear').count>0;
                    const back=draw(a,p,'back').count>0;
                    if (rear!==p.rear || back===p.rear) fail(a,'wrong occlusion '+p.key);
                }
            }
        }
        for (const arm of idle.arms) {
            if (!draw(actor('sinoo'),idle,'hand',arm).count) fail(actor('sinoo'),'missing flame');
        }
        return {subjects:cast.length,samples:frames.length,draws:paintCount};
    },JSON.stringify({cast:subjects,frames:samples}));
    assert.equal(result.subjects,subjects.length);
    assert.ok(result.draws>result.samples);
    console.log(JSON.stringify(result));
} finally {
    await browser.close();
}
