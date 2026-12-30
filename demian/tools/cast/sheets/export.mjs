import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { serveLoadingSite } from '../../check_loading_budget.mjs';
import { pair } from '../lock.mjs';
import { subjects } from '../subjects.mjs';

const [site,target]=process.argv.slice(2);
if (!site||!target) throw Error('Expected a site directory and an output directory');
const engine=process.argv.includes('--webkit')?webkit:chromium;
const server=serveLoadingSite(resolve(site));
const browser=await engine.launch(engine===chromium?{executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,args:['--disable-gpu','--disable-dev-shm-usage']}:{});
try {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    mkdirSync(resolve(target),{recursive:true});
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if (msg.type()==='error') console.error(msg.text());});
    page.on('response',r=>{if (!r.ok()&&r.status()!==304) errors.push([r.status(),r.url()]);});
    const first='http://127.0.0.1:'+server.address().port+'/sheets.html#helia';
    await page.goto(first);
    const wait=slug=>page.waitForSelector('canvas[data-sheet="'+slug+'"]',{timeout:10000});
    const hashes=new Set();
    const slugs=[...pair,...subjects].map(a=>a.slug);
    await wait('helia');
    await page.tap('#zoom');
    assert.ok(await page.locator('#viewport').evaluate(v=>v.scrollWidth>v.clientWidth&&v.scrollHeight>v.clientHeight));
    await page.tap('#zoom');
    assert.ok(await page.locator('#viewport').evaluate(v=>v.scrollWidth===v.clientWidth));
    assert.deepEqual(await page.locator('option').evaluateAll(options=>options.map(o=>o.value)),slugs);
    const sample=async slug=>{
        await wait(slug);
        assert.equal(await page.locator('#launch').getAttribute('href'),'./?look='+slug);
        assert.equal(await page.locator('#motion').getAttribute('href'),'cast.html#'+slug);
        assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
        const [download]=await Promise.all([
            page.waitForEvent('download',{timeout:12000}),
            page.click('#save'),
        ]);
        assert.equal(download.suggestedFilename(),'Demian-'+slug+'.png');
        const image=readFileSync(await download.path());
        await download.delete();
        assert.equal(image.toString('ascii',1,4),'PNG');
        assert.equal(image.readUInt32BE(16),1448);
        assert.equal(image.readUInt32BE(20),1086);
        return image;
    };
    for (const slug of slugs) {
        await page.selectOption('#roster',slug);
        const image=await sample(slug);
        hashes.add(createHash('sha256').update(image).digest('hex'));
        writeFileSync(join(target,'Demian-'+slug+'.png'),image);
    }
    await page.tap('#next');
    await wait('helia');
    assert.equal(hashes.size,29);
    await page.setViewportSize({width:1440,height:900});
    await page.locator('#previous').press('Enter');
    await wait(slugs.at(-1));
    await page.goto(first);
    const again=await sample('helia');
    assert.ok(hashes.has(createHash('sha256').update(again).digest('hex')));
    assert.deepEqual(errors,[]);
    console.log(engine.name(),hashes.size,'distinct 1448x1086 PNGs, mobile selector, desktop links, navigation, download');
} finally {
    await browser.close();
    server.close();
}
