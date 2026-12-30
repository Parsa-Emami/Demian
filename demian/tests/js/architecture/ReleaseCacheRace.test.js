import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';

const release='1111111111111111';
const base='https://example.test/a/';
const pack=JSON.stringify({schema:1,release,core:[],games:[],coreBytes:0,maxPackBytes:1024});
const original=readFileSync(new URL('../../../tools/templates/service-worker.js',import.meta.url),'utf8');
const source=original.replaceAll('__DEMIAN_RELEASE_ID__',release).replaceAll('__DEMIAN_PACK_DIGEST__',createHash('sha256').update(pack).digest('hex'));
const name='demian-offline-v2-'+encodeURIComponent(base)+'|'+release;
function worker(code=source){
    const handlers={};
    const opened=[];
    const matches=[];
    const existing=new Set();
    const caches={
        has:async key=>existing.has(key),
        match:async (request,options)=>{matches.push(options?.cacheName);existing.add(options?.cacheName);return undefined;},
        open:async key=>{opened.push(key);existing.add(key);return {match:async()=>undefined,put:async()=>{}};},
        delete:async key=>existing.delete(key),
    };
    const runtime={URL,Response,Request,TextDecoder,Uint8Array,crypto:globalThis.crypto,caches,
        self:{registration:{scope:base},addEventListener:(name,fn)=>handlers[name]=fn},
        fetch:async request=>{if(String(request).endsWith('offline-packs.json'))return new Response(pack);throw new TypeError('offline');}};
    const read=runInNewContext(code+'\nreadManifest;',runtime);
    return {handlers,opened,matches,read,existing};
}
async function assertNoRecreation(code=source){
    const {handlers,opened,matches,read,existing}=worker(code);
    await read();
    let result;
    handlers.fetch({request:{url:base,method:'GET',mode:'navigate',destination:'document',headers:{has:()=>false}},respondWith:p=>result=p});
    await result;
    handlers.fetch({request:{url:base+'icons/demian-192.png',method:'GET',mode:'cors',destination:'image',headers:{has:()=>false}},respondWith:p=>result=p});
    await assert.rejects(result,/offline/);
    assert.deepEqual(opened,[],'read path recreated obsolete cache');
    assert.equal(existing.size,0,'retired cache appeared after a read');
    assert.deepEqual(matches,[],'named match invoked for missing cache');
    assert.ok(matches.every(key=>typeof key==='string'&&key.includes(encodeURIComponent(base))), 'unscoped cache lookup');
}
test('late reads from retired worker do not recreate deleted release caches',()=>assertNoRecreation());
test('targeted mutation: read-path cache creation is detected',async()=>{
    const mutated=source.replace('let response = installing ? undefined : await readExistingCache(CACHE_NAME, manifestURL);','let response = await (await caches.open(CACHE_NAME)).match(manifestURL);');
    assert.notEqual(mutated,source);
    await assert.rejects(assertNoRecreation(mutated),/recreated obsolete cache/);
});
test('property: cache reads stay scoped for repeated retired worker requests',async()=>{
    // Deterministic repeated requests, no external browser or generated private data.
    for(let i=0;i<32;i++) await assertNoRecreation();
});

test('guard rejects a named match on an absent cache even if a browser creates it',async()=>{
    const mutated=source.replace('if (!await caches.has(cacheName)) return undefined;','// mutation: absent-cache guard removed');
    assert.notEqual(mutated,source);
    await assert.rejects(assertNoRecreation(mutated),/retired cache appeared/);
});
test('existing cache is read only within exact scope',async()=>{
    const {read,existing,matches,opened}=worker();
    existing.add(name);
    await read();
    assert.deepEqual(matches,[name]);
    assert.deepEqual(opened,[]);
});

test('scope lock prevents a delayed cache read from resurrecting an obsolete release',async()=>{
    const next='3333333333333333';
    const newName=name.replace(release,next);
    const existing=new Set([name,newName]);
    const trace=[];
    let tail=Promise.resolve();
    const locks={request:(key,options,fn)=>{
        assert.equal(key,'demian-cache-mutation:'+encodeURIComponent(base)+'|');
        assert.equal(options.mode,'exclusive');
        const result=tail.then(fn);
        tail=result.catch(()=>{});
        return result;
    }};
    let startMatch,finishMatch;
    const started=new Promise(resolve=>{startMatch=resolve;});
    const unblock=new Promise(resolve=>{finishMatch=resolve;});
    const caches={
        has:async key=>existing.has(key),
        keys:async()=>[...existing],
        match:async(request,options)=>{
            trace.push('match-start');
            startMatch();
            await unblock;
            // Deliberately model a cache implementation resurrecting a named
            // entry when a lookup overlaps a deletion.
            existing.add(options.cacheName);
            trace.push('match-finish');
            return new Response('cached');
        },
        delete:async key=>{trace.push('delete-old');return existing.delete(key);}
    };
    const make=code=>{
        const handlers={};
        const runtime={URL,Response,Request,TextDecoder,Uint8Array,crypto:globalThis.crypto,caches,
            self:{registration:{scope:base},navigator:{locks},
                clients:{claim:async()=>{trace.push('claim');}},
                addEventListener:(event,fn)=>{handlers[event]=fn;}},
            fetch:async()=>{throw new TypeError('offline');}};
        runInNewContext(code,runtime);
        return handlers;
    };
    const old=make(source), current=make(source.replaceAll(release,next));
    const request={url:base+'icons/demian-192.png',method:'GET',mode:'cors',destination:'image',headers:{has:()=>false}};
    let read,activation;
    old.fetch({request,respondWith:p=>read=p});
    await started;
    current.activate({waitUntil:p=>activation=p});
    finishMatch();
    await Promise.all([read,activation]);
    assert.deepEqual(trace,['match-start','match-finish','delete-old','claim']);
    assert.equal(existing.has(name),false);
    assert.equal(existing.has(newName),true);
    old.fetch({request,respondWith:p=>read=p});
    await assert.rejects(read,/offline/);
    assert.equal(existing.has(name),false);
});

