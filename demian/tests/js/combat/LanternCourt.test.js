import test from 'node:test';
import assert from 'node:assert/strict';
import { LanternTrial, Trial } from '../../../resources/js/game/games/boss-arena/LanternTrial.js';
import { techniques, tactics, enemyName } from '../../../resources/js/game/games/boss-arena/LanternPresentation.js';
import { INPUT as k } from '../../../resources/js/game/combat/CombatRules.js';
import { route } from '../../../tools/combat/lantern_route.mjs';

function arena(style,hero=0,level=1) {
    const t=new LanternTrial();
    t.start(Trial.Arena,hero,level,271,style);
    return t;
}

test('ten selectable opponents can be cleared with the same input rules in all 60 matchups',()=>{
    assert.equal(new Set(techniques).size,10);
    assert.equal(new Set(tactics).size,10);
    const names=new Set();
    for (const hero of [0,1]) for (const level of [0,1,2]) for (const [style,n] of [2,3,3,3,3,3,4,3,4,5].entries()) {
        const t=arena(style,hero,level);
        names.add(enemyName(t));
        const visited=new Set();
        let starts=0;
        assert.equal(t.courtFrame(),0);
        while (!t.result && t.tick<4000) {
            visited.add(t.phase);
            const before=t.warning;
            t.step(route(t));
            if (t.warning && !before) {
                assert.ok(t.warning>=20);
                assert.equal(t.courtFrame(),5);
                starts++;
            }
            assert.ok(t.courtFrame()>=0 && t.courtFrame()<12);
        }
        assert.equal(t.result,1,[hero,level,style].join('/'));
        assert.ok(starts>=1);
        assert.equal(t.courtFrame(),11);
        assert.deepEqual([...visited],Array.from({length:n},(_,i)=>i+1));
    }
    assert.equal(names.size,10);
});

test('a light strike overhead rebounds once, retains the impact point and accepts a buffered dash',()=>{
    for (const side of [-1,1]) {
        const t=arena(0);
        t.x=t.enemy+side*32;
        t.step(k.jump);
        while (t.y<100) t.step(0);
        t.step(k.light);
        assert.equal(t.plunge,1);
        assert.equal(t.clip,12);
        for(let i=0;i<4;i++) t.step(0);
        assert.equal(t.hits,1);
        assert.equal(t.falls,1);
        assert.equal(t.vy,13);
        assert.equal(t.contactX,t.enemy);
        assert.equal(t.contactY,68);
        assert.equal(t.pauseTicks,3);
        t.step(k.dodge);
        for (let i=0;i<3;i++) t.step(0);
        assert.ok(t.dash && t.veil);
        assert.equal(t.plunge,0);
        assert.equal(t.hits,1);
    }
});

test('a target leaving plunge range never grants another jump or free damage',()=>{
    const t=arena(2);
    t.x=t.enemy-40;
    t.step(k.jump);
    while (t.y<100) t.step(0);
    t.step(k.light);
    for (let i=0;i<4;i++) t.step(k.left);
    assert.equal(t.plunge,1);
    assert.equal(t.hits+t.falls+t.rebound,0);
    assert.ok(t.vy<0);
    assert.equal(t.life,t.capacity);
});

test('waiter guard has a front, a limited breach and a vulnerable back',()=>{
    for (const [side,input,loss] of [[-1,k.light,0],[-1,k.heavy,28],[1,k.light,14]]) {
        const t=arena(4);
        t.x=t.enemy+side*56;
        t.step(input);
        const age=t.wind;
        for(let i=0;i<age;i++) t.step(0);
        assert.equal(t.capacity-t.life,loss);
        if (input===k.heavy) {
            assert.equal(t.shield,0);
            assert.ok(t.breach>0);
            for (let i=0;i<60;i++) t.step(0);
            assert.equal(t.breach,0);
        }
    }
});

test('the twins share damage and the second strike resolves after the first warning',()=>{
    const t=arena(7);
    t.x=800-t.enemy+27;
    t.step(k.light);
    for(let i=0;i<5;i++) t.step(0);
    assert.equal(t.contactX,800-t.enemy);
    assert.equal(t.hits,1);
    t.prepare();
    t.x=800-t.aim;
    while(t.warning) t.step(0);
    assert.equal(t.followUp,24);
    for(let i=0;i<23;i++) t.step(0);
    assert.equal(t.hp,100);
    t.step(0);
    assert.ok(t.hp<100);
});

test('ice stays where the tell appeared and a new room clears danger and rebound state',()=>{
    const t=arena(5);
    t.prepare();
    const origin=t.aim;
    while(t.warning) t.step(k.right);
    assert.equal(t.frostX,origin);
    assert.ok(t.frost>0);
    assert.equal(t.hp,100);
    t.x=origin;
    t.step(0);
    assert.ok(t.hp<100);
    const rush=new LanternTrial();
    rush.start(Trial.Rush,0,0,271,1);
    const order=[];
    while (!rush.result && rush.tick<16000) {
        if (!rush.age) {
            order.push(rush.technique);
            assert.equal(rush.plunge + rush.frost + rush.followUp + rush.rebound + rush.feint,0);
        }
        rush.step(route(rush));
    }
    assert.equal(rush.result,1);
    assert.deepEqual(order,[0,1,2,3,4,5,6,7,8,9]);
});

test('the rush damages on arrival inside the promised range and never repeats across active ticks',()=>{
    const t=arena(2);
    t.turn=1;
    t.x=t.enemy-192;
    t.prepare();
    assert.equal(t.pattern,2);
    while (t.warning) t.step(0);
    assert.equal(t.hp,100);
    while (t.active) t.step(0);
    assert.equal(t.hp,88);
    assert.equal(t.rushHit,1);
});

test('sprite selection and nearest-target queries leave the simulation unchanged',()=>{
    for (const style of techniques.keys()) {
        const a=arena(style), b=arena(style);
        for(let i=0;i<800 && !a.result;i++) {
            const cmd=route(a);
            a.step(cmd);
            a.courtFrame();
            a.nearest();
            b.step(cmd);
        }
        assert.deepEqual(a,b);
    }
});

test('the veil follows the active character during Echo handoffs',()=>{
    for (const hero of [0,1]) {
        const t=new LanternTrial();
        t.start(Trial.Echo,hero,1,271,2);
        t.ally=1;
        t.step(k.dodge);
        assert.equal(!!t.veil,!!hero);
    }
});
