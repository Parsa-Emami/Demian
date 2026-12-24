import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';

const checkpoint='flux-2-klein-4b-fp8.safetensors';
const encoder='qwen_3_4b.safetensors';
const vae='flux2-vae.safetensors';
const endpoint='http://127.0.0.1:8188';

export function workflow(image,text,seed){
    const node=(class_type,inputs)=>({class_type,inputs});
    return {
        load:node('LoadImage',{image}),
        scale:node('ImageScaleToTotalPixels',{image:['load',0],upscale_method:'lanczos',megapixels:1,resolution_steps:16}),
        size:node('GetImageSize',{image:['scale',0]}),
        net:node('UNETLoader',{unet_name:checkpoint,weight_dtype:'default'}),
        clip:node('CLIPLoader',{clip_name:encoder,type:'flux2',device:'default'}),
        vae:node('VAELoader',{vae_name:vae}),
        instruction:node('CLIPTextEncode',{text,clip:['clip',0]}),
        zero:node('ConditioningZeroOut',{conditioning:['instruction',0]}),
        ref:node('VAEEncode',{pixels:['scale',0],vae:['vae',0]}),
        positive:node('ReferenceLatent',{conditioning:['instruction',0],latent:['ref',0]}),
        negative:node('ReferenceLatent',{conditioning:['zero',0],latent:['ref',0]}),
        guide:node('CFGGuider',{model:['net',0],positive:['positive',0],negative:['negative',0],cfg:1}),
        sampler:node('KSamplerSelect',{sampler_name:'euler'}),
        noise:node('RandomNoise',{noise_seed:seed}),
        schedule:node('Flux2Scheduler',{steps:4,width:['size',0],height:['size',1]}),
        latent:node('EmptyFlux2LatentImage',{width:['size',0],height:['size',1],batch_size:1}),
        sample:node('SamplerCustomAdvanced',{noise:['noise',0],guider:['guide',0],sampler:['sampler',0],
            sigmas:['schedule',0],latent_image:['latent',0]}),
        decode:node('VAEDecode',{samples:['sample',0],vae:['vae',0]}),
        result:node('SaveImage',{images:['decode',0],filename_prefix:'Demian/Review'})
    };
}

async function request(path,options={}){
    const res=await fetch(endpoint+path,{...options,redirect:'error',signal:AbortSignal.timeout(30000)});
    if(!res.ok) throw Error('Local ComfyUI '+path+' returned '+res.status);
    return res;
}

export async function fluxEdit(input,output,instruction,character){
    assert(instruction?.trim() && instruction.length<=1400,'Supply a short concept brief');
    const seed=Number(process.env.DEMIAN_ART_SEED??271);
    assert(Number.isSafeInteger(seed)&&seed>=0,'Invalid seed');
    const lock=character?
        'Keep this character’s own face, proportions, hairstyle, clothes, left-wrist accessories and pose. Preserve the original sheet layout.':
        'Preserve the camera, architecture, walkable floor, entrances, horizon, and the clear gameplay lane. Keep the Caspian palette.';
    const text='Original Demian concept for art review. '+instruction+' '+lock+' No text or new characters.';
    const info=await (await request('/object_info')).json();
    for(const n of Object.values(workflow('input.png',text,seed))){
        const fields=info[n.class_type]?.input?.required;
        assert(fields,'Missing ComfyUI node '+n.class_type);
        for(const field in fields) assert(field in n.inputs,'Missing '+n.class_type+'.'+field);
        for(const field of ['unet_name','clip_name','vae_name']){
            const list=fields[field]?.[0];
            if(Array.isArray(list)) assert(list.includes(n.inputs[field]),'Missing local '+n.inputs[field]);
        }
    }
    const name='demian-'+randomUUID()+'.png';
    const body=new FormData();
    body.append('image',new Blob([readFileSync(input)],{type:'image/png'}),name);
    const upload=await (await request('/upload/image',{method:'POST',body})).json();
    assert(upload.name===name && !upload.subfolder,'Unexpected input path');
    const graph=workflow(name,text,seed);
    const job=await (await request('/prompt',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({prompt:graph,client_id:randomUUID()})})).json();
    const id=job.prompt_id;
    assert(typeof id==='string' && /^[a-zA-Z0-9_-]+$/.test(id),'Missing local prompt ID');
    const end=Date.now()+900000;
    while(Date.now()<end){
        const entry=(await (await request('/history/'+id)).json())[id];
        if(!entry){await delay(1500);continue;}
        assert(entry.status?.status_str==='success','ComfyUI job failed '+id);
        const image=entry.outputs?.result?.images?.[0];
        assert(image?.type==='output'&&image.filename.endsWith('.png'),'Missing concept PNG');
        const params=new URLSearchParams({filename:image.filename,subfolder:image.subfolder||'',type:'output'});
        const response=await request('/view?'+params);
        const bytes=Buffer.from(await response.arrayBuffer());
        assert(bytes.length<=32*1024*1024 && bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a','Invalid PNG');
        assert(bytes.readUInt32BE(16)*bytes.readUInt32BE(20)<=4194304,'Oversized concept');
        writeFileSync(output,bytes,{flag:'wx'});
        return {model:{id:'black-forest-labs/FLUX.2-klein-4B',checkpoint,encoder,vae},seed,text,job:id,graph};
    }
    throw Error('Check local queue before retrying '+id);
}
