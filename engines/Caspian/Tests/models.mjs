import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {test} from 'node:test';
import {targets,create,verify} from '../Tools/art.mjs';
import {fluxEdit,workflow} from '../Tools/flux.mjs';

const root=resolve(import.meta.dirname,'..');
const binary=join(root,'Saved/Tools/vgg-art');
test('review can only use registered files and preserves independent character sheets', async()=>{
    for(const item of targets.values()) assert(existsSync(item.path),item.path);
    assert.notEqual(targets.get('runner-helia').ref,targets.get('runner-hannaneh').ref);
    assert.match(targets.get('world-skyline').path,/salon-v1/);
    await assert.rejects(create('clean','world-skyline','../bad'),/Invalid review/);
    await assert.rejects(create('clean','../Helia.png','safe'),/Unknown art/);
    await assert.rejects(create('flux','runner-helia','bad','Change eyes'),/original character sheet/);
    await assert.rejects(create('flux','portrait-hannaneh','bad','Change eyes'),/original character sheet/);
    assert.throws(()=>verify('../secret'),/Invalid review/);
});

test('distilled editing passes the same source latent to both branches',()=>{
    const graph=workflow('sheet.png','Caspian',271);
    for(const n of Object.values(graph)) for(const val of Object.values(n.inputs))
        if(Array.isArray(val)) assert(graph[val[0]]);
    assert.equal(graph.schedule.inputs.steps,4);
    assert.equal(graph.positive.inputs.latent[0],'ref');
    assert.equal(graph.negative.inputs.latent[0],'ref');
    assert.equal(graph.load.inputs.image,'sheet.png');
    assert.equal(graph.noise.inputs.noise_seed,271);
});

test('ComfyUI fixture checks local upload, queue, history and output',async t=>{
    const dir=mkdtempSync(join(tmpdir(),'demian-model-'));
    const orig=globalThis.fetch;
    t.after(()=>{globalThis.fetch=orig;rmSync(dir,{force:true,recursive:true});});
    const input=targets.get('dino-arcade').path, bytes=readFileSync(input);
    const output=join(dir,'result.png');
    let name;
    globalThis.fetch=async(url,opt)=>{
        const u=new URL(url);
        assert.equal(u.origin,'http://127.0.0.1:8188');
        assert.equal(opt.redirect,'error');
        switch(u.pathname){
            case '/object_info': return Response.json(Object.fromEntries(Object.values(workflow('fixture','test',1))
                .map(n=>[n.class_type,{input:{required:{}}}])));
            case '/upload/image': name=opt.body.get('image').name; return Response.json({name});
            case '/prompt': assert.equal(JSON.parse(opt.body).prompt.load.inputs.image,name);return Response.json({prompt_id:'test'});
            case '/history/test': return Response.json({test:{status:{status_str:'success'},outputs:{result:{images:
                [{type:'output',filename:'image.png',subfolder:'Demian'}]}}}});
            case '/view': assert.equal(u.searchParams.get('filename'),'image.png');return new Response(bytes);
            default: throw Error(url);
        }
    };
    const result=await fluxEdit(input,output,'Clean light',false);
    assert.equal(result.job,'test');
    assert(bytes.equals(readFileSync(output)));
    globalThis.fetch=async()=>Response.json({});
    await assert.rejects(fluxEdit(input,output,'Missing nodes',false),/Missing ComfyUI node/);
});

test('CPU convolution preserves alpha, tile seams and independent atlas boundaries',{skip:!existsSync(binary)},()=>{
    const channels=[3,32,32,64,64,128,128,3], model=[];
    for(let i=0;i<7;i++){
        const a=channels[i],b=channels[i+1],weights=new Float32Array(a*b*9);
        for(let c=0;c<3;c++) weights[(c*a+c)*9+(i===0?5:4)]=1;
        model.push(Buffer.from(weights.buffer),Buffer.alloc(4*b));
    }
    const width=200,height=100;
    const input=Buffer.alloc(width*height*4);
    for(let y=0;y<height;y++) for(let x=0;x<width;x++)
        input.set([x,y,55,x===15?16:255],(y*width+x)*4);
    const out=execFileSync(binary,['200','100','100'],{input:Buffer.concat([...model,input])});
    for(let y=0;y<height;y++) for(let x=0;x<width;x++){
        const offset=(y*width+x)*4;
        const next=x===15||x%100===99?offset:offset+4;
        assert.equal(out[offset],input[next]);
        assert(out.subarray(offset+1,offset+4).equals(input.subarray(offset+1,offset+4)));
    }
});

test('offline Klein rejects modified weights before an inference binary can run',async t=>{
    const {localKlein}=await import('../Tools/klein.mjs');
    const old=process.env.DEMIAN_KLEIN;
    t.after(()=>{if(old===undefined) delete process.env.DEMIAN_KLEIN; else process.env.DEMIAN_KLEIN=old;});
    process.env.DEMIAN_KLEIN=join(root,'Roster.json');
    await assert.rejects(localKlein('a','b','test',true),/Unexpected weights/);
});
