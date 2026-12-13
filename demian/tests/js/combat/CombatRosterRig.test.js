import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { characterRosterSlugs } from '../../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { ROSTER_FILES, COMBAT_REFERENCE_CHARACTERS, COMBAT_REFERENCE_PROFILES, combatReferencePaths }
    from '../../../resources/js/game/combat/CombatReferenceAssets.js';
import { validateRosterPack, loadRosterRig } from '../../../resources/js/game/combat/CombatRosterRig.js';
import { ROSTER_PROFILES, ROSTER_TIMING, rosterPose } from '../../../resources/js/game/combat/CombatRosterPose.js';
import CombatReferenceAnimation from '../../../resources/js/game/combat/CombatReferenceAnimation.js';
import { INPUT, COMBAT_RULES_VERSION, LEGACY_COMBAT_RULES_VERSION } from '../../../resources/js/game/combat/CombatRules.js';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';

const read = path => readFileSync(new URL(path, import.meta.url));
const digest = raw => createHash('sha256').update(raw).digest('hex');
const raw = read('../../../public/'+ROSTER_FILES.manifest);
const page = read('../../../public/'+ROSTER_FILES.page);
const data = JSON.parse(raw);
const dimensions = {naturalWidth:640,naturalHeight:1768};
const fighters = Object.keys(data.actors);

test('all 26 Practice fighters have combat coverage with identity-bound left and right sources', () => {
    assert.deepEqual([...fighters,...COMBAT_REFERENCE_CHARACTERS].sort(), [...characterRosterSlugs(true)].sort());
    assert.deepEqual(Object.keys(ROSTER_PROFILES), COMBAT_REFERENCE_PROFILES);
    assert.equal(raw.length+page.length<=448*1024,true);
    assert.equal(digest(raw), ROSTER_FILES.digest);
    assert.equal(digest(page),data.pageHash);
    assert.equal(digest(read('../../../sources/combat/roster-v2/fighters.json')),data.tailoringHash);
    assert.ok(combatReferencePaths(['lite']).includes(ROSTER_FILES.page));
    assert.ok(combatReferencePaths(['lite']).includes(ROSTER_FILES.manifest));
    assert.equal(validateRosterPack(data,dimensions).data,data);
    const unique=new Set();
    for (const slug of fighters) {
        const source=data.sources[slug];
        const path='../../../../playable/assets/characters/'+slug+'/';
        const raw=read(path+source.source);
        const atlas=JSON.parse(raw);
        assert.equal(digest(raw),source.atlasHash);
        assert.equal(digest(read(path+atlas.meta.image)),source.pageHash);
        for (const side of ['left','right']) {
            assert.equal(new Set(source[side].layers).size,4);
            assert.ok(!unique.has(source[side].rgba));
            unique.add(source[side].rgba);
        }
    }
});

test('invalid layer crops, wrong images, missing poses, invalid numerics and cancelled loads fail safely', async () => {
    for (const change of [
        d=>d.actors.tiam.right[0]=767, d=>d.actors.negar.left[5]=-1,
        d=>d.poses.ultimate.pop(), d=>d.poses.forward[1][3]=Infinity, d=>d.profiles.detail=1000,
        d=>d.sources.tiam.right.rgba='invalid', d=>d.tickRate=30, d=>d.actors.tiam.score.heavy='bad',
        d=>d.actors.amin.form.step=NaN, d=>d.actors.uzudi.left=d.actors.amin.left,
    ]) {
        const copy=structuredClone(data);
        change(copy);
        assert.throws(()=>validateRosterPack(copy,dimensions),/Invalid Practice/);
    }
    assert.throws(()=>validateRosterPack(data,{...dimensions,naturalWidth:900}),/Invalid Practice/);
    assert.equal(await loadRosterRig('helia','lite',AbortSignal.abort()),null);
});

test('all motion samples resolve hands, support contacts and capability-specific poses without mutation', () => {
    const serialized=JSON.stringify(data);
    for (const slug of fighters) {
        const actor=data.actors[slug];
        for (const side of ['right','left']) {
            for (const [id,timing] of Object.entries(ROSTER_TIMING)) {
                const keys=data.poses[id];
                assert.equal(keys.length,timing.durations.length);
                const unique=new Set();
                for (const [frame,key] of keys.entries()) {
                    const pose=rosterPose(actor,side,id,frame,key);
                    assert.ok(Object.values(pose.sockets).flat().every(Number.isFinite));
                    assert.equal(pose.facing, side==='right'?1:-1);
                    if (pose.airborne) assert.equal(pose.contacts.length,0);
                    else assert.ok(pose.contacts.every(([,y])=>y===0));
                    unique.add(JSON.stringify([pose.hip,pose.limbs]));
                }
                assert.ok(unique.size>=2,slug+'/'+id);
            }
        }
    }
    assert.equal(JSON.stringify(data),serialized);
    assert.equal(data.actors.negar.watch,'left');
    assert.deepEqual(fighters.filter(slug=>data.actors[slug].wings),['amirreza','uzudi']);
    assert.ok(data.actors.dandelox.pet);
});

test('both replay versions use the same legal combat ticks with a layered rig and with no renderer', () => {
    for (const version of [LEGACY_COMBAT_RULES_VERSION,COMBAT_RULES_VERSION]) {
        for (const [attack,id] of [[INPUT.light,'light-1'],[INPUT.heavy,'heavy'],[INPUT.dodge,'dodge-roll'],
            [INPUT.guard,'guard-idle'],[INPUT.jump|INPUT.left,'backward'],[INPUT.jump|INPUT.right,'forward']]) {
            const model=new CombatSimulation({version,seed:52});
            const baseline=new CombatSimulation({version,seed:52});
            const sampled=new Set();
            const animation=new CombatReferenceAnimation({
                clips:{left:ROSTER_TIMING,right:ROSTER_TIMING},
                rig:{frame(side,key,index) {
                    assert.ok(data.poses[key][index]);
                    sampled.add(key);
                    return {};
                }},
            });
            animation.sync(model,[],0);
            for (let tick=0;tick<48;tick++) {
                const mask=tick===0?attack:0;
                const events=model.step(mask);
                assert.deepEqual(events,baseline.step(mask));
                animation.sync(model,events,mask);
                animation.sample();
                assert.deepEqual(model.player,baseline.player);
            }
            assert.ok(sampled.has(id),id);
        }
    }
});
