import { chromium } from 'playwright';
import { once } from 'node:events';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { requestWorkerFromPage } from '../../tests/js/helpers/PwaWorkerClient.js';
import { trials } from '../../resources/js/game/games/boss-arena/LanternPresentation.js';
import { BOSS_ARENA_BOSSES } from '../../resources/js/game/games/boss-arena/BossArenaModes.js';

const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE ?? '_site'));
server.listen(0,'127.0.0.1');
await once(server,'listening');
const browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE});
const report = { browser:browser.version(), physicalDevice:false, gpuMeasured:false, samples:[] };
try {
    const page = await browser.newPage({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, reducedMotion:'reduce' });
    const cdp = await page.context().newCDPSession(page);
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        localStorage.setItem('demian.character.slug.v1','helia');
        Object.defineProperty(navigator,'connection',{value:{saveData:true}});
    });
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),null,{timeout:45000});
    const installed=await requestWorkerFromPage(page,'DEMIAN_PACK_DOWNLOAD','boss-arena');
    assert.equal(installed.games['boss-arena'],true);
    await cdp.send('Network.enable');
    await page.context().setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await cdp.send('Network.overrideNetworkState',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    assert.deepEqual(await page.evaluate(async()=>[navigator.onLine,
        await fetch('/probe-offline',{method:'POST',cache:'no-store'}).then(()=>false,()=>true)]),[false,true]);
    report.offline = true;
    await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
    await page.evaluate(()=>window.demianGameApplication.launchGame('boss-arena',{seed:271}));
    await page.evaluate(()=>window.demianGameApplication.runtime.pause({notifyGame:false}));
    let peak=0;
    for (let i=0;i<10;i++) {
        for (const slug of ['helia','hannaneh']) {
            const count=await page.evaluate(async({boss,trials,slug})=>{
                const game=window.demianGameApplication.activeGame;
                let count=0;
                for(const {id,index} of trials) {
                    await game.startSession({seed:271});
                    await game.begin({slug,mode:id,choice:'story',bossId:index?boss:'style-1'});
                    if (game.trial?.mode!==index || game.trialActors[0].pack.character!==slug) throw Error('Entry failed '+id+' '+slug);
                    for(let tick=0;tick<120;tick++) {
                        game.fixedUpdate(1/60,{x:tick<39?1:0,jump:tick===12,light:tick===60,guard:tick>86,parry:tick===86});
                        if (tick%6===0) game.render(1);
                    }
                    if (game.trial.tick<120) throw Error('Early exit');
                    count++;
                }
                return count;
            },{slug,boss:BOSS_ARENA_BOSSES[0].id,trials});
            assert.equal(count,15);
            peak=Math.max(peak,(await cdp.send('Runtime.getHeapUsage')).usedSize);
        }
        await cdp.send('HeapProfiler.collectGarbage');
        const heap=await cdp.send('Runtime.getHeapUsage');
        report.samples.push({entries:30*(i+1), usedJSBytes:heap.usedSize, ...await cdp.send('Memory.getDOMCounters')});
        assert.deepEqual(errors,[]);
    }
    report.maxSampleJSBytes=peak;
    const first=report.samples[0], last=report.samples.at(-1);
    report.retainedJSChange=last.usedJSBytes-first.usedJSBytes;
    assert.equal(first.documents,last.documents);
    assert.equal(first.jsEventListeners,last.jsEventListeners);
    assert.equal(first.nodes,last.nodes);
    console.log(JSON.stringify(report,null,2));
} finally {
    await browser.close();
    server.close();
}
