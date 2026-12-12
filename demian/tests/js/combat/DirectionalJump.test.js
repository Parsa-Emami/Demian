import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import AnalogJumpGesture from '../../../resources/js/game/input/AnalogJumpGesture.js';
import GamepadSource from '../../../resources/js/game/input/GamepadSource.js';
import InputRouter from '../../../resources/js/game/input/InputRouter.js';
import TouchStick, { readStick } from '../../../resources/js/game/input/TouchStick.js';
import { INPUT_CONTEXTS } from '../../../resources/js/game/input/InputContexts.js';
import CombatAirMotion, { JUMP_VARIANTS, JUMP_FRAME_DURATIONS } from '../../../resources/js/game/combat/CombatAirMotion.js';
import CombatSimulation from '../../../resources/js/game/combat/CombatSimulation.js';
import CombatReferenceAnimation, { prepareCombatReference } from '../../../resources/js/game/combat/CombatReferenceAnimation.js';
import { prepareDirectionalJump } from '../../../resources/js/game/combat/CombatDirectionalJump.js';
import { COMBAT_REFERENCE_PROFILES, COMBAT_REFERENCE_CHARACTERS, combatReferenceFiles, directionalJumpFiles } from '../../../resources/js/game/combat/CombatReferenceAssets.js';
import { combatInput, INPUT, LEGACY_COMBAT_RULES_VERSION, COMBAT_RULES_VERSION } from '../../../resources/js/game/combat/CombatRules.js';

const vector = (x, z) => ({ x, z, magnitude: Math.hypot(x, z) });
const up = x => readStick(x * 40, -40, 40, .1, 1);

test('upward edge is single-shot, uses hysteresis, captures direction and survives a completed flick', () => {
    for (const x of [-1, 0, 1]) {
        const edge = new AnalogJumpGesture();
        edge.update(up(x));
        assert.equal(Math.sign(edge.take(false).x) || 0, x);
        assert.deepEqual(edge.take(false), edge.take());
        for (let i = 0; i < 100; i++) { edge.update(up(x)); assert.equal(edge.take(), null); }
        edge.update(vector(.6, -.35));
        edge.update(up(-x));
        assert.equal(edge.take(), null);
        edge.update(vector(0, -.24));
        edge.update(up(-x));
        edge.reset({ preservePending: true });
        assert.equal(Math.sign(edge.take().x) || 0, -x || 0);
        edge.update(up(x));
        edge.reset();
        assert.equal(edge.take(), null);
    }
});

test('touch pointer release keeps a one-shot launch, cancellation and layout reset drop it', () => {
    const stick = Object.assign(Object.create(TouchStick.prototype), {
        value: vector(0, 0), gesture: { id: 1, x: 0, y: 0, radius: 40 }, upwardJump: new AnalogJumpGesture(),
        router: { context: INPUT_CONTEXTS.BOSS_ARENA, touchControls: { touchDeadZone: 10, touchSensitivity: 100 } },
        base: { classList: { remove() {} }, style: { setProperty() {}, removeProperty() {} } },
        knob: { style: { setProperty() {}, removeProperty() {} } }, zone: {},
    });
    const move = () => stick.move({ pointerId: 1, clientX: 40, clientY: -40, preventDefault() {} });
    move();
    stick.release({ pointerId: 1, type: 'pointerup' });
    assert.ok(stick.upwardJump.take().x > .35);
    assert.equal(stick.value.magnitude, 0);
    stick.gesture = { id: 1, x: 0, y: 0, radius: 40 };
    move();
    stick.release({ pointerId: 1, type: 'pointercancel' });
    assert.equal(stick.upwardJump.take(), null);
    stick.gesture = { id: 1, x: 0, y: 0, radius: 40, rotated: true };
    stick.move({ pointerId: 1, clientX: 40, clientY: -40, preventDefault() {} });
    assert.ok(stick.upwardJump.take().x < -.35);
});

