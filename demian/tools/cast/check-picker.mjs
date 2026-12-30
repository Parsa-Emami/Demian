import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { pair } from './lock.mjs';
import { subjects } from './subjects.mjs';

const cwd=resolve(process.argv[2]);
const out=resolve(cwd,'../picker-checks');
mkdirSync(out,{recursive:true});
const child=spawn(process.execPath,['serve.mjs'],{cwd,stdio:['ignore','pipe','inherit']});
try {
    const [chunk]=await once(child.stdout,'data');
    const origin=chunk.toString().split('\n')[0].trim();
    assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+\/$/);
    const launcher=await fetch(origin+'play.html');
    assert.equal(launcher.status,200);
    assert.ok(!(await launcher.text()).includes('name="demian-caspian"'));
    assert.equal((await fetch(origin+'serve.mjs')).status,404);
    const browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,args:['--disable-gpu']});
    try {
        for(const mobile of [true,false]){
            const tag=mobile?'touch':'keyboard';
            const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:800},
                isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,reducedMotion:'reduce'});
            page.setDefaultTimeout(45000);
            const errors=[];
            page.on('pageerror',e=>errors.push(e.message));
            page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
            const ready=async slug=>{
                const name=[...pair,...subjects].find(a=>a.slug===slug).name;
                await page.waitForFunction(([slug,name])=>document.documentElement.dataset.lookReady===slug &&
                    window.demianGameApplication?.sessionState==='menu' &&
                    document.querySelector('[data-lobby-active-name]')?.textContent===name,[slug,name]);
            };
            await page.goto(origin+'#mojtaba');
            await page.locator('#launch[href="play.html?look=mojtaba"]').click();
            await ready('mojtaba');
            const open=async()=>{
                if(mobile)await page.locator('.menu-character-button').first().tap();
                else await page.keyboard.press('p');
                await page.locator('.ensemble-choices button').first().waitFor({state:'visible'});
                assert.equal(await page.locator('[data-look-choice]').count(),29);
                assert.equal(await page.locator('[data-character-list]').isVisible(),false);
            };
            await open();
            assert.ok(await page.locator('[data-look-choice=mojtaba][aria-pressed=true]').isVisible());
            await page.screenshot({path:join(out,tag+'.png')});
            const other=mobile?'yalda':'hannaneh';
            const choice=page.locator('[data-look-choice='+other+']');
            if(mobile)await choice.tap();else await choice.click();
            await ready(other);
            await open();
            await page.locator('[data-look-choice='+other+']').click();
            await page.waitForSelector('[data-character-manager][data-sidebar-state="collapsed"]');
            await open();
            await page.locator('.ensemble-choices a').click();
            await page.locator('#cast [data-slug='+other+'][aria-pressed=true]').waitFor();
            assert.deepEqual(errors,[]);
            console.log(tag,'selector, 29 looks, change, resume and return passed');
            await page.close();
        }
    } finally {await browser.close();}
} finally {child.kill();}
