import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {inflateSync,crc32} from 'node:zlib';
import {validateMedia} from '../resources/js/ui/BrandMedia.js';
export function readPublicBrandMedia(root){
    const file=readFileSync(join(root,'config/static-brand-media.json'));
    if(file.length>2048)throw Error('Public media config too large.');
    const v=JSON.parse(file);
    if(v===null)return null;
    if(!v||Object.keys(v).sort().join(',')!=='font,logo')throw Error('Invalid public media.');
    if(v.logo===null)return validateMedia({font:v.font,logo:null});
    if(!v.logo||Object.keys(v.logo).sort().join(',')!=='rights_digest,sha256'||typeof v.logo.rights_digest!=='string'||v.logo.rights_digest.length!==64||!/^[0-9a-f]{64}$/.test(v.logo.rights_digest)||v.logo.rights_digest==='0'.repeat(64))throw Error('Missing media review evidence.');
    const bytes=readFileSync(join(root,'config/public-brand-logo.png'));
    if(bytes.length>262144||createHash('sha256').update(bytes).digest('hex')!==v.logo.sha256)throw Error('Invalid public media digest.');
    const result=validateMedia({font:v.font,logo:{mime:'image/png',sha256:v.logo.sha256,base64:bytes.toString('base64')}});
    let offset=8,header=false,end=false;const data=[];let w=0,h=0,channels=0;
    while(offset<bytes.length){
        if(bytes.length-offset<12)throw Error('Invalid PNG.');
        const n=bytes.readUInt32BE(offset),type=bytes.toString('ascii',offset+4,offset+8);
        if(n>bytes.length-offset-12||crc32(bytes.subarray(offset+4,offset+8+n))!==bytes.readUInt32BE(offset+8+n))throw Error('Invalid PNG.');
        const body=bytes.subarray(offset+8,offset+8+n);
        if(!header){if(type!=='IHDR'||n!==13||body[8]!==8||![2,6].includes(body[9])||body[10]||body[11]||body[12])throw Error('Invalid canonical PNG.');w=body.readUInt32BE(0);h=body.readUInt32BE(4);channels=body[9]===6?4:3;header=true;}
        else if(type==='IDAT')data.push(body);
        else if(type==='IEND'){if(n!==0||offset+12!==bytes.length||!data.length)throw Error('Invalid PNG.');end=true;}
        else if(type!=='pHYs'||n!==9)throw Error('Unexpected PNG chunk.');
        offset+=n+12;
    }
    if(!end)throw Error('Invalid PNG.');
    const expected=h*(1+w*channels);const pixels=inflateSync(Buffer.concat(data),{maxOutputLength:expected});
    if(pixels.length!==expected)throw Error('Invalid PNG pixels.');
    for(let row=0;row<h;row++)if(pixels[row*(1+w*channels)]>4)throw Error('Invalid PNG filter.');
    return result;
}
