import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { clipMap } from '../../resources/js/game/games/dino-run/CaspianRenderer.js';
import { CLASSIC_PRACTICE_CAST } from '../../resources/js/game/characters/ReleaseCast.js';
import { RUNNER_CONFIG } from '../../resources/js/game/games/dino-run/DinoRunModel.js';
import manifest from '../../resources/game/caspian.json' with { type: 'json' };

const read = path => readFileSync(new URL('../../public/' + path, import.meta.url));
const atlas = id => JSON.parse(readFileSync(new URL((id === 'helia' ? '../../../playable/' : '../../public/') + 'assets/characters/' + id + '/dino-run-v16/atlas.json', import.meta.url)));
const {art, characters, clips} = manifest;

test('Caspian tracks every approved runner and pins the compressed files', () => {
    assert.equal(manifest.abi,1);
    assert.deepEqual(Object.keys(characters),CLASSIC_PRACTICE_CAST);
    for (const {path, integrity} of Object.values(art)) {
        const bytes=read(path);
        assert.equal('sha256-'+createHash('sha256').update(bytes).digest('base64'),integrity);
    }
    const names = new Set();
    for (const id of CLASSIC_PRACTICE_CAST) {
        const index=clipMap(atlas(id));
        assert.deepEqual([...index.values()],Array.from({length:174},(_,i)=>i));
        assert.ok(!names.has(art[id].path));
        names.add(art[id].path);
    }
    assert.equal(Object.keys(clips).length,15);
});

test('Caspian rejects missing poses, duplicate exposures and foot drift', () => {
    const bad=atlas('helia');
    bad.pivot.y=.9;
    assert.throws(()=>clipMap(bad),/geometry/);
    bad.pivot.y=.94;
    const run=bad.animations.run.framesByDirection.e;
    run[1]=run[0];
    assert.throws(()=>clipMap(bad),/geometry/);
    run.pop();
    assert.throws(()=>clipMap(bad),/clip run/);
});

test('Caspian draw commands address the exact Helia pose, position and pivot at every slot', async () => {
    const denied=()=>8;
    const { instance }=await WebAssembly.instantiate(read(art.scene.path),{
        wasi_snapshot_preview1:{fd_close:denied,fd_seek:denied,fd_write:denied},
    });
    const scene=instance.exports;
    scene._initialize();
    const render=(frame,count=0)=>scene.project(960,540,410,111,12,16,0,100,52,frame,count);
    assert.equal(render(174),-1);
    assert.equal(render(3,129),-1);
    for(let i=0;i<174;i++){
        const count=render(i);
        assert.ok(count>0);
        const offset=scene.draws()+(count-1)*44;
        assert.equal(new Int32Array(scene.memory.buffer,offset,1)[0],1);
        assert.deepEqual([...new Float32Array(scene.memory.buffer,offset+4,8)],
            [RUNNER_CONFIG.playerX-50,300,100,100,(i%14)*192,Math.floor(i/14)*192,192,192]);
    }
});