test('gamepad stick and D-pad emit directional jump edges, no repeat after reconnect or context change', () => {
    const source = new GamepadSource();
    const pads = (x, z, pressed = []) => [{ connected: true, mapping: 'standard', index: 0, axes: [x, z],
        buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) }];
    for (const [x,z,buttons,bits] of [[0,-1,[],0], [.8,-.8,[],INPUT.right], [-.8,-.8,[],INPUT.left],
        [0,0,[12,14],INPUT.left], [0,0,[12,15],INPUT.right]]) {
        source.reset();
        source.poll(pads(0,0),'BOSS_ARENA');
        source.poll(pads(x,z,buttons),'BOSS_ARENA');
        const edge = source.upwardJump.take();
        assert.equal(combatInput({x:edge.x,jump:true}), bits | INPUT.jump);
        source.poll(pads(x,z,buttons),'BOSS_ARENA');
        assert.equal(source.upwardJump.take(),null);
        source.poll([], 'BOSS_ARENA');
        source.poll(pads(x,z,buttons),'BOSS_ARENA');
        assert.equal(source.upwardJump.take(),null);
        source.poll(pads(0,0),'BOSS_ARENA');
        source.poll(pads(x,z,buttons),'OPEN_WORLD');
        assert.equal(source.upwardJump.take(),null);
    }
});

test('router gives a completed diagonal gesture launch priority, consumes it once, and isolates world input', () => {
    const scoped = { value: vector(0,0), gesture: null, upwardJump: new AnalogJumpGesture(), reset() { this.upwardJump.reset(); } };
    const router = Object.assign(Object.create(InputRouter.prototype), {
        contextName: 'BOSS_ARENA', contexts: new Map(Object.entries(INPUT_CONTEXTS)),
        contextTouchSticks: new Map([['BOSS_ARENA',[scoped]]]), analog: vector(0,0),
        gamepad: new GamepadSource(), bindings:{context:(_, def)=>def}, held:new Set(),
        pressed:new Set(), released:new Set(), virtualHeld:new Set(), virtualPressed:new Set(),
        pointerHolds:new Map(), latchedHolds:new Map(), touchControls:{},
    });
    scoped.upwardJump.update(up(-1)); scoped.upwardJump.reset({preservePending:true});
    assert.equal(combatInput(router.snapshot({consumePresses:false})), INPUT.left | INPUT.jump);
    assert.equal(combatInput(router.snapshot()), INPUT.left | INPUT.jump);
    assert.equal(combatInput(router.snapshot()), 0);
    scoped.upwardJump.update(up(1)); router.clearTouch();
    assert.equal(combatInput(router.snapshot()), 0);
    router.pressed.add('arrowup');
    assert.equal(combatInput(router.snapshot()), INPUT.jump);
    router.contextName='OPEN_WORLD'; scoped.upwardJump.update(up(-1));
    assert.equal(router.snapshot().jump,false);
});

test('vertical and directional arcs use existing V1/V2 steps, freeze animation facing at takeoff and keep phase through reversals', () => {
    for (const version of [LEGACY_COMBAT_RULES_VERSION, COMBAT_RULES_VERSION]) {
        for (const [bits, variant, sign] of [[0,'vertical',0],[INPUT.right,'forward',1],[INPUT.left,'backward',-1]]) {
            const model = new CombatSimulation({ version, seed: 101, difficulty:'story' });
            const air = new CombatAirMotion();
            air.sync(model,[],0);
            const start = model.player.x, phases = new Set();
            let lastAge = -1;
            for (let tick=0; tick<32; tick++) {
                const command = bits | (tick===0?INPUT.jump:0);
                const events = model.step(command);
                const snapshot = JSON.stringify(model.player);
                const pose = air.sync(model,events,command);
                assert.equal(JSON.stringify(model.player),snapshot);
                assert.equal(pose.variant,variant);
                assert.equal(pose.facing,1);
                assert.ok(pose.age>lastAge); lastAge=pose.age; phases.add(pose.phase);
            }
            assert.deepEqual([...phases],['ascent','apex','descent']);
            assert.equal(Math.sign(model.player.x-start),sign);
            const events=model.step(0);
            assert.equal(air.sync(model,events,0),null);
        }
    }
    const model = new CombatSimulation({seed:7}); const air=new CombatAirMotion();
    air.sync(model,[],0);
    const first=air.sync(model,model.step(INPUT.jump|INPUT.right),INPUT.jump|INPUT.right);
    const next=air.sync(model,model.step(INPUT.left),INPUT.left);
    assert.equal(first.variant,'forward'); assert.equal(next.variant,'backward'); assert.ok(next.age>first.age);
});

