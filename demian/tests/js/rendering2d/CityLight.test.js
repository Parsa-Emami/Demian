import test from 'node:test';
import assert from 'node:assert/strict';
import { lightTier, rainBehind } from '../../../resources/js/game/rendering2d/CityLight.js';
import { floorDetail } from '../../../resources/js/game/rendering2d/SurfaceContact.js';
import { inside, entranceWater, spillRadius, recordStep, splashSlots } from '../../../resources/js/game/shared/cafe/WetFloor.js';
import { emitHeliaContact } from '../../../resources/js/game/characters/motion/HeliaContactAudio.js';
import { runnerFoot, runnerPatch } from '../../../resources/js/game/games/dino-run/ArcadeLight.js';
import { runnerContact } from '../../../resources/js/game/games/dino-run/RunnerContact.js';
import CafeDriftRenderer from '../../../resources/js/game/games/cafe-drift/CafeDriftRenderer.js';
import StaticSceneCache from '../../../resources/js/game/rendering2d/StaticSceneCache.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';

function canvas() {
    const trace = [];
    const ctx = { trace, globalAlpha:1, createLinearGradient:()=>({addColorStop(){}}) };
    for (const op of ['save','restore','beginPath','rect','clip','moveTo','lineTo','fill','fillRect','ellipse','stroke',
        'drawImage','translate','scale','clearRect','arc','closePath','rotate']) ctx[op] = (...args) => trace.push([op,...args]);
    return ctx;
}

test('rain batches deterministic depths, clips to the window and stops completely with reduced motion', () => {
    const record = (quality,reduced=false) => {
        const ctx = canvas();
        rainBehind(ctx,12,16,480,230,4.2,reduced,quality);
        return ctx.trace;
    };
    const rich = record('high'), light = record('performance');
    assert.deepEqual(rich,record('high'));
    assert.equal(rich.filter(([op])=>op==='stroke').length,2);
    assert.deepEqual(rich.find(([op])=>op==='rect'),['rect',12,16,480,230]);
    assert.ok(rich.findIndex(([op])=>op==='clip') < rich.findIndex(([op])=>op==='stroke'));
    assert.ok(light.length>0 && light.length<rich.length);
    assert.deepEqual(record('high',true),[]);
    assert.equal(lightTier('performance'),true);
});

test('each fixed step is consumed once across 30 and 60 Hz renders including wet landings', () => {
    function replay(rate) {
        const worldLocomotion = {};
        const actor = {position:{x:.36,z:-4.68},animator:{worldLocomotion}};
        const audio = [];
        const context = {eventBus:{emit:(_,event)=>audio.push(event.kind)}};
        const steps = new Set();
        for (let i=0;i<120;i++) {
            actor.presentationTime=i/60;
            if (i===6 || i===35 || i===80 || i===100) {
                worldLocomotion.contact = {x:i===100 ? 14 : .45,z:-4.3,gait:i===6 ? 'walk' : 'run'};
            } else if (i%2===0) worldLocomotion.contact = null;
            emitHeliaContact(context,'open-world',actor,i<41 || i>=71,true,entranceWater);
            if (i%(60/rate)===0) for (const slot of splashSlots(actor) ?? []) {
                if (slot.time!==undefined) steps.add(slot.time);
            }
        }
        assert.equal(splashSlots(actor).length,3);
        assert.equal(splashSlots(actor)[2].strength,1);
        assert.deepEqual(audio,['walk','run','launch','land','run','run']);
        return [...steps];
    }
    assert.deepEqual(replay(30),replay(60));
    assert.deepEqual(replay(60),[6/60,35/60,71/60,80/60]);
});

test('wetness is determined at the planted foot with separate board spills and dry floor', () => {
    const spill = {x:9,z:0};
    assert.equal(inside(spill,9+spillRadius+.01,0),false);
    assert.equal(inside(spill,9+spillRadius-.01,0),true);
    const contact = {x:9,z:0};
    const actor = {position:{x:1,z:0},animator:{worldLocomotion:{contact}},presentationTime:1};
    for (const kind of ['idle','jump','slide','launch']) assert.equal(recordStep(actor,kind,[spill]),false);
    assert.equal(recordStep(actor,'run',entranceWater),false);
    assert.equal(recordStep(actor,'sprint',[spill]),true);
    assert.equal(recordStep(actor,'sprint',[spill]),false);
    assert.equal(recordStep(actor,'land',[spill]),false);
    assert.equal(splashSlots(actor)[0].x,9);
});

