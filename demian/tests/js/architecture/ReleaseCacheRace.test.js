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
