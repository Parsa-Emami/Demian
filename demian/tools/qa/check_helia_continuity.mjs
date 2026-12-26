import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const output = resolve(process.env.DEMIAN_QA_REPORT_DIR || 'storage/app/qa', 'helia-continuity');
const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE || '_site'));
mkdirSync(output, { recursive: true });

function capture(saveData) {
    const app = window.demianGameApplication;
    app.runtime.pause({notifyGame:false});
    const game = app.activeGame;
    const entity = game.characterManager.activeEntity;
    const { animator, atlas } = entity;
    const renderer = game.pixelRenderer;
    const { queue } = renderer;
    const pose = { x:entity.position.x, z:entity.position.z, jumpHeight:0 };
    const directions = ['s','sw','w','nw','n','ne','e','se'];
    const columns = [['idle',0],['run-start',1],['run-start',2],['run-start',3],['walk',8],
        ['run',0],['run',8],['run',16],['sprint',0],['sprint',8],['sprint',16],['sprint-stop',5]];
    const cell = 320;
    const sheet = document.createElement('canvas');
    sheet.width = columns.length * cell;
    sheet.height = directions.length * cell;
    const ink = sheet.getContext('2d');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = cell;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const frames = [];
    const size = cell * cell;
    const ids = new Int32Array(size);
    function detached(data) {
        let largest = 0, second = 0;
        for (let i=0; i<size; i++) {
            if (data[4*i+3]<80) continue;
            let head = 0, tail = 1;
            ids[0] = i;
            data[4*i+3] = 0;
            while (head<tail) {
                const index = ids[head++];
                for (let dy=-cell; dy<=cell; dy+=cell) for (let dx=-1; dx<=1; dx++) {
                    if (index % cell + dx < 0 || index % cell + dx >= cell) continue;
                    const neighbour = index + dy + dx;
                    const alpha = 4*neighbour+3;
                    if (data[alpha]>=80) {
                        data[alpha] = 0;
                        ids[tail++] = neighbour;
                    }
                }
            }
            if (tail > largest) { second = largest; largest = tail; }
            else second = Math.max(second, tail);
        }
        if (largest < 2000) throw Error('Missing Helia body');
        return second;
    }
    function draw(direction, clip, index, progress, next) {
        const name = i => 'world_' + direction + '_' + clip + '-v1618-' + String(i).padStart(2,'0');
        const frameName = name(index), nextFrameName = name(next);
        if (!atlas.frames[frameName] || !atlas.frames[nextFrameName]) throw Error(frameName);
        animator.sample = () => ({frameName, nextFrameName, progress});
        ctx.clearRect(0,0,cell,cell);
        queue.items.length = 0;
        const metrics = renderer.queueCharacter(entity,'helia','player',pose,1,saveData,'high');
        const body = queue.items.find(row => row.kind === 'player');
        if (!body?.silhouette || !metrics.flight) throw Error('Missing Classic renderer');
        ctx.save();
        ctx.scale(cell/metrics.frameWidth,cell/metrics.frameHeight);
        ctx.translate(metrics.frameWidth * .5 - metrics.anchorX, metrics.frameHeight * .94 - metrics.anchorY);
        body.draw(ctx);
        ctx.restore();
        const pixels = ctx.getImageData(0,0,cell,cell).data;
        let last = pixels.length-1;
        while (last >= 0 && pixels[last]<64) last-=4;
        const floor = Math.floor(last/(4*cell))+1;
        frames.push({frameName,progress,floor,detached:detached(pixels)});
    }
    for (const [y,direction] of directions.entries()) {
        entity.setDirection(direction);
        for (const [x,[clip,index]] of columns.entries()) {
            draw(direction,clip,index,0,index);
            ink.drawImage(canvas,cell*x,cell*y);
        }
        for (const gait of ['walk','run','sprint']) {
            const start = gait==='walk' ? 'start' : gait+'-start';
            const stop = gait==='walk' ? 'stop' : gait+'-stop';
            const count = gait==='sprint' ? 8 : 6;
            for (const [clip,length] of [[start,6],[gait,32],[stop,count],[stop+'-b',count]]) {
                for (let i=0; i<length; i++) {
                    const next = i+1<length ? i+1 : clip===gait ? 0 : i;
                    draw(direction,clip,i,0,next);
                    if (next!==i) draw(direction,clip,i,.5,next);
                }
            }
        }
    }
    return { cell, directions, columns, pivot:[.5,.94], frames,
        sheet:saveData ? null : sheet.toDataURL('image/png').split(',')[1] };
}

let browser;
try {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE});
    for (const saveData of [false,true]) {
        const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,
            hasTouch:true,serviceWorkers:'block',reducedMotion:saveData?'reduce':'no-preference'});
        await page.addInitScript(flag => {
            localStorage.setItem('demian.character.slug.v1','helia');
            if (navigator.connection) Object.defineProperty(navigator.connection,'saveData',{value:flag});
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
        const {sheet, ...report} = await page.evaluate(capture,saveData);
        if (sheet) writeFileSync(resolve(output,'Helia-Continuity.png'),Buffer.from(sheet,'base64'));
        writeFileSync(resolve(output,saveData?'reduced.json':'normal.json'),JSON.stringify(report));
        const worst = report.frames.reduce((a,b) => a.detached >= b.detached ? a : b);
        const floors = [...new Set(report.frames.map(f=>f.floor))];
        console.log({saveData,count:report.frames.length,worst,floors});
        assert.equal(report.frames.length,2488);
        assert.ok(worst.detached < 16, JSON.stringify(worst));
        assert.ok(floors.every(f=>Math.abs(f-.94*report.cell)<1.5));
        await page.close();
    }
} finally {
    await browser?.close();
    server.close();
}
