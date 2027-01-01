import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { pair } from './lock.mjs';
import { subjects } from './released-subjects.mjs';

const cwd=resolve(process.argv[2]);
const out=resolve(cwd,'../picker-checks');
const roster=[...pair,...subjects];
const published=process.argv.includes('--public');
const all=process.argv.includes('--all');
const gallery=published?'cast.html':'';
mkdirSync(out,{recursive:true});

async function serve() {
    if(published) {
        const server=serveLoadingSite(cwd);
        server.listen(0,'127.0.0.1');
        await once(server,'listening');
        return { origin:'http://127.0.0.1:'+server.address().port+'/',close:()=>server.close() };
    }
    const child=spawn(process.execPath,['serve.mjs'],{cwd,stdio:['ignore','pipe','inherit']});
    const [chunk]=await once(child.stdout,'data');
    return { origin:chunk.toString().split('\n')[0].trim(),close:()=>child.kill() };
}

async function verifyCards(page) {
    const checks=await page.evaluate(async slugs=>{
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=64;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        const results={figure:new Set(),face:new Set(),tile:new Set()};
        for (const slug of slugs) {
            const pair=['helia','hannaneh'].includes(slug);
            const preview=document.querySelector('[data-look-choice="'+slug+'"] img');
            const rect=preview.getBoundingClientRect();
            const card=preview.closest('article').getBoundingClientRect();
            if (rect.width<65 || Math.abs(rect.width-rect.height)>1 || card.height<rect.height) throw Error('Clipped card '+slug);
            const prefix=pair?'assets/classic/'+slug+'/17.0/':'ensemble/cards/'+slug+'-';
            const face=prefix+(pair?'portrait':'face')+'.webp';
            const figure=prefix+(pair?'nocturne':'figure')+'.webp';
            const tile=pair?face:prefix+'tile.webp';
            if (!preview.src.endsWith(tile)) throw Error('Unexpected thumbnail '+slug);
            for(const [part,url] of Object.entries({tile,face,figure})){
                const image=new Image();
                image.src=url;
                await image.decode();
                const height=part==='figure'?1230:part==='face'||pair?688:176;
                if(image.naturalHeight!==height || part!=='figure' && image.naturalWidth!==height) throw Error('Wrong '+part+' '+slug);
                ctx.clearRect(0,0,64,64);
                ctx.drawImage(image,0,0,64,64);
                const pixels=ctx.getImageData(0,0,64,64).data;
                let area=0;
                for(let i=3;i<pixels.length;i+=4) if(pixels[i]>128)area++;
                if(area<650 || area>3860) throw Error('Invalid silhouette '+slug+' '+part);
                results[part].add(canvas.toDataURL());
            }
        }
        return Object.values(results).map(set=>set.size);
    },roster.map(a=>a.slug));
    assert.deepEqual(checks,[29,29,29]);
}

