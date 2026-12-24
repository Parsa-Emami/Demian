import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {verify} from './art.mjs';

const studio=resolve(import.meta.dirname,'../Saved/ModelStudio');
const names=process.argv.slice(2);
assert(names.length>0 && names.length<=64 && new Set(names).size===names.length,'Supply 1 to 64 distinct review IDs');
const reviews=names.map(id=>{
    const entry=verify(id);
    const sha256=createHash('sha256').update(readFileSync(join(studio,id,'review.json'))).digest('hex');
    console.log(id,entry.target,entry.dimensions.join('x'));
    return {id,sha256};
});
writeFileSync(join(studio,'collection.json'),JSON.stringify({schema:1,reviews},null,2)+'\n',{flag:'wx'});
