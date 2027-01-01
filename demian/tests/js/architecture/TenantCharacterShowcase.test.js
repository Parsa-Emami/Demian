import '../fixtures/classicPages.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateShowcase,applyShowcase,mountShowcase} from '../../../resources/js/game/characters/TenantCharacterShowcase.js';
import {ALL_MANIFEST_SLUGS,BUILTIN_CHARACTER_LABELS} from '../../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import {renderStaticTemplate} from '../../../tools/static_template.mjs';
function dom(raw){
    const list={items:[],replaceChildren(){this.items=[];},append(v){this.items.push(v);}};
    const root={hidden:true,querySelector:()=>list};
    return {root,list,createElement:()=>({dataset:{},textContent:''}),querySelector:s=>s==='[data-tenant-character-showcase]'?root:{getAttribute:()=>raw}};
}
test('closed catalog rejects unknown, retired, duplicate and asset overrides',()=>{
    assert.deepEqual(validateShowcase({schema:1,slugs:['helia','hannaneh']}),{schema:1,slugs:['helia','hannaneh']});
    for(const slugs of [['retired'],['../../helia'],['Helia'],['helia','helia'],Array(9).fill('helia'),[{slug:'helia'}]])assert.throws(()=>validateShowcase({schema:1,slugs}));
    assert.throws(()=>validateShowcase({schema:1,slugs:['helia'],pivot:.1}));
});
test('showcase is ordered text only, clears on invalid profile, never changes roster',()=>{
    const before=[...ALL_MANIFEST_SLUGS];const d=dom(JSON.stringify({schema:1,slugs:['helia','hannaneh']}));
    assert.equal(mountShowcase(d),true);assert.equal(d.root.hidden,false);
    assert.deepEqual(d.list.items.map(x=>x.textContent),[BUILTIN_CHARACTER_LABELS.helia,BUILTIN_CHARACTER_LABELS.hannaneh]);
    assert.equal(applyShowcase(d,{schema:1,slugs:['foreign']}),false);assert.equal(d.root.hidden,true);assert.equal(d.list.items.length,0);
    assert.equal(applyShowcase(d,{schema:1,slugs:[]}),false);assert.deepEqual(ALL_MANIFEST_SLUGS,before);
});
test('static export is opt-in, rejects unknown characters and uses relative script',()=>{
    const template='<html><head><meta name="demian-character-showcase" content="">@vite([])</head></html>';
    const opts={entry:{file:'app.js'}};
    assert.match(renderStaticTemplate(template,opts),/demian-character-showcase" content=""/);
    const out=renderStaticTemplate(template,{...opts,characterShowcase:{schema:1,slugs:['helia']}});
    assert.match(out,/&quot;helia&quot;/);assert.match(out,/src="build\/app.js"/);
    assert.throws(()=>renderStaticTemplate(template,{...opts,characterShowcase:{schema:1,slugs:['unknown']}}));
});
