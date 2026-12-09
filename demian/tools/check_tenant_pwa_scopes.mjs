import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { chromium, devices } from 'playwright';

const template=readFileSync(new URL('./templates/service-worker.js',import.meta.url),'utf8');
const releases={a:'1111111111111111',b:'2222222222222222'};
const bad={a:false,b:false};
// Exercise actual transport loss for both window and worker fetches. Browser
// CDP offline emulation does not reliably coordinate active worker targets.
let transportDown=false;
const droppedRequests=new Set();
// Optional diagnostic rerun: trace synthetic worker cache operations without
// touching the production template or replacing the failing assertions.
const tracing=process.env.DEMIAN_PWA_CACHE_TRACE==='1';
const trace=[];
const record=row=>{if(trace.length<512)trace.push(row);};
function instrument(script,id,tenant){
    if(!tracing)return script;
    const prefix=JSON.stringify({id,tenant});
    return `
const fixtureIdentity=${prefix};
for (const operation of ['open','match','delete']){
    const original=CacheStorage.prototype[operation];
    CacheStorage.prototype[operation]=async function(...args){
        const name=operation==='match'?args[1]?.cacheName:args[0];
        const report=async(stage)=>{
            try{await fetch(new URL('/__dea69_cache_trace',self.registration.scope),{
                method:'POST',cache:'no-store',credentials:'omit',
                headers:{'Content-Type':'application/json'},
                body:JSON.stringify({...fixtureIdentity,operation,name,stage})
            });}catch{}
        };
        await report('before');
        try{return await original.apply(this,args);}
        finally{await report('after');}
    };
}
`+script;
}
const manifest=id=>JSON.stringify({schema:1,release:id,core:[],games:[],coreBytes:0,maxPackBytes:1024});
const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/__dea69_cache_trace' && req.method==='POST' && tracing){
        let data='';
        req.on('data',chunk=>{data+=chunk;if(data.length>4096)req.destroy();});
        req.on('end',()=>{try{record(JSON.parse(data));}catch{}res.writeHead(204).end();});
        return;
    }
    const match=/^\/(a|b)\/(.*)$/.exec(path);
    if(!match){res.writeHead(404).end();return;}
    if(transportDown){
        droppedRequests.add(req.url);
        req.socket.destroy();
        return;
    }
    const [,tenant,asset]=match;const id=releases[tenant];const pack=manifest(id);
    res.setHeader('Cache-Control','no-store');
    if(asset==='service-worker.js'){
        res.setHeader('Content-Type','text/javascript');
        if(tracing)record({tenant,id,operation:'script-response'});
        res.end(instrument(template.replaceAll('__DEMIAN_RELEASE_ID__',id).replaceAll('__DEMIAN_PACK_DIGEST__',createHash('sha256').update(pack).digest('hex')),id,tenant));
    }else if(asset==='offline-packs.json'){
        res.setHeader('Content-Type','application/json');res.end(bad[tenant]?'{}':pack);
    }else if(asset.startsWith('icons/')){
        res.setHeader('Content-Type','image/png');res.end('fixture');
    }else{
        res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>'+tenant+'</title><p>'+tenant+' '+asset+'</p>');
    }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
