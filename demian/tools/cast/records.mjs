import { cardSource } from './lobby-art.mjs';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { REFERENCE_CLIPS } from '../../resources/js/game/combat/CombatReferenceContract.js';
import { leftWrist } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { buildMotion } from './timeline.mjs';
import { samplePose } from './poses.mjs';
import { subjects, directions } from './released-subjects.mjs';
import { pair, benchmarks } from './lock.mjs';

const site=resolve(process.argv[2] ?? 'storage/app/qa/ensemble/Practice');
const publicCopy=readFileSync(join(site,'play.html'),'utf8').includes('name="practice-copy" content="public"');
const output=resolve(site,'../Review');
const checks=resolve(site,'../'+basename(site)+'-checks/chromium');
const gameOrder=['open-world','dino-run','after-hours','cafe-rush','cafe-critters','coffee-crash','cafe-drift','boss-arena'];
const json=file=>JSON.parse(readFileSync(file,'utf8'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=file=>hash(readFileSync(file));
const motion=buildMotion(site);
const evidence=json(join(site,'ensemble.json'));
assert.ok(evidence.practice && !evidence.ranked && evidence.release===motion.releaseId);
benchmarks(site);
const roster=[...pair,...subjects];
const technicalReferenceSha256=digest(join(import.meta.dirname,'../../docs/character-standards/cqa-01/classic-pair-3.42.0.json'));
const groups=Object.fromEntries(Object.entries(motion.groups).map(([name,{clips,keys,spec}])=>[name,{
    unique:keys.length, clips:clips.length, exposures:clips.reduce((n,c)=>n+c.frames.length,0),
    pivot:spec.pivot, cell:spec.cell, timelineSha256:spec.timelineSha256,
}]));
const combatTiming=motion.groups.combat.clips.map(c=>{
    const ref=REFERENCE_CLIPS[c.name];
    const total=c.ticks.reduce((a,b)=>a+b,0);
    if(ref)assert.equal(ref.phaseTicks.reduce((a,b)=>a+b,0),total);
    const contact=ref?.hitboxTimeline?.[0];
    return {name:c.name,direction:c.direction, family:c.family, durationTicks:total, frameTicks:c.ticks,
        loop:c.loop, gameplay:ref?.gameplay, contactAt:contact?.from??null,
        recoveryAt:contact?.until??null, recoveryTicks:contact?total-contact.until:null,
        events:ref?.eventTimeline??[], invulnerable:ref?.invulnerabilityWindows??[]};
});

function measure(direction) {
    const rows={};
    for (const clip of motion.groups.world.clips.filter(c=>c.direction===direction && ['walk','run','sprint'].includes(c.name))){
        const poses=clip.frames.map((_,i)=>samplePose(motion,clip,i));
        let min=Infinity, max=0, stepMax=0, seam=0;
        for(const [i,p] of poses.entries()){
            const limbs=[...p.arms,...p.legs];
            const q=poses[(i+1)%poses.length];
            const next=[...q.arms,...q.legs];
            assert.equal(p.arms.filter(a=>leftWrist(p,a)).length,1);
            for(const [, , ,e,w] of p.arms){
                const length=Math.hypot(e[0]-w[0],e[1]-w[1]);
                min=Math.min(min,length);
                max=Math.max(max,length);
            }
            limbs.forEach((limb,j)=>{
                for(let k=2;k<5;k++){
                    const d=Math.hypot(limb[k][0]-next[j][k][0],limb[k][1]-next[j][k][1]);
                    assert.ok(Number.isFinite(d));
                    if(i===poses.length-1)seam=Math.max(seam,d);
                    else stepMax=Math.max(stepMax,d);
                }
            });
        }
        rows[clip.name]={frames:poses.length,forearmRange:[min,max],largestJointStep:stepMax,largestSeamStep:seam};
    }
    assert.equal(Object.keys(rows).length,3);
    return rows;
}
const stride=Object.fromEntries(directions.map(d=>[d,measure(d)]));
const records=[];
for(const actor of roster){
    const {slug,name,reference,master,sheetSha256,source,slotSources}=actor;
    const candidate=subjects.includes(actor);
    const file=candidate?'ensemble/'+slug+'.webp':'assets/classic/'+slug+'/17.0/turnaround.webp';
    const buffer=readFileSync(join(site,file));
    if(candidate) assert.equal(hash(buffer),actor.stripSha256);
    const art=candidate?['face','tile','figure'].map(part=>'ensemble/cards/'+slug+'-'+part+'.webp')
        :['portrait','nocturne'].map(part=>'assets/classic/'+slug+'/17.0/'+part+'.webp');
    const presentation=art.map(path=>{
        const sha256=digest(join(site,path));
        if(candidate) assert.equal(sha256,digest(cardSource(basename(path))));
        return {path,sha256};
    });
    const games={};
    for(const mode of ['normal','save']){
        const row=json(join(checks,slug+'-'+mode+'.json'));
        assert.equal(row.slug,slug);
        assert.equal(row.view,mode);
        assert.equal(row.engine,'chromium');
        assert.equal(row.physical,false);
        assert.deepEqual(row.errors,[]);
        assert.deepEqual(row.results.map(s=>s.game),gameOrder);
        for(const sample of row.results) {
            assert.equal(sample.look,slug);
            assert.equal(sample.rig,slug==='hannaneh'?'hannaneh':'helia');
            assert.equal(sample.failures,0);
            if(candidate)assert.ok(sample.visible>0);
        }
        games[mode]=row.results;
    }
    const width=candidate?1344:1920,height=candidate?208:800;
    records.push({slug,name,reference,presentation, technicalReferenceSha256,
        master:master??source,sheetSha256, slotSources, rig:slug==='hannaneh'?'hannaneh':'helia',
        materialsAndLighting:{shirt:actor.coat,trousers:actor.pants,shoes:actor.shoes,
            overlay:actor.jacket,wing:actor.wings,companion:actor.companion,
            normal:true,saveData:true,independentReview:false},
        handScaleAndWrist:{watch:actor.watch, bracelet:actor.bracelet,
            wrist:(actor.watch||actor.bracelet||slug==='helia')?'left':null,eyeAnchor:actor.gaze},
        northArmsAndJoints:stride.n,southArmsAndJoints:stride.s,
        strideAndJointContinuity:'shared.json#stride',combatTiming:'shared.json#combatTiming',
        textureAndFrameBudget:{file, sha256:hash(buffer),width,height,bytes:buffer.length,rgbaBytes:4*width*height},
        games});
}
const write=(name,data)=>writeFileSync(join(output,name+'.json'),JSON.stringify(data,null,2)+'\n');
mkdirSync(output,{recursive:true});
write('shared',{release:motion.releaseId,practice:true, physicalDevice:false,productionApproval:false,
    browser:'Chromium', gameOrder, technicalReferenceSha256, groups, tickRate:motion.tickRate, stride,combatTiming,
    app:digest(join(site,'play.html')), picker:digest(join(site,publicCopy?'cast.html':'index.html')), manifest:digest(join(site,publicCopy?'ensemble-build':'build','manifest.json'))});
for(const record of records)write(record.slug,record);
console.log(records.length,'records verified across',records.length*gameOrder.length*2,'browser cases');
