import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import roster from '../Roster.json' with { type: 'json' };
import manifest from '../../../demian/resources/game/caspian.json' with { type: 'json' };

const project = resolve(import.meta.dirname, '..');
const size = roster.frameSize;
function rgba(path) {
    return execFileSync('convert', [path, '-depth', '8', 'rgba:-'], { maxBuffer: 32 * 1024 * 1024 });
}
function inspect(pixels, slot) {
    const stride = size * roster.columns * 4;
    const start = slot % roster.columns * size * 4 + Math.floor(slot / roster.columns) * stride * size;
    const bounds = [size, size, -1, -1];
    const digest = createHash('sha256');
    for (let y = 0; y < size; ++y) {
        const offset = start + stride * y;
        digest.update(pixels.subarray(offset, offset + size * 4));
        for (let x = 0; x < size; ++x) {
            if (pixels[offset + x * 4 + 3] < 128) continue;
            bounds[0] = Math.min(bounds[0],x);
            bounds[1] = Math.min(bounds[1],y);
            bounds[2] = Math.max(bounds[2],x);
            bounds[3] = y;
        }
    }
    return { bounds, digest: digest.digest('hex') };
}
const frames = Object.values(manifest.clips).reduce((n,[,count]) => n + count, 0);
assert.equal(frames,174);
for (const { slug, atlas } of roster.characters) {
    const read = suffix => rgba(resolve(project, 'Content/Run', atlas + suffix + '.png'));
    const approved = read('');
    const next = read('Motion');
    assert.equal(next.length, size * size * roster.columns * roster.rows * 4);
    const web = rgba(resolve(project, '../../demian/public', manifest.art[slug].path));
    const max = [0,0,0,0];
    let changed = 0;
    for (let slot = 0; slot < roster.columns * roster.rows; ++slot) {
        const from = inspect(approved,slot), to = inspect(next,slot);
        if (slot >= frames) {
            assert.equal(to.bounds[3],-1);
            continue;
        }
        assert.ok(to.bounds[0] > 0 && to.bounds[1] > 0 && to.bounds[2] < size-1 && to.bounds[3] < size-1 && to.bounds[3] > 0, slug + ' clipped or blank slot ' + slot);
        if (from.digest !== to.digest) changed++;
        to.bounds.forEach((v,i) => { max[i] = Math.max(max[i], Math.abs(v-from.bounds[i])); });
    }
    for (let i=0; i<next.length; i+=4) {
        if (web[i+3] !== next[i+3] || next[i+3] && web.readUInt32LE(i) !== next.readUInt32LE(i)) throw Error('Lossy frame in ' + slug);
    }
    const candidate = manifest.cast[slug];
    for (const part of ['Views','Portrait','Figure']) {
        const path = resolve(project,'Art/Compiled',atlas + part + '.webp');
        const row = candidate[part.toLowerCase()];
        assert.equal('sha256-'+createHash('sha256').update(readFileSync(path)).digest('base64'),row.integrity);
        assert.equal(execFileSync('identify',['-format','%wx%h',path]).toString(),row.width+'x'+row.height);
    }
    console.log(slug,{ changed, max });
    assert.equal(changed,frames);
    assert.ok(max.every(value => value <= 3), 'Exposure registration drift');
    assert.equal(max[3],0,'Ground contact drift');
}
