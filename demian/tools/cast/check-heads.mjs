import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sources, supplied } from './head-marks.mjs';
import { subjects, directions } from './subjects.mjs';

const root=resolve(import.meta.dirname,'../..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=path=>sha(readFileSync(path));
const folder=resolve(process.argv[3]??join(import.meta.dirname,'heads'));
const input=process.argv[2];
const originals=input && new Set(readdirSync(input).filter(n=>n.endsWith('.webp')).map(n=>digest(join(input,n))));
const art=new Set(), frames=new Set();
let totalBytes=0, maximumBytes=0, landmarks=0;

function inspectCell(actor,pixels,slot) {
    const { slug, widthPx, heightPx, lids }=actor;
    const label=slug+' '+directions[slot];
    const width=widthPx/directions.length;
    const hash=createHash('sha256');
    let area=0;
    for(let y=0;y<heightPx;y++) {
        const start=(widthPx*y+width*slot)*4;
        const row=pixels.subarray(start,start+width*4);
        hash.update(row);
        for(let x=0;x<width;x++) {
            if(row[x*4+3]<32) continue;
            assert.ok(x>0 && x<width-1 && y>0 && y<heightPx-1,label+' touches an edge');
            area++;
        }
    }
    assert.ok(area>width*heightPx*.22 && area<width*heightPx*.8,label+' silhouette');
    const key=hash.digest('hex');
    assert.ok(!frames.has(key),label+' duplicate pixels');
    frames.add(key);
    const count=['hossein','hanna'].includes(slug)?0:[2,2,1,0,0,0,1,2][slot];
    assert.equal(lids[slot].length,count,label+' eyelids');
    for(const [x,y,r,skin] of lids[slot]) {
        assert.match(skin,/^#[a-f0-9]{6}$/i);
        assert.ok(x-r>0 && x+r<width && y>r && y<actor.chin,label+' gaze');
        assert.ok(pixels[4*(y*widthPx+slot*width+x)+3]>=220,label+' transparent eye');
        landmarks++;
    }
}

assert.equal(subjects.length,Object.keys(sources).length);
assert.equal(digest(join(folder,'layout.json')),digest(join(import.meta.dirname,'heads/layout.json')));
for(const actor of subjects) {
    const { slug, master, sheetSha256, quarter, bytes, slotSources, stripSha256 }=actor;
    const record=sources[slug];
    assert.equal(master,record.input??record.source);
    assert.equal(slotSources.length,directions.length);
    assert.equal(new Set(slotSources).size,directions.length);
    if(record.input) {
        assert.equal(sheetSha256,supplied[slug]);
        if(originals) assert.ok(originals.has(sheetSha256),slug+' original');
    } else assert.equal(digest(join(root,master)),sheetSha256);
    if(quarter?.slots) {
        assert.equal(quarter.source,record.source);
        assert.equal(quarter.sha256,digest(join(root,quarter.source)));
        assert.deepEqual(quarter.slots,[record.order[3],record.order[5]]);
    }
    assert.ok(!art.has(sheetSha256),slug+' repeated sheet');
    art.add(sheetSha256);
    const path=join(folder,slug+'.webp');
    const image=readFileSync(path);
    assert.equal(sha(image),stripSha256,slug+' bytes');
    assert.equal(bytes,image.length);
    assert.ok(bytes<=334360,slug+' texture budget');
    const dimensions=String(execFileSync('identify',['-format','%w %h',path]));
    assert.equal(dimensions,'1344 208');
    const pixels=execFileSync('convert',[path,'-depth','8','rgba:-'],{maxBuffer:2*1024*1024});
    assert.equal(pixels.length,actor.widthPx*actor.heightPx*4);
    directions.forEach((_,i)=>inspectCell(actor,pixels,i));
    totalBytes+=bytes;
    maximumBytes=Math.max(maximumBytes,bytes);
}
console.log(JSON.stringify({sheets:art.size,uniqueFrames:frames.size,landmarks,totalBytes,maximumBytes,
    matchedOriginals:originals?Object.keys(supplied).length:0}));