test('activation is restricted to the same scope and acknowledges the exact waiting release',async()=>{
    const handlers={};
    const messages=[];
    let skipped=0;
    runInNewContext(source,{URL,Response,Request,TextDecoder,Uint8Array,crypto:globalThis.crypto,caches:{},
        self:{registration:{scope:base},skipWaiting:async()=>{skipped++;},addEventListener:(name,fn)=>handlers[name]=fn}});
    async function send(url,data,withPort=true){
        let pending;
        handlers.message({source:{url},data,ports:withPort?[{postMessage:value=>messages.push(JSON.parse(JSON.stringify(value)))}]:[],
            waitUntil:p=>{pending=p;}});
        await pending;
    }
    await send('https://example.test/b/',{type:'DEMIAN_ACTIVATE_UPDATE',release});
    await send(base+'?token=fixture',{type:'DEMIAN_ACTIVATE_UPDATE',release});
    await send(base+'?cast=higgsfield&token=fixture',{type:'DEMIAN_ACTIVATE_UPDATE',release});
    await send(base+'?cast=other',{type:'DEMIAN_ACTIVATE_UPDATE',release});
    await send(base+'privacy/?cast=higgsfield',{type:'DEMIAN_ACTIVATE_UPDATE',release});
    assert.equal(skipped,0);
    assert.deepEqual(messages,[]);
    await send(base,{type:'DEMIAN_ACTIVATE_UPDATE',release:'2222222222222222'});
    assert.equal(skipped,0);
    assert.deepEqual(messages.pop(),{type:'ERROR',release});
    await send(base,{type:'DEMIAN_ACTIVATE_UPDATE',release});
    assert.equal(skipped,1);
    assert.deepEqual(messages.pop(),{type:'ACTIVATION_REQUESTED',release});
    await send(base,{type:'DEMIAN_ACTIVATE_UPDATE'},false);
    assert.equal(skipped,2,'existing menu clients remain compatible');
    await send(base+'?cast=higgsfield',{type:'DEMIAN_ACTIVATE_UPDATE',release});
    assert.equal(skipped,3);
    assert.deepEqual(messages.pop(),{type:'ACTIVATION_REQUESTED',release});
});

test('only the exact cast query can reopen the offline game shell',async()=>{
    const {handlers,read}=worker();
    await read();
    for(const [suffix,accepted] of [
        ['?cast=higgsfield',true],['index.html?cast=higgsfield',true],
        ['?cast=higgsfield&token=fixture',false],['privacy/?cast=higgsfield',false],
        ['?cast=other',false],['index.html?cast=higgsfield&cast=higgsfield',false],
    ]){
        let response;
        handlers.fetch({request:{url:base+suffix,method:'GET',mode:'navigate',headers:{has:()=>false}},respondWith:p=>response=p});
        assert.equal(Boolean(response),accepted,suffix);
        if(response)await response;
    }
});

test('Practice only accepts scoped, exact roster URLs and validated gallery paths',async()=>{
    const {handlers}=worker(source.replace("'__DEMIAN_LOOKS__'",'["helia","mobina"]'));
    for (const [suffix,allowed] of [
        ['',true],['?look=mobina',true],['index.html?look=helia',true],['play.html?look=mobina',true],
        ['play.html',true],['sheets.html',true],['cast.html',true],['classic.html',true],
        ['?look=removed',false],['?look=mobina&look=helia',false],['play.html?look=helia&token=abc',false],
        ['sheets.html?look=mobina',false],['privacy/?look=helia',false],['api/play.html',false],
    ]) {
        let response;
        handlers.fetch({request:{url:base+suffix,method:'GET',mode:'navigate',headers:{has:()=>false}},respondWith:p=>response=p});
        assert.equal(Boolean(response),allowed,suffix);
        if(response) await response;
    }
    const normal=worker();
    for(const suffix of ['?look=helia','sheets.html','play.html']) {
        normal.handlers.fetch({request:{url:base+suffix,method:'GET',mode:'navigate',headers:{has:()=>false}},respondWith:()=>assert.fail(suffix)});
    }
});

test('a stale Pages manifest retries by release and cannot authorize a corrupt install',async()=>{
    const code=source.replace("'__DEMIAN_LOOKS__'",'["helia"]');
    for (const valid of [true,false]) {
        const urls=[];
        const runtime={URL,Response,Request,TextDecoder,Uint8Array,crypto:globalThis.crypto,
            self:{registration:{scope:base},addEventListener(){}},caches:{open:async()=>({put:async()=>{}})},
            fetch:async url=>{
                urls.push(String(url));
                return new Response(valid && urls.length===2 ? pack : pack.replace(release,'2222222222222222'));
            }};
        const read=runInNewContext(code+'\nreadManifest;',runtime);
        if(valid) assert.equal((await read({installing:true})).release,release);
        else await assert.rejects(read({installing:true}),/checksum mismatch/);
        assert.deepEqual(urls,[base+'offline-packs.json',base+'offline-packs.json?release='+release]);
    }
});
