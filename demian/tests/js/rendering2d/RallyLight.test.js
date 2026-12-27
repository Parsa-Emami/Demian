import test from 'node:test';
import assert from 'node:assert/strict';
import { filmChannel, finishRally, paintMaterial, rallySky, lightShaft, sunGlow, contactShade, sparks } from '../../../resources/js/game/rendering2d/RallyLight.js';
import { relief, surfaceNormal } from '../../../resources/js/game/rendering2d/RallyMaterial.js';
import { setAllRallyEffects, setRallyEffect } from '../../../resources/js/game/rendering2d/RallySettings.js';

function recorder() {
    const images = [], calls = [], patterns = [];
    const ownerDocument = { createElement() {
        const image = { getContext: () => ({
            createImageData: (w,h) => ({ data: new Uint8ClampedArray(w*h*4) }),
            putImageData: frame => { image.data = frame.data; },
        }) };
        images.push(image);
        return image;
    } };
    const noop = () => {};
    return {
        canvas:{ ownerDocument }, images, calls, patterns, globalAlpha:1,
        save:noop, restore:noop, translate:noop, transform:noop, scale:noop, fillRect:noop,
        createPattern(image) { patterns.push(image); return image; },
        drawImage(...args) { calls.push(args); },
    };
}

test('displaced surfaces tile across negative world coordinates with unit wraparound normals', () => {
    for (const kind of ['wood','stone','ice','metal']) {
        for (let i=0;i<64;i++) {
            const h = relief(i/64,-.25,kind);
            assert.ok(h>=0 && h<=1);
            assert.equal(h,relief(i/64-1,.75,kind));
            const normal = surfaceNormal(kind,i,-1);
            assert.deepEqual(normal,surfaceNormal(kind,i+64,63));
            assert.ok(Math.abs(Math.hypot(...normal)-1)<1e-6 && normal[2]>0);
        }
    }
});

test('each surface caches a single pattern per context until its own finish changes', () => {
    const ctx = recorder();
    const draw = () => paintMaterial(ctx,0,0,640,360,{kind:'wood'});
    try {
        draw();
        setRallyEffect('shadows',false);
        draw();
        assert.equal(ctx.patterns.length,1);
        for (const key of ['normals','noise','roughness']) {
            setRallyEffect(key,false);
            draw();
        }
        assert.equal(ctx.patterns.length,3);
        assert.notDeepEqual(ctx.patterns[0].data,ctx.patterns[1].data);
        assert.notDeepEqual(ctx.patterns[1].data,ctx.patterns[2].data);
    } finally { setAllRallyEffects(true); }
});

test('all off skips texture allocation and drawing even without a browser', () => {
    const ctx = recorder();
    setAllRallyEffects(false);
    try {
        finishRally(ctx,500,700,1);
        rallySky(ctx,0,0,500,100);
        lightShaft(ctx,0,0,50,100,10);
        sunGlow(ctx,0,0,50,20,1);
        contactShade(ctx,0,0,12,16,1);
        sparks(ctx,0,0,10,1,1);
        paintMaterial(ctx,0,0,300,120);
        assert.equal(ctx.images.length+ctx.calls.length,0);
    } finally { setAllRallyEffects(true); }
});

test('filmic shoulder rolls off HDR highlights and draws only cached corners away from play', () => {
    assert.equal(filmChannel(-1),0);
    assert.ok(filmChannel(.5)<filmChannel(2) && filmChannel(2)<filmChannel(6));
    assert.ok(filmChannel(32)<=1);
    const ctx = recorder();
    const capture = (t,reduced) => {
        finishRally(ctx,1000,800,t,false,reduced,'high');
        return ctx.calls.splice(0).map(args=>args.slice(1));
    };
    const first = capture(0,false);
    assert.equal(first.length,4);
    assert.notDeepEqual(capture(.05,false),first);
    assert.deepEqual(capture(.05,true),first);
    assert.ok(first.every(([,,,,x,y,w,h])=> (x+w<=250 || x>=750) && (y+h<=200 || y>=600)));
    assert.equal(ctx.images.length,1);
    rallySky(ctx,0,0,360,182);
    rallySky(ctx,0,0,720,364);
    assert.equal(ctx.images.length,2);
    assert.ok(ctx.images[1].data.some(x=>x>200));
});
