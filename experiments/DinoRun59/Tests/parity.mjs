import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import Runner from '../../../demian/resources/js/game/games/dino-run/RunnerUltimateModel.js';
import {encounterInput} from '../../../demian/resources/js/game/games/dino-run/RunnerUltimateCourse.js';

const states = [null,null,'collision','attack','fall','time-limit'];
const rounds = [], patterns=new Set(), hazards=new Set();
let ticks=0, maxError=0;
function compare(seed, cut){
    const trace=execFileSync(process.argv[2],[seed,cut],{encoding:'utf8',maxBuffer:24*1024*1024}).trim().split('\n');
    const m=new Runner(seed);
    for(const line of trace){
        const row=line.split(' ').map(Number), tick=m.tick+1;
        const e=m.course.findLast(e=>e.anchor<=tick+18);
        const input=m.tick>=cut?{}:e?encounterInput(e,tick,e.witnessOffset):{jump:tick===1};
        const mask=(input.jump?1:0)|(input.jumpHeld?2:0)|(input.duck?4:0)|(input.fastFall?8:0);
        m.step(1/60,input);
        const {scoring:s,body:b}=m, last=m.course.at(-1);
        patterns.add(last.kind);
        for(const h of last.hazards) hazards.add(h.appearance);
        const want=[m.tick,mask,m.endReason?states.indexOf(m.endReason):1,m.score,s.combo,m.passed,s.pickups,s.nearMisses,
            s.perfectDodges,s.perfectLandings,b.surface==='ground'?0:b.surface??-1,b.jumps,+b.duck,+b.fastFall,
            last.anchor,last.witnessOffset,last.hazards.length,last.pickups.length,m.distance,b.y,b.vy];
        assert.equal(row.length,want.length);
        for(let i=0;i<row.length;i++){
            const err=Math.abs(want[i]-row[i]);
            if(!(err<=(i<18?0:1e-8))) throw Error(JSON.stringify({seed,tick,i,want:want[i],got:row[i],kind:last.kind}));
            maxError=Math.max(maxError,err);
        }
        ticks++;
    }
    assert.equal(m.status,'over');
    if(cut===54000)assert.equal(m.endReason,'time-limit');
    rounds.push({seed,cut,ticks:m.tick,end:m.endReason,score:m.score});
}
for(const seed of [164,271,0,4294967295]) compare(seed,54000);
for(let seed=1;seed<=24;seed++)compare(seed,1+seed*179);
assert.equal(patterns.size,32);
assert.equal(hazards.size,21);
console.log(JSON.stringify({ticks,maxError,patterns:patterns.size,hazards:hazards.size,rounds},null,2));
