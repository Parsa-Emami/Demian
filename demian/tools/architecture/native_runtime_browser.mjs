import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
const files = {
    '/_dea-native': ['resources/views/enterprise/native-runtime.html','text/html'],
    '/_dea-native/page.css': ['resources/css/native-runtime.css','text/css'],
    '/_dea-native/client.mjs': ['resources/js/game/leaderboard/NativeRuntimeClient.mjs','text/javascript'],
    '/_dea-native/page.mjs': ['resources/js/game/leaderboard/NativeRuntimePage.mjs','text/javascript'],
    '/_dea-native/locale.mjs': ['resources/js/ui/TenantLocale.mjs','text/javascript'],
};
const enrollment = 'a'.repeat(64), session = 'b'.repeat(64);
const host = 'https://native.example.test';
const browser = await chromium.launch({headless:true});
const results=[];
try {
    for (const viewport of [{width:390,height:844},{width:1280,height:800}]) {
        const context = await browser.newContext({viewport,serviceWorkers:'block'});
        const page = await context.newPage();
        const errors=[];const requests=[];
        page.on('pageerror',e=>errors.push(e.message));
        await context.route('**/*',async route=>{
            const req=route.request();const url=new URL(req.url());
            if(url.origin!==host) return route.abort();
            const file=files[url.pathname];
            if(file) return route.fulfill({status:200,contentType:file[1],body:await readFile(file[0],'utf8'),headers:{'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
            if(!url.pathname.startsWith('/api/v1/native/player/'))return route.abort();
            requests.push(url.pathname);
            const op=url.pathname.split('/').at(-1);
            assert.equal(req.method(),'POST');assert.equal(await req.headerValue('cookie'),null);
            assert.equal(await req.headerValue('authorization'),'Bearer '+(op==='exchange'?enrollment:session));
            if(op==='profile')assert.deepEqual(req.postDataJSON(),{display_name:'Fixture player',policy:'native-fixture-v1',accepted:true});
            const payload=op==='exchange'?{token:session}:op==='catalog'?{games:['dino-run'],competitions:[],production_authorized:false}:op==='profile'?{display_name:'Fixture player'}:{revoked:true};
            return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload),headers:{'Cache-Control':'no-store'}});
        });
        await page.goto(host+'/_dea-native');
        await page.locator('#exchange input').fill(enrollment);
        await page.locator('#exchange button').click();
        await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('active'));
        assert.equal(await page.locator('#exchange input').inputValue(),'');
        assert.ok(!(await page.locator('#result').textContent()).includes(session));
        await page.locator('#profile input[name=display_name]').fill('Fixture player');
        await page.locator('#profile input[name=accepted]').check();
        await page.locator('#profile button').click();
        await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('Fixture player'));
        await page.locator('#catalog').click();
        await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('dino-run'));
        await page.locator('#revoke').click();
        await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('closed'));
        const state=await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length,overflow:document.documentElement.scrollWidth>innerWidth}));
        assert.deepEqual(state,{local:0,session:0,overflow:false});
        assert.deepEqual(errors,[]);
        assert.equal(requests.length,4);
        results.push({viewport,passed:true,requests:requests.length,credentialStorage:false});
        await context.close();
    }
} finally {await browser.close();}
await mkdir('docs/acceptance-lab',{recursive:true});
await writeFile('docs/acceptance-lab/closure02e-browser.json',JSON.stringify({phase:'DEA-CLOSURE-02E',sourceSha:process.env.GITHUB_SHA??null,status:'passed',transport:'intercepted fixture; not real server or physical device',results,productionAuthorized:false},null,2)+'\n');
