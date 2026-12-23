import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import roster from '../Roster.json' with { type: 'json' };

const root = resolve(import.meta.dirname, '..');
const repo = resolve(root, '../..');
const base = join(repo, 'demian');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const write = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n', {flag:'wx'});
const { reference, frameSize, columns, rows, clips, pivot } = roster;
const atlas = read(join(repo, 'playable/assets/characters', reference, 'dino-run-v16/atlas.json'));
const frames = clips.flatMap(clip => atlas.animations[clip].framesByDirection.e.map(key => ({clip,key})));
assert.equal(new Set(frames.map(f => f.key)).size, 174);
assert.deepEqual(pivot, [atlas.pivot.x, atlas.pivot.y]);

function pixels(path, format) {
    return execFileSync('convert', [path, ...format], {maxBuffer: 32 * 1024 * 1024});
}

function dimensions(path) {
    const bytes = readFileSync(path);
    assert.ok(bytes.length <= 32*1024*1024);
    assert.equal(bytes.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

function silhouette(path) {
    const [w,h] = dimensions(path);
    assert.deepEqual([w,h], [columns*frameSize, rows*frameSize]);
    const alpha = pixels(path, ['-alpha','extract','-depth','8','gray:-']);
    assert.equal(alpha.length,w*h);
    return frames.map((frame,i) => {
        const offset = (i%columns)*frameSize + Math.floor(i/columns)*frameSize*w;
        let x0=frameSize, y0=frameSize, x1=-1, y1=-1, area=0;
        for (let y=0;y<frameSize;y++) for (let x=0;x<frameSize;x++) {
            if (alpha[offset+y*w+x]<128) continue;
            x0=Math.min(x,x0); x1=Math.max(x,x1);
            y0=Math.min(y,y0); y1=Math.max(y,y1);
            area++;
        }
        assert.ok(area>256 && area<frameSize*frameSize*.9, 'Invalid alpha in ' + frame.key);
        return {...frame, i, bounds:[x0,y0,x1,y1]};
    });
}

function stage(character, action) {
    const {slug, sheet, atlas:name} = character;
    assert.match(slug,/^[a-z][a-z0-9-]*$/);
    assert.match(name,/^[A-Z][a-zA-Z0-9]+$/);
    assert.ok(sheet.startsWith(slug+'-') && !sheet.includes('..'));
    const work = join(root, 'Saved/CharacterStudio', slug);
    const input = join(work,'Input');
    const output = join(work,'Output');
    const path = join(work,'layout.json');
    const sources = {
        Reference: join(base,'sources',sheet),
        Runner: join(root,'Content/Run',name+'.png'),
    };
    for (const key of ['Turnaround','Portrait','Nocturne']) {
        sources[key] = join(base,'public/assets/classic',slug,'17.0',key.toLowerCase()+'.webp');
    }
    const files = {};
    if (action === 'prepare') {
        mkdirSync(work, {recursive:true});
        mkdirSync(input);
    }
    for (const [key,src] of Object.entries(sources)) {
        const png = join(input,key+'.png');
        if (action === 'prepare') {
            if (key === 'Runner') copyFileSync(src,png);
            else execFileSync('convert',[src,'-depth','8','PNG32:'+png]);
        }
        files[key] = {path:relative(repo,src).replaceAll('\\','/'), source:hash(src), png:hash(png), size:dimensions(png)};
    }
    const slots = silhouette(sources.Runner);
    const layout = {slug, reference, pivot, frameSize, columns, rows, files, slots};
    if (action === 'prepare') {
        write(path,layout);
        console.log('Prepared',slug,slots.length,'poses');
        return;
    }
    assert.deepEqual(read(path),layout,'Stale studio workspace');
    const receipt = read(join(output,'receipt.json'));
    assert.equal(receipt.slug,slug);
    assert.equal(receipt.source,hash(path),'Stale export');
    const assets = {};
    for (const [key,src] of Object.entries(files)) {
        if (key === 'Reference') continue;
        const png = join(output,key+'.png');
        assert.equal(hash(png), receipt.output[key], 'Export mismatch for '+key);
        assert.deepEqual(dimensions(png),src.size,'Dimensions changed for '+key);
        if (key === 'Runner') {
            for (const frame of silhouette(png)) {
                const expected = slots[frame.i].bounds;
                assert.ok(frame.bounds.every((v,k) => Math.abs(v-expected[k])<=3),'Pose drift in '+frame.key);
            }
        } else {
            const range = pixels(png,['-alpha','extract','-format','%[fx:minima] %[fx:maxima]','info:']).toString().split(' ').map(Number);
            assert.ok(range[0]<.05 && range[1]>.95,'Missing transparency in '+key);
        }
        assets[key]={source:src.path, original:src.source, exported:hash(png)};
    }
    const dest = join(work,'Candidate');
    assert.ok(!existsSync(dest),'Archive the previous candidate first');
    const temp = join(work,'Staging');
    mkdirSync(temp);
    for (const [key,row] of Object.entries(assets)) {
        const png = join(output,key+'.png');
        const target = join(temp,row.source);
        mkdirSync(resolve(target,'..'),{recursive:true});
        if (key === 'Runner') copyFileSync(png,target);
        else execFileSync('convert',[png,'-define','webp:lossless=true',target]);
        row.candidate = hash(target);
    }
    write(join(temp,'review.json'),{slug,reference,source:hash(path),sheet:files.Reference.source,assets});
    renameSync(temp,dest);
    console.log('Candidate ready for review',slug,slots.length,'poses');
}

const [action, slug] = process.argv.slice(2);
assert.ok(['prepare','collect'].includes(action),'Use prepare or collect followed by a registered slug');
const selected = roster.characters.filter(c => !slug || c.slug===slug);
assert.ok(selected.length,'Unknown character');
for (const c of selected) stage(c, action);
