import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [url, out] = process.argv.slice(2);
assert(url && out, 'Pass the practice URL and output directory');
await mkdir(out,{recursive:true});
const browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report = [], errors = [];
try {
    for (const phone of [false,true]) {
        const width = phone ? 390 : 1280, height = phone ? 844 : 720;
        const page = await browser.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone,serviceWorkers:'block'});
        page.on('pageerror',e=>errors.push(e.message));
        const press = q => phone ? page.locator(q).tap() : page.locator(q).click();
        const snap = label => page.screenshot({path:out+'/'+width+'-'+label+'.png'});
        await page.addInitScript(saving=>{
            if (navigator.connection) Object.defineProperty(navigator.connection,'saveData',{ value:saving });
        },phone);
        await page.goto(url);
        await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
        await press('.menu-character-button');
        await press('[data-select-character="builtin-negar"]');
        await page.waitForFunction(()=>window.demianGameApplication.characterVisuals.activeSlug==='negar');
        const sidebar = page.locator('[data-character-manager]');
        if (phone) await page.waitForFunction(()=>document.querySelector('[data-character-manager]').dataset.sidebarState==='collapsed');
        if (await sidebar.getAttribute('data-sidebar-state')==='collapsed') await press('.menu-character-button');
        await press('[data-helia-view]');
        await page.waitForFunction(()=>document.querySelector('[data-orbit-angle]').value==='000°');
        await press('[data-orbit-focus]');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(()=>document.querySelector('[data-orbit-angle]').value==='015°');
        await snap('portrait');
        await press('[data-orbit-focus]');
        if (!phone) await press('[data-orbit-use]');
        await press('[data-orbit-close]');
        await page.keyboard.press('Escape');
        await page.waitForFunction(()=>document.querySelector('[data-character-manager]').dataset.sidebarState==='collapsed');
        await press('[data-shell-action="continue"]');
        await page.waitForFunction(()=>window.demianGameApplication.activeGame?.pixelRenderer?.cast);
        if (phone) {
            await page.waitForFunction(()=>window.demianGameApplication.firstPlayableFrame.last?.gameId==='open-world');
            assert(await page.evaluate(()=>{
                const cast = window.demianGameApplication.activeGame.pixelRenderer.cast;
                return cast.mode==='classic' && !cast.surface;
            }));
            await page.evaluate(()=>window.demianGameApplication.settings.update({worldCharacters:'on',quality:'balanced'}));
        }
        await page.waitForFunction(()=>window.demianGameApplication.activeGame.pixelRenderer.cast.surface?.frames>=4);
        await snap('world');
        const slugs = await page.evaluate(()=>window.demianGameApplication.activeGame.characterManager.characters.map(c=>c.slug));
        assert.equal(slugs.length,26);
        const rows = [];
        for (const slug of slugs) {
            await page.evaluate(async slug=>{
                const g = window.demianGameApplication.activeGame;
                const m = g.characterManager;
                if (m.activeEntity.character.slug!==slug) await m.select(m.characters.find(v=>v.slug===slug).id);
            },slug);
            await page.waitForFunction(slug=>{
                const g = window.demianGameApplication.activeGame;
                const r = g.pixelRenderer;
                const a = g.characterManager.activeEntity;
                const entry = r.cast.projections.get(a);
                return slug==='helia' ? r.flight.actor===a && r.flight.surface?.frames>2
                    : entry?.slug===slug && entry.player && entry.frames>1;
            },slug);
            const row = await page.evaluate(slug=>{
                const g = window.demianGameApplication.activeGame;
                const r = g.pixelRenderer, c = r.cast;
                const helia = slug==='helia';
                const surface = helia ? r.flight.surface : c.surface;
                const model = helia ? surface.model : c.models.get(slug+(c.detail?':high':':low'));
                const { gl, canvas:{ width:w,height:h } } = surface;
                const pixels = new Uint8Array(w*h*4);
                const views = [];
                surface.select(model);
                for (let i=0;i<8;i++) {
                    const t = i*Math.PI/4;
                    const action = helia ? null : { grounded:true, stride:t+.45 };
                    surface.render(t,.052,t,.8,0,helia?1:0,1,action);
                    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
                    let size = 0, top = 0, bottom = h;
                    const scan = new Set();
                    for (let j=0;j<w*h;j++) {
                        if (pixels[4*j+3]<128) continue;
                        const x = j%w, y = Math.floor(j/w);
                        if (!x || !y || x===w-1 || y===h-1) throw Error(slug+' clipped '+i);
                        scan.add(y);
                        size++;
                        top = Math.max(top,y);
                        bottom = Math.min(bottom,y);
                    }
                    if (scan.size!==top-bottom+1 || size<w*h*.066 || scan.size<h*.68) throw Error(slug+' silhouette '+i);
                    views.push(size);
                }
                return {slug,triangles:surface.count/3,views,error:gl.getError(),resident:c.models.size,
                    npc:[...c.projections.values()].filter(e=>!e.player && e.frames && e.seen===c.time).length};
            },slug);
            assert.equal(row.error,0);
            rows.push(row);
            console.log(width,slug,row.triangles,row.npc);
        }
        const crowd = Math.max(...rows.map(row=>row.npc));
        if (!phone) assert(crowd>0);
        await page.evaluate(()=>window.demianGameApplication.activeGame.pixelRenderer.cast.surface.gl
            .getExtension('WEBGL_lose_context').loseContext());
        await page.waitForFunction(()=>window.demianGameApplication.activeGame.pixelRenderer.cast.status==='fallback');
        await page.evaluate(()=>window.demianGameApplication.settings.update({worldCharacters:'classic'}));
        await page.waitForFunction(()=>window.demianGameApplication.activeGame.pixelRenderer.cast.mode==='classic');
        assert(await page.evaluate(()=>{
            const r = window.demianGameApplication.activeGame.pixelRenderer;
            return !r.cast.models.size && !r.cast.projections.size && !r.flight.surface && !r.cast.surface;
        }));
        report.push({width,height,saveData:phone,crowd,rows});
        await page.close();
    }
    assert.deepEqual(errors,[]);
    await writeFile(out+'/cast.json',JSON.stringify({browser:browser.version(),report,errors},null,2)+'\n');
} finally {
    await browser.close();
}
