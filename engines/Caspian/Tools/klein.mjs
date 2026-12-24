import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream,readFileSync} from 'node:fs';
import {resolve} from 'node:path';

export const kleinFiles=Object.freeze({
    DEMIAN_KLEIN:['--diffusion-model','unsloth/FLUX.2-klein-4B-GGUF','a09d5bb51ac4000ccd9643d10e9db3ed14200508',
        'flux-2-klein-4b-Q4_K_M.gguf','0b25d143c8469b342bc5af3bce92b783bf6b0636d285f7b2f75e38af63af9a15'],
    DEMIAN_QWEN:['--llm','unsloth/Qwen3-4B-GGUF','22c9fc8a8c7700b76a1789366280a6a5a1ad1120',
        'Qwen3-4B-Q4_K_M.gguf','f6f851777709861056efcdad3af01da38b31223a3ba26e61a4f8bf3a2195813a'],
    DEMIAN_FLUX_VAE:['--vae','black-forest-labs/FLUX.2-klein-4B','e7b7dc27f91deacad38e78976d1f2b499d76a294',
        'vae/diffusion_pytorch_model.safetensors','ca70d2202afe6415bdbcb8793ba8cd99fd159cfe6192381504d6c4d3036e0f04']
});

async function sha256(path){
    const hash=createHash('sha256');
    for await(const chunk of createReadStream(path)) hash.update(chunk);
    return hash.digest('hex');
}

export function dimensions(character){
    return character ? [384,512] : [640,352];
}

export async function localKlein(input,output,instruction,character){
    assert(instruction?.trim() && instruction.length<=1400,'Supply a short concept brief');
    const seed=Number(process.env.DEMIAN_ART_SEED??271);
    assert(Number.isInteger(seed)&&seed>=0&&seed<=2147483647,'Invalid seed');
    const weights=[],args=[];
    for(const [variable,[flag,source,revision,name,expected]] of Object.entries(kleinFiles)){
        assert(process.env[variable],'Set '+variable+' to a local file');
        const path=resolve(process.env[variable]);
        const actual=await sha256(path);
        assert.equal(actual,expected,'Unexpected weights for '+name);
        args.push(flag,path);
        weights.push({source,revision,name,sha256:actual});
    }
    const binary=resolve(process.env.DEMIAN_SD_CLI);
    const [width,height]=dimensions(character);
    const text=instruction.trim()+' '+(character?
        'Use only the supplied character. Preserve the face, hair silhouette, proportions, clothing and accessories. No text.':
        'Keep the original viewpoint, composition, palette, horizon and walkable surfaces. No text or people.');
    const settings=['--cfg-scale','1','--sampling-method','euler','--steps','4','--mmap','--offload-to-cpu',
        '--attn-type','flash','-t','6','-s',String(seed),'-W',String(width),'-H',String(height)];
    execFileSync(binary,[...args,...settings,'-r',input,'-p',text,'-o',output],
        {stdio:'inherit',timeout:900000,windowsHide:true});
    const bytes=readFileSync(output);
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[width,height]);
    return {model:{id:'black-forest-labs/FLUX.2-klein-4B',weights},engine:'stable-diffusion.cpp',
        executable:await sha256(binary),seed,text,settings};
}
