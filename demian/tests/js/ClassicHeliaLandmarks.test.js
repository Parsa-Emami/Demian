import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { cuts } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';
import { subjects } from '../../tools/cast/subjects.mjs';
import { followsHelia } from '../../tools/cast/motion-family.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';

const fit = new URL('../../tools/cast/fit.mjs', import.meta.url).href;
const redirect = registerHooks({ resolve(id, context, next) {
    if (id === './HeliaJointFit.js' && context.parentURL?.includes('/game/rendering2d/')) {
        return { shortCircuit:true, url:fit };
    }
    return next(id, context);
} });
const { paintReference } = await import('../../tools/cast/pair.mjs');
const { samplePose } = await import('../../tools/cast/poses.mjs');
const { paint } = await import('../../tools/cast/paint.mjs');
redirect.deregister();

const motion = buildMotion();
const followers = subjects.filter(a => followsHelia(a.slug));
const noop = () => {};
const gradient = () => ({ addColorStop:noop });
const near = (a,b) => Math.abs(a-b) < 1e-8;

function trace(draw) {
    const parts = [];
    let depth = 0;
    const ctx = new Proxy({
        getTransform() { return {a:2,b:0,c:0,d:2}; },
        globalAlpha:1, createLinearGradient:gradient, createRadialGradient:gradient,
        save() {
            if (++depth <= 2) parts.push({});
        },
        restore() { depth--; },
        translate(x,y) {
            if (depth <= 2) parts.at(-1).point ??= [x,y];
        },
        scale(x,y) {
            if (depth <= 2) parts.at(-1).scale ??= [x,y];
        },
        rotate(angle) {
            if (depth === 2) parts.at(-1).angle ??= angle;
        },
        drawImage(image,x,y) {
            if (depth === 2 && y === 0) parts.at(-1).head = true;
        },
    }, { get:(obj,key) => obj[key] ?? noop });
    draw(ctx);
    assert.equal(depth,0);
    return parts;
}

function landmarks(parts, pose, actor) {
    const label = actor?.slug ?? 'helia';
    const at = ([x,y], filter = () => true) => {
        const part = parts.find(p => p.point && near(p.point[0],x) && near(p.point[1],y) && filter(p));
        assert.ok(part, label+' missing joint at '+[x,y]);
        return part;
    };
    const head = at(pose.collar,p => p.head);
    const wrists = pose.arms.map(row => at(row[4]));
    const ankles = pose.legs.map(row => at(row[4]));
    const torso = !actor ? at(pose.hip,p => p.angle === pose.angle) :
        at([pose.hip[0]+pose.axis*Math.sin(pose.angle),pose.hip[1]-pose.axis*Math.cos(pose.angle)],
            p => p.angle === pose.angle && near(p.scale?.[1],pose.axis/26));
    const joints = [head,torso,...wrists,...ankles];
    return {
        root:parts[0],
        headHeight:Math.round(head.scale[1]*(actor?.chin ?? cuts[pose.view].cy)*1e8),
        angles:joints.map(p => p.angle),
        grip:wrists.map(p => p.scale),
        order:joints.map(p => parts.indexOf(p)).map((index,_,all) => all.filter(n => n < index).length),
    };
}

test('cast draw calls follow Helia placement, pitch, grip and depth through eight-way strides, gestures and combat', t => {
    const original = globalThis.Path2D;
    globalThis.Path2D = class { constructor() { return new Proxy({}, { get:() => noop }); } };
    t.after(() => original ? globalThis.Path2D = original : delete globalThis.Path2D);
    const art = { naturalWidth:1920 };
    assert.equal(followers.length,27);
    for (const clip of [...motion.groups.world.clips,...motion.groups.combat.clips]) {
        const mid = Math.floor(clip.frames.length/2);
        const cycle = /^(walk|run|sprint|combat-walk|combat-run)$/.test(clip.name);
        const frames = cycle ? clip.frames.keys() : [mid];
        for (const frame of frames) {
            const pose = samplePose(motion,clip,frame);
            const reference = trace(ctx => paintReference(ctx,'helia',art,motion,clip,pose));
            const expected = landmarks(reference,pose);
            for (const actor of followers) {
                const parts = trace(ctx => paint(ctx,actor,{},pose));
                assert.deepEqual(landmarks(parts,pose,actor),expected,actor.slug+' '+pose.key);
            }
        }
    }
});
