import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { LanternTrial, Trial } from '../../../resources/js/game/games/boss-arena/LanternTrial.js';
import { trials, actions } from '../../../resources/js/game/games/boss-arena/LanternPresentation.js';
import { route } from '../../../tools/combat/lantern_route.mjs';
import { INPUT as k } from '../../../resources/js/game/combat/CombatRules.js';
import { REFERENCE_CLIPS } from '../../../resources/js/game/combat/CombatReferenceContract.js';

function play(mode=Trial.Arena, hero=0, style=1) {
    const t = new LanternTrial();
    t.start(mode,hero,0,271,style);
    return t;
}

test('Lantern generated native rules and pose catalog stay synchronized', () => {
    execFileSync(process.execPath,[resolve(import.meta.dirname,'../../../tools/combat/compile_lantern.mjs'),'--check']);
    assert.deepEqual(trials.map(t=>t.index),Object.values(Trial));
    assert.equal(new Set(trials.map(t=>t.id)).size,15);
    assert.equal(actions.length,22);
    for (const id of actions) assert.ok(REFERENCE_CLIPS[id]);
});

test('both playable subjects can finish each practice route with real commands', () => {
    for (const mode of Object.values(Trial)) for (const actor of [0,1]) {
        const t=play(mode,actor);
        const visited=new Set();
        while (!t.result && t.tick<18000) {
            visited.add(t.round);
            t.step(route(t));
            assert.ok(t.x>=28 && t.x<=772 && t.y>=0);
            assert.ok(t.hp>=0 && t.hp<=100 && t.stamina>=0 && t.stamina<=100);
            assert.ok(t.life>=0 && t.life<=t.capacity);
            assert.ok(actions[t.clip]);
        }
        assert.equal(t.result,1,mode+' / '+actor);
        assert.equal(visited.size,t.rooms);
    }
});

test('ten practice patterns expose a readable warning before an active strike', () => {
    const signatures=new Set();
    for (let style=0;style<10;style++) {
        const t=play(Trial.Arena,1,style);
        const order=[];
        for (let i=0;i<8;i++) {
            t.prepare();
            assert.ok(t.warning>=20);
            order.push(t.pattern);
            const hp=t.hp;
            while (t.warning>1) t.fight();
            assert.equal(t.hp,hp);
            assert.equal(t.active,0);
        }
        signatures.add(order.join('-'));
    }
    assert.equal(signatures.size,10);
});

test('midair suspension costs stamina, ends and resets only after landing', () => {
    const t=play();
    t.step(k.jump);
    for (let i=0;i<7;i++) t.step(0);
    const y=t.y;
    t.step(k.jump);
    assert.ok(t.stamina<100);
    for (let i=0;i<17;i++) t.step(0);
    assert.equal(t.y,y);
    t.step(k.jump);
    assert.equal(t.hover,0);
    for(let i=0;i<24;i++) t.step(0);
    assert.equal(t.y,0);
    assert.equal(t.floated,0);
});

test('Helia veil breaks on attack and Hannaneh keeps her own skill', () => {
    for (const hero of [0,1]) {
        const t=play(Trial.Arena,hero);
        t.step(k.dodge);
        assert.equal(Boolean(t.veil),!hero);
        for(let i=0;i<16;i++) t.step(0);
        t.step(k.light);
        assert.equal(t.veil,0);
        assert.equal(t.clip,8);
    }
});

test('a missed steam jump costs health, a timeout is final and the ending pose is stable', () => {
    const t=play(Trial.Timed);
    for(let i=0;i<30;i++) t.step(k.right);
    assert.ok(t.hp<100);
    while (!t.result) t.step(0);
    assert.equal(t.result,-1);
    assert.equal(t.tick,1800);
    t.step(k.light);
    assert.equal(t.tick,1800);
    assert.equal(t.clip,17);
});
