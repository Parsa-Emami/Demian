import test from 'node:test';
import assert from 'node:assert/strict';
import { RoofCourse, ladder, hangDepth, wallRails } from '../../resources/js/game/games/roofline/RoofCourse.js';
import { roofPose } from '../../resources/js/game/games/roofline/RoofPose.js';
import { ascent } from './fixtures/lantern-replay.mjs';

function advance(s,n,action) {
    for (let i=0; i<n; i++) s.step(action);
}

test('both leads share one complete traversal, timing and scale with bounded limbs', () => {
    const seen = new Set();
    const { state, inputs } = ascent(s => {
        seen.add(s.mode);
        if (s.mode==='wall') for (const arm of roofPose(s,'helia').arms) assert.ok(s.x+arm[4][0]>=509 && s.x+arm[4][0]<=711);
        for (const still of [false,true]) {
            const a = roofPose(s,'helia',still);
            const b = roofPose(s,'hannaneh',still);
            assert.deepEqual(a.legs,b.legs);
            assert.deepEqual(a.hip,b.hip);
            assert.deepEqual(a.collar,b.collar);
            for (const pose of [a,b]) {
                for (const limb of [...pose.arms,...pose.legs]) for (const index of [2,3]) {
                    const [x,y]=limb[index], [u,v]=limb[index+1];
                    const length = Math.hypot(x-u,y-v);
                    assert.ok(length >= 14 && length < 18.61);
                }
            }
        }
    });
    assert.equal(state.tick,803);
    assert.equal(state.mode,'finish');
    assert.deepEqual([...seen],['ground','air','hang','mantle','wall','coil','ladder','finish']);
    assert.equal(inputs.filter(action=>action.jump).length,3);
    const again = new RoofCourse();
    for (const input of inputs) again.step(input);
    assert.deepEqual(again,state);
    again.step({ x:-1, jump:true });
    assert.deepEqual(again,state);
});

test('lateral grip remains on the ledge, the support hand stays planted, and drop inhibits regrab', () => {
    const s = new RoofCourse();
    s.x = 310;
    s.grip(1);
    const hand = () => s.x + roofPose(s,'helia').arms[1][4][0];
    const start = hand();
    advance(s,6,{ x:1 });
    assert.ok(Math.abs(hand()-start)<1e-8);
    advance(s,80,{ x:-1 });
    assert.equal(s.x,274);
    for (const arm of roofPose(s,'helia').arms) assert.ok(s.x + arm[4][0] >= 260);
    s.step({ y:1 });
    advance(s,4);
    assert.equal(s.mode,'air');
    assert.ok(s.y > s.platforms[1].y+hangDepth);
    advance(s,20);
    assert.equal(s.deck,0);
});

test('the red wall refuses a grip, a clear side permits a diagonal hop or a pull', () => {
    const s = new RoofCourse();
    s.x = 600;
    s.land(1);
    advance(s,36,{ y:-1 });
    assert.equal(s.mode,'wall');
    assert.ok(s.refused > 0 && s.y >= 238);
    advance(s,28,{ x:1 });
    advance(s,54,{ y:-1 });
    assert.equal(s.mode,'mantle');
    advance(s,32);
    assert.equal(s.deck,2);
    s.grip(2);
    s.step({ x:-1, jump:true });
    assert.ok(s.vx < 0 && s.vy < 0);
    assert.equal(s.mode,'air');
});

test('both climbers brace below the red bricks, use the side rails and ease onto the ledge', () => {
    for (const slug of ['helia','hannaneh']) for (const still of [false,true]) {
        for (const x of [578,600,618.1,640]) {
            const s=new RoofCourse();
            s.x=x;
            s.land(1);
            let previous;
            const step=input=>{
                s.step(input);
                if (s.mode==='ground') return;
                const wrists=roofPose(s,slug,still).arms.map((arm,i)=>{
                    const u=s.x+arm[4][0], v=s.y+arm[4][1];
                    assert.ok(v>wallRails.bottom || v<wallRails.top || u<=wallRails.left || u>=wallRails.right);
                    if (previous) assert.ok(Math.hypot(u-previous[i][0],v-previous[i][1])<6);
                    for (const j of [2,3]) {
                        const [a,b]=arm[j], [c,d]=arm[j+1];
                        assert.ok(Math.hypot(a-c,b-d)<17.5);
                    }
                    return [u,v];
                });
                previous=wrists;
            };
            for (let i=0;i<36;i++) step({y:-1});
            if (x>578 && x<640) {
                assert.ok(s.refused && previous.every(([,v])=>v>wallRails.bottom));
                for (let i=0;i<18;i++) step({x:x<609?-1:1});
            }
            for (let i=0;i<100 && s.mode!=='ground';i++) step({y:-1});
            assert.equal(s.deck,2);
            assert.equal(s.mode,'ground');
        }
    }
});

test('a catch beyond the wall keeps both hands on platform two when pulling up', () => {
    for (const x of [814,842]) {
        const s=new RoofCourse();
        s.x=x;
        s.grip(2);
        const wrists=()=>roofPose(s,'helia').arms.map(arm=>arm[4]);
        const grip=wrists();
        advance(s,6,{y:-1});
        assert.equal(s.mode,'mantle');
        assert.deepEqual(wrists(),grip);
        while (s.mode==='mantle') {
            for (const [dx] of wrists()) {
                assert.ok(Math.abs(dx)<32);
                assert.ok(s.x+dx<=s.platforms[2].end);
            }
            s.step();
        }
        assert.equal(s.deck,2);
    }
});

test('ladder slide reaches the lower landing without lowering the saved checkpoint', () => {
    const s = new RoofCourse();
    s.land(6);
    s.x = ladder.x;
    advance(s,33,{ y:1 });
    assert.equal(s.mode,'ladder');
    advance(s,26,{ y:1 });
    assert.equal(s.deck,5);
    assert.equal(s.y,ladder.bottom);
    assert.equal(s.checkpoint,6);
    s.enter('air');
    s.x = 900;
    s.y = 600;
    s.step();
    assert.equal(s.deck,6);
    assert.equal(s.vy,0);
});

test('a moving support carries both feet and hands without becoming a checkpoint', () => {
    const s = new RoofCourse();
    s.land(3);
    s.x = s.platforms[4].x + 35;
    s.land(4);
    for (const hold of [false,true]) {
        if (hold) s.grip(4);
        for (let i=0; i<250; i++) {
            s.step();
            assert.ok(Math.abs(s.x-s.platforms[4].x-35)<1e-6);
            assert.equal(s.checkpoint,3);
        }
    }
});

test('slow steps, turns and the short late jump window are independent of frame rendering', () => {
    const s = new RoofCourse();
    advance(s,12,{ x:-1, walk:true });
    assert.equal(s.vx,-100);
    assert.equal(roofPose(s,'hannaneh').mirror,true);
    s.x=854;
    s.land(2);
    s.vx=231;
    advance(s,3,{x:1});
    assert.equal(s.mode,'air');
    s.step({ x:1, jump:true });
    assert.ok(s.vy < -400);
});
