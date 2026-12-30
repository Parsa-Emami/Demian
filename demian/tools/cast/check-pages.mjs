import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { requestWorkerFromPage } from '../../tests/js/helpers/PwaWorkerClient.js';

const args=process.argv.slice(2);
const site=resolve(args.find(arg=>!arg.startsWith('--')) ?? '_pages');
const previous=args.find(arg=>arg.startsWith('--previous='))?.slice('--previous='.length);
const baseline=previous?resolve(previous):site;
const read=(root,file)=>readFileSync(resolve(root,file),'utf8');
const digest=data=>createHash('sha256').update(data).digest('hex');
const {releaseId,version}=JSON.parse(read(site,'release-version.json'));
const from=previous?JSON.parse(read(baseline,'release-version.json')).releaseId:digest('classic:'+releaseId).slice(0,16);
assert.notEqual(from,releaseId);
const fixtures=new Map();
if(!previous) {
    const classic=read(site,'classic.html');
    const manifest=JSON.parse(read(site,'offline-packs.json'));
    const index=manifest.core.find(row=>row.path==='index.html');
    manifest.release=from;
    manifest.coreBytes+=Buffer.byteLength(classic)-index.bytes;
    Object.assign(index,{bytes:Buffer.byteLength(classic),sha256:digest(classic)});
    const packed=JSON.stringify(manifest);
    fixtures.set('index.html',classic);
    fixtures.set('release-version.json',read(site,'release-version.json').replaceAll(releaseId,from));
    fixtures.set('offline-packs.json',packed);
    fixtures.set('service-worker.js',read(site,'service-worker.js').replaceAll(releaseId,from)
        .replace(/const PACK_DIGEST = '[0-9a-f]+';/,"const PACK_DIGEST = '"+digest(packed)+"';"));
}

let old=true;
let offline=false;
const prefix='/Demian/';
const types={'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css',
    '.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2',
    '.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.wasm':'application/wasm'};
const server=createServer((req,res)=>{
    if(offline) return req.socket.destroy();
    try {
        const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
        assert.ok(path.startsWith(prefix));
        const rel=path.slice(prefix.length)+(path.endsWith('/')?'index.html':'');
        const root=old?baseline:site;
        const file=resolve(root,rel);
        assert.ok(file.startsWith(root+sep) && statSync(file).isFile());
        res.setHeader('Content-Type',types[extname(file)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control','public, max-age=600');
        if(old && fixtures.has(rel)) return res.end(fixtures.get(rel));
        createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    } catch { res.writeHead(404).end(); }
});

const browser=await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,args:['--disable-gpu']});
const errors=[];
try {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const base='http://127.0.0.1:'+server.address().port+prefix;
    const options={viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'};
    const context=await browser.newContext(options);
    context.on('weberror',error=>errors.push(error.error().message));
    context.setDefaultTimeout(15000);
    const page=await context.newPage();
    const status=p=>requestWorkerFromPage(p,'DEMIAN_PACK_STATUS');
    const menu=p=>p.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu' && !!navigator.serviceWorker.controller);
    async function hero(p,slug) {
        await menu(p);
        await p.waitForFunction(slug=>document.documentElement.dataset.lookReady===slug &&
            document.querySelector('[data-lobby-active-avatar]')?.dataset.lobbyActiveSlug===slug &&
            document.querySelector('[data-lobby-figure]')?.naturalHeight===1230,slug);
        assert.equal(await p.locator('[data-public-game-version]').first().textContent(),'v'+version);
    }
    async function download(release) {
        const state=await requestWorkerFromPage(page,'DEMIAN_PACK_DOWNLOAD','dino-run');
        assert.equal(state.release,release);
        assert.equal(state.coreReady,true);
        assert.equal(state.games['dino-run'],true);
    }

    await page.goto(base);
    await menu(page);
    assert.equal((await status(page)).release,from);
    await page.evaluate(async()=>{
        localStorage.removeItem('demian.practice.classic.look');
        localStorage.setItem('demian.character.slug.v1','hannaneh');
        localStorage.setItem('saved-progress','871');
        await caches.open('other-app');
    });
    await download(from);
    console.log('Installed previous Pages release',from);
    old=false;
    await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update();});
    await page.locator('[data-screen="cafe-menu"] [data-shell-action="play"]').tap();
    await Promise.all([
        page.waitForNavigation({waitUntil:'domcontentloaded'}),
        page.locator('[data-pwa-update-host] button').tap()
    ]);
    await hero(page,'hannaneh');
    assert.equal(page.url(),base);
    const activated=await status(page);
    assert.equal(activated.release,releaseId);
    assert.equal(activated.coreReady,false);
    assert.equal(activated.games['dino-run'],false);
    assert.equal(await page.evaluate(()=>localStorage.getItem('saved-progress')),'871');
    const cachesLeft=await page.evaluate(()=>caches.keys());
    assert.ok(cachesLeft.includes('other-app') && cachesLeft.every(k=>!k.includes(from)));
    console.log('Updated Pages release',releaseId);

    const fresh=await browser.newPage(options);
    fresh.on('pageerror',error=>errors.push(error.message));
    await fresh.goto(base);
    await hero(fresh,'helia');
    await fresh.close();
    await page.locator('.menu-character-button').first().tap();
    await page.locator('[data-look-choice=mojtaba]').waitFor();
    assert.equal(await page.locator('[data-look-choice]').count(),29);
    await page.locator('[data-look-choice=mojtaba]').tap();
    await hero(page,'mojtaba');
    assert.equal(page.url(),base+'?look=mojtaba');
    await page.goto(base);
    await hero(page,'mojtaba');
    await download(releaseId);
    console.log('Selected from 29 heroes and downloaded Dino Run');

    const session=await context.newCDPSession(page);
    await session.send('Network.clearBrowserCache');
    await session.detach();
    await page.close();
    offline=true;
    await context.setOffline(true);
    for(const route of ['', 'play.html', '?look=mobina', 'sheets.html#mobina']) {
        const page=await context.newPage();
        const response=await page.goto(base+route,{waitUntil:'domcontentloaded'});
        assert.ok(response.ok() && response.fromServiceWorker(),route);
        if (route.startsWith('sheets')) {
            await page.locator('#page[data-sheet=mobina]').waitFor();
            assert.equal(await page.locator('#launch').getAttribute('href'),'./?look=mobina');
        } else {
            await hero(page,route.startsWith('?')?'mobina':'mojtaba');
            assert.equal((await status(page)).games['dino-run'],true);
            if(route.startsWith('?')) {
                await page.evaluate(async()=>{await window.demianGameApplication.launchGame('dino-run',{seed:127});});
                await page.locator('.runner-ready [data-input-press="jump"]').tap();
                await page.waitForFunction(()=>window.demianGameApplication.activeGame.model.y>8);
            }
        }
        await page.close();
        console.log('Offline',prefix+route);
    }
    assert.deepEqual(errors,[]);
} finally {
    await browser.close();
    server.close();
}
