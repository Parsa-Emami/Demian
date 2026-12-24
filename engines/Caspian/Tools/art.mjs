import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {platform} from 'node:os';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync, renameSync, mkdtempSync, rmSync, existsSync} from 'node:fs';
import {resolve, join, relative} from 'node:path';
import {pathToFileURL} from 'node:url';
import roster from '../Roster.json' with {type:'json'};
import {GARDEN_ART, FOYER_ART, SALON_ART} from '../../../demian/resources/js/game/games/open-world/render/GardenArt.js';
import {localKlein,kleinFiles,dimensions} from './klein.mjs';
import {fluxEdit} from './flux.mjs';

const root=resolve(import.meta.dirname,'..'), web=resolve(root,'../../demian');
const base=join(root,'Saved/ModelStudio');
const file=readFileSync;
const digest=b=>createHash('sha256').update(b).digest('hex');
const hash=p=>digest(file(p));
const image=(args,input)=>execFileSync(platform()==='win32'?'magick':'convert',args,{input,maxBuffer:160*1024*1024});
const size=p=>image([p,'-format','%w %h','info:']).toString().split(' ').map(Number);
const png=(p,w,h,rgba)=>image(['-size',w+'x'+h,'-depth','8','rgba:-','-strip','PNG32:'+p],rgba);
const pixels=p=>image([p,'-depth','8','rgba:-']);
const source=(name)=>join(root,'Content/Run',name+'.png');
const models={
    clean:['noise1_model.json','2b41c5fbb22b334bf758fc6c68066d2fe7f422290ff1d9b9e381a9b227592f83'],
    detail:['scale2.0x_model.json','6b36d5673110d4bbe088bb43167f86a3e83c92549f22c7c4d1cff0acc90989ae']
};

export const targets=new Map([['dino-arcade',{path:source('Arcade'),slot:'Arcade'}],
    ['dino-props',{path:source('Props'),slot:'Props'}]]);
for(const {slug,sheet,atlas} of roster.characters){
    const ref=join(web,'sources',sheet);
    targets.set('runner-'+slug,{path:source(atlas),slot:atlas,ref,cell:roster.frameSize});
    targets.set('character-'+slug,{path:ref,ref});
    for (const kind of ['portrait','turnaround','nocturne'])
        targets.set(kind+'-'+slug,{path:join(web,'public/assets/classic',slug,'17.0',kind+'.webp'),ref});
}
for(const [key,path] of Object.entries({...GARDEN_ART,...FOYER_ART,...SALON_ART}))
    targets.set('world-'+key,{path:join(web,'public',path)});
for(const name of ['caspian-terrace','caspian-portrait'])
    targets.set('cafe-drift-'+name,{path:join(web,'resources/js/game/games/cafe-drift/art',name+'.webp')});

function weights(mode) {
    const [filename,sha256]=models[mode];
    assert(process.env.DEMIAN_WAIFU2X,'Set DEMIAN_WAIFU2X to the pinned local checkout');
    const data=file(join(process.env.DEMIAN_WAIFU2X,'models/vgg_7/art',filename));
    assert.equal(digest(data),sha256,'Unexpected model weights');
    const layers=JSON.parse(data);
    const bytes=layers.flatMap(l=>[l.weight.flat(3),l.bias]).map(a=>Buffer.from(new Float32Array(a).buffer));
    return {bytes,model:{id:'nagadomi/waifu2x',revision:'cc385f97a9debfe611316aabfd5d8bb30ba2dbeb',filename,sha256}};
}

function refine(mode,target,input,output) {
    const {bytes,model}=weights(mode);
    const [w,h]=size(input), scale=mode==='detail'?2:1;
    const width=w*scale,height=h*scale;
    assert(width<=8192 && height<=8192 && width*height<=30_000_000,'Texture exceeds review budget');
    const raw=scale===2?image([input,'-sample','200%','-depth','8','rgba:-']):pixels(input);
    assert.equal(raw.length,width*height*4);
    const binary=join(root,'Saved/Tools/vgg-art');
    const out=execFileSync(binary,[width,height,(target.cell||0)*scale].map(String),
        {input:Buffer.concat([...bytes,raw]),maxBuffer:raw.length+1024});
    assert.equal(out.length,raw.length);
    let changed=0;
    for(let i=0;i<out.length;i+=4){
        assert.equal(out[i+3],raw[i+3],'Alpha changed');
        if(out[i]!==raw[i]||out[i+1]!==raw[i+1]||out[i+2]!==raw[i+2]) changed++;
    }
    assert(changed,'No model changes');
    png(output,width,height,out);
    return {model,scale,changed,executable:hash(binary)};
}

function directory(id) {
    assert(/^[a-z][a-z0-9_]{0,47}$/.test(id??''),'Invalid review ID');
    return join(base,id);
}

