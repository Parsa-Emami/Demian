import test from 'node:test';
import assert from 'node:assert/strict';
import CafeDriftRenderer from '../../../resources/js/game/games/cafe-drift/CafeDriftRenderer.js';
import { DRIFT } from '../../../resources/js/game/games/cafe-drift/CafeDriftModel.js';
import { LOOKAHEAD, mirrorSpan, reflect, roadProgress } from '../../../resources/js/game/games/cafe-drift/TerraceLight.js';
import TrayWake from '../../../resources/js/game/games/cafe-drift/TrayWake.js';
import { setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

function setup(width, height) {
    const view = new CafeDriftRenderer({
        resizeSmooth() {},
        logicalDimensions: () => ({width, height}),
        quality: {quality:'high'},
    });
    view.resize();
    view.terrace = { naturalWidth: 1024, naturalHeight: 768, complete:true };
    return view;
}

function pen() {
    const ctx = { log:[], globalAlpha:1, createLinearGradient:()=>({addColorStop(){}}) };
    for (const name of ['save','restore','beginPath','fill','clip','rect','fillRect','ellipse','moveTo','lineTo',
        'drawImage','translate','scale','stroke','arc','rotate','closePath']) {
        ctx[name] = (...args) => ctx.log.push([name,...args]);
    }
    return ctx;
}

test('the wet section enters at the horizon, crosses the tray with the gates and leaves onscreen targets fixed', () => {
    assert.equal(roadProgress(LOOKAHEAD),0);
    assert.equal(roadProgress(0),1);
    for (const [width,height] of [[320,568],[844,390],[1440,900]]) {
        const view = setup(width,height);
        const first = 720 - 28;
        assert.equal(mirrorSpan(view,first-LOOKAHEAD),null);
        for (const phase of [.25,.5,.75,1]) {
            const remaining = LOOKAHEAD*(1-phase);
            const patch = mirrorSpan(view,first-remaining);
            const projected = view.project(0,patch.end);
            assert.equal(projected.y,view.project(0,roadProgress(remaining)).y);
            assert.ok(projected.y <= view.playerY);
        }
        assert.equal(mirrorSpan(view,first+224).start,1);
        assert.equal(mirrorSpan(view,first+330),null);
        for (const lane of DRIFT.lanes) {
            assert.equal(view.target(view.project(lane,1).x/width)+0,lane/DRIFT.targetUnit);
        }
        view.surface.quality.quality = 'performance';
        assert.equal(mirrorSpan(view,first),null);
    }
});

test('reflected geometry is clipped to the visible surface beneath its contact point', t => {
    t.after(() => setRallyEffect('reflection',true));
    const view = setup(390,844);
    const ctx = pen();
    view.mirror = mirrorSpan(view,55);
    let count = 0;
    for (const y of [view.horizon-1, view.playerY, view.height+1]) reflect(ctx,view,y,()=>count++);
    assert.equal(count,1);
    assert.deepEqual(ctx.log.find(([op])=>op==='rect'),['rect',0,view.playerY,390,844-view.playerY]);
    assert.ok(ctx.log.some(([op,x,y])=>op==='scale' && x===1 && y<0));
    setRallyEffect('reflection',false);
    assert.equal(mirrorSpan(view,55),null);
});

test('the terrace and mirror discard stale sky and material state, resize safely and cap mirror memory', t => {
    t.after(()=>setRallyEffect('sky',true));
    const view = setup(1440,900);
    const ctx = pen();
    ctx.canvas = { ownerDocument: { createElement:()=>({getContext:()=>pen()}) } };
    view.paintTerrace = () => {};
    const draw = () => {
        view.mirror = mirrorSpan(view,45);
        view.terraceLight(ctx,45);
    };
    draw();
    const mirror = view.reflection, plate = view.plate, rose = view.rose;
    assert.ok(rose.width * rose.height < 200000);
    assert.ok(mirror.width * mirror.height <= 1010000 && mirror.width === view.width);
    draw();
    assert.equal(view.reflection,mirror);
    assert.equal(view.plate,plate);
    assert.equal(view.rose,rose);
    setRallyEffect('sky',false);
    draw();
    assert.equal(mirror.width * mirror.height,1);
    assert.equal(plate.width * plate.height,1);
    assert.equal(rose.width * rose.height,1);
    assert.notEqual(view.reflection,mirror);
    view.releaseBackdrop();
    assert.equal(view.reflection,null);
    assert.equal(view.plate,null);
    assert.equal(view.rose,null);
});

test('steering spray derives from bounded fixed-tick history and clears on restart', t => {
    t.after(()=>setRallyEffect('particles',true));
    const view = setup(390,844);
    const wake = new TrayWake();
    const sample = (tick, velocity) => wake.record(Object.freeze({x:0,velocity,tick}));
    const drops = (time, hit=null) => {
        const ctx = pen();
        wake.paint(ctx,view,time,hit);
        return ctx.log.filter(([name])=>name==='ellipse');
    };
    for (let tick = 1; tick<=100; tick++) sample(tick,0);
    const calm = drops(100);
    for (let tick = 101; tick<=124; tick++) sample(tick,DRIFT.maxSpeed);
    const run = drops(124);
    assert.ok(run.length>calm.length);
    assert.deepEqual(run,drops(124));
    const impact = drops(124,{kind:'hit',tick:119});
    assert.ok(impact.length>run.length && impact.length<=60);
    assert.equal(drops(0).length,0);
    assert.equal(drops(DRIFT.ticks).length,0);
    view.surface.quality.quality='performance';
    assert.ok(drops(124).length<run.length);
    setRallyEffect('particles',false);
    assert.equal(drops(124).length,0);
    setRallyEffect('particles',true);
    sample(1,0);
    assert.equal(wake.count,1);
    assert.equal(drops(1).length,0);
});

test('pause preserves the last exposure and reduced motion clears the mirror, streaks and spray', () => {
    const view = setup(390,844);
    const ctx = pen();
    const model = Object.freeze({tick:83,index:0,gates:[]});
    const clocks = [];
    view.surface.beginFrame = () => ctx;
    view.surface.present = () => {};
    view.backdrop = (_,clock) => clocks.push(clock);
    view.drawTray = () => {};
    view.wake.paint = (_,__,clock) => clocks.push(clock);
    view.render(model,.5,null,false);
    const span = {...view.mirror};
    view.render(model,.5,null,false);
    assert.deepEqual(view.mirror,span);
    view.reflection = {width:390,height:523};
    const old = view.reflection;
    view.render(model,.5,null,true);
    assert.equal(view.mirror,null);
    assert.equal(view.reflection,null);
    assert.equal(old.width * old.height,1);
    assert.deepEqual(clocks,[82.5,82.5,82.5,82.5,0,0]);
});
