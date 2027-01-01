import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { pair } from './lock.mjs';
import { subjects, directions } from './released-subjects.mjs';

const file = resolve(process.argv[2] ?? 'storage/app/qa/cast-3481/index.html');
const out = dirname(file);
mkdirSync(out,{ recursive:true });
const browser = await chromium.launch({ executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE || undefined,
    args:['--disable-dev-shm-usage','--disable-gpu'] });
try {
    const page = await browser.newPage({ viewport:{ width:1250,height:910 }, reducedMotion:'reduce' });
    const errors = [];
    page.on('pageerror',e=>{errors.push(e.message); console.error(e.message);});
    page.on('request',req=>{if (/^https?:/.test(req.url())) errors.push(req.url());});
    await page.goto(pathToFileURL(file).href);
    await page.waitForSelector('#cast button',{timeout:10000});
    assert.equal(await page.locator('#cast button').count(),subjects.length+pair.length);
    await page.screenshot({path:resolve(out,'desktop.png')});
    const result = await page.evaluate(dirs=>{
        const $ = id=>document.getElementById(id);
        const first = [...$('cast').children];
        const target = document.createElement('canvas');
        target.width=6*188;
        target.height=Math.ceil(first.length/6)*205;
        const ctx = target.getContext('2d');
        const frames = new Set();
        const select = (id,name) => {
            $(id).value=name;
            if ($(id).value!==name) throw Error('Missing '+name);
            $(id).dispatchEvent(new Event('change'));
        };
        let count = 0;
        const sample = () => {
            const c = $('screen').getContext('2d');
            const buffer = c.getImageData(436,30,556,500).data;
            let hash=0,total=0;
            for (let i=3;i<buffer.length;i+=64) {
                if (!buffer[i]) continue;
                total++;
                hash=Math.imul(hash,31)+buffer[i-1]+buffer[i-2];
            }
            if (total<150) throw Error('Empty frame for '+$('who').textContent);
            count++;
            return hash;
        };
        $('still').click();
        if ($('compare').checked) $('compare').click();
        first.forEach((button,i)=>{
            $('modes').children[0].click();
            select('action','run');
            select('direction','se');
            button.click();
            $('seek').value=4;
            $('seek').dispatchEvent(new Event('input'));
            ctx.drawImage($('screen'),420,0,590,640,(i%6)*188,Math.floor(i/6)*205,188,205);
            const hash = sample();
            if (frames.has(hash)) throw Error('Duplicate artwork at '+i);
            frames.add(hash);
            $('next').click();
            if (hash===sample()) throw Error('Static pose at '+i);
            for (const gait of ['walk','run','sprint']) {
                select('action',gait);
                for (const dir of dirs) {
                    select('direction',dir);
                    sample();
                }
            }
            $('modes').children[1].click();
            for (const action of ['run','slide','takeoff','land']) {
                select('action',action);
                for (const dir of ['e','w']) {
                    select('direction',dir);
                    sample();
                }
            }
            $('modes').children[2].click();
            select('action','light-1');
            for (const dir of ['left','right']) {
                select('direction',dir);
                sample();
            }
        });
        return { count, unique:frames.size, png:target.toDataURL() };
    },directions);
    writeFileSync(resolve(out,'lineup.png'),Buffer.from(result.png.split(',')[1],'base64'));
    assert.equal(result.unique,subjects.length+pair.length);
    const download = page.waitForEvent('download');
    await page.locator('#export').click();
    const png = await download;
    assert.ok(png.suggestedFilename().endsWith('-draft.png'));
    await png.saveAs(resolve(out,'animation.png'));
    await page.setViewportSize({width:360,height:800});
    await page.screenshot({path:resolve(out,'phone.png')});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    for (const mode of ['world','runner','combat']) {
        await page.locator('#modes button[value="'+mode+'"]').click();
        const frame = await page.locator('#count').innerText();
        await page.locator('#family-open').click();
        await page.waitForSelector('#sheet button[data-slug="hannaneh"]');
        const sheet = await page.evaluate(() => {
            const dialog = document.getElementById('family');
            const images = [...dialog.querySelectorAll('canvas')];
            return {
                fits:dialog.scrollWidth<=dialog.clientWidth && dialog.offsetWidth<=innerWidth,
                unique:new Set(images.map(item=>item.toDataURL())).size,
                ids:[...dialog.querySelectorAll('[data-slug]')].map(item=>item.dataset.slug),
            };
        });
        assert.ok(sheet.fits,mode);
        assert.equal(sheet.unique,subjects.length+pair.length);
        assert.deepEqual(sheet.ids,[...pair,...subjects].map(actor=>actor.slug));
        if (mode==='world') {
            const download = page.waitForEvent('download');
            await page.locator('#save-sheet').click();
            const png = await download;
            assert.ok(png.suggestedFilename().endsWith('-family.png'));
            await png.saveAs(resolve(out,'family.png'));
        }
        await page.keyboard.press('ArrowRight');
        await page.locator('#sheet button[data-slug="hannaneh"]').click();
        assert.equal(await page.locator('#count').innerText(),frame);
        assert.equal(await page.locator('#family').isVisible(),false);
        assert.equal(await page.locator('#compare').isChecked(),true);
        assert.equal(await page.locator('#who').innerText(),pair[1].name);
    }
    const label=await page.locator('#count').innerText();
    await page.locator('#play').click();
    await page.waitForFunction(text=>document.getElementById('count').innerText!==text,label);
    assert.deepEqual(errors,[]);
    console.log(result.unique+' subjects, '+result.count+' samples, playback, export and two viewports passed');
} finally {
    await browser.close();
}
