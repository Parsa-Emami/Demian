import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {deflateSync,crc32} from 'node:zlib';
import {FONTS,validateMedia} from '../../../resources/js/ui/BrandMedia.js';
import {readPublicBrandMedia} from '../../../tools/public_brand_media.mjs';
import {renderStaticTemplate} from '../../../tools/static_template.mjs';
import {DEFAULT_BRAND} from '../../../resources/js/ui/TenantBranding.js';
function png(){
    const chunk=(type,body)=>{const data=Buffer.concat([Buffer.from(type),body]);const len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(body.length);crc.writeUInt32BE(crc32(data));return Buffer.concat([len,data,crc]);};
    const h=Buffer.alloc(13);h.writeUInt32BE(1);h.writeUInt32BE(1,4);h[8]=8;h[9]=2;
    return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(Buffer.from([0,255,0,0]))),chunk('IEND',Buffer.alloc(0))]);
}
test('closed typography and PNG-only profile',()=>{
    for(const font of FONTS)assert.deepEqual(validateMedia({font,logo:null}),{font,logo:null});
    assert.throws(()=>validateMedia({font:'url(https://evil.example)',logo:null}));
    assert.throws(()=>validateMedia({font:'default',logo:{mime:'image/svg+xml',sha256:'a'.repeat(64),base64:'AAAA'}}));
    assert.throws(()=>validateMedia({font:'default',logo:{mime:'image/png',sha256:'a'.repeat(64),base64:'AAAA'}}));
});
test('public static media is explicit, digest pinned and never pulls tenant database',t=>{
    const dir=mkdtempSync(join(tmpdir(),'dea36-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));mkdirSync(join(dir,'config'));
    const config=v=>writeFileSync(join(dir,'config/static-brand-media.json'),JSON.stringify(v));
    config(null);assert.equal(readPublicBrandMedia(dir),null);
    const bytes=png(),sha256=createHash('sha256').update(bytes).digest('hex');writeFileSync(join(dir,'config/public-brand-logo.png'),bytes);
    config({font:'system-serif',logo:{sha256,rights_digest:'a'.repeat(64)}});
    const media=readPublicBrandMedia(dir);assert.equal(media.logo.sha256,sha256);
    const template='<html><head><meta name="demian-brand-profile" content=""><meta name="demian-brand-media" content="">@vite([])</head></html>';
    const opts={entry:{file:'app.js'},brandMedia:media};assert.throws(()=>renderStaticTemplate(template,opts));
    assert.match(renderStaticTemplate(template,{...opts,brandProfile:DEFAULT_BRAND}),/&quot;system-serif&quot;/);
    writeFileSync(join(dir,'config/public-brand-logo.png'),Buffer.concat([bytes,Buffer.from('x')]));
    assert.throws(()=>readPublicBrandMedia(dir));
});
