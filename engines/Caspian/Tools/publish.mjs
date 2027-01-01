import {createHash} from 'node:crypto';
import {readFileSync as file,writeFileSync as save,existsSync,mkdirSync,rmSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {CLASSIC_PRACTICE_CAST} from '../../../demian/resources/js/game/characters/ReleaseCast.js';
import roster from '../Roster.json' with {type:'json'};

const root=resolve(import.meta.dirname,'..');
const web=resolve(root,'../../demian');
const location='assets/environments/caspian-v1';
const dest=join(web,'public',location);
const checked=process.argv.includes('--check');
const heliaOnly=process.argv.includes('--helia');
const manifest=join(web,'resources/game/caspian.json');
const readJson=name=>JSON.parse(file(name,'utf8'));
const digest=(bytes,format='hex')=>createHash('sha256').update(bytes).digest(format);
const existing=existsSync(manifest)?readJson(manifest):null;
const atlas=readJson(resolve(web,'../playable/assets/characters/helia/dino-run-v16/atlas.json'));
const core=join(root,'Source/DinoRun59/Private/Run');
const sources=['Browser/Scene.cpp','Tools/build-scene.sh','Roster.json',...['Canvas.cpp','Stage.h','Simulation.h','Strips.inl','Catalog.inl'].map(x=>'Source/DinoRun59/Private/Run/'+x)];
const inputs=Object.fromEntries(sources.map(k=>[k,digest(file(join(root,k)))]));
const types=file(join(core,'Catalog.inl'),'utf8').split('\n')[0].match(/{ (.*) }/)[1].split(', ')
    .map(x=>x.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()).slice(1));
const clips={},frames=[];
const strips=[...file(join(core,'Strips.inl'),'utf8').matchAll(/\{(\d+), (\d+), ([\d.]+)\}/g)];
for (const [i,name] of roster.clips.entries()) {
    const row=atlas.animations[name], keys=row.framesByDirection.e;
    assert.deepEqual(strips[i].slice(1).map(Number),[frames.length,keys.length,row.fps]);
    clips[name]=[frames.length,keys.length];
    frames.push(...keys);
}
assert.equal(frames.length,174);
assert.equal(new Set(frames).size,174);
assert.deepEqual(roster.pivot,[atlas.pivot.x,atlas.pivot.y]);
assert.equal(roster.reference,'helia');
assert.deepEqual(roster.characters.map(c=>c.slug),CLASSIC_PRACTICE_CAST);
const characters={},art={},classic={},cast={};
function add(key,source,width,height,lossless=true,table=art) {
    const runtime=key==='scene';
    const name=key.toLowerCase();
    const original=runtime?null:file(join(root,'Content/Run',source+'.png'));
    if(original) assert.deepEqual([original.readUInt32BE(16),original.readUInt32BE(20)],[width,height]);
    const srcHash=runtime?digest(Buffer.from(JSON.stringify(inputs))):digest(original);
    const ext=runtime?'wasm':'webp';
    const path=location+'/'+name+'-'+srcHash.slice(0,16)+'.'+ext;
    const target=join(web,'public',path);
    if (!checked && (!heliaOnly || key==='helia')) {
        mkdirSync(dest,{recursive:true});
        if(runtime)save(target,file(join(root,'Saved/scene.wasm')));
        else execFileSync('convert',[join(root,'Content/Run',source+'.png'),...lossless?['-define','webp:lossless=true','-quality',source.endsWith('Motion')?'100':'76']:['-quality','94'],target]);
    }
    const bytes=file(target);
    assert.ok(bytes.length>0&&bytes.length<=2*1024*1024);
    if(runtime) {
        const module=new WebAssembly.Module(bytes);
        assert.deepEqual(WebAssembly.Module.imports(module).map(x=>x.module+'.'+x.name).sort(),
            ['fd_close','fd_seek','fd_write'].map(x=>'wasi_snapshot_preview1.'+x));
    }
    table[key]={path,width,height,sourceSha256:srcHash,integrity:'sha256-'+digest(bytes,'base64')};
    if (heliaOnly && key!=='helia') assert.deepEqual(table[key],existing[table===classic?'classic':'art'][key]);
}
add('scene',null,0,0);
add('interior','Arcade',1939,811,false);
add('props','Props',1254,1254,false);
add('kit','Kit',2048,1024);
for(const {slug,sheet,atlas:name,rabbit} of roster.characters){
    assert.match(slug,/^[a-z][a-z0-9-]*$/);
    assert.match(name,/^[A-Z][a-zA-Z0-9]+$/);
    assert.ok(sheet.startsWith(slug+'-')&&!sheet.includes('..'));
    const sheetHash=digest(file(join(web,'sources',sheet)));
    const ref=join(web,'public/assets/classic',slug,'17.0/turnaround.webp');
    characters[slug]={rabbit,sheetHash,turnaroundHash:digest(file(ref))};
    add(slug,name,roster.columns*roster.frameSize,roster.rows*roster.frameSize,true,classic);
    add(slug,name+'Motion',roster.columns*roster.frameSize,roster.rows*roster.frameSize);
    assert.notEqual(art[slug].sourceSha256,classic[slug].sourceSha256);
    const views={};
    for (const [part,width,height] of [['Views',1920,800],['Portrait',688,688],['Figure',512,1024]]) {
        const path=join(root,'Art/Compiled',name+part+'.webp');
        const bytes=file(path);
        assert.ok(bytes.length>2000&&bytes.length<512*1024);
        const key=part.toLowerCase();
        views[key]={path:'caspian/'+slug+'/'+key+'-'+digest(bytes).slice(0,16)+'.webp',
            width,height,integrity:'sha256-'+digest(bytes,'base64')};
    }
    cast[slug]={...views,master:digest(file(join(root,'Art',name+'Heads.webp'))),atlas:name};
}
assert.equal(new Set(Object.values(characters).map(c=>c.sheetHash)).size,roster.characters.length);
assert.equal(new Set(roster.characters.map(c=>art[c.slug].sourceSha256)).size,roster.characters.length);
const output={abi:1,types,clips,characters,art,classic,cast};
if(checked)assert.deepEqual(output,existing);
else {
    save(manifest,JSON.stringify(output,null,2)+'\n');
    const keep=new Set([...Object.values(art),...Object.values(classic)].map(x=>x.path));
    for(const entry of readdirSync(dest)){
        if(/^[a-z0-9-]+-[0-9a-f]{16}\.(wasm|webp)$/.test(entry)&&!keep.has(location+'/'+entry))rmSync(join(dest,entry));
    }
}
console.log('Caspian checked',Object.keys(characters),frames.length,types.length);
