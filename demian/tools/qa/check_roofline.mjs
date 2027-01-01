import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { ascent } from '../../tests/js/fixtures/lantern-replay.mjs';
import { heliaFamily } from '../cast/motion-family.mjs';

const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE || '_site'));
server.listen(0,'127.0.0.1');
await once(server,'listening');
const host = 'http://127.0.0.1:' + server.address().port;
const expected = [];
const {inputs} = ascent(s=>expected.push(s.mode));
const captures = process.env.DEMIAN_ROOF_FRAMES;
const selected = process.env.DEMIAN_LOOKS?.split(',') ?? heliaFamily;
assert.ok(selected.every(s=>heliaFamily.includes(s)));
const browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE || undefined});
try {
    for (const slug of selected) {
        const phone = slug === 'hannaneh' && !captures;
        const viewport = phone ? { width:390, height:844 } : { width:960, height:676 };
        const page = await browser.newPage({viewport, hasTouch:true, isMobile:phone});
        const errors = [];
        page.on('pageerror',e=>errors.push(String(e)));
        page.on('response',r=>{if(r.status()>=400) errors.push(r.url())});
        await page.addInitScript(()=>{
            let time = 0, callback;
            performance.now = () => time;
            window.requestAnimationFrame = fn => { callback=fn; return 1; };
            const pressed = new Set();
            window.nextStep = ({x,y,jump},index) => {
                for (const [code,on] of [['ArrowRight',x],['ArrowUp',y],['Space',jump]]) {
                    if (!!on === pressed.has(code)) continue;
                    window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}));
                    if (on) pressed.add(code);
                    else pressed.delete(code);
                }
                time = index*1000/60+.001;
                callback(time);
                return document.querySelector('canvas').dataset.motion;
            };
        });
        await page.goto(host+'/roofline.html?look='+slug);
        await page.waitForSelector('canvas[data-motion="ground"]',{state:'attached',timeout:8000});
        await page.waitForLoadState('networkidle');
        assert.equal(await page.locator('#cast').inputValue(),slug);
        assert.equal(await page.locator('#cast option').count(),heliaFamily.length);
        assert.equal(await page.evaluate(()=>document.body.scrollWidth),viewport.width);
        const folder = captures ? join(captures,slug) : null;
        if (folder) mkdirSync(folder,{recursive:true});
        const stride = folder ? 2 : 5;
        const actual = [];
        for(let i=0;i<inputs.length;i+=stride) {
            const data=await page.evaluate(({actions,i,capture})=>{
                const modes=actions.map((action,j)=>window.nextStep(action,i+j+1));
                const frame=capture ? document.querySelector('canvas').toDataURL('image/jpeg',.95).split(',')[1] : null;
                return { modes,frame };
            }, {actions:inputs.slice(i,i+stride), i,capture:!!folder});
            actual.push(...data.modes);
            if (folder) writeFileSync(join(folder,String(i/stride).padStart(4,'0')+'.jpg'),Buffer.from(data.frame,'base64'));
        }
        assert.deepEqual(actual,expected);
        assert.equal(await page.locator('progress').getAttribute('value'),'5');
        await page.locator('#reset').evaluate(button=>button.click());
        assert.equal(await page.locator('canvas').getAttribute('data-motion'),'ground');
        assert.deepEqual(errors,[]);
        console.log(slug,actual.length,'ticks, finish and reset');
        await page.close();
    }
} finally {
    await browser.close();
    server.close();
}
