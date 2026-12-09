import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_BRAND,validateBrand,contrast,applyBrand,mountBrand} from '../../../resources/js/ui/TenantBranding.js';
import {renderStaticTemplate} from '../../../tools/static_template.mjs';
const c=JSON.parse(readFileSync(new URL('../../fixtures/branding-contract.json',import.meta.url),'utf8'));
test('shared PHP/JS token fixtures and color thresholds',()=>{
    assert.deepEqual(DEFAULT_BRAND,c.default);assert.equal(contrast('#000000','#ffffff'),21);
    for(const v of c.valid)assert.deepEqual(validateBrand(v),v);
    for(const p of c.invalidPatches)assert.throws(()=>validateBrand({...c.default,...p}));
    assert.throws(()=>validateBrand({...c.default,surface:'#17251e\n'}));
});
test('static export is portable, opt-in, HTML escaped and rejects invalid config',()=>{
    const template='<html><head><meta name="demian-brand-profile" content=""><meta name="demian-static-release" content="false">@vite([])</head></html>';
    const opts={entry:{file:'assets/app.js'}};
    assert.match(renderStaticTemplate(template,opts),/name="demian-brand-profile" content=""/);
    const result=renderStaticTemplate(template,{...opts,brandProfile:c.valid[0]});
    assert.match(result,/&quot;name&quot;:&quot;کافه آفتاب&quot;/);
    assert.match(result,/src="build\/assets\/app.js"/);assert.doesNotMatch(result,/https:\/\//);
    assert.throws(()=>renderStaticTemplate(template,{...opts,brandProfile:{...c.default,logo:'../../private.png'}}));
});
function fakeDocument(raw){
    const style=new Map(),attrs=new Map(),label={textContent:''},image={hidden:true,getAttribute:k=>attrs.get(k)??null,setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
    const root={hidden:true,dataset:{},style:{setProperty:(k,v)=>style.set(k,v),removeProperty:k=>style.delete(k)},querySelector:s=>s==='[data-brand-name]'?label:image};
    return {root,label,image,attrs,style,querySelector:s=>s==='[data-demian-brand]'?root:s.includes('demian-brand-profile')?{getAttribute:()=>raw}:null};
}
test('browser adapter clears former profile, rejects malicious tokens and uses relative bundled assets',()=>{
    const d=fakeDocument(JSON.stringify(c.valid[0]));assert.equal(mountBrand(d),true);
    assert.equal(d.label.textContent,c.valid[0].name);assert.equal(d.attrs.get('src'),'icons/demian-192.png');assert.equal(d.root.hidden,false);
    assert.equal(applyBrand(d,{...c.default,logo:'https://evil.example/a'}),false);
    assert.equal(d.root.hidden,true);assert.equal(d.label.textContent,'');assert.equal(d.attrs.has('src'),false);assert.equal(d.style.size,0);
    assert.equal(applyBrand(d,c.valid[1]),true);assert.equal(d.image.hidden,true);
    assert.equal(applyBrand(d,null),false);assert.equal(d.root.hidden,true);
    assert.equal(mountBrand(fakeDocument('{bad')),false);
});
