import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { chromium, devices } from 'playwright';

const template=readFileSync(new URL('./templates/service-worker.js',import.meta.url),'utf8');
const releases={a:'1111111111111111',b:'2222222222222222'};
const bad={a:false,b:false};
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
try{
    browser=await chromium.launch({headless:true});
    const origin='http://127.0.0.1:'+server.address().port;
    const context=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'allow'});
    const a=await context.newPage(),b=await context.newPage();
    const install=async(page,tenant)=>{
        await page.goto(origin+'/'+tenant+'/');
        await page.evaluate(async()=>{await navigator.serviceWorker.register('./service-worker.js',{scope:'./',updateViaCache:'none'});await navigator.serviceWorker.ready;});
        await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
    };
    const cacheName=(tenant,id)=>'demian-offline-v2-'+encodeURIComponent(origin+'/'+tenant+'/')+'|'+id;
    const keys=()=>a.evaluate(()=>caches.keys());
    // Use the existing scope-restricted status protocol to prove the actual
    // controlling worker's release, rather than relying on event delivery.
    const waitForRelease=async(page,id)=>{
        await page.waitForFunction(async expected=>{
            const controller=navigator.serviceWorker.controller;
            if(!controller || controller.state!=='activated')return false;
            const channel=new MessageChannel();
            return await new Promise(resolve=>{
                const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value);};
                const timer=setTimeout(()=>finish(false),1000);
                channel.port1.onmessage=({data})=>finish(data?.type==='DONE' && data.release===expected);
                controller.postMessage({type:'DEMIAN_PACK_STATUS'},[channel.port2]);
            });
        },id,{timeout:30000,polling:250});
    };
    await install(a,'a');await install(b,'b');
    const guard=await context.newPage();
    await guard.goto(origin+'/a/');
    await guard.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
    await Promise.all([waitForRelease(a,releases.a),waitForRelease(guard,releases.a),waitForRelease(b,releases.b)]);
    const a1=cacheName('a',releases.a),b1=cacheName('b',releases.b);
    assert.ok((await keys()).includes(a1));assert.ok((await keys()).includes(b1));
    const update=async id=>{
        await a.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
        await guard.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
        const previous=cacheName('a',releases.a);
        await Promise.all([waitForRelease(a,releases.a),waitForRelease(guard,releases.a)]);
        assert.ok((await keys()).includes(previous));
        releases.a=id;
        await a.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
        await a.waitForFunction(async()=>{
            const registration=await navigator.serviceWorker.getRegistration();
            const waiting=registration?.waiting;
            if(!waiting || waiting.state!=='installed')return false;
            waiting.postMessage({type:'DEMIAN_ACTIVATE_UPDATE'});
            return true;
        });
        await guard.waitForFunction(async expected=>!(await caches.keys()).includes(expected),previous);
        await a.waitForFunction(async expected=>(await caches.keys()).includes(expected),cacheName('a',id));
        await a.waitForFunction(async expected=>(await caches.keys()).filter(k=>k.startsWith('demian-offline-v2-'+encodeURIComponent(location.origin+'/a/')+'|')).every(k=>k===expected),cacheName('a',id));
        await Promise.all([waitForRelease(a,id),waitForRelease(guard,id),waitForRelease(b,releases.b)]);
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
    await context.setOffline(true);
    await a.goto(origin+'/a/');
    assert.equal(await a.locator('p').textContent(),'a offline.html');
    await b.goto(origin+'/b/');
    assert.equal(await b.locator('p').textContent(),'b offline.html');
    const privatePage=await context.newPage();
    await assert.rejects(privatePage.goto(origin+'/a/?token=fixture'));
    await assert.rejects(privatePage.goto(origin+'/a/_dea-native'));
    await privatePage.close();
    await context.setOffline(false);
    await a.goto(origin+'/a/');
    await update('1111111111111111');
    assert.ok((await keys()).includes(a1));assert.ok((await keys()).includes(b1));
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
    console.log('Tenant PWA scope/update/offline/rollback/tamper checks passed (Chromium mobile emulation).');
}catch(error){
    if(tracing)console.error('DEA69_CACHE_TRACE '+JSON.stringify(trace));
    throw error;
}finally{
    await browser?.close();await new Promise(resolve=>server.close(resolve));
}
