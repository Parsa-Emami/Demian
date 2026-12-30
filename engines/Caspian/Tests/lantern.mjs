import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { LanternTrial, Trial } from '../../../demian/resources/js/game/games/boss-arena/LanternTrial.js';
import { route } from '../../../demian/tools/combat/lantern_route.mjs';
import { REFERENCE_CLIPS, frameDurations } from '../../../demian/resources/js/game/combat/CombatReferenceContract.js';
import { actions } from '../../../demian/resources/js/game/games/boss-arena/LanternPresentation.js';

const root=resolve(import.meta.dirname,'..');
const core=resolve(root,'Source/DinoRun59/Private');
const dest=resolve(root,'Saved/Tests');
mkdirSync(dest,{recursive:true});
const exe=resolve(dest,'lantern');
execFileSync(process.execPath,[resolve(root,'../../demian/tools/combat/compile_lantern.mjs'),'--check']);
execFileSync('sha256sum',['-c','Reports/combat.sha256'],{cwd:root});
execFileSync(process.env.CXX || 'g++',['-std=c++20','-O1','-Wall','-Wextra','-Werror','-fsanitize=undefined','-fno-sanitize-recover=all',
    '-I'+core,resolve(core,'Combat/LanternStage.cpp'),resolve(root,'Tests/Lantern.cpp'),'-o',exe]);
execFileSync(exe,['--benchmark']);
const strips=actions.map(k=>frameDurations(REFERENCE_CLIPS[k]));
const perSide=strips.flat().length;
const offsets=strips.map((_,i)=>strips.slice(0,i).flat().length);
function frame(t) {
    const durations=strips[t.clip];
    const ticks=durations.reduce((a,b)=>a+b,0);
    let age=REFERENCE_CLIPS[actions[t.clip]].loop?t.elapsed%ticks:t.elapsed;
    let i=0;
    while (i<durations.length-1 && age>=durations[i]) age-=durations[i++];
    return offsets[t.clip]+i+(t.facing<0?perSide:0);
}
let ticks=0, clears=0;
const matrix = [...Object.values(Trial).map(mode=>[mode,1,false]), ...Array.from({length:10},(_,i)=>[Trial.Arena,i,true])];
for (const hero of [0,1]) for (const [mode,style,duel] of matrix) for (const level of [0,1,2]) {
    const t=new LanternTrial();
    const args=[mode,hero,level,271,style];
    t.start(...args);
    const commands=[], rows=[];
    let stream=271;
    while (!t.result && commands.length<18000) {
        stream=(stream*16807)%2147483647;
        const mask=level && !duel ? (stream&3) | (1<<((stream>>>9)%10+2)) : route(t);
        commands.push(mask);
        t.step(mask);
        rows.push([t.tick,t.x,t.y,t.vy,t.clip,t.elapsed,t.hp,t.stamina,t.energy,t.enemy,t.life,t.phase,t.aim,t.pattern,t.warning,t.round,t.ally,t.score,t.result,t.seed,t.reveal,t.impact,t.contactX,t.contactY,t.courtFrame(),t.shield,t.breach,t.rebound,t.plunge,t.frost,t.followUp,t.enemyY,t.signature,frame(t),
            t.active,t.rest,t.launchY,t.rushHit,t.shots,t.bolt,t.second].join(' '));
    }
    if (!level || duel) {
        assert.equal(t.result,1,'Route failed '+mode);
        clears++;
    }
    const input=[...args,commands.length,...commands].join(' ')+'\n';
    const actual=execFileSync(exe,[],{input,encoding:'utf8',maxBuffer:8*1024*1024});
    const output=actual.trimEnd().split('\n');
    assert.equal(output.length,rows.length);
    for (let i=0;i<rows.length;i++) assert.equal(output[i],rows[i],'Native divergence '+args.join(' ')+' at step '+i);
    ticks+=commands.length;
}
console.log({ticks,clears,scenarios:matrix.length*6});
