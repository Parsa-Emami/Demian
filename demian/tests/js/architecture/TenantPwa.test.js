import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';
import { tenantManifest, validateIcon } from '../../../tools/tenant_pwa.mjs';
import { DEFAULT_BRAND } from '../../../resources/js/ui/TenantBranding.js';

const base = JSON.parse(readFileSync(new URL('../../../public/manifest.webmanifest', import.meta.url)));
const source = readFileSync(new URL('../../../tools/templates/service-worker.js', import.meta.url), 'utf8');
test('public tenant installation identity is stable and portable', () => {
    const a = tenantManifest(base, {slug:'cafe-a',icons:null}, {...DEFAULT_BRAND,name:'Cafe A'});
    const b = tenantManifest(base, {slug:'cafe-b',icons:null}, DEFAULT_BRAND);
    assert.notEqual(a.id,b.id);
    assert.equal(a.name,'Cafe A');
    assert.equal(a.start_url,'./');
    assert.equal(a.scope,'./');
    assert.equal(tenantManifest(base,null,null).id,'./');
    assert.throws(()=>tenantManifest(base,{slug:'../a',icons:null},DEFAULT_BRAND));
    assert.throws(()=>tenantManifest(base,{slug:'a',icons:null},null));
    assert.throws(()=>tenantManifest(base,{slug:'a',icons:{192:'bad'}},DEFAULT_BRAND));
});
test('pinned icons reject wrong size and digest', () => {
    const bytes=readFileSync(new URL('../../../public/icons/demian-192.png',import.meta.url));
    const digest=createHash('sha256').update(bytes).digest('hex');
    assert.equal(validateIcon(bytes,192,digest),bytes);
    assert.throws(()=>validateIcon(bytes,512,digest));
    assert.throws(()=>validateIcon(bytes,192,'0'.repeat(64)));
});
test('activation deletes only obsolete caches of its own scope', async () => {
    const handlers={};
    const a=encodeURIComponent('https://example.test/a/')+'|';
    const b=encodeURIComponent('https://example.test/b/')+'|';
    const keys=['demian-offline-v2-'+a+'old','demian-core-v2-'+a+'old',
        'demian-game-v2-'+a+'old-dino','demian-offline-v2-'+b+'old',
        'demian-offline-v1-old','other-app','demian-offline-v2-'+a+'__DEMIAN_RELEASE_ID__'];
    const deleted=[];
    runInNewContext(source,{URL,self:{registration:{scope:'https://example.test/a/'},
        addEventListener:(name,fn)=>{handlers[name]=fn;},clients:{claim:async()=>{}}},
        caches:{keys:async()=>keys,delete:async key=>{deleted.push(key);}}});
    let pending;
    handlers.activate({waitUntil:p=>{pending=p;}});
    await pending;
    assert.deepEqual(deleted,keys.slice(0,3));
    for(const url of ['https://example.test/a/cashier/','https://example.test/a/?token=secret',
        'https://example.test/b/','https://example.test/a/api/private']){
        handlers.fetch({request:{url,method:'GET',mode:'navigate',destination:'document',
            headers:{has:()=>false}},respondWith:()=>assert.fail('private navigation intercepted')});
    }
});

test('worker refuses nested scope callers and query-bearing commands', () => {
    const handlers={};
    runInNewContext(source,{URL,self:{registration:{scope:'https://example.test/a/'},
        addEventListener:(name,fn)=>{handlers[name]=fn;},skipWaiting:()=>assert.fail('unexpected activation')}});
    for(const url of ['https://example.test/a/b/','https://example.test/a/?token=x','https://example.test/b/']) {
        handlers.message({source:{url},data:{type:'DEMIAN_ACTIVATE_UPDATE'},waitUntil:()=>assert.fail('foreign command')});
    }
});
test('worker rejects an offline manifest before accepting its contents', async () => {
    const handlers={};const bytes=new TextEncoder().encode('{}');
    const context={URL,TextDecoder,Uint8Array,crypto:globalThis.crypto,
        self:{registration:{scope:'https://example.test/a/'},addEventListener:(name,fn)=>{handlers[name]=fn;}}};
    const validate=runInNewContext(source+'\nvalidatePackManifest;',context);
    await assert.rejects(validate({arrayBuffer:async()=>bytes.buffer}),/checksum mismatch/);
});
