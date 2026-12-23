import { chromium, webkit } from '../../../demian/node_modules/playwright/index.mjs';
import { serveLoadingSite } from '../../../demian/tools/check_loading_budget.mjs';
import { encounterInput } from '../../../demian/resources/js/game/games/dino-run/RunnerUltimateCourse.js';
import Runner from '../../../demian/resources/js/game/games/dino-run/RunnerUltimateModel.js';
import { once } from 'node:events';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const dest=resolve('Saved/Browser');
mkdirSync(dest,{recursive:true});
const results=[];
const servers=[];
const inputs=[];
const ref=new Runner(271);
for(let tick=1;tick<=520;tick++) {
    const e=ref.course.findLast(e=>e.anchor<=tick+18);
    const input=e?encounterInput(e,tick,e.witnessOffset):{jump:tick===1};
    ref.step(1/60,input);
    inputs.push([input,ref.score]);
}
async function host(dir) {
    const s=serveLoadingSite(resolve(dir));
    servers.push(s);
    s.listen(0,'127.0.0.1');
    await once(s,'listening');
    return 'http://127.0.0.1:'+s.address().port+'/';
}
async function measure(browser,origin,hero,mobile,preview) {
    const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(15000);
    try {
        await page.addInitScript(hero=>localStorage.setItem('demian.character.slug.v1',hero),hero);
        await page.goto(origin+(preview?'Demian-DinoRun-Cpp.html?manual&demo&qa&hero='+hero:''));
        if(preview) await page.waitForFunction(()=>window.qa);
        else {
            await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
            await page.evaluate(()=>window.demianGameApplication.launchGame('dino-run',{seed:271}));
            await page.waitForFunction(id=>{
                const game=window.demianGameApplication.activeGame;
                return game?.avatar?.slug===id && game.avatar.atlas?.classicRunner?.naturalWidth===1920;
            },hero);
        }
        const data=await page.evaluate(async({inputs,preview,hero})=>{
            const next=()=>new Promise(requestAnimationFrame);
            const app=window.demianGameApplication,g=app?.activeGame;
            const q=window.qa;
            if(preview) {
                if(q.field(3)!==+(hero==='hannaneh')) throw Error('roster');
                q.key(0,true);
            } else {
                app.runtime.pause({notifyGame:false});
                await g.startSession({seed:271});
            }
            const frames=[],submit=[],seen=new Set();
            let first=0,previous=0;
            for(const [i,[input,score]] of inputs.entries()){
                const time=await next(), start=performance.now();
                if(preview) {
                    q.api._advance(1/60);q.draw();seen.add(q.field(4));
                } else {
                    g.fixedUpdate(1/60,input);g.update(1/60);g.render(1);seen.add(g.avatar.state);
                }
                const cost=performance.now()-start;
                if(i===0)first=performance.now();
                const actual=preview?q.field(1):g.model.score;
                if(actual!==score || (preview?q.field(0):g.model.tick)!==i+1)throw Error('state '+i+' '+actual+' '+score);
                if(i>=40){frames.push(time-previous);submit.push(cost)}
                previous=time;
            }
            const n=x=>Math.round(x*100)/100;
            const p95=x=>n(x.sort((a,b)=>a-b)[Math.ceil(.95*x.length)-1]);
            const canvas=preview?document.querySelector('canvas'):g.context.renderer.bufferContext.canvas;
            return {firstMs:n(first),pixels:[canvas.width,canvas.height],frames:frames.length,
                fps:n(1000*frames.length/frames.reduce((a,b)=>a+b)),frameP95:p95(frames),submitP95:p95(submit),
                score:preview?q.field(1):g.model.score,states:[...seen]};
        },{inputs,preview,hero});
        const engine=browser.browserType().name();
        const key=[engine,mobile?'phone':'desktop',hero,preview?'core':'current'].join('-');
        await page.screenshot({path:resolve(dest,key+'.png')});
        assert.deepEqual(errors,[]);
        console.log(key,data.firstMs,data.fps,data.score);
        results.push({engine,mobile,hero,preview,...data});
        writeFileSync(resolve(dest,'bench.json'),JSON.stringify(results,null,2)+'\n');
    }catch(err){
        console.error(errors.slice(0,2));throw err;
    }finally{await page.close()}
}
try {
    const live=await host('../../playable'),candidate=await host('Saved/Preview');
    for(const engine of [chromium,webkit]){
        const browser=await engine.launch(engine===chromium?{executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE}:{});
        try {
            for(const mobile of [false,true])for(const hero of ['helia','hannaneh']){
                const reverse=hero==='hannaneh';
                for(const preview of [reverse,!reverse])await measure(browser,preview?candidate:live,hero,mobile,preview);
            }
        }finally{await browser.close()}
    }
    assert.equal(results.length,16);
}finally{for(const s of servers)s.close()}
