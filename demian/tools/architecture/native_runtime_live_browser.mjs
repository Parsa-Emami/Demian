import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createServer,request} from 'node:http';
import {mkdtempSync,writeFileSync,rmSync,realpathSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
assert.equal(process.env.CI,'true');assert.equal(process.env.APP_ENV,'testing');
const root=mkdtempSync(join(realpathSync(tmpdir()),'dea02e-browser-'));
const database=join(root,'database.sqlite');writeFileSync(database,'',{mode:0o600});
const env={...process.env,APP_ENV:'testing',APP_DEBUG:'false',DB_CONNECTION:'sqlite',DB_DATABASE:database,DB_URL:'',CACHE_STORE:'array',SESSION_DRIVER:'array',APP_KEY:'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='};
const fixture=resolve('tools/architecture/native_runtime_live_fixture.php');
let backend,browser;
const observed=[];
let stage='database initialization';
const progress=label=>{stage=label;console.log('[native-live] '+label);};
const watchdog=setTimeout(()=>{console.error('[native-live] deadline exceeded at '+stage);backend?.kill('SIGKILL');process.exit(1);},300000);
watchdog.unref();
try {
    execFileSync('php',['artisan','migrate','--force','--no-interaction'],{env,stdio:'ignore',timeout:60000});
    progress('seed isolated tenants');
    const seeds=JSON.parse(execFileSync('php',[fixture,'seed'],{env,encoding:'utf8',timeout:60000,stdio:['ignore','pipe','ignore']}));
    const reservation=createServer();await new Promise(ok=>reservation.listen(0,'127.0.0.1',ok));
    const port=reservation.address().port;await new Promise(ok=>reservation.close(ok));
    backend=spawn('php',['-S','127.0.0.1:'+port,fixture],{env,stdio:'ignore'});
    let ready=false;
    for(let i=0;i<40;i++){
        try{const r=await fetch('http://127.0.0.1:'+port+'/_dea-native',{signal:AbortSignal.timeout(500)});if(r.status===404){ready=true;break;}}catch{}
        await delay(200);
    }
    assert.ok(ready);
    progress('launch browser');
    browser=await chromium.launch({headless:true});
    for(const [i,s] of seeds.entries()){
        progress('tenant fixture '+(i+1)+' / navigation');
        const viewport=i===0?{width:390,height:844}:{width:1280,height:800};
        const context=await browser.newContext({viewport,hasTouch:i===0,isMobile:i===0,serviceWorkers:'block'});
        const page=await context.newPage(),origin='https://'+s.host,errors=[];
        page.on('pageerror',()=>errors.push('page error'));
        await context.route('**/*',async route=>{
            const req=route.request(),url=new URL(req.url());
            if(url.origin!==origin||!(/^\/_dea-native(?:\/(?:client\.mjs|page\.mjs|page\.css|runner\.mjs|locale\.mjs|manifest\.webmanifest|icon-192\.png|icon-512\.png))?$/.test(url.pathname)||/^\/api\/v1\/native\/player\/[a-z-]+$/.test(url.pathname)))return route.abort();
            const headers={...await req.allHeaders(),host:s.host};
            delete headers['accept-encoding'];
            const raw=req.postDataBuffer();
            if(raw)headers['content-length']=String(raw.length);
            try {
            const result=await new Promise((ok,fail)=>{
                const up=request({hostname:'127.0.0.1',port,path:url.pathname+url.search,method:req.method(),headers},res=>{
                    const data=[];res.on('error',fail);res.on('aborted',()=>fail(Error('Fixture upstream response aborted')));res.on('data',c=>data.push(c));res.on('end',()=>ok({status:res.statusCode,headers:Object.fromEntries(Object.entries(res.headers).filter(([k,v])=>typeof v==='string'&&!['connection','transfer-encoding'].includes(k))),body:Buffer.concat(data)}));
                });up.on('error',fail);up.setTimeout(15000,()=>up.destroy(Error('Fixture upstream request timed out')));up.end(raw??undefined);
            });
            await route.fulfill(result);
            } catch(error) {
                errors.push('fixture transport: '+String(error.message));
                await route.abort('failed').catch(()=>{});
            }
        });
        const response=await page.goto(origin+'/_dea-native');assert.equal(response.status(),200);
        assert.equal(await page.evaluate(async()=>{const r=await fetch('/_dea-native/locale.mjs',{cache:'no-store'});return r.status;}),200);
        progress('tenant fixture '+(i+1)+' / identity and catalog');
        const form=page.locator('#exchange');await form.locator('input').fill(s.enrollment);await form.locator('button').click();
        await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('active'));
        await page.locator('#profile input[name=display_name]').fill('Native browser');
        await page.locator('#profile input[name=accepted]').check();await page.locator('#profile button').click();
        await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('Native browser'));
        await page.locator('#catalog').click();
        await page.waitForFunction(id=>document.querySelector('#result').textContent.includes(id),s.competition);
        assert.ok(!(await page.locator('#result').textContent()).includes(seeds[1-i].competition));
        progress('tenant fixture '+(i+1)+' / runner and verification');
        await page.locator('#load-runner').click();
        await page.locator('#native-runner form input').fill(s.competition);
        await page.locator('#native-runner form button').click();
        await page.waitForFunction(()=>document.querySelector('#native-runner [role=status]').textContent.includes('برای شروع بپر'));
        const jump=page.locator('#native-runner [data-input=jump]');
        if(i===0)await jump.tap();else await jump.click();
        await page.waitForFunction(()=>document.querySelector('#native-runner [role=status]').dataset.verified!==undefined,undefined,{timeout:45000});
        const score=Number(await page.locator('#native-runner [role=status]').getAttribute('data-verified'));
        assert.ok(Number.isSafeInteger(score)&&score>=0);assert.deepEqual(errors,[]);
        observed.push({tenant_id:s.tenant,competition_id:s.competition,score,viewport});
        await context.close();
    }
    progress('verify persisted runs');
    const actual=JSON.parse(execFileSync('php',[fixture,'verify'],{env,encoding:'utf8',timeout:60000,stdio:['ignore','pipe','ignore']}));
    for(const v of observed)assert.ok(actual.some(row=>row.tenant_id===v.tenant_id&&row.competition_id===v.competition_id&&row.score===v.score));
    mkdirSync('docs/acceptance-lab',{recursive:true});
    writeFileSync('docs/acceptance-lab/closure02e-live-browser.json',JSON.stringify({phase:'DEA-CLOSURE-02E',sourceSha:process.env.GITHUB_SHA??null,status:'passed',transport:'Chromium requests forwarded to local Laravel; synthetic HTTPS origin, no real TLS',viewports:observed.map(v=>v.viewport),verifiedRuns:2,legacyWrites:false,productionAuthorized:false},null,2)+'\n');
} finally {
    try {
        await browser?.close();
    } finally {
        if(backend && backend.exitCode===null && backend.signalCode===null){
            await new Promise(ok=>{
                const finished=()=>{clearTimeout(timer);ok();};
                const timer=setTimeout(()=>backend.kill('SIGKILL'),3000);
                backend.once('exit',finished);backend.once('error',finished);
                backend.kill();
            });
        }
        rmSync(root,{recursive:true,force:true});clearTimeout(watchdog);
    }
}
