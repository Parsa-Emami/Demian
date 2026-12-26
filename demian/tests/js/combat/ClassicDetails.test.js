import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeContour } from '../../../resources/js/game/rendering2d/HeliaContours.js';
import { projectWorldPose, projectArenaPose } from '../../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { details, grip, garment, pendant } from '../../../resources/js/game/rendering2d/ClassicDetails.js';
import { INPUT } from '../../../resources/js/game/combat/CombatRules.js';
import { LanternTrial, Trial } from '../../../resources/js/game/games/boss-arena/LanternTrial.js';

const data=JSON.parse(readFileSync(new URL('../../../public/assets/starlight/helia/16.19/world/contours.json',import.meta.url)));
const project=name=>projectWorldPose(decodeContour(data.joints[data.world[name]]),name,
    data.joints[data.world[name.replace(/^world_[a-z]+_/,'world_e_')]]);
const create=(mode=Trial.Arena,hero=0)=>{
    const t=new LanternTrial();
    t.start(mode,hero,0,271,1);
    return t;
};

test('C06 C11 both actors keep their own grips and accessories on every world and arena pose',()=>{
    let count=0;
    const views=new Set();
    function check(pose) {
        for (const h of [false,true]) {
            const hands=pose.arms.map(arm=>grip(pose,arm,h));
            for(const [i,hand] of hands.entries()) {
                assert.ok([hand.x,hand.y,hand.angle].every(Number.isFinite));
                assert.ok(hand.width>=.8 && hand.width<=1.08 && hand.size>=.84 && hand.size<=1.08);
                assert.equal(hand.watch,!h && pose.arms[i][5]===1);
                const foreshortened=pose.arms[i].slice();
                foreshortened[3]=foreshortened[4];
                assert.equal(grip(pose,foreshortened,h).size,hand.size);
            }
            assert.equal(hands.filter(v=>v.watch).length,h?0:1);
        }
        const p=pendant(pose,details(pose).swing);
        assert.equal(!!p,!pose.view.startsWith('n'));
        if (p) assert.ok(Math.abs(p.angle)<=.21);
        count++;
    }
    for(const key of Object.keys(data.world)) {
        views.add(key.split('_')[1]);
        check(project(key));
    }
    for(const part of [data.combat,data.jump]) for(const side of ['left','right']) {
        for(const [key,[index]] of Object.entries(part[side])) check(projectArenaPose(decodeContour(data.joints[index]),key));
    }
    assert.equal(views.size,8);
    assert.equal(count,5800);
});

test('C09 C10 D13 directional turn anticipation and sprint hems settle without moving the joints',()=>{
    const keys=Object.keys(data.world);
    for (const view of ['n','ne','e','se','s','sw','w','nw']) {
        const samples=action=>keys.filter(k=>k.startsWith('world_'+view+'_'+action+'-v')).sort().map(project);
        const turn=samples('turn').map(p=>details(p));
        assert.ok(turn[1].hair<0 && turn[3].hair>0);
        assert.deepEqual(turn.at(-1),{hair:0,cloth:0,swing:0});
        for (const action of ['sprint-stop','run-stop','stop']) {
            const values=samples(action).map(p=>details(p));
            assert.ok(values.some(x=>x.hair>.1) && values.some(x=>x.hair<-.01));
            for (const n of Object.values(values.at(-1))) assert.ok(Math.abs(n)<1e-6);
        }
        const stride=samples('sprint');
        assert.equal(stride.length,64);
        for(const pose of stride) {
            const original=structuredClone(pose.arms);
            const flow=details(pose);
            assert.ok(Object.values(flow).every(n=>Math.abs(n)<=1));
            assert.ok(Object.values(details(pose,true)).every(n=>n===0));
            for (const arm of pose.arms) {
                const span=Math.hypot(arm[3][0]-arm[4][0],arm[3][1]-arm[4][1]);
                const panel={...pose,fabric:flow.cloth};
                assert.ok(Math.abs(garment(panel,span,true))<=1);
                assert.equal(Math.abs(garment(panel,1,true)),0);
            }
            assert.deepEqual(pose.arms,original);
        }
    }
});

test('D12 moving targets are sampled at contact and hit stop preserves the original impact',()=>{
    for(const hero of [0,1]) for (const facing of [-1,1]) for(const y of [0,30,79,80]) {
        const t=create(Trial.Arena,hero);
        t.x=420;
        t.facing=facing;
        t.enemyY=y;
        t.swing(8,3,18,82,20,10);
        t.enemy=t.x+facing*90;
        t.attackAge=t.wind;
        t.strike();
        assert.equal(t.impact,0);
        t.enemy=t.x+facing*63;
        t.strike();
        if (y>79) { assert.equal(t.impact,0); continue; }
        assert.equal(t.impact,5);
        const expected=[t.enemy,y+38];
        t.enemy+=10;
        t.step(0);
        assert.deepEqual([t.contactX,t.contactY],expected);
        assert.equal(t.impact,4);
        for(let i=0;i<4;i++)t.step(0);
        assert.equal(t.impact,0);
    }
});

test('E10 reveal allows first input, recovery skips once and preserves upgrade selection',()=>{
    const a=create(Trial.Tower);
    assert.equal(a.reveal,30);
    a.step(INPUT.jump);
    assert.ok(a.y>0 && !a.reveal);
    const b=create(Trial.Cafe);
    for(let i=0;i<30;i++)b.step(0);
    assert.equal(b.reveal,0);
    b.life=0;
    b.advance(0);
    b.advance(INPUT.jump);
    assert.equal(b.round,0);
    assert.equal(b.clear,36);
    b.advance(INPUT.heavy);
    assert.equal(b.round,1);
    assert.equal(b.bonus,4);
    assert.equal(b.reveal,18);
    assert.equal(b.pending+b.impact+b.clear,0);
    b.step(INPUT.right);
    assert.ok(b.x>176 && !b.reveal);
    const c=create(Trial.Soul);
    c.life=0;
    c.x=745;
    c.advance(0);
    c.advance(INPUT.jump);
    assert.equal(c.checkpoint,1);
    assert.equal(c.round,1);
});
