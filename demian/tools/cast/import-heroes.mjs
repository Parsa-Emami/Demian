import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const atlas=resolve(process.argv[2] ?? join(import.meta.dirname,'sheets','trio.png'));
if (createHash('sha256').update(readFileSync(atlas)).digest('hex')!=='c161dfd140f3219fd62aa9f3956736b8fc8c03e5859fba0cf637251e84544494') {
    throw Error('Expected the transparent Helia-scale trio master');
}
const cells = [
    ['ainaz',24,300,2,290],
    ['amin',593,855,1,278],
    ['amirreza',1180,1443,0,278],
];
for (const [slug,x,cx,top,span] of cells) {
    const file=part=>join(import.meta.dirname,'cards',slug+'-'+part+'.webp');
    const crop=(frame,...args)=>execFileSync('magick',[atlas,'-crop',frame,'+repage',
        '-filter','Lanczos',...args],{env:{...process.env,MAGICK_THREAD_LIMIT:'1'}});
    crop('544x887+'+x+'+0','-trim','+repage','-resize','x1230','-quality','93',file('figure'));
    crop(span+'x'+span+'+'+(cx-span/2)+'+'+top,'-resize','688x688','-quality','93',
        '-write',file('face'),'-resize','176x176','-quality','90',file('tile'));
}