const {origin,close}=await serve();
try {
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
                isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
            page.setDefaultTimeout(45000);
            const errors=[];
            page.on('pageerror',e=>errors.push(e.message));
            page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()]);});
            const ready=async slug=>{
                const name=roster.find(a=>a.slug===slug).name;
                await page.waitForFunction(([slug,name])=>{
                    const avatar=document.querySelector('[data-lobby-active-avatar]');
                    const figure=document.querySelector('[data-lobby-figure]');
                    const classic=['helia','hannaneh'].includes(slug);
                    const prefix=classic?'assets/classic/'+slug+'/17.0/':'ensemble/cards/'+slug+'-';
                    return document.documentElement.dataset.lookReady===slug &&
                        window.demianGameApplication?.sessionState==='menu' &&
                        document.querySelector('[data-lobby-active-name]')?.textContent===name &&
                        avatar.dataset.lobbyActiveSlug===slug && avatar.naturalWidth===688 &&
                        avatar.src.endsWith(prefix+(classic?'portrait':'face')+'.webp') &&
                        figure.src.endsWith(prefix+(classic?'nocturne':'figure')+'.webp') &&
                        !figure.hidden && figure.naturalHeight===1230;
                },[slug,name]);
            };
            await page.goto(origin+gallery+'#mojtaba');
            await page.locator('#launch[href="play.html?look=mojtaba"]').click();
            await ready('mojtaba');
            const open=async()=>{
                if(mobile)await page.locator('.menu-character-button').first().tap();
                else await page.keyboard.press('p');
                await page.locator('.ensemble-choices button').first().waitFor({state:'visible'});
                assert.equal(await page.locator('[data-look-choice]').count(),29);
                assert.equal(await page.locator('[data-character-list]').isVisible(),false);
                await page.waitForFunction(()=>{
                    const hero=document.querySelector('[data-selection-hero]');
                    const art=hero.querySelector('[data-selection-art]');
                    const active=document.querySelector('[data-look-choice][aria-pressed=true]');
                    const bounds=active.getBoundingClientRect();
                    const grid=active.closest('.character-portrait-grid').getBoundingClientRect();
                    return bounds.top>=grid.top && bounds.bottom<=grid.bottom &&
                        !hero.hidden && art.naturalWidth===688 && art.clientHeight>130 &&
                        art.src===document.querySelector('[data-lobby-active-avatar]').src &&
                        hero.dataset.selectedSlug===active.dataset.lookChoice &&
                        active.textContent===hero.querySelector('[data-selection-name]').textContent;
                });
            };
            await open();
            assert.ok(await page.locator('[data-look-choice=mojtaba][aria-pressed=true]').isVisible());
            await verifyCards(page);
            await page.screenshot({path:join(out,tag+'.png')});
            assert.equal(await page.locator('[data-selection-hero] button, .character-selection dialog').count(),0);
            await page.locator('.character-sheet-close').click();
            await page.evaluate(async()=>window.demianGameApplication.launchGame('dino-run',{seed:127}));
            await page.waitForFunction(()=>window.demianGameApplication.sessionState==='playing');
            await page.keyboard.press('Escape');
            await page.locator('[data-pause-orbit]').click();
            await page.locator('[data-orbit-canvas][data-direction]').waitFor();
            assert.equal(await page.locator('[data-helia-orbit] h2 small').innerText(),'MOJTABA');
            await page.locator('[data-orbit-close]').click();
            await page.locator('[data-screen=pause] [data-shell-action=exit-game]').click();
            await ready('mojtaba');
            await open();
            const other=mobile?'yalda':'hannaneh';
            const choice=page.locator('[data-look-choice='+other+']');
            if(mobile)await choice.tap();
            else {
                await page.locator('[data-look-choice=helia]').focus();
                await page.keyboard.press('ArrowLeft');
                assert.ok(await choice.evaluate(button=>button===document.activeElement));
                await page.keyboard.press('Enter');
            }
            await ready(other);
            await open();
            await page.locator('[data-look-choice='+other+']').click();
            await page.waitForSelector('[data-character-manager][data-sidebar-state="collapsed"]');
            await open();
            const links=page.locator('.ensemble-choices');
            const course=links.locator('a[href="roofline.html?look='+other+'"]');
            assert.equal(await course.count(),1);
            assert.ok(await course.isVisible());
            const comparison=links.locator('a[href="'+(published?'cast.html':'index.html')+'#'+other+'"]');
            await comparison.click();
            await page.locator('#cast [data-slug='+other+'][aria-pressed=true]').waitFor();
            assert.equal(await page.locator('#cast img.thumb').count(),29);
            await page.locator('#family-open').click();
            await page.locator('#sheet button[data-slug="'+other+'"]').waitFor();
            assert.equal(await page.locator('#sheet canvas').count(),roster.length);
            await page.locator('#sheet button[data-slug="hannaneh"]').click();
            assert.equal(await page.locator('#compare').isChecked(),true);
            assert.equal(await page.locator('#launch').getAttribute('href'),'play.html?look=hannaneh');
            if(all && mobile) for (const {slug} of roster) {
                await page.goto(origin+'play.html?look='+slug);
                await ready(slug);
                await open();
            }
            assert.deepEqual(errors,[]);
            console.log(tag,'29 distinct faces, figures and tiles, viewer, change, resume and return passed');
            await page.close();
        }
    } finally {await browser.close();}
} finally {close();}
