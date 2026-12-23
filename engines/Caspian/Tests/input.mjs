import { chromium, webkit } from '../../../demian/node_modules/playwright/index.mjs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const url=pathToFileURL(resolve('Saved/Preview/Demian-DinoRun-Cpp.html'));
for(const engine of [chromium,webkit]){
    const browser=await engine.launch(engine===chromium?{executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE}:{});
    try {
        for(const mobile of [false,true]){
            const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
            const p=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile});
            const errors=[];
            await p.route(/^https?:/,route=>{errors.push(route.request().url());return route.abort()});
            p.on('pageerror',e=>errors.push(e.message));
            const state=()=>p.evaluate(()=>Array.from({length:13},(_,i)=>window.qa.field(i)));
            const step=n=>p.evaluate(n=>{
                for(let i=0;i<n;++i)qa.api._advance(1/60);
                qa.draw();
            },n);
            const tap=async(x,y,key)=>{
                if(mobile)await p.touchscreen.tap(Math.round(x*viewport.width),Math.round(y*viewport.height));
                else await p.keyboard.press(key);
            };
            await p.goto(url+'?qa&manual');
            await p.waitForFunction(()=>window.qa);
            await tap(.83,.86,'Digit2');
            assert.equal((await state())[3],1);
            await tap(.08,.03,'KeyM');
            assert.equal((await state())[11],1);
            await tap(.5,.86,'Space');
            await step(4);
            assert.equal((await state())[8],1);
            await tap(.84,.86,'ArrowUp');
            await step(2);
            assert.equal((await state())[8],2);
            await tap(.17,.86,'ArrowDown');
            await step(1);
            assert.equal((await state())[10],1);
            await tap(.92,.03,'KeyP');
            await step(12);
            assert.equal((await state())[0],7);
            assert.equal((await state())[6],1);
            await tap(.5,.45,'KeyP');
            await step(42);
            await tap(.17,.86,'ArrowDown');
            await step(1);
            assert.equal((await state())[9],1);
            await step(350);
            assert.ok((await state())[2]>1);
            await tap(.5,.86,'Enter');
            await step(1);
            assert.equal((await state())[0],1);
            await tap(.92,.03,'KeyP');
            await tap(.5,.86,'KeyR');
            await tap(.18,.86,'Digit1');
            assert.equal((await state())[3],0);
            await p.setViewportSize({width:viewport.height,height:viewport.width});
            await step(1);
            await p.goto(url+'?qa&hero=hannaneh');
            await p.waitForFunction(()=>window.qa);
            await p.keyboard.press('Space');
            await p.waitForFunction(()=>qa.field(0)>=12,null,{timeout:5000});
            assert.equal((await state())[3],1);
            assert.deepEqual(errors,[]);
            await p.close();
            console.log(engine.name(),mobile?'touch':'keyboard','OK');
        }
    }finally{await browser.close()}
}
