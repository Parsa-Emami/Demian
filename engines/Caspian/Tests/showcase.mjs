import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {chromium} from '../../../demian/node_modules/playwright/index.mjs';
import {serveLoadingSite} from '../../../demian/tools/check_loading_budget.mjs';

const dest=resolve(import.meta.dirname,'../Saved/Showcase');
mkdirSync(dest,{recursive:true});
const site=process.env.DEMIAN_QA_SITE??resolve(import.meta.dirname,'../../../demian/_site');
const server=serveLoadingSite(resolve(site));
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE});
try {
    for(const mobile of [false,true]){
        const viewport=mobile?{width:390,height:844}:{width:1366,height:768};
        const mode=mobile?'phone':'desktop';
        const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
        const errors=[];
        context.on('page',p=>p.on('pageerror',error=>errors.push(error.message)));
        const page=await context.newPage();
        const slug=mobile?'hannaneh':'helia';
        await page.addInitScript(s=>localStorage.setItem('demian.character.slug.v1',s),slug);
        await page.goto(origin);
        await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
        await page.evaluate(()=>window.demianGameApplication.launchGame('dino-run',{seed:271}));
        const link=page.locator('.runner-ready .runner-caspian-link');
        await link.waitFor({state:'visible',timeout:15000});
        await page.screenshot({path:resolve(dest,mode+'-entry.jpg')});
        const popup=page.waitForEvent('popup',{timeout:10000});
        if(mobile)await link.tap();else await link.click();
        const game=await popup;
        await game.waitForFunction(()=>document.querySelector('output')?.hidden);
        const checkFinish=enabled=>game.waitForFunction(expected=>{
            const style=getComputedStyle(document.body,'::after');
            return expected ? style.content!=='none' && style.backgroundImage.includes('radial-gradient')
                && style.pointerEvents==='none' : style.content==='none';
        },enabled,{timeout:3000});
        await checkFinish(true);
        const url=new URL(game.url());
        assert.equal(url.pathname,'/caspian/index.html');
        assert.equal(url.searchParams.get('hero'),slug);
        await game.screenshot({path:resolve(dest,mode+'-select.jpg')});
        await game.goto(origin+'/caspian/index.html?manual&demo&qa&hero='+slug);
        await game.waitForFunction(()=>window.qa);
        for(const character of [Number(mobile),Number(!mobile)]){
            const stats=await game.evaluate(hero=>{
                const {api,draw,key,field}=qa;
                key(4,true);
                if(field(3)!==hero)key(2,true);
                const sheetIds=()=>{
                    const canvas=document.querySelector('canvas');
                    const count=api._paint(canvas.width,canvas.height), start=api._data()>>>2;
                    return Array.from({length:count},(_,i)=>api.HEAPU32[start+i*11]|0);
                };
                const start=sheetIds();
                const selection=start.includes(1+hero) && start.every(id=>id<5);
                key(0,true);
                for(let i=0;i<146;++i)api._advance(1/60);
                draw();
                const ids=sheetIds();
                return [field(3),selection,ids.includes(hero+1),ids.every(id=>id<5),field(0)];
            },character);
            assert.deepEqual(stats,[character,true,true,true,146]);
            await game.screenshot({path:resolve(dest,mode+'-run-'+character+'.jpg')});
        }
        for(const settings of [{finish:'classic'},{quality:'performance'},{hudContrast:'high'}]){
            await page.evaluate(value=>localStorage.setItem('demian.platform.settings.v1',JSON.stringify(value)),settings);
            await checkFinish(false);
            await page.evaluate(()=>localStorage.removeItem('demian.platform.settings.v1'));
            await checkFinish(true);
        }
        await page.evaluate(()=>localStorage.setItem('demian.graphics.rally.v1','2047'));
        await checkFinish(false);
        await page.evaluate(()=>localStorage.removeItem('demian.graphics.rally.v1'));
        await checkFinish(true);
        await game.emulateMedia({forcedColors:'active'});
        await checkFinish(false);
        await game.emulateMedia({forcedColors:'none'});
        await checkFinish(true);
        await game.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
        const requests=[];
        game.on('request',request=>requests.push(request.url()));
        await game.goto(origin+'/caspian/index.html?qa&manual&cast=higgsfield');
        await game.waitForFunction(()=>window.qa);
        await checkFinish(false);
        assert.ok(await game.evaluate(()=>{
            const {api}=qa;
            const count=api._paint(390,844),offset=api._data()>>>2;
            return Array.from({length:count},(_,i)=>api.HEAPU32[offset+i*11]).includes(1);
        }));
        assert.ok(requests.every(url=>!/(?:Select-|Motion-|\/caspian\/(helia|hannaneh)\/)/i.test(url)));
        assert.deepEqual(errors,[]);
        console.log(mode,slug,'cinematic launch, settings, Save Data, selection, two runs and classic-only legacy link passed');
        await context.close();
    }
} finally {
    await browser.close();
    server.close();
}
