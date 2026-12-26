import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const output = resolve(process.env.DEMIAN_QA_REPORT_DIR || 'storage/app/qa','city-motion');
const site = resolve(process.env.DEMIAN_QA_SITE || '_site');
const baseline = process.env.DEMIAN_CITY_BASELINE;
const quick = process.argv.includes('--quick');
const sites = baseline ? [resolve(baseline),site] : [site];
const servers = sites.map(path => serveLoadingSite(path));
mkdirSync(output,{ recursive:true });

async function replay({ world, rate, ticks }) {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const actor = world ? game.characterManager.activeEntity : game.avatar;
    app.runtime.pause({notifyGame:false});
    if (world) window.restoreStep();
    if (!world) {
        await game.startSession({seed:271});
        game.model.course = [];
        game.model.nextEncounter = Infinity;
    }
    const route = [[0,-1],[0,-1],[.7,-.7],[-.7,.7],[1,0],[-1,0],[0,1],[0,1],[-.7,-.7],[.7,.7]];
    const times = [], trace = [], states = new Set(), directions = new Set();
    const cache = game.pixelRenderer?.sceneCache;
    const before = cache?.stats();
    const canvas = app.rendererService.canvas;
    const scratch = document.createElement('canvas');
    scratch.width = scratch.height = 1;
    const barrier = scratch.getContext('2d',{willReadFrequently:true});
    let landings = 0, highest = 0, air = false;
    for (let i=0; i<ticks; i++) {
        const cycle = i%300, leg = i%90;
        const [x,z] = route[Math.floor(i/90)%route.length];
        const force = leg>=67 ? 0 : i%360<90 ? .75 : 1;
        const control = world ? { x:force*x, z:force*z, run:i%360<180,
            jump:cycle===24, jumpHeld:cycle>=24 && cycle<44 }
            : { jump:cycle===0, jumpHeld:cycle<20, duck:cycle>=125 && cycle<169 };
        const start = performance.now();
        game.fixedUpdate(1/60,control);
        if ((i+1)%(60/rate) === 0) {
            game.render(1,1/rate);
            barrier.drawImage(canvas,0,0,1,1,0,0,1,1);
            const end = performance.now();
            if (i>=120) times.push(end-start);
        }
        const pose = world ? actor.position : game.model;
        const rise = world ? actor.bodyRoot?.position?.y : pose.y;
        if (air && rise <= .001) landings++;
        air = rise > .001;
        highest = Math.max(highest,rise);
        states.add(actor.animator?.animationName);
        directions.add(actor.direction);
        if (i%15===0) trace.push([world ? pose.x : pose.distance,world ? pose.z : pose.score,rise,actor.state]);
        if (i%60===59) await new Promise(resolve => requestAnimationFrame(resolve));
    }
    times.sort((a,b)=>a-b);
    const q = fraction => times[Math.ceil(times.length*fraction)-1];
    return { trace, states:[...states], directions:[...directions], landings, highest,
        resolution:[canvas.width,canvas.height], frames:times.length, median:q(.5), p95:q(.95), p99:q(.99),
        long:times.filter(t=>t>1000/rate).length, cache:cache?.stats(), before };
}

async function sample(browser, server, id, rate) {
    const page = await browser.newPage({ viewport:{width:390,height:844},deviceScaleFactor:2,
        hasTouch:true,isMobile:true,serviceWorkers:'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
        await page.addInitScript(()=>{
            localStorage.setItem('demian.character.slug.v1','helia');
            let seed = 271;
            Math.random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
        });
        await page.goto('http://127.0.0.1:'+server.address().port+'/?startupQa=1');
        await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
        await page.evaluate(async game => {
            const app = window.demianGameApplication;
            if (app.leaderboards.connected) throw Error('Practice only');
            await app.launchGame(game,{seed:271});
            const g = app.activeGame;
            window.restoreStep = () => { delete g.fixedUpdate; };
            if (game === 'open-world') {
                if (Object.hasOwn(g,'fixedUpdate')) throw Error('Expected prototype simulation');
                g.fixedUpdate = () => {};
            }
        },id);
        const world = id === 'open-world';
        await page.waitForFunction(w => {
            const g = window.demianGameApplication.activeGame;
            return w ? g?.characterManager?.entities.size >= 2 && g?.pixelRenderer?.garden?.salonReady && g?.characterManager?.activeEntity?.atlas?.contours?.turnaround
                : g?.caspian?.active && g?.avatar?.atlas;
        },world);
        const cdp = await page.context().newCDPSession(page);
        const result = await page.evaluate(replay,{world,rate,ticks:quick ? 360 : 1800});
        const heap = await cdp.send('Runtime.getHeapUsage');
        assert.deepEqual(errors,[]);
        assert.ok(result.landings>0 && result.frames>0);
        return {...result,heapBytes:heap.usedSize};
    } finally { await page.close(); }
}

let browser;
try {
    for (const server of servers) {
        server.listen(0,'127.0.0.1');
        await once(server,'listening');
    }
    browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE});
    const rows = [];
    const rates = process.env.DEMIAN_CITY_RATE ? [Number(process.env.DEMIAN_CITY_RATE)] : quick ? [60] : [60,30];
    for (const rate of rates) for (const id of ['open-world','dino-run']) {
        for (let rep=0; rep<(quick ? 1 : 3); rep++) {
            let comparison;
            for (const server of (rep%2 ? [...servers].reverse() : servers)) {
                const version = server===servers.at(-1) ? 'candidate' : 'baseline';
                const {trace,...row} = await sample(browser,server,id,rate);
                if (comparison) trace.forEach((value,i)=>assert.deepEqual(value,comparison[i],id+' tick '+i*15));
                comparison = trace;
                rows.push({ version,id,rate,rep,...row });
                console.log(version,id,rate,rep,row.median,row.p95,row.landings,row.cache?.bytes,row.directions.join(','));
                writeFileSync(resolve(output,'timing.json'),JSON.stringify(rows,null,2));
            }
        }
    }
} finally {
    await browser?.close();
    servers.forEach(server=>server.close());
}