let stage='launch';
const progress=label=>{stage=label;console.log('[tenant-pwa] '+label);};
// A hung browser protocol call must fail the acceptance run, not consume the entire CI job.
const watchdog=setTimeout(()=>{console.error('[tenant-pwa] deadline exceeded at '+stage);if(tracing)console.error('DEA69_CACHE_TRACE '+JSON.stringify(trace));process.exit(1);},240000);
watchdog.unref();
try{
    browser=await chromium.launch({headless:true});
    const origin='http://127.0.0.1:'+server.address().port;
    const context=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'allow'});
    const a=await context.newPage(),b=await context.newPage();
    const install=async(page,tenant)=>{
        await page.goto(origin+'/'+tenant+'/');
        progress('register scope '+tenant);
        await page.evaluate(async()=>{await navigator.serviceWorker.register('./service-worker.js',{scope:'./',updateViaCache:'none'});});
        await page.waitForFunction(async()=>{const registration=await navigator.serviceWorker.getRegistration();return registration?.active?.state==='activated';},undefined,{timeout:30000});
        await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
    };
    const cacheName=(tenant,id)=>'demian-offline-v2-'+encodeURIComponent(origin+'/'+tenant+'/')+'|'+id;
    const keys=()=>a.evaluate(()=>caches.keys());
    // Poll in the Node test driver, rather than a browser-side waitForFunction
    // loop. Each query explicitly reports the controlling worker's identity.
    async function until(label,probe,timeout=30000){
        const deadline=Date.now()+timeout;
        let observed;
        do{
            observed=await probe();
            if(observed===true)return;
            await new Promise(resolve=>setTimeout(resolve,150));
        }while(Date.now()<deadline);
        throw Error(label+' did not settle: '+JSON.stringify(observed));
    }
    const controllerStatus=page=>page.evaluate(async()=>{
        const controller=navigator.serviceWorker.controller;
        if(!controller || controller.state!=='activated')return {state:controller?.state??'none'};
        const channel=new MessageChannel();
        return new Promise(resolve=>{
            const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value);};
            const timer=setTimeout(()=>finish({state:controller.state,timeout:true}),1000);
            channel.port1.onmessage=({data})=>finish({state:controller.state,data});
            controller.postMessage({type:'DEMIAN_PACK_STATUS'},[channel.port2]);
        });
    });
    const waitForRelease=async(page,id)=>until('controller '+id,async()=>{
        const status=await controllerStatus(page);
        return status.state==='activated' && status.data?.type==='DONE' && status.data.release===id ? true : status;
    });
    await install(a,'a');await install(b,'b');
    progress('initial scope isolation');
    const guard=await context.newPage();
    await guard.goto(origin+'/a/');
    await guard.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    await Promise.all([waitForRelease(a,releases.a),waitForRelease(guard,releases.a),waitForRelease(b,releases.b)]);
    const a1=cacheName('a',releases.a),b1=cacheName('b',releases.b);
    assert.ok((await keys()).includes(a1));assert.ok((await keys()).includes(b1));
    const update=async id=>{
        progress('update '+id+' / current controller');
        await a.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
        await guard.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
        const previous=cacheName('a',releases.a);
        await Promise.all([waitForRelease(a,releases.a),waitForRelease(guard,releases.a)]);
        assert.ok((await keys()).includes(previous));
        releases.a=id;
        progress('update '+id+' / registration');
        await a.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
        await until('waiting worker',async()=>a.evaluate(async()=>{
            const registration=await navigator.serviceWorker.getRegistration();
            return registration?.waiting?.state==='installed';
        }));
        progress('update '+id+' / explicit activation');
        const acknowledgement=await a.evaluate(async release=>{
            const waiting=(await navigator.serviceWorker.getRegistration())?.waiting;
            if(!waiting)throw Error('Waiting worker disappeared before explicit activation');
            const channel=new MessageChannel();
            return new Promise((resolve,reject)=>{
                const timer=setTimeout(()=>{channel.port1.close();reject(Error('Activation acknowledgement missing'));},5000);
                channel.port1.onmessage=({data})=>{clearTimeout(timer);channel.port1.close();resolve(data);};
                waiting.postMessage({type:'DEMIAN_ACTIVATE_UPDATE',release},[channel.port2]);
            });
        },id);
        assert.deepEqual(acknowledgement,{type:'ACTIVATION_REQUESTED',release:id});
        await Promise.all([waitForRelease(a,id),waitForRelease(guard,id),waitForRelease(b,releases.b)]);
        progress('update '+id+' / cache retirement');
        const expected=cacheName('a',id);
        await until('activation cache retirement',async()=>{
            const actual=await keys();
            return actual.includes(expected) && !actual.includes(previous) &&
                actual.filter(k=>k.startsWith('demian-offline-v2-'+encodeURIComponent(origin+'/a/')+'|')).every(k=>k===expected)
                ? true : actual;
        });
        // Exercise the new controller after activation and recheck both scopes.
        await Promise.all([a,guard].map(page=>page.evaluate(async()=>{await fetch('./icons/demian-192.png');})));
        const afterFetch=await keys();
        assert.ok(!afterFetch.includes(previous),'obsolete scope cache recreated after controllerchange: '+JSON.stringify(afterFetch));
        assert.ok((await keys()).includes(cacheName('a',id)),'new release cache missing');
        assert.ok((await keys()).includes(b1),'foreign scope cache removed');
        await Promise.all([waitForRelease(a,id),waitForRelease(guard,id),waitForRelease(b,releases.b)]);
    };
    await update('3333333333333333');
    assert.ok(!(await keys()).includes(a1));assert.ok((await keys()).includes(b1));
    // Start private probes under the active tenant controller, then remove
    // real network transport. Do not mock fetch, CacheStorage or worker logic.
    const tokenPage=await context.newPage(),nativePage=await context.newPage();
    for(const page of [tokenPage,nativePage]){
        await page.goto(origin+'/a/',{timeout:15000});
        await waitForRelease(page,releases.a);
    }
    transportDown=true;
    server.closeIdleConnections();
    const navigation={waitUntil:'domcontentloaded',timeout:15000};
    try {
        progress('transport loss / tenant a public navigation');
        await a.goto(origin+'/a/',navigation);
        assert.equal(await a.locator('p').textContent({timeout:5000}),'a offline.html');
        progress('transport loss / tenant b public navigation');
        await b.goto(origin+'/b/',navigation);
        assert.equal(await b.locator('p').textContent({timeout:5000}),'b offline.html');
        progress('transport loss / token-bearing navigation');
        const networkFailure=error=>/net::ERR_(?:EMPTY_RESPONSE|CONNECTION_RESET|CONNECTION_CLOSED|FAILED|ABORTED)/.test(String(error)) && error.name!=='TimeoutError';
        await assert.rejects(tokenPage.goto(origin+'/a/?token=fixture',navigation),networkFailure);
        progress('transport loss / private native navigation');
        await assert.rejects(nativePage.goto(origin+'/a/_dea-native',navigation),networkFailure);
        for(const path of ['/a/','/b/','/a/?token=fixture','/a/_dea-native']){
            assert.ok(droppedRequests.has(path),'Expected actual failed network request: '+path);
        }
    } finally {
        transportDown=false;
        await tokenPage.close();
        await nativePage.close();
    }
    progress('transport restored / online navigation');
    await a.goto(origin+'/a/',navigation);
    assert.equal(await a.locator('p').textContent({timeout:5000}),'a ');
    await update('1111111111111111');
    assert.ok((await keys()).includes(a1));assert.ok((await keys()).includes(b1));
    progress('tampered manifest rejection');
    bad.a=true;releases.a='4444444444444444';
    const state=await a.evaluate(async()=>{
        const r=await navigator.serviceWorker.getRegistration();
        const changed=new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(new Error('Worker installation did not settle.')),15000);
            const observe=worker=>{
                if(!worker)return;
                const check=()=>{if(['redundant','installed','activating','activated'].includes(worker.state)){clearTimeout(timer);resolve(worker.state);}};
                worker.addEventListener('statechange',check);check();
            };
            r.addEventListener('updatefound',()=>observe(r.installing),{once:true});
            observe(r.installing);
        });
        await r.update();return changed;
    });
    assert.equal(state,'redundant');
    await Promise.all([waitForRelease(a,'1111111111111111'),waitForRelease(guard,'1111111111111111'),waitForRelease(b,releases.b)]);
    assert.ok((await keys()).includes(a1));assert.ok((await keys()).includes(b1));assert.ok(!(await keys()).includes(cacheName('a',releases.a)));
    await context.close();
    console.log('Tenant PWA scope/update/transport-loss/rollback/tamper checks passed (Chromium mobile viewport; actual fixture socket disconnect, not physical-device offline certification).');
}catch(error){
    if(tracing)console.error('DEA69_CACHE_TRACE '+JSON.stringify(trace));
    throw error;
}finally{
    try{await browser?.close();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}finally{clearTimeout(watchdog);}
}
