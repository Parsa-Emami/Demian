import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';

const studio = resolve(import.meta.dirname,'../../../../engines/Caspian');
const read = path => readFileSync(resolve(studio,path),'utf8');
const rows = name => read('CharacterLab/'+name+'.csv').trim().split(/\r?\n/).slice(1).map(row=>row.split(','));

test('every original requirement has a distinct classic 2D review and evidence state', () => {
    const active=rows('classic-2d');
    assert.equal(active.length,70);
    assert.deepEqual(active.map(r=>r[0]),rows('work').map(r=>r[0]));
    assert.equal(new Set(active.map(r=>r[0])).size,70);
    for (const row of active) {
        assert.equal(row.length,4);
        assert.match(row[2],/^(open|pose|trace|browser|seal|bake)$/);
        assert.ok(row[1].length>6 && row[3].length>6);
    }
});

test('Combat2D stages only its eight pinned two-dimensional textures', () => {
    const paths=['Foundry','West','East','Helia','Hannaneh','Rabbit','Court'].map(n=>n+'.png').concat('Rooms.jpg').sort();
    assert.deepEqual(readdirSync(resolve(studio,'Content/Combat')).sort(),paths);
    const digests = new Set();
    for (const row of read('Reports/combat.sha256').trim().split(/\r?\n/)) {
        const [pin,name]=row.split('  ');
        assert.ok(paths.includes(name.replace(/^Content\/Combat\//,'')));
        const image=readFileSync(resolve(studio,name));
        assert.equal(createHash('sha256').update(image).digest('hex'),pin);
        if (name.endsWith('Rooms.jpg')) {
            assert.equal(image.readUInt16BE(0),0xffd8);
            assert.deepEqual(image,readFileSync(resolve(studio,'../../demian/public/assets/combat/boss-arena/rooms-v1.jpg')));
        } else assert.equal(image.toString('ascii',1,4),'PNG');
        if (name.endsWith('Court.png')) assert.deepEqual([image.readUInt32BE(16),image.readUInt32BE(20)],[2592,2916]);
        if (name.match(/(Helia|Hannaneh)\.png$/)) assert.deepEqual([image.readUInt32BE(16),image.readUInt32BE(20)],[4032,3696]);
        digests.add(pin);
    }
    assert.equal(digests.size,8);
    const ini=read('Config/DefaultGame.ini');
    assert.match(ini,/DirectoriesToAlwaysStageAsUFS=\(Path="Combat"\)/);
    assert.doesNotMatch(ini,/AlwaysStage.*(?:CharacterLab|FBX|Meshes)/i);
    for (const file of ['CaspianMode.cpp','Combat/LanternStage.cpp','Combat/LanternStage.h']) {
        assert.doesNotMatch(read('Source/DinoRun59/Private/'+file),/SkeletalMesh|StaticMesh|\.fbx|\.glb|SceneCapture|CharacterLab/i);
    }
});
