import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import assert from 'node:assert/strict';

const base=resolve(import.meta.dirname,'../..');
const site=resolve(process.env.DEMIAN_QA_SITE ?? resolve(base,'public'));
const output=resolve(process.env.DEMIAN_QA_REPORT_DIR ?? resolve(base,'storage/app/qa/roster'));
const exhaustive=process.argv.includes('--all');
const mime={'.webp':'image/webp','.json':'application/json','.js':'text/javascript'};
const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    if (path==='/') { res.setHeader('Content-Type','text/html'); res.end('<!doctype html><body></body>'); return; }
    const root=path.startsWith('/resources/js/game/combat/') ? base : site;
    const file=resolve(root,'.'+path);
    if (!(path.startsWith('/assets/combat/') || path.startsWith('/resources/js/game/combat/'))
        || !file.startsWith(root+sep) || !Object.hasOwn(mime,extname(file))) {
        res.writeHead(404);res.end();return;
    }
    res.setHeader('Content-Type',mime[extname(file)]);
    createReadStream(file).on('error',()=>{res.writeHead(404);res.end();}).pipe(res);
});
await mkdir(output,{recursive:true});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let browser;
try {
    browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    const report=await page.evaluate(async exhaustive=>{
        const {loadRosterRig}=await import('/resources/js/game/combat/CombatRosterRig.js');
        const {ROSTER_TIMING,ROSTER_PROFILES}=await import('/resources/js/game/combat/CombatRosterPose.js');
        const data=await fetch('assets/combat/roster-v1/rigs.json').then(r=>r.json());
        const slugs=Object.keys(data.actors);
        const signal=new AbortController().signal;
        const shots=[['combat-idle',0],['light-1',3],['heavy',5],['dodge-roll',4],['backward',6],['guard-idle',2]];
        const sheet=document.createElement('canvas');
        sheet.width=1600;sheet.height=12*143+48;
        const ctx=sheet.getContext('2d');
        ctx.imageSmoothingEnabled=false;
        const captures=[];
        const checks=[];
        const clipped=[], supportFailures=[];
        let maxBytes=0, maxSupportError=0;
        for (const profile of exhaustive?Object.keys(ROSTER_PROFILES):['desktop']) {
            const start=performance.now();
            let visited=0;
            for (const [i,slug] of slugs.entries()) {
                const pack=await loadRosterRig(slug,profile,signal);
                if (!pack?.rig) throw Error('No rig for '+slug);
                maxBytes=Math.max(maxBytes,pack.rig.bytes);
                if (profile==='desktop') {
                    const row=i%12;
                    if (!row) {
                        ctx.fillStyle='#151f31';ctx.fillRect(0,0,sheet.width,sheet.height);
                        ctx.fillStyle='#e4bd7d';ctx.font='bold 16px sans-serif';
                        for (let side=0;side<2;side++) for (const [j,[id]] of shots.entries())
                            ctx.fillText(id,146+side*725+j*120,30);
                    }
                    const y=48+row*143;
                    ctx.fillStyle=row%2?'#233248':'#30445a';ctx.fillRect(0,y,sheet.width,142);
                    ctx.fillStyle='#f4e9ce';ctx.font='bold 16px sans-serif';ctx.fillText(slug,12,y+78);
                    for (const [side,direction] of ['right','left'].entries()) {
                        for (const [j,[id,index]] of shots.entries()) {
                            const frame=pack.rig.frame(direction,id,index);
                            const [x0,y0,w,h]=frame.rect;
                            ctx.drawImage(frame.image,x0,y0,w,h,187+side*725+j*120-frame.pivot[0],y+121-frame.pivot[1],w,h);
                            if (frame.pet) ctx.drawImage(frame.pet.image,...frame.pet.rect,175+side*725+j*120+frame.pet.offset*1.6,y+94,25,27);
                        }
                    }
                    if (row===11) captures.push(sheet.toDataURL('image/webp',.95).split(',')[1]);
                }
                for (const direction of ['left','right']) {
                    for (const [key,timing] of Object.entries(ROSTER_TIMING)) {
                        for (let k=0;k<timing.durations.length;k++) {
                            const result=pack.rig.frame(direction,key,k);
                            const [x,y,w,h]=result.rect;
                            const pixels=result.image.getContext('2d').getImageData(x,y,w,h).data;
                            let bottom=-1,edge=false;
                            for (let n=3;n<pixels.length;n+=4) {
                                if (pixels[n]<100) continue;
                                const p=n>>2;
                                bottom=Math.floor(p/w);
                                if (p<w || p>=w*(h-1) || p%w===0 || p%w===w-1) edge=true;
                            }
                            if (bottom<0) throw Error('Empty pose '+slug+'/'+key);
                            if (edge && clipped.length<20) clipped.push({slug,direction,key,k,profile});
                            if (result.groundContact.length) {
                                const error=Math.abs(bottom+1-result.pivot[1]);
                                if (error>2 && supportFailures.length<18) supportFailures.push({slug,direction,key,k,profile,error});
                                maxSupportError=Math.max(maxSupportError,error);
                            }
                            visited++;
                        }
                    }
                }
            }
            checks.push({profile,visited,elapsedMs:Math.round(performance.now()-start)});
        }
        return {slugs,captures,checks,clipped,supportFailures,maxBytes,maxSupportError,actions:Object.keys(ROSTER_TIMING).length};
    },exhaustive);
    for (const [i,capture] of report.captures.entries()) await writeFile(resolve(output,'roster-'+(i+1)+'.webp'),Buffer.from(capture,'base64'));
    delete report.captures;
    report.browser=browser.version();
    report.physicalDeviceMeasured=false;
    await writeFile(resolve(output,'rig-report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report));
    assert.equal(report.slugs.length,24);
    assert.equal(report.checks.length,exhaustive?6:1);
    assert.deepEqual(report.clipped,[]);
    assert.ok(report.maxSupportError<=2);
    assert.ok(report.maxBytes<=5*1024*1024);
} finally {
    await browser?.close();
    server.close();
}
