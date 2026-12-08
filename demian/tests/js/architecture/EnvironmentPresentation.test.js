import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_ENVIRONMENT,validateEnvironment,mountEnvironment,environmentPalette,drawEnvironmentWash} from '../../../resources/js/game/rendering2d/EnvironmentPresentation.js';
import {renderStaticTemplate} from '../../../tools/static_template.mjs';
import manifest from '../../../resources/js/game/games/open-world/data/DemianReferenceCafeManifest.js';
import {CAFE_STATIC_COLLIDERS} from '../../../resources/js/game/shared/cafe/CafeReferenceLayout.js';
import CollisionWorld from '../../../resources/js/game/shared/collision/CollisionWorld.js';
import DinoRunModel from '../../../resources/js/game/games/dino-run/DinoRunModel.js';
const c=JSON.parse(readFileSync(new URL('../../fixtures/environment-contract.json',import.meta.url),'utf8'));
function fixture(raw){
    let src='assets/lobby/demian-at-dusk.webp',onError;
    const art={getAttribute:()=>src,setAttribute:(_,v)=>{src=v;},addEventListener:(_,f)=>{onError=f;}};
    const root={dataset:{},querySelector:()=>art};
    return {root,art,fail:()=>onError?.(),querySelector:s=>s==='[data-environment-lobby]'?root:{getAttribute:()=>raw}};
}
test('closed profile parity, no geometry or arbitrary URLs',()=>{
    assert.deepEqual(DEFAULT_ENVIRONMENT,c.default);
    for(const v of c.valid)assert.deepEqual(validateEnvironment(v),v);
    for(const p of c.invalidPatches)assert.throws(()=>validateEnvironment({...c.default,...p}));
    for(const bad of [null,[],{schema:1,palette:['amber'],artwork:'reference'}])assert.throws(()=>validateEnvironment(bad));
});
test('optional root/subpath-safe artwork and ranked/performance fallback',()=>{
    const d=fixture(JSON.stringify(c.valid[0]));assert.equal(mountEnvironment(d),true);
    assert.equal(d.root.dataset.environmentPalette,'amber');assert.equal(d.art.getAttribute('src'),'assets/environments/cafe-runner-v1/interior.webp');
    assert.equal(environmentPalette({practice:true,quality:'balanced'}),'amber');
    assert.equal(environmentPalette({practice:false}),'reference');assert.equal(environmentPalette({practice:true,quality:'performance'}),'reference');
    d.fail();assert.equal(d.art.getAttribute('src'),'assets/lobby/demian-at-dusk.webp');
    assert.equal(mountEnvironment(fixture('{"schema":1,"palette":"evil"}')),false);assert.equal(environmentPalette({practice:true}),'reference');
});
test('static export is explicit and defaults unchanged',()=>{
    const tpl='<html><head><meta name="demian-environment-profile" content="">@vite([])</head></html>';
    const options={entry:{file:'app.js'}};
    assert.match(renderStaticTemplate(tpl,options),/demian-environment-profile" content=""/);
    assert.match(renderStaticTemplate(tpl,{...options,environmentProfile:c.valid[0]}),/&quot;amber&quot;/);
    assert.throws(()=>renderStaticTemplate(tpl,{...options,environmentProfile:{...c.default,artwork:'../x'}}));
});
test('one bounded draw pass; zero for default, invalid and performance',()=>{
    const calls=[];const ctx={save:()=>calls.push('save'),restore:()=>calls.push('restore'),fillRect:(...v)=>calls.push(v)};
    const rect={x:1,y:2,width:50,height:70};
    assert.equal(drawEnvironmentWash(ctx,rect,'reference'),false);assert.equal(drawEnvironmentWash(ctx,rect,'evil'),false);
    assert.equal(drawEnvironmentWash(ctx,{...rect,width:NaN},'amber'),false);
    assert.deepEqual(calls,[]);
    for(let i=0;i<300;i++)assert.equal(drawEnvironmentWash(ctx,rect,'amber'),true);
    assert.equal(calls.length,900);assert.deepEqual(calls.slice(0,3),['save',[1,2,50,70],'restore']);
});
function simulate(){
    const model=new DinoRunModel({seed:1234});
    const world=new CollisionWorld({cellSize:1});const scope=world.createScope('test');
    scope.addStaticAabb('wall',{x:2,z:0},{x:.2,z:4});scope.addDynamicCircle('actor',{x:0,z:0},.5);
    const result=scope.moveCircle('actor',{x:5,z:2});
    for(let i=0;i<240;i++)model.step(1/60,{jump:i%55===0,jumpHeld:i%55<20,duck:i%73<10});
    return {snapshot:model.snapshot(1),collision:result.position,blocked:result.blockedX,worldId:manifest.id,version:manifest.version};
}
test('same seeded inputs and collision outcomes across presentation profiles',()=>{
    mountEnvironment(fixture(null));const before=simulate();const geometry=JSON.stringify(CAFE_STATIC_COLLIDERS);
    for(const v of c.valid){mountEnvironment(fixture(JSON.stringify(v)));assert.deepEqual(simulate(),before);assert.equal(JSON.stringify(CAFE_STATIC_COLLIDERS),geometry);}
});
