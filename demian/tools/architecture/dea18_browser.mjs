import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createServer,request} from 'node:http';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

assert.equal(process.env.CI,'true');
assert.equal(process.env.APP_ENV,'testing');
const root=mkdtempSync(join(realpathSync(tmpdir()),'dea18-browser-'));
const database=join(root,'database.sqlite');
writeFileSync(database,'',{mode:0o600});
const env={...process.env,APP_ENV:'testing',APP_DEBUG:'false',DB_CONNECTION:'sqlite',DB_DATABASE:database,DB_URL:'',CACHE_STORE:'array',SESSION_DRIVER:'array',APP_KEY:'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='};
const fixture=resolve('tools/architecture/dea18_browser_fixture.php');
const checks=[];
let backend,proxy,browser;
async function listen(server) {
    await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
    return server.address().port;
}
async function close(server) {
    if (!server) return;
    server.closeAllConnections?.();
    await new Promise(ok=>server.close(ok));
}
try {
    execFileSync('php',['artisan','migrate','--force','--no-interaction'],{env,stdio:'ignore',timeout:60000});
    const [a,b]=JSON.parse(execFileSync('php',[fixture,'seed'],{env,encoding:'utf8',timeout:60000,stdio:['ignore','pipe','ignore']}));
    const reservation=createServer();const port=await listen(reservation);await close(reservation);
    backend=spawn('php',['-S','127.0.0.1:'+port,fixture],{env,stdio:'ignore'});
    let ready=false;
    for (let i=0;i<40;i++) {
        if (backend.exitCode!==null) throw Error('Fixture server exited.');
        try {
            const response=await fetch('http://127.0.0.1:'+port+'/_dea18-fixture/dashboard',{signal:AbortSignal.timeout(500)});
            if (response.status===403) {ready=true;break;}
        } catch {}
        await delay(250);
    }
    assert.ok(ready,'Fixture HTTP server failed readiness.');
    const hosts=new Set([a.host,b.host,a.checkout.host,b.checkout.host]);
    proxy=createServer((incoming,outgoing)=>{
        let url;
        try {url=new URL(incoming.url);} catch {outgoing.writeHead(400).end();return;}
        if (url.protocol!=='http:' || !hosts.has(url.hostname) || url.port || url.username || url.password || !(['GET','POST'].includes(incoming.method)) || (incoming.method==='POST' && !['/_dea22-fixture/staff','/_dea24-fixture/configuration'].includes(url.pathname)) || !['/_dea18-fixture/dashboard','/_dea19-fixture/dashboard','/_dea20-fixture/dashboard','/_dea21-fixture/cashier','/_dea22-fixture/staff','/_dea24-fixture/configuration'].includes(url.pathname)) {outgoing.writeHead(403).end();return;}
        const headers={...incoming.headers,host:url.hostname};
        delete headers['proxy-authorization'];delete headers['proxy-connection'];
        const upstream=request({hostname:'127.0.0.1',port,path:url.pathname+url.search,method:incoming.method,headers},response=>{
            outgoing.writeHead(response.statusCode,response.headers);response.pipe(outgoing);
        });
        upstream.on('error',()=>{if(!outgoing.headersSent) outgoing.writeHead(502);outgoing.end();});
        incoming.pipe(upstream);
    });
    const proxyPort=await listen(proxy);
    browser=await chromium.launch({headless:true,proxy:{server:'http://127.0.0.1:'+proxyPort},args:['--disable-features=HttpsUpgrades']});
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const page=await context.newPage();
    async function visit(label,host,token,expected,query='',path='/_dea18-fixture/dashboard') {
        await page.setExtraHTTPHeaders(token?{Authorization:'Bearer '+token}:{});
        const response=await page.goto('http://'+host+path+query,{waitUntil:'domcontentloaded',timeout:15000});
        assert.equal(response.status(),expected,label);
        const headers=response.headers();
        assert.ok(headers['cache-control']?.includes('no-store'),label+' cache');
        assert.equal(headers['x-frame-options'],'DENY');
        assert.ok(!headers['set-cookie']);
        checks.push({label,expected,actual:response.status()});
    }
    await visit('owner-A',a.host,a.token,200);
    assert.equal(await page.locator('h1').innerText(),a.name);
    assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
    assert.equal(await page.locator('img').count(),0);
    assert.ok(!(await page.content()).includes(a.token));
    await visit('owner-B',b.host,b.token,200);
    assert.equal(await page.locator('h1').innerText(),b.name);
    assert.ok(!(await page.content()).includes(a.name));
    await visit('foreign-bearer',a.host,b.token,403);
    await visit('owner-A-on-B',b.host,a.token,403);
    await visit('organization-admin',a.host,a.admin,403);
    await visit('foreign-query-selector',a.host,a.token,403,'?tenant_id='+b.tenant);
    await visit('missing-bearer',a.host,null,403);
    await visit('no-cache-after-denial',a.host,a.token,200);
    assert.equal(await page.locator('h1').innerText(),a.name);
    const ownerChecks=checks.splice(0);
    const adminPath='/_dea19-fixture/dashboard';
    const adminVisit=(label,host,token,expected,query='')=>visit(label,host,token,expected,query,adminPath);
    await adminVisit('admin-A',a.host,a.admin,200);
    assert.equal(await page.locator('h1').innerText(),a.name);
    assert.equal(await page.locator('img').count(),0);
    assert.ok(!(await page.content()).includes(a.admin));
    await adminVisit('admin-B',b.host,b.admin,200);
    assert.equal(await page.locator('h1').innerText(),b.name);
    await adminVisit('foreign-admin',a.host,b.admin,403);
    await adminVisit('owner-not-admin',a.host,a.token,403);
    await adminVisit('foreign-selector',a.host,a.admin,403,'?tenant_id='+b.tenant);
    await adminVisit('missing-token',a.host,null,403);
    await adminVisit('admin-A-after-denial',a.host,a.admin,200);
    assert.equal(await page.locator('h1').innerText(),a.name);
    const adminChecks=checks.splice(0);
    const managerPath='/_dea20-fixture/dashboard';
    const managerVisit=(label,host,token,expected,query='')=>visit(label,host,token,expected,query,managerPath);
    await managerVisit('manager-A',a.host,a.manager,200);
    assert.equal(await page.locator('h1').innerText(),'Branch');
    assert.ok(!(await page.content()).includes(a.manager));
    await managerVisit('sibling-manager',a.host,a.sibling,200);
    assert.equal(await page.locator('h1').innerText(),'Sibling <img src=x onerror=alert(1)>');
    assert.equal(await page.locator('img').count(),0);
    await managerVisit('manager-B',b.host,b.manager,200);
    assert.equal(await page.locator('h1').innerText(),'Branch');
    await managerVisit('foreign-manager',a.host,b.manager,403);
    await managerVisit('owner-not-manager',a.host,a.token,403);
    await managerVisit('admin-not-manager',a.host,a.admin,403);
    await managerVisit('cashier-not-manager',a.host,a.cashier,403);
    await managerVisit('sibling-selector',a.host,a.manager,403,'?branch_id='+a.siblingBranch);
    await managerVisit('missing-token',a.host,null,403);
    await managerVisit('manager-after-denial',a.host,a.manager,200);
    assert.equal(await page.locator('h1').innerText(),'Branch');
    const managerChecks=checks.splice(0);
    const cashierPath='/_dea21-fixture/cashier';
    const ca=a.checkout,cb=b.checkout;
    const cashVisit=(label,host,token,expected,query='')=>visit(label,host,token,expected,query,cashierPath);
    await cashVisit('cashier-A',ca.host,ca.token,200);
    assert.equal(await page.locator('h1').innerText(),'Checkout 1');
    assert.ok(!(await page.content()).includes(ca.token));
    await cashVisit('cashier-B',cb.host,cb.token,200);
    assert.equal(await page.locator('h1').innerText(),'Checkout 2');
    await cashVisit('foreign-cashier',ca.host,cb.token,403);
    await cashVisit('owner-not-cashier',ca.host,ca.owner,403);
    await cashVisit('manager-not-cashier',ca.host,a.manager,403);
    await cashVisit('selector',ca.host,ca.token,403,'?branch_id='+cb.branch);
    await cashVisit('missing-token',ca.host,null,403);
    await cashVisit('cashier-after-denial',ca.host,ca.token,200);
    assert.equal(await page.locator('h1').innerText(),'Checkout 1');
    const cashierChecks=checks.splice(0);
    async function post(label,host,path,token,body,expected) {
        const url='http://'+host+path;
        await page.setExtraHTTPHeaders({});
        const handler=route=>route.continue({method:'POST',postData:JSON.stringify(body),headers:{...route.request().headers(),'content-type':'application/json','accept':'application/json',...(token?{Authorization:'Bearer '+token}:{})}});
        await page.route(url,handler,{times:1});
        try {
            const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:15000});
            assert.equal(response.status(),expected,label);
            assert.ok(response.headers()['cache-control']?.includes('no-store'));
            assert.equal(response.headers()['x-frame-options'],'DENY');
            assert.ok(!response.headers()['set-cookie']);
            checks.push({label,expected,actual:response.status()});
            return await response.json();
        } finally { await page.unroute(url,handler); }
    }
    const staffPath='/_dea22-fixture/staff', inv=a.invitation;
    const issue={action:'invite',membership_id:inv.member,role:'cashier',staff_id:inv.staff,target_branch:ca.branch};
    await post('staff-foreign-owner',ca.host,staffPath,cb.owner,issue,403);
    const grant=await post('staff-issue',ca.host,staffPath,ca.owner,issue,201);
    const acceptance={action:'accept',membership_id:inv.member,secret:grant.secret,login:inv.login,password:inv.password};
    await post('staff-cross-host',cb.host,staffPath,null,acceptance,403);
    await post('staff-recipient-accept',ca.host,staffPath,null,acceptance,200);
    await post('staff-replay-denial',ca.host,staffPath,null,acceptance,403);
    const staffChecks=checks.splice(0);
    const configPath='/_dea24-fixture/configuration';
    const flags={staff_invitation_preview:false,competition_preview:false,report_preview:false};
    const update={action:'update',locale:'en',timezone:'Europe/London',revision:1,flags};
    await visit('config-owner',ca.host,ca.owner,200,'',configPath);
    await visit('config-foreign-owner',ca.host,cb.owner,403,'',configPath);
    await post('config-cashier-denied',ca.host,configPath,ca.token,update,403);
    await post('config-update',ca.host,configPath,ca.owner,update,200);
    await post('config-stale-revision',ca.host,configPath,ca.owner,update,403);
    await post('config-rollback',ca.host,configPath,ca.owner,{action:'rollback',revision:2,target_revision:1},200);
    const configChecks=checks.splice(0);

    checks.push(...ownerChecks);
    await context.close();
    mkdirSync('docs/acceptance-lab',{recursive:true});
    writeFileSync('docs/acceptance-lab/dea18-browser.json',JSON.stringify({schema:1,phase:'DEA-18',sourceSha:process.env.GITHUB_SHA,status:'passed',environment:'Chromium emulated mobile viewport, loopback HTTP proxy to actual Laravel fixture controller, disposable SQLite',checks,productionAuthorized:false,physicalDeviceVerified:false},null,2)+'\n');
    writeFileSync('docs/acceptance-lab/dea19-browser.json',JSON.stringify({schema:1,phase:'DEA-19',sourceSha:process.env.GITHUB_SHA,status:'passed',environment:'Chromium emulated mobile, disposable SQLite and loopback Laravel fixture',checks:adminChecks,productionAuthorized:false,physicalDeviceVerified:false},null,2)+'\n');
    console.log('DEA-18 browser fixture: '+checks.length+' access checks passed.');
    console.log('DEA-19 browser fixture: '+adminChecks.length+' access checks passed.');
    writeFileSync('docs/acceptance-lab/dea20-browser.json',JSON.stringify({schema:1,phase:'DEA-20',sourceSha:process.env.GITHUB_SHA,status:'passed',environment:'Chromium mobile emulation, disposable SQLite, loopback Laravel',checks:managerChecks,productionAuthorized:false,physicalDeviceVerified:false},null,2)+'\n');
    console.log('DEA-20 browser fixture: '+managerChecks.length+' access checks passed.');
    writeFileSync('docs/acceptance-lab/dea21-browser.json',JSON.stringify({schema:1,phase:'DEA-21',sourceSha:process.env.GITHUB_SHA,status:'passed',environment:'Chromium mobile emulation, disposable SQLite, loopback Laravel',checks:cashierChecks,productionAuthorized:false,physicalDeviceVerified:false},null,2)+'\n');
    console.log('DEA-21 browser fixture: '+cashierChecks.length+' access checks passed.');
    for (const [phase,entries] of [['22',staffChecks],['24',configChecks]]) {
        writeFileSync('docs/acceptance-lab/dea'+phase+'-browser.json',JSON.stringify({schema:1,phase:'DEA-'+phase,sourceSha:process.env.GITHUB_SHA,status:'passed',environment:'Chromium mobile emulation, disposable SQLite, loopback Laravel',checks:entries,productionAuthorized:false,physicalDeviceVerified:false},null,2)+'\n');
    }
} finally {
    if (browser) await browser.close();
    await close(proxy);
    if (backend && backend.exitCode===null) {
        backend.kill('SIGTERM');await Promise.race([new Promise(ok=>backend.once('exit',ok)),delay(2000)]);
        if(backend.exitCode===null) backend.kill('SIGKILL');
    }
    rmSync(root,{recursive:true,force:true});
}
