import test from 'node:test';
import assert from 'node:assert/strict';
import StaticSceneCache from '../../../resources/js/game/rendering2d/StaticSceneCache.js';
import PixelCamera2D from '../../../resources/js/game/rendering2d/PixelCamera2D.js';

test('static scene draws once, survives camera movement, and rebuilds at cache edges and atmosphere changes', () => {
    let paints = 0, copies = 0;
    const canvas = { width: 0, height: 0, getContext: () => ({}) };
    const cache = new StaticSceneCache(() => { paints++; }, { canvasFactory: () => canvas });
    const camera = new PixelCamera2D({ viewportWidth: 390, viewportHeight: 844, pixelsPerUnit: 24 });
    const ctx = { drawImage: () => { copies++; } };
    for (let i = 0; i < 60; i++) cache.draw(ctx, camera);
    assert.equal(paints, 1); assert.equal(copies, 60);
    camera.position.x += 1; cache.draw(ctx, camera); assert.equal(paints, 1);
    camera.position.x += 5; cache.draw(ctx, camera); assert.equal(paints, 2);
    cache.draw(ctx, camera, 'night'); assert.equal(paints, 3);
    camera.pixelsPerUnit = 12; cache.draw(ctx, camera, 'night'); assert.equal(paints, 4);
    assert.ok(cache.stats().bytes <= 8800000);
    cache.dispose(); assert.equal(cache.stats().bytes, 0); assert.equal(canvas.width, 1);
});

test('static scene memory remains bounded at the maximum renderer viewport', () => {
    const canvas = { width: 0, height: 0, getContext: () => ({}) };
    const cache = new StaticSceneCache(() => {}, { canvasFactory: () => canvas });
    cache.draw({ drawImage() {} }, new PixelCamera2D({ viewportWidth: 1250, viewportHeight: 1000 }));
    assert.ok(cache.stats().bytes <= 8800000);
});

test('smooth follow keeps static pixels on an integer grid while exposing both axes of a diagonal', () => {
    const shifts = [], clips = [], blits = [];
    let depth = 0, resets = 0, paints = 0;
    const ink = {
        save() { depth++; }, restore() { depth--; },
        reset() { resets++; },
        drawImage(input, x, y) {
            assert.equal(input, canvas);
            assert.equal(this.globalCompositeOperation, 'copy');
            assert.equal(this.imageSmoothingEnabled, false);
            shifts.push([x,y]);
        },
        rect(...args) { clips.push(args); }, clip() {}, beginPath() {}, clearRect() {},
    };
    const canvas = { width:0, height:0, getContext:() => ink };
    const camera = new PixelCamera2D({ viewportWidth:390, viewportHeight:844, pixelsPerUnit:24, pixelSnap:false });
    const cache = new StaticSceneCache(() => { paints++; }, {canvasFactory:() => canvas});
    const ctx = { drawImage(source, x, y) { blits.push([x,y]); } };
    const step = (key = 'salon', reuse = true) => {
        cache.draw(ctx,camera,key,reuse);
        assert.equal(depth,0);
    };
    step();
    const first = cache.pose;
    camera.position.x += 5.37;
    camera.position.z -= 4.28;
    step();
    const [[dx,dy]] = shifts;
    assert.ok(Number.isInteger(dx) && dx < 0 && Number.isInteger(dy) && dy > 0);
    assert.deepEqual(clips,[[canvas.width+dx,0,-dx,canvas.height],[0,0,canvas.width,dy]]);
    assert.ok(Math.abs((cache.pose.x-first.x)*24+dx) < 1e-8);
    assert.ok(Math.abs((cache.pose.z-first.z)*24+dy) < 1e-8);
    assert.ok(Math.abs(blits[1][0]-blits[0][0]+dx+5.37*24) < 1e-8);
    step();
    assert.equal(paints,2);
    assert.equal(cache.hits,1);
    camera.position.x -= 6;
    step();
    assert.ok(shifts[1][0]>0);
    step('night');
    camera.pixelsPerUnit = 32;
    step('night');
    camera.position.z += 40;
    step('night');
    camera.position.x += 7;
    step('night',false);
    assert.equal(resets,4);
    assert.equal(shifts.length,2);
    assert.equal(cache.stats().bytes,canvas.width*canvas.height*4);
});
