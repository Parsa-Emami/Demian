import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {renderStaticTemplate} from '../static_template.mjs';
const module=readFileSync('resources/js/game/rendering2d/EnvironmentPresentation.js','utf8');
const css=readFileSync('resources/css/environment-presentation.css','utf8');
const reference=readFileSync('public/assets/lobby/demian-at-dusk.webp');
const alternate=readFileSync('public/assets/environments/cafe-runner-v1/interior.webp');
const template='<html><head><meta charset="UTF-8"><meta name="demian-environment-profile" content="">@vite([])<style>.lobby__hero{border:2px solid black}'+css+'</style></head><body><section data-environment-lobby><div class="lobby__hero"><img data-environment-art src="assets/lobby/demian-at-dusk.webp" width="100" height="100" alt=""></div></section><canvas width="40" height="40"></canvas></body></html>';
const browser=await chromium.launch({headless:true}),results=[];
try {
    for(const base of ['/','/Demian/']){
        const context=await browser.newContext({viewport:{width:375,height:667},serviceWorkers:'block'});
        const page=await context.newPage(),errors=[],requests=[];let failAlternate=false;
        page.on('pageerror',e=>errors.push(e.message));
        const origin='https://environment.example.test';
        await context.route('**/*',route=>{
            const u=new URL(route.request().url());requests.push(u.pathname);
            if(u.origin!==origin)return route.abort();
            if(u.pathname===base)return route.fulfill({contentType:'text/html; charset=utf-8',body:renderStaticTemplate(template,{entry:{file:'env.js'},environmentProfile:{schema:1,palette:'cool',artwork:'interior'}})});
            if(u.pathname===base+'build/env.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:module+'\nmountEnvironment(document);'});
            if(u.pathname===base+'assets/lobby/demian-at-dusk.webp')return route.fulfill({contentType:'image/webp',body:reference});
            if(u.pathname===base+'assets/environments/cafe-runner-v1/interior.webp')return failAlternate?route.abort():route.fulfill({contentType:'image/webp',body:alternate});
            return route.abort();
        });
        await page.goto(origin+base);await page.waitForFunction(()=>document.querySelector('[data-environment-lobby]').dataset.environmentPalette==='cool');
        await page.waitForFunction(()=>{const i=document.querySelector('[data-environment-art]');return i.src.includes('interior.webp')&&i.complete&&i.naturalWidth>0;});
        assert.equal(await page.locator('.lobby__hero').evaluate(e=>getComputedStyle(e).borderTopColor),'rgb(140, 170, 209)');
        const draw=await page.evaluate(async()=>{
            const m=await import('./build/env.js');const ctx=document.querySelector('canvas').getContext('2d');
            const rect={x:0,y:0,width:40,height:40};ctx.fillStyle='#ffffff';ctx.fillRect(0,0,40,40);
            const before=Array.from(ctx.getImageData(0,0,1,1).data);
            const ranked=m.drawEnvironmentWash(ctx,rect,m.environmentPalette({practice:false}));const low=m.drawEnvironmentWash(ctx,rect,m.environmentPalette({practice:true,quality:'performance'}));
            const unchanged=Array.from(ctx.getImageData(0,0,1,1).data);
            const practice=m.drawEnvironmentWash(ctx,rect,m.environmentPalette({practice:true}));
            return {before,ranked,low,unchanged,practice,after:Array.from(ctx.getImageData(0,0,1,1).data)};
        });
        assert.equal(draw.ranked,false);assert.equal(draw.low,false);assert.deepEqual(draw.before,draw.unchanged);assert.equal(draw.practice,true);assert.notDeepEqual(draw.after,draw.before);
        failAlternate=true;await page.reload();await page.waitForFunction(()=>{const i=document.querySelector('[data-environment-art]');return i.src.includes('demian-at-dusk.webp')&&i.complete&&i.naturalWidth>0;});
        assert.deepEqual(errors,[]);assert.ok(requests.every(p=>[base,base+'build/env.js',base+'assets/lobby/demian-at-dusk.webp',base+'assets/environments/cafe-runner-v1/interior.webp','/favicon.ico'].includes(p)));
        results.push({base,passed:true,rankedReference:true,lowTierReference:true,artworkFallback:true});await context.close();
    }
}finally{await browser.close();}
mkdirSync('docs/acceptance-lab',{recursive:true});
writeFileSync('docs/acceptance-lab/dea38-environment-browser.json',JSON.stringify({schema:1,phase:'DEA-38',sourceSha:process.env.GITHUB_SHA??null,results,productionAuthorized:false},null,2)+'\n');