test('only the current pose is mirrored at a stationary ground line with a clipped, bounded buffer', () => {
    const ctx=canvas(),ink=canvas();
    ink.canvas = {getContext:()=>ink};
    ctx.canvas={ownerDocument:{createElement:()=>ink.canvas}};
    const camera=new PixelCamera2D({pixelsPerUnit:30});
    const pose={x:.4,z:-4.36};
    const screen=camera.worldToScreen(pose);
    const metrics={anchorX:screen.x,screen,bodyHeight:86,frameHeight:100,frameWidth:100,jumpHeight:0};
    const sprite={pose,metrics,frame:{}};
    const draws=[];
    const render=quality=>floorDetail(ctx,camera,{presentationTime:4},sprite,quality,false,entranceWater,t=>{
        assert.equal(t,ink);
        draws.push(metrics.jumpHeight);
    });
    render('high');
    metrics.jumpHeight = 1;
    render('balanced');
    render('performance');
    pose.x=9;
    render('high');
    assert.deepEqual(draws,[0,1]);
    assert.equal(ink.canvas.width*ink.canvas.height,160*96);
    assert.deepEqual(ctx.trace.filter(([op])=>op==='drawImage').map(args=>args[3]),[screen.y,screen.y]);
    assert.equal(ctx.trace.filter(([op])=>op==='clip').length,2);
    assert.equal(ctx.trace.filter(([op])=>op==='restore').length,2);
});

test('runner support follows the authored sole cycle and is absent on jump and gaps', () => {
    const ctx=canvas();
    for (const gait of ['run','sprint']) for (let i=0;i<32;i++) {
        const name = 'side_'+gait+'_e_'+String(i).padStart(2,'0');
        const foot=runnerFoot(name);
        assert.ok(Math.abs(foot)<.36);
        assert.equal(foot,-runnerFoot(name.replace('_e_','_w_')));
        assert.equal(runnerContact(name,false),0);
        const j=i%16;
        const sole=j>=11 && j<=13 ? 176 : j===10 || j===14 || (gait==='sprint' && j===9) ? 178 : 180;
        assert.ok(Math.abs((.94-runnerContact(name,true))*192-sole)<.00001);
        runnerPatch(ctx,{slug:'helia'},name,90,120,64,false);
    }
    assert.equal(ctx.trace.length,0);
    runnerPatch(ctx,{slug:'helia'},'side_slide_e_v169_001',90,120,64,true);
    const [,x,y]=ctx.trace.find(([op])=>op==='ellipse');
    assert.equal(y,120);
    assert.equal(x,90 - 8.5 * 64 / 192);
});

test('large smooth viewports retain moving overscan and cap static memory without resizing actors', () => {
    const layer={getContext:()=>({})};
    const cache=new StaticSceneCache(()=>{}, {canvasFactory:()=>layer,maxPixels:950000});
    const camera=new PixelCamera2D({viewportWidth:1800,viewportHeight:1100,pixelsPerUnit:44,pixelSnap:false});
    const ctx=canvas();
    for(let i=0;i<240;i++) {
        camera.position.z=(i<=120 ? i : 240-i)*.05;
        cache.draw(ctx,camera);
        const [, ,x,y,w,h]=ctx.trace.at(-1);
        assert.ok(x<=0 && y<=0 && w+x>=1800 && h+y>=1100);
        assert.ok(cache.stats().bytes<=950000*4);
        assert.equal(camera.pixelsPerUnit,44);
    }
    assert.ok(cache.stats().builds < 12);
    cache.dispose();
    assert.equal(cache.stats().bytes,0);
});

test('the Rush board reuses a native resolution crop with an even, bounded overscan', () => {
    const layer={getContext:()=>({})};
    const cache=new StaticSceneCache(()=>{}, {canvasFactory:()=>layer,maxPixels:1600000,maxPad:48});
    const camera=new PixelCamera2D({viewportWidth:780,viewportHeight:1688,pixelsPerUnit:32,pixelSnap:false});
    const ctx=canvas();
    camera.position={x:0,z:-29};
    for (let i=0;i<60;i++) cache.draw(ctx,camera,'rush');
    assert.deepEqual(ctx.trace.at(-1),['drawImage',layer,-48,-48,876,1784]);
    assert.deepEqual(cache.stats(),{builds:1,hits:59,bytes:876*1784*4});
    cache.draw(ctx,camera,'rush-reduced');
    assert.equal(cache.stats().builds,2);
    cache.dispose();
});

test('Drift caches the static terrace and compass separately, drops it on rotation and skips oversized buffers', () => {
    let size={width:780,height:1688};
    const renderer=new CafeDriftRenderer({resizeSmooth(){},logicalDimensions:()=>size});
    const ctx=canvas();
    const plate={getContext:()=>canvas()};
    let created=0;
    ctx.canvas={ownerDocument:{createElement:()=>created++ ? {getContext:()=>canvas()} : plate}};
    let paints=0;
    renderer.paintTerrace=()=>{paints++};
    renderer.resize();
    renderer.terraceLight(ctx,1);
    renderer.terraceLight(ctx,2);
    assert.equal(paints,1);
    assert.equal(created,2);
    assert.notEqual(renderer.rose,plate);
    assert.equal(ctx.trace.filter(([op,img])=>op==='drawImage' && img===plate).length,2);
    assert.equal(plate.width*plate.height,780*1688);
    size={width:1920,height:1080};
    renderer.resize();
    assert.equal(plate.width*plate.height,1);
    renderer.terraceLight(ctx,3);
    assert.equal(paints,2);
    assert.equal(renderer.plate,null);
    assert.ok(renderer.rose.width * renderer.rose.height < 200000);
});
