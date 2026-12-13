import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMBAT_REFERENCE_CHARACTERS, combatReferenceFiles, ROSTER_FILES, runtimeCombatManifest }
    from '../../../resources/js/game/combat/CombatReferenceAssets.js';
import { STRIKE_PHASES } from '../../../resources/js/game/combat/CombatChoreography.js';
import { combatClipWindows } from '../../../resources/js/game/combat/CombatClipWindows.js';
import { combatSkillRules, moveTicks } from '../../../resources/js/game/combat/CombatSkillRegistry.js';
import { ROSTER_TIMING, rosterPose } from '../../../resources/js/game/combat/CombatRosterPose.js';
import { COMBAT_RULES_VERSION, LEGACY_COMBAT_RULES_VERSION, PLAYER } from '../../../resources/js/game/combat/CombatRules.js';
import { ATTACK_CLIPS, REFERENCE_CLIPS } from '../../../resources/js/game/combat/CombatReferenceContract.js';
import CombatReferenceAnimation from '../../../resources/js/game/combat/CombatReferenceAnimation.js';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import BossArenaRenderer from '../../../resources/js/game/games/boss-arena/BossArenaRenderer.js';

const json=path=>JSON.parse(readFileSync(new URL('../../../public/'+path,import.meta.url)));
const data=json(ROSTER_FILES.manifest);
const sides=['left','right'];
const pack={clips:{left:ROSTER_TIMING,right:ROSTER_TIMING},rig:{frame:()=>({})}};

test('lean offline reference metadata is an exact projection of all three source manifests',()=>{
    for (const slug of COMBAT_REFERENCE_CHARACTERS) {
        const original=json(combatReferenceFiles(slug,'lite').manifest);
        const lean=json(runtimeCombatManifest(slug));
        assert.equal(original.bodyHeight,140);
        for (const [key,value] of Object.entries(lean)) if (key!=='clips') assert.deepEqual(value,original[key]);
        for (const side of sides) for (const id of Object.keys(REFERENCE_CLIPS)) {
            for(const [key,value] of Object.entries(lean.clips[side][id])) assert.deepEqual(value,original.clips[side][id][key]);
        }
    }
});

test('both versions align attacks, contacts, invulnerability, cancels and charge preview with simulation',()=>{
    for (const version of [COMBAT_RULES_VERSION,LEGACY_COMBAT_RULES_VERSION]) {
        const windows=combatClipWindows(version);
        const rules=combatSkillRules(version);
        assert.equal(windows['dodge-roll'].invulnerabilityWindows[0].until,PLAYER.dodgeInvulnerable);
        assert.equal(windows.ultimate.gameplay,rules.charge?'enabled':'art-only');
        for (const move of Object.values(rules.moves)) {
            const id=move.animation?.clip??ATTACK_CLIPS[move.id];
            const [wind,active]=STRIKE_PHASES[id];
            assert.deepEqual(STRIKE_PHASES[id], move.animation?.phaseFrames??REFERENCE_CLIPS[id].phaseFrames);
            const timing=windows[id];
            assert.equal(timing.ticks,moveTicks(move));
            assert.equal(timing.frameDurations.length+timing.offset,timing.frameCount);
            assert.deepEqual(timing.cancelWindows.map(w=>[w.from,w.until,w.next]),
                (rules.cancels[move.id]??[]).map(w=>[w.from,w.until,w.next]));
            assert.equal(timing.hitboxTimeline[0].reach,move.reach);
            assert.equal(timing.hitboxTimeline[0].height,move.height);
            assert.equal(timing.hurtboxTimeline[0].height,PLAYER.bodyHeight);
            for (const facing of [-1,1]) {
                const sim=new CombatSimulation({version,seed:17});
                const animation=new CombatReferenceAnimation(pack);
                sim.player.attack={move,startedAt:4,direction:facing};
                for(let t=0;t<timing.ticks;t++) {
                    sim.tick=4+t;
                    animation.sync(sim,[],0);
                    const sample=animation.sample();
                    assert.equal(sample.id,id);
                    assert.equal(sample.direction,facing===1?'right':'left');
                    assert.equal(sample.frame>=wind && sample.frame<wind+active,t>=move.windup&&t<move.windup+move.active);
                    assert.equal(sample.frame>=timing.offset && sample.frame<timing.frameCount,true);
                }
            }
        }
    }
});

test('23 individual attack scores have stable rear support and distinct active poses on each side',()=>{
    for (const side of sides) {
        const sequences=new Set();
        for(const actor of Object.values(data.actors)) {
            const signature=[];
            for(const [id,[wind,active]] of Object.entries(STRIKE_PHASES)) {
                const poses=data.poses[id].map((keys,k)=>rosterPose(actor,side,id,k,keys));
                signature.push([poses[wind].hip,poses[wind].sockets]);
                const support=poses[0].limbs[1].foot;
                for(const [i,pose] of poses.entries()) {
                    if (id!=='jump-attack') assert.deepEqual(pose.limbs[1].foot,support);
                    if(i>=wind && i<wind+active) {
                        assert.equal(pose.expression,1);
                        assert.ok(pose.sockets.effect.every(Number.isFinite));
                    }
                }
            }
            sequences.add(JSON.stringify(signature));
        }
        assert.equal(sequences.size,23);
    }
});

test('terminal animations reach the final pose without consuming another replay command',()=>{
    for (const [status,id] of [['win','victory'],['loss','defeat']]) {
        const sim=new CombatSimulation({seed:31});
        sim.status=status;
        sim.tick=731;
        const animation=new CombatReferenceAnimation(pack);
        animation.sync(sim,[],0);
        const last=ROSTER_TIMING[id].durations.length-1;
        const frames=new Set();
        for(let tick=0;tick<36;tick++) {
            animation.advanceOutro(tick,36,false);
            const pose=animation.sample();
            assert.equal(pose.id,id);
            frames.add(pose.frame);
        }
        assert.equal(frames.size,last+1);
        animation.advanceOutro(0,36,true);
        assert.equal(animation.sample().frame,last);
        assert.equal(sim.tick,731);
    }
});

test('impact feedback originates at the contact socket without writing into replay events',()=>{
    const renderer=new BossArenaRenderer(null,null);
    const event=Object.freeze({type:'slash',x:200,y:30,direction:-1,reach:77,tick:7});
    renderer.addEvents([event],false,{sample:()=>({sockets:{effect:[-42,-70]}})},{attack:{},y:8,bodyHeight:60});
    assert.equal(renderer.effects[0].startX,182);
    assert.equal(renderer.effects[0].startY,-38);
    assert.equal(event.startX,undefined);
});
