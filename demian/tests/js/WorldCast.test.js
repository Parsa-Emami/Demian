import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three/src/math/Vector3.js';
import { characterRosterSlugs } from '../../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { designs } from '../../resources/js/game/helia3d/WorldDesigns.js';
import { sculptHelia } from '../../resources/js/game/helia3d/HeliaSculpt.js';
import { HeliaRig, headingAngle } from '../../resources/js/game/helia3d/HeliaRig.js';
import { GroundPose, WorldCast, worldMode } from '../../resources/js/game/helia3d/WorldCast.js';
import SettingsStore from '../../resources/js/game/settings/SettingsStore.js';

test('Every world resident has independent material coordinates, with Helia on her approved separate sheet', () => {
    const roster = characterRosterSlugs(true);
    assert.deepEqual(new Set(roster),new Set(['helia',...Object.keys(designs)]));
    assert(characterRosterSlugs(false).every(s=>roster.includes(s)));
    const slots = new Set();
    for (const p of Object.values(designs)) {
        assert(!slots.has(p.slot));
        slots.add(p.slot);
        assert.equal(p.project(396),396);
        for (const detail of [false,true]) {
            const mesh = sculptHelia(detail,p);
            const { position, influence, shade, uv } = mesh.attributes;
            assert(mesh.index.count/3 <= (detail ? 36000 : 10000),p.slug);
            for (const attr of Object.values(mesh.attributes)) {
                assert.equal(attr.count,position.count);
                assert(attr.array.every(Number.isFinite));
            }
            assert(mesh.index.array.every(i=>i<position.count));
            const blends = new Set();
            let mapped = 0;
            for (let i=0;i<position.count;i++) {
                const a = influence.getX(i), b = influence.getY(i), t = influence.getZ(i);
                assert(p.skeleton[a] && p.skeleton[b] && t>=0 && t<=1);
                if (t>0 && t<1) blends.add(b);
                if (shade.getW(i)<=0) continue;
                assert.equal(Math.floor(uv.getX(i)*5),p.slot%5);
                assert.equal(Math.floor(uv.getY(i)*5),Math.floor(p.slot/5));
                mapped++;
            }
            assert(mapped>60);
            assert.deepEqual(blends,new Set([0,4,6,9,11]));
            mesh.dispose();
        }
    }
});

test('All grounded skeletons keep rigid hands, linked joints, planted soles and a seamless gait', () => {
    const a = new Vector3(), b = new Vector3();
    for (const p of Object.values(designs)) {
        const rig = new HeliaRig(p.skeleton);
        let start;
        for (let frame=0;frame<=96;frame++) {
            const phase = frame*Math.PI/48;
            const palette = rig.pose(phase,1,0,0,1,{grounded:true,stride:phase});
            if (frame===0) start = palette.slice();
            if (frame===96) assert(palette.every((v,i)=>Math.abs(v-start[i])<.0001));
            const floor = Math.min(palette[7*16+13],palette[12*16+13]);
            assert(Math.abs(floor)<.001,p.slug);
            for (const bone of rig.bones) {
                if (bone.parent<0) continue;
                a.setFromMatrixPosition(bone.world);
                b.setFromMatrixPosition(rig.bones[bone.parent].world);
                assert(Math.abs(a.distanceTo(b)-bone.offset.length())<1e-5,p.slug);
            }
            for (const id of [4,9]) for (const yaw of [0,Math.PI]) {
                const m = rig.bones[id].world;
                a.set(-6,-32,0).applyMatrix4(m);
                b.set(6,-32,0).applyMatrix4(m);
                const projected = Math.hypot((a.x-b.x)*Math.cos(yaw)+(a.z-b.z)*Math.sin(yaw),a.y-b.y);
                assert(projected>11 && projected<=12.00001,p.slug+' '+yaw);
            }
        }
    }
});

test('Grounded travel blends through turns, stops, jumps and reduced motion without restarting at north', () => {
    const pose = new GroundPose();
    const actor = { direction:'nw',state:'walk' };
    pose.step(actor,headingAngle,1/60,false,60);
    assert.equal(pose.yaw,headingAngle.nw);
    actor.direction = 'ne';
    for (const state of ['walk','run','sprint','jump','slide','wave','idle']) {
        actor.state = state;
        for (let i=0;i<45;i++) {
            const yaw = pose.yaw;
            pose.step(actor,headingAngle,1/60,false,60);
            assert(Math.abs(pose.yaw-yaw)<.5);
        }
    }
    assert(pose.travel<.01);
    assert(pose.step(actor,headingAngle,1/60,true,60));
    assert.equal(pose.stride,0);
    assert(!pose.step(actor,headingAngle,1/60,true,60));
});

test('Classic routing takes precedence over all legacy world settings and network profiles', () => {
    for (const worldCharacters of ['auto','on','classic',undefined]) {
        const storage = { getItem: () => JSON.stringify({worldCharacters}) };
        const settings = new SettingsStore({storage});
        for (const quality of ['high','balanced','performance','auto']) {
            settings.update({quality, worldCharacters:'on'});
            assert.equal(worldMode(settings.snapshot(),false),'classic');
            assert.equal(worldMode(settings.snapshot(),true),'classic');
            assert.equal(settings.snapshot().quality,quality);
        }
        settings.reset();
        assert.equal(worldMode(settings.snapshot(),false),'classic');
        settings.dispose();
    }
    assert.equal(worldMode({worldCharacters:'auto', quality:'high'},true),'classic');
    assert.equal(worldMode({worldCharacters:'auto', quality:'performance'},false),'classic');
});

test('Renderer stays lazy, skips runner assets and cancels pending initialization on exit', async () => {
    let calls=0, finish;
    const context = {settings:{snapshot:()=>({worldCharacters:'on'})},services:{loadHeliaSurface:()=>{
        calls++;
        return new Promise(resolve=>{finish=resolve;});
    }}};
    const cast = new WorldCast(context);
    const actor = {atlas:{meta:{slug:'mori',variant:'runner'}}};
    cast.begin(.016);
    cast.attach(actor,{metrics:{}},true,.016,false);
    assert.equal(calls,0);
    actor.atlas.meta.variant = 'lite';
    cast.attach(actor,{metrics:{}},true,.016,false);
    assert.equal(calls,1);
    cast.dispose();
    finish({});
    await Promise.resolve();
    assert.equal(cast.status,'idle');
    assert.equal(cast.surface,null);
});

test('Salon lamps fall off in world space with continuous bounded directions', async () => {
    const { characterLighting } = await import('../../resources/js/game/games/open-world/render/SalonFurnishings.js');
    for (const z of [-164,-97,-77,-29.4,-14.33]) {
        const left = characterLighting({x:-13,z}), right = characterLighting({x:13,z});
        assert(left.x<0 && right.x>0);
        assert(left.energy>.9 && right.energy>.9);
        assert(left.energy<=1 && right.energy<=1);
    }
    assert.equal(characterLighting({x:60,z:60}).energy,0);
});
