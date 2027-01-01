import { once } from 'node:events';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve,join,basename } from 'node:path';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { subjects } from './released-subjects.mjs';
import { pair } from './lock.mjs';

const root=resolve(process.argv[2] ?? 'storage/app/qa/ensemble/Practice');
const batch=process.argv.includes('--batch');
const lobby=process.argv.includes('--lobby');
const engine=process.argv.includes('--webkit') ? webkit:chromium;
const dir=resolve(root,'../'+basename(root)+'-checks',engine.name());
const roster=[...pair,...subjects];
const filter=process.env.DEMIAN_LOOKS?.split(',');
const views=process.env.DEMIAN_VIEWS?.split(',') ?? ['normal','save'];
const server=serveLoadingSite(root);
const metadata=JSON.parse(readFileSync(join(root,'ensemble.json')));
assert.deepEqual(metadata.skins, subjects.map(({slug,sheetSha256,stripSha256}) => ({slug,sheetSha256,stripSha256})));
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const routes=[
    ['open-world',null,'world'], ['dino-run','.runner-ready [data-input-press="jump"]','runner'],
    ['after-hours','[data-shift-action="confirm"]','world'], ['cafe-rush','[data-rush-action="confirm"]','world'],
    ['cafe-critters','[data-critters-dialog-action="confirm"]','portrait'],
    ['coffee-crash','[data-coffee-dialog-action="start"]','portrait'],
    ['cafe-drift','[data-drift-start]','portrait'], ['boss-arena','[data-boss-start]','combat'],
];
const pending=views.flatMap(view=>roster.filter(a=>!filter||filter.includes(a.slug)).map(a=>[a,view]));
if(!pending.length || views.some(v=>!['desktop','normal','save'].includes(v))) throw Error('Invalid character or viewport');
const failed=[];
mkdirSync(dir,{recursive:true});

async function session(browser,{slug,name},view) {
    const mobile=view!=='desktop';
    const economy=view==='save';
    const id=slug+'-'+view;
    const portrait=lobby?slug:null;
    const player=slug==='hannaneh'?'hannaneh':'helia';
    const styled=slug!==player;
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:800},
        deviceScaleFactor:1,isMobile:mobile,hasTouch:true,serviceWorkers:'block',reducedMotion:economy?'reduce':'no-preference'});
    page.setDefaultTimeout(60000);
    const errors=[],results=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400 && r.url().includes('/ensemble/'))errors.push(r.url());});
    if(economy) await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
    try {
        await page.goto(origin+(lobby?'/':'/play.html')+'?measure=1&look='+slug);
        await page.waitForFunction(a=>document.documentElement.dataset.lookReady===a&&window.demianGameApplication?.sessionState==='menu',slug);
        await page.waitForFunction(label=>document.querySelector('[data-lobby-active-name]')?.textContent===label,name);
        assert.equal(await page.evaluate(()=>window.demianGameApplication.characterVisuals.activeSlug),player);
        for (const [game,button,kind] of routes) {
            const start=await page.evaluate(async ({game,kind})=>{
                const start=window.demianPreview.metrics[kind];
                const app=window.demianGameApplication;
                await app.launchGame(game,{seed:127});
                if(game==='open-world'){
                    window.seenWalk=false;
                    const poll=()=>{
                        if(app.activeGameId!==game)return;
                        const gait=app.activeGame.characterManager?.activeEntity?.animator?.animationName;
                        if(gait==='walk')window.seenWalk=true;
                        else requestAnimationFrame(poll);
                    };
                    poll();
                }
                return start;
            },{game,kind});
            if(button){
                const control=page.locator(button).first();
                if(batch && game!=='dino-run')await control.dispatchEvent('click');
                else await control.tap({force:batch});
            }
            if(game==='open-world'){
                await page.keyboard.down('ArrowRight');
                await page.waitForFunction(()=>window.seenWalk);
                await page.keyboard.up('ArrowRight');
            }
            if(game==='boss-arena') {
                await page.waitForFunction(()=>window.demianGameApplication.activeGame.model?.tick>5);
                if(slug==='arsal') {
                    const panel=page.locator('.boss-arena');
                    assert.match(await panel.locator('select[name="character"] option:checked').textContent(),/ارسل/);
                    assert.match(await panel.locator('[data-boss-player]').textContent(),/ارسل/);
                    assert.doesNotMatch(await panel.textContent(),/هلیا/);
                }
                if(mobile) await page.locator('[data-boss-touch] [data-input-press="light"]').tap({force:batch});
                else await page.keyboard.press('KeyJ');
            }
            if(kind==='portrait')await page.waitForFunction(({player,styled,slug})=>{
                const img=document.querySelector('[data-player-portrait="'+player+'"]');
                const path=styled?'ensemble/cards/'+slug+'-face.webp':'assets/classic/'+slug+'/17.0/portrait.webp';
                return img && !img.hidden && img.complete && img.naturalWidth===688 && img.naturalHeight===688
                    && img.currentSrc.endsWith('/'+path);
            },{player:portrait??player,styled,slug});
            if(styled) await page.waitForFunction(({kind,start})=>window.demianPreview.metrics[kind]>start,{kind,start});
            const row=await page.evaluate(({kind,start})=>{
                const app=window.demianGameApplication, g=app.activeGame;
                const visible=g.avatar??g.avatars?.player??g.characterManager?.activeEntity;
                const preview=window.demianPreview;
                return {game:app.activeGameId,look:preview.look,rig:app.characterVisuals.activeSlug,
                    body:visible?.atlas?.meta?.slug,revision:visible?.atlas?.meta?.classicRevision,runner:visible?.atlas?.classicRunner?.naturalWidth,
                    visible:preview.metrics[kind]-start,failures:g.renderFailureCount??0,
                    portrait:document.querySelector('[data-player-portrait]')?.dataset.playerPortrait};
            },{kind,start});
            assert.equal(row.game,game);
            assert.equal(row.look,slug);
            assert.equal(row.failures,0);
            assert.equal(row.rig,player);
            if(kind==='portrait')assert.equal(row.portrait,portrait??player);
            else {assert.equal(row.body,player);if(game==='dino-run')assert.equal(row.runner,1920);else assert.equal(row.revision,'17.0');}
            assert.deepEqual(errors,[]);
            results.push(row);
            if(process.env.DEMIAN_TRACE)console.log(id,game,Date.now());
        }
        console.log(id,results.length,'routes passed');
    }catch(error){
        const reason=(error.stack??error.message).slice(0,470);
        failed.push({id,reason,game:routes[results.length]?.[0],errors});
        console.error(id,routes[results.length]?.[0],reason,errors);
        await page.screenshot({path:join(dir,id+'-error.png'),timeout:6000}).catch(()=>{});
    }finally{
        writeFileSync(join(dir,id+'.json'),JSON.stringify({slug,view,engine:engine.name(),physical:false,results,errors},null,2));
        await page.close();
    }
}

async function worker() {
    const browser=await engine.launch({executablePath:engine===chromium?process.env.DEMIAN_BROWSER_EXECUTABLE:engine.executablePath(),
        args:engine===chromium?['--disable-dev-shm-usage','--disable-gpu']:[]});
    try {while(pending.length)await session(browser,...pending.shift());}
    finally{await browser.close();}
}
try {
    await Promise.all(Array.from({length:Math.min(Number(process.env.DEMIAN_WORKERS??3),pending.length)},worker));
    assert.deepEqual(failed,[]);
}finally {server.close();}
