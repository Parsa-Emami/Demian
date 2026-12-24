import {createHash} from 'node:crypto';
import {readdirSync,readFileSync as read,writeFileSync as save,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=resolve(import.meta.dirname,'..');
const directory=join(root,'Preview');
const load=path=>read(join(root,path));
const sheets=['Arcade','Helia','Hannaneh','Props','Kit','HeliaSelect','HannanehSelect'];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function fingerprint(bytes){
    const files=['Preview/build.sh','Preview/Bridge.cpp',...readdirSync(join(root,'Source/DinoRun59/Private/Run'))
        .filter(file=>/\.(cpp|h|inl)$/.test(file)).sort().map(file=>'Source/DinoRun59/Private/Run/'+file)];
    return {compiler:'emscripten-6.0.10',sha256:digest(bytes),inputs:Object.fromEntries(files.map(key=>[key,digest(load(key))]))};
}
function pack(file,wasm,images){
    const mod=new WebAssembly.Module(wasm);
    assert.deepEqual(WebAssembly.Module.imports(mod).map(v=>v.module+'.'+v.name).sort(),
        ['fd_close','fd_seek','fd_write'].map(name=>'wasi_snapshot_preview1.'+name));
    assert.equal(images.length,sheets.length);
    save(file,load('Preview/index.html').toString().replace('WASM_BYTES',()=>wasm.toString('base64'))
        .replace('ATLAS_SOURCES',()=>JSON.stringify(images)));
}
export function publishPractice(out){
    const wasm=load('Preview/play.wasm');
    assert.deepEqual(fingerprint(wasm),JSON.parse(load('Preview/build.json')),'Rebuild the Caspian preview with Emscripten 6.0.10');
    const {art}=JSON.parse(load('../../demian/resources/game/caspian.json'));
    const files=['interior','helia','hannaneh','props','kit'].map(key=>{
        const row=art[key];
        assert.equal('sha256-'+createHash('sha256').update(read(join(out,row.path))).digest('base64'),row.integrity);
        return '../'+row.path;
    });
    const target=join(out,'caspian');
    mkdirSync(target,{recursive:true});
    for(const name of sheets.slice(5)){
        const bytes=load('Content/Run/'+name+'.png');
        const file=name+'-'+digest(bytes).slice(0,16)+'.png';
        save(join(target,file),bytes);
        files.push(file);
    }
    pack(join(target,'index.html'),wasm,files);
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
    const dest=process.argv[2], wasm=read(join(dest,'play.wasm'));
    pack(join(dest,'Demian-DinoRun-Cpp.html'),wasm,
        sheets.map(name=>'data:image/png;base64,'+load('Content/Run/'+name+'.png').toString('base64')));
    if(process.argv.includes('--stage')){
        save(join(directory,'play.wasm'),wasm);
        save(join(directory,'build.json'),JSON.stringify(fingerprint(wasm),null,2)+'\n');
    }
}
