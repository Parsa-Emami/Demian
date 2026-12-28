import { chromium, webkit } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const dir = resolve(process.env.DEMIAN_QA_REPORT_DIR || 'storage/app/qa', 'helia-travel');
const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE || '_site'));
const engine = process.argv.includes('--webkit') ? webkit : chromium;
const reduced = process.argv.includes('--reduce');
mkdirSync(dir, {recursive:true});

function travel({index, reduced}) {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const live = game.characterManager.activeEntity;
    const actor = new live.constructor({character:live.character,atlas:live.atlas});
    actor.texture = live.texture;
    const renderer = game.pixelRenderer;
    const {queue} = renderer;
    const canvas = document.createElement('canvas');
    const cell = 160;
    canvas.width = canvas.height = cell;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const angle = index * Math.PI / 4;
    const dir = ['e','se','s','sw','w','nw','n','ne'][index];
    actor.setDirection(dir);
    const tape = [];
    const select = [9,11,15,20,24,30,40,60,67,75,80,87,91,99,110,120,128,134,137,141,148,158,168,173,179,187,190,197,200,205,209,211,213,218,226,234,242,244,246,248,251,255,262,269,274,279,285,299];
    const sheet = document.createElement('canvas');
    sheet.width = 8*cell;
    sheet.height = Math.ceil(select.length/8)*cell;
    const paint = sheet.getContext('2d');
    paint.fillStyle='#849298';
    paint.fillRect(0,0,sheet.width,sheet.height);
    let head;
    const original = ctx.drawImage.bind(ctx);
    ctx.drawImage = (image,...args) => {
        if (image === live.atlas.contours.turnaround && args[1] === 0 && args[2]===384) {
            const m = ctx.getTransform();
            head = {x:m.a*96+m.c*90+m.e,y:m.b*96+m.d*90+m.f,unit:Math.hypot(m.a,m.b)};
        }
        original(image,...args);
    };
    for(let i=0;i<300;i++) {
        const strength = i<10 || (i>=181 && i<200) || i>=265 ? 0 : i>=60 && i<100 ? .8 : i>=258 ? -1 : 1;
        const input = {x:Math.cos(angle)*strength,z:Math.sin(angle)*strength,run:i>=60,
            jump:i===126,jumpHeld:true,slide:i===210};
        actor.update(1/60,input);
        const pose = { x:live.position.x, z:live.position.z, jumpHeight:actor.jumpHeight };
        queue.items.length = 0;
        head = null;
        const m = renderer.queueCharacter(actor,'helia','player',pose,1,reduced,'high');
        const body = queue.items.find(row => row.kind==='player');
        ctx.clearRect(0,0,cell,cell);
        ctx.save();
        ctx.scale(cell/m.frameWidth,cell/m.frameHeight);
        ctx.translate(m.frameWidth*.5-m.anchorX,m.frameHeight*.94-m.anchorY);
        body.draw(ctx);
        ctx.restore();
        if (!head) throw Error('Missing head at ' + i);
        const data = ctx.getImageData(0,0,cell,cell).data;
        let top=160, floor=0, area=0;
        for(let p=3;p<data.length;p+=4) if(data[p]>=64) {
            const y = Math.floor(p/(4*cell));
            top = Math.min(top,y);
            floor = y+1;
            area++;
        }
        tape.push({i,clip:actor.animator.animationName,state:actor.state,ground:actor.grounded,top,floor,area,...head});
        const k=select.indexOf(i);
        if(k>=0) {
            const x=k%8*cell,y=Math.floor(k/8)*cell;
            paint.drawImage(canvas,x,y);
            paint.fillStyle='#172334';
            paint.fillText(i+' '+actor.animator.animationName,x+6,y+14);
        }
    }
    return {dir,tape,sheet:sheet.toDataURL().split(',')[1]};
}

let browser;
try {
    await new Promise(ok => server.listen(0,'127.0.0.1',ok));
    browser = await engine.launch(engine === chromium ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {});
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:reduced?'reduce':'no-preference'});
    await page.addInitScript(flag=>{
        localStorage.setItem('demian.character.slug.v1','helia');
        if (navigator.connection) Object.defineProperty(navigator.connection,'saveData',{value:flag});
    },reduced);
    await page.goto('http://127.0.0.1:'+server.address().port+'/?startupQa=1');
    await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
    await page.evaluate(async()=>{
        const app=window.demianGameApplication;
        if(app.leaderboards.connected) throw Error('Practice only');
        await app.launchGame('open-world',{seed:271});
    });
    await page.waitForFunction(()=>window.demianGameApplication.activeGame?.characterManager?.activeEntity?.atlas?.contours?.turnaround?.naturalWidth===1920);
    await page.evaluate(()=>window.demianGameApplication.runtime.pause({notifyGame:false}));
    for(let index=0;index<8;index++) {
        const {dir:heading,tape,sheet}=await page.evaluate(travel,{index,reduced});
        writeFileSync(resolve(dir,heading+'.json'),JSON.stringify(tape));
        writeFileSync(resolve(dir,heading+'.png'),Buffer.from(sheet,'base64'));
        const delta=tape.slice(1).map((row,i)=>[Math.hypot(row.x-tape[i].x,row.y-tape[i].y),i+1,row.clip]).sort((a,b)=>b[0]-a[0]);
        console.log(heading,delta.slice(0,4).map(([v,i,s])=>i+' '+s+' '+v.toFixed(2)).join(' / '));
        assert.equal(tape.length,300);
        const clips = new Set(tape.map(row=>row.clip));
        for (const clip of ['idle','walk','run','sprint','takeoff','jump','fall','slide']) assert.ok(clips.has(clip),heading+' missing '+clip);
        assert.ok(tape.every(p=>Math.abs(p.unit-.282)<1e-6 && p.area>2100 && p.top>0),'Scale or silhouette changed in '+heading);
        assert.ok(tape.filter(p=>p.ground).every(p=>Math.abs(p.floor-.94*160)<1.5),'Contact lost in '+heading);
        assert.ok(delta[0][0]<5.5,heading+' discontinuity at '+delta[0][1]);
        assert.ok(tape.some(p=>!p.ground && p.floor<145),'Missing jump in '+heading);
    }
} finally {
    await browser?.close();
    server.close();
}