const root = new URL('../../../public/', import.meta.url);
const bytes = path => readFileSync(new URL(path, root));
const json = path => JSON.parse(bytes(path));
const sha = buf => createHash('sha256').update(buf).digest('hex');
const imageStubs = atlas => Object.fromEntries(Object.entries(atlas.pages).map(([direction,page]) => [direction,{naturalWidth:page.width,naturalHeight:page.height}]));

test('each character and six profiles contain three distinct, source-bound clips for both facings', () => {
    for (const character of COMBAT_REFERENCE_CHARACTERS) for (const profile of COMBAT_REFERENCE_PROFILES) {
        const baseFiles=combatReferenceFiles(character,profile), baseManifest=json(baseFiles.manifest), baseAtlas=json(baseFiles.atlas);
        const base=prepareCombatReference(character,profile,baseManifest,baseAtlas,imageStubs(baseAtlas));
        const files=directionalJumpFiles(character,profile), manifest=json(files.manifest), atlas=json(files.atlas);
        assert.equal(manifest.profiles[profile],sha(bytes(files.atlas)));
        for(const [direction,page] of Object.entries(atlas.pages)) assert.equal(page.sha256,sha(bytes(files.pages[direction])));
        base.directionalJump=prepareDirectionalJump(base,manifest,atlas,imageStubs(atlas));
        for(const direction of ['left','right']){
            assert.deepEqual(Object.keys(base.directionalJump.clips[direction]),JUMP_VARIANTS);
            assert.equal(new Set(Object.values(manifest.clips[direction]).map(c=>c.contentHash)).size,3);
            assert.ok(Object.values(manifest.clips[direction]).every(c=>c.poseHashes.length===JUMP_FRAME_DURATIONS.length&&c.authoredKeyCount===5));
        }
        const bad=structuredClone(atlas);bad.pivot[0]++;
        assert.throws(()=>prepareDirectionalJump(base,manifest,bad,imageStubs(atlas)),/geometry/);
        for (const facing of [1, -1]) {
            for (const [relative, variant] of [[0, 'vertical'], [1, 'forward'], [-1, 'backward']]) {
                const animation = new CombatReferenceAnimation(base);
                const model = new CombatSimulation({ seed: 1, difficulty: 'story' });
                model.player.facing = facing;
                animation.sync(model, [], 0);
                const direction = facing === 1 ? 'right' : 'left';
                const seen = new Set();
                for (let tick = 0; tick < 32; tick++) {
                    const command = combatInput({ x: relative * facing, jump: tick === 0 });
                    animation.sync(model, model.step(command), command);
                    const sample = animation.sample();
                    assert.equal(sample.id, 'jump');
                    assert.equal(sample.variant, variant);
                    assert.equal(sample.direction, direction);
                    assert.equal(sample.image, base.directionalJump.images[direction]);
                    assert.equal(sample.rect, base.directionalJump.clips[direction][variant].frames[sample.frame]);
                    seen.add(sample.frame);
                }
                assert.equal(seen.size, JUMP_FRAME_DURATIONS.length);
                animation.sync(model, model.step(0), 0);
                assert.equal(animation.sample().id, 'landing');
                assert.equal(animation.air, null);
            }
        }
    }
});
