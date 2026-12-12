import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { checkDrawGeometry } from './qa/character_draw_geometry.mjs';
import contract from '../resources/game/playable-human-animation-v1.json' with {type:'json'};

const [packArg, siteArg, outArg] = process.argv.slice(2);
assert.ok(packArg && siteArg && outArg,'usage: check_helia_rc1_geometry.mjs PACK SITE OUTPUT');
const pack=resolve(packArg), site=resolve(siteArg);
execFileSync('python3', [resolve(import.meta.dirname, 'check_helia_reference.py'), '--pack', pack, '--site', site],
    { stdio: 'inherit' });
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const stamp=read(resolve(site,'helia-final-review.json'));
const qa=read(resolve(pack,'manifests/helia_qa_status_v16.json'));
assert.equal(stamp.artRevision,'16.6-final-rc1');
const report={schema:1,sourceCommit:stamp.sourceCommit,releaseId:stamp.releaseId,artRevision:stamp.artRevision,
    method:'actual renderer geometry functions; deterministic exhaustive draw argument replay; not live movement or art approval',
    physicalDeviceMeasured:false,profiles:{}};
for(const profile of Object.keys(contract.geometry.profileCells)){
    const path=resolve(pack,profile==='runner'?'dino-run-v16/atlas.json':`helia-atlas-v16-${profile}.json`);
    const atlas=read(path), seal=qa.atlases[profile];
    assert.equal(hash(path),seal.atlasSha256);
    assert.equal(hash(resolve(dirname(path),atlas.meta.image)),seal.imageSha256);
    if(stamp.shippedAtlases[profile]) {
        assert.equal(stamp.shippedAtlases[profile].atlasSha256,seal.atlasSha256);
        assert.equal(stamp.shippedAtlases[profile].imageSha256,seal.imageSha256);
    }
    assert.equal(atlas.meta.artRevision,stamp.artRevision);
    assert.equal(atlas.meta.animationContract,contract.id);
    report.profiles[profile]=checkDrawGeometry(atlas,profile,seal,Boolean(stamp.shippedAtlases[profile]));
}
report.status='PASS';
writeFileSync(outArg,JSON.stringify(report,null,2)+'\n');
console.log('Helia RC1 exhaustive logical transform audit PASS: '+Object.values(report.profiles).reduce((n,p)=>n+p.drawCases,0)+' draw cases; seven profiles.');