export function verify(id) {
    const dir=directory(id), info=JSON.parse(file(join(dir,'review.json')));
    const target=targets.get(info.target);
    assert(target && info.id===id && info.status==='review-only','Unknown review');
    assert.equal(info.sourceHash,hash(target.path),'Stale source');
    assert.equal(info.sheetHash,target.ref?hash(target.ref):null,'Stale sheet');
    const input=join(dir,'Original.png'), output=join(dir,'Candidate.png');
    assert.equal(info.original,hash(input));
    assert.equal(info.candidate,hash(output));
    assert.deepEqual(size(input),size(target.path));
    assert.deepEqual(size(output),info.dimensions);
    assert.equal(info.slot,(info.mode==='flux'?null:target.slot)??null);
    if(info.mode!=='flux'){
        assert(Object.hasOwn(models,info.mode) && info.model.sha256===models[info.mode][1]);
        const scale=info.mode==='clean'?1:2;
        assert.deepEqual(size(output),size(input).map(n=>n*scale));
        const a=image([input,'-sample',scale*100+'%','-alpha','extract','-depth','8','gray:-']);
        const b=image([output,'-alpha','extract','-depth','8','gray:-']);
        assert(a.equals(b),'Mask mismatch');
    } else {
        assert(!target.ref || info.target.startsWith('character-'));
        assert.equal(info.model.id,'black-forest-labs/FLUX.2-klein-4B');
        if(info.engine==='stable-diffusion.cpp'){
            assert.deepEqual(info.dimensions,dimensions(!!target.ref));
            assert.deepEqual(info.model.weights.map(w=>w.sha256),Object.values(kleinFiles).map(e=>e[4]));
        }
    }
    return info;
}

export async function create(mode,key,id,prompt) {
    const target=targets.get(key), dest=directory(id);
    assert(target,'Unknown art target');
    assert(Object.hasOwn(models,mode)||mode==='flux','Unknown model');
    assert(!existsSync(dest),'Review already exists');
    if(mode==='flux') assert(!target.ref || key.startsWith('character-'),
        'Use the original character sheet for concept edits');
    mkdirSync(base,{recursive:true});
    const dir=mkdtempSync(join(base,'.pending-'));
    try {
        const input=join(dir,'Original.png'), output=join(dir,'Candidate.png');
        const sourceHash=hash(target.path),sheetHash=target.ref?hash(target.ref):null;
        image([target.path,'-strip','PNG32:'+input]);
        const edit=process.env.DEMIAN_SD_CLI?localKlein:fluxEdit;
        const result=mode==='flux'?await edit(input,output,prompt,!!target.ref):refine(mode,target,input,output);
        const info={id,status:'review-only',mode,target:key,slot:mode==='flux'?null:target.slot??null,
            source:relative(root,target.path),sourceHash,sheetHash,original:hash(input),
            candidate:hash(output),dimensions:size(output),...result};
        assert.equal(hash(target.path),sourceHash);
        writeFileSync(join(dir,'review.json'),JSON.stringify(info,null,2)+'\n');
        renameSync(dir,dest);
    } finally {rmSync(dir,{recursive:true,force:true});}
    return verify(id);
}

function editor(action,id) {
    const info=verify(id);
    assert(process.env.UE_ROOT,'Set UE_ROOT to the 5.9 installation');
    const ue=process.env.UE_ROOT;
    const version=JSON.parse(file(join(ue,'Engine/Build/Build.version')));
    assert(version.MajorVersion===5 && version.MinorVersion===9);
    const windows=platform()==='win32';
    const exe=join(ue,'Engine/Binaries',windows?'Win64/UnrealEditor.exe':'Linux/UnrealEditor');
    const project=join(root,'DinoRun59.uproject');
    if(action==='import'){
        execFileSync(exe,[project,'-run=pythonscript','-script='+join(root,'Tools/editor_studio.py'),'-unattended','-nop4'],
            {stdio:'inherit',env:{...process.env,DEMIAN_STUDIO_ACTION:'review',DEMIAN_STUDIO_SLUG:id}});
    } else {
        assert(info.slot,'This concept has no playable runner slot');
        const args=[project,'-game','-RunSeed=271','-CaspianReview='+id,'-CaspianSlot='+info.slot];
        if(info.slot==='Hannaneh') args.push('-Hannaneh');
        execFileSync(exe,args,{stdio:'inherit'});
    }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
    const [mode,key,id,prompt]=process.argv.slice(2);
    if(mode==='list') console.log([...targets.keys()].join('\n'));
    else if(mode==='import'||mode==='preview') editor(mode,key);
    else console.log(mode==='verify'?verify(key):await create(mode,key,id,prompt));
}
