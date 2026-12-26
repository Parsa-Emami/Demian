import { runnerContact } from '../../resources/js/game/games/dino-run/RunnerContact.js';
import { runnerFoot } from '../../resources/js/game/games/dino-run/ArcadeLight.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';

function measure() {
    const app = window.demianGameApplication;
    app.runtime.pause({notifyGame:false});
    const game = app.activeGame;
    const entity = game.characterManager.activeEntity;
    const renderer = game.pixelRenderer;
    const {queue,camera} = renderer;
    const {animator,atlas} = entity;
    const pose = { x: entity.position.x, z: entity.position.z, jumpHeight:0 };
    const screen = camera.worldToScreen(pose);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const floor = 470;
    const report = {};
    let count = 0, worst, gap = -Infinity, deepest = -Infinity;
    for (const gait of ['idle','walk','run','sprint']) {
        const clips = atlas.animations[gait].framesByDirection;
        const byDirection = report[gait] = {};
        for (const [direction,keys] of Object.entries(clips)) {
            let maximum = -Infinity;
            entity.setDirection(direction);
            for (let i=0; i<keys.length; i++) {
                const name = keys[i];
                const next = keys[(i+1)%keys.length];
                animator.sample = () => ({frameName:name,nextFrameName:next,progress:0});
                ctx.clearRect(0,0,512,512);
                ctx.save();
                ctx.translate(256-screen.x,floor-screen.y);
                const metrics = renderer.queueCharacter(entity,'helia','player',pose,1,false,'high');
                const body = queue.items.find(row=>row.kind==='player');
                if (!metrics || !body?.silhouette || metrics.frameHeight>floor) throw Error('Missing complete body');
                body.draw(ctx);
                ctx.clearRect(screen.x-256,screen.y-floor,512,512);
                ctx.save();
                body.silhouette(ctx);
                ctx.restore();
                ctx.restore();
                queue.items.length = 0;
                const band = ctx.getImageData(0,floor-42,512,84).data;
                let last = band.length-1;
                while (last>0 && band[last]<64) last-=4;
                if (last<0) throw Error('Missing sole for '+name);
                const delta = 41-Math.floor(last/(4*512));
                if (delta>gap) { gap=delta; worst=name; }
                deepest=Math.max(deepest,-delta);
                maximum=Math.max(maximum,delta);
                count++;
            }
            byDirection[direction]=maximum;
        }
    }
    return {count,gap,deepest,worst,report,scale:camera.pixelsPerUnit};
}

const root = resolve(process.env.DEMIAN_QA_SITE || '_site');
const server = serveLoadingSite(root);
server.listen(0,'127.0.0.1');
await once(server,'listening');
let browser;
try {
    browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE});
    for (const saveData of [false,true]) {
        const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,
            isMobile:true,hasTouch:true,serviceWorkers:'block'});
        await page.addInitScript(flag=>{
            localStorage.setItem('demian.character.slug.v1','helia');
            if (flag && navigator.connection) Object.defineProperty(navigator.connection,'saveData',{value:true});
        },saveData);
        await page.goto('http://127.0.0.1:'+server.address().port+'/?startupQa=1');
        await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
        await page.evaluate(async () => {
            const app = window.demianGameApplication;
            if (app.leaderboards.connected) throw Error('Practice only');
            await app.launchGame('open-world',{seed:271});
        });
        await page.waitForFunction(()=>window.demianGameApplication.activeGame?.characterManager
            ?.activeEntity?.atlas?.contours?.turnaround?.naturalWidth===1920);
        const row=await page.evaluate(measure);
        console.log(JSON.stringify({saveData,...row}));
        assert.equal(row.count,832);
        assert.equal(row.gap,0);
        assert.equal(Math.abs(row.deepest),0);
        for (const clips of Object.values(row.report)) assert.equal(Object.keys(clips).length,8);
        if (!saveData) {
            const soles = await page.evaluate(async () => {
                const app = window.demianGameApplication;
                await app.showMenu();
                await app.launchGame('dino-run',{seed:271});
                const game = app.activeGame;
                for (let i=0; i<600 && !game.caspian?.active; i++) await new Promise(resolve=>requestAnimationFrame(resolve));
                const {sheets,indices}=game.caspian.active;
                const cell=document.createElement('canvas');
                cell.width=cell.height=192;
                const ink=cell.getContext('2d',{willReadFrequently:true});
                const rows=[];
                for (const [name,n] of indices) {
                    if (n>=138 || (n>=106 && n<122)) continue;
                    ink.clearRect(0,0,192,192);
                    ink.drawImage(sheets[1],(n%14)*192,Math.floor(n/14)*192,192,192,0,0,192,192);
                    const pixels=ink.getImageData(0,0,192,192).data;
                    let last=192*192-1;
                    while (last>=0 && pixels[4*last+3]<=90) last--;
                    const height=Math.floor(last/192)+1;
                    let left=192,right=-1;
                    for (let p=(height-3)*192;p<=last;p++) {
                        if (pixels[p*4+3]<=90) continue;
                        left=Math.min(left,p%192);
                        right=Math.max(right,p%192);
                    }
                    rows.push({name,height,x:(left+right+1)/2-96});
                }
                return rows;
            });
            assert.equal(soles.length,122);
            for (const {name,height,x} of soles) {
                assert.ok(Math.abs((.94-runnerContact(name,true))*192-height)<.00001,name+' vertical');
                assert.ok(Math.abs(runnerFoot(name)*192-x)<=.5001,name+' horizontal');
            }
            console.log('Registered runner soles',soles.length);
        }
        await page.close();
    }
} finally {
    await browser?.close();
    server.close();
}
