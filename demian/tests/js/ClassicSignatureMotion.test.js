import test from 'node:test';
import assert from 'node:assert/strict';
import { fitHeliaRunner } from '../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { leftWrist } from '../../resources/js/game/rendering2d/ClassicDetails.js';
import { heliaMen } from '../../tools/cast/motion-family.mjs';
import { paint } from '../../tools/cast/paint.mjs';
import { silhouettes } from '../../tools/cast/silhouettes.mjs';
import { samplePose } from '../../tools/cast/poses.mjs';
import { subjects } from '../../tools/cast/subjects.mjs';
import { buildMotion } from '../../tools/cast/timeline.mjs';

const motion = buildMotion();
const actors = heliaMen.map(slug => subjects.find(a => a.slug === slug));
const wingLining = { mojtaba:'#e72649', amirreza:'#f9edda', uzudi:'#3e3449' };
const costume = {
    mojtaba:['#fff3dc','#ff5213'], rez:['#b38b69'], sinoo:['#f69748a1','#ffe340'],
    matin:['#dcd3c6','#2c222de0'], pezhman:['#fff3dc','#584337'], arsal:['#681d27'],
    amin:['#07988d','#dcd3c6'], amirreza:['#2851ae','#fffcf0'], hossein:['#ffdfb6','#ddcbbd'],
    iman:['#bc2934'], mori:['#fff3dc','#e6c19a80'], sadro:['#ddd7d2'], uzudi:['#6e432d','#514855'],
};
const noop = () => {};
const gradient = () => ({ addColorStop:noop });
const pointKey = (x,y) => x.toFixed(6)+','+y.toFixed(6);

function render(actor, pose) {
    const marks = new Map();
    const faces = [];
    let depth = 0;
    let joint;
    function record(color) {
        if (typeof color !== 'string') return;
        if (!marks.has(color)) marks.set(color,[]);
        marks.get(color).push(joint);
    }
    const ctx = new Proxy({
        globalAlpha:1, createLinearGradient:gradient, createRadialGradient:gradient,
        getTransform:() => ({a:2,b:0,c:0,d:2}),
        save() { if (++depth === 2) joint = null; },
        restore() { depth--; },
        translate(x,y) { if (depth === 2) joint ??= pointKey(x,y); },
        fill() { record(this.fillStyle); },
        fillText(text) { record(text); },
        stroke() { record(this.strokeStyle); },
        clip() { if (depth === 2) record('clip'); },
        drawImage(image,...region) { faces.push([image,...region]); },
    }, { get:(obj,key) => obj[key] ?? noop });
    paint(ctx,actor,actor.source,pose);
    assert.equal(depth,0);
    assert.deepEqual(faces,[['tools/cast/heads/'+actor.slug+'.webp',pose.facing*168,0,168,208,0,0,168,208]]);
    return color => marks.get(color) ?? [];
}

function mockPaths(t) {
    const original = globalThis.Path2D;
    globalThis.Path2D = class { constructor() { return new Proxy({}, { get:() => noop }); } };
    t.after(() => original ? globalThis.Path2D = original : delete globalThis.Path2D);
}

test('the front stride keeps each costume and eyewear highlight', t => {
    mockPaths(t);
    assert.deepEqual(Object.keys(costume).sort(),[...heliaMen].sort());
    const clip = motion.groups.world.clips.find(c => c.name === 'run' && c.direction === 's');
    const pose = samplePose(motion,clip,Math.floor(clip.frames.length/4));
    for (const actor of actors) {
        const marks = render(actor,pose);
        for (const color of costume[actor.slug]) assert.ok(marks(color).length,actor.slug+' '+color);
    }
});

test('the 13 men keep their turnaround cells, wearable details, wing roots and fire at the fitted joints', t => {
    mockPaths(t);
    const watches = new Set(['mojtaba','matin','amin','amirreza','iman']);
    const tattoos = new Set(['matin','pezhman','uzudi']);
    const actions = {
        world:['idle','walk','run','jump','hard-landing'],
        combat:['combat-run','light-1','jump-attack','defeat'],
        runner:['run','sprint','slide','hard-landing'],
    };
    for (const [group,names] of Object.entries(actions)) {
        for (const clip of motion.groups[group].clips.filter(c => names.includes(c.name))) {
            const index = clip.name === 'hard-landing' ? 1 : Math.floor(clip.frames.length/2);
            const pose = samplePose(motion,clip,index);
            const p = fitHeliaRunner(pose);
            const sin = Math.sin(p.angle), cos = Math.cos(p.angle);
            const [x,y] = p.runner ? p.collar : [p.hip[0]+p.axis*sin,p.hip[1]-p.axis*cos];
            const offset = p.view === 'e' ? 7 : p.view.length === 2 ? 4 : 0;
            const wing = pointKey(x-6*sin-offset*cos,y+6*cos-offset*sin);
            const hands = p.arms.map(row => pointKey(...row[4])).sort();
            for (const actor of actors) {
                const marks = render(actor,pose);
                const id = actor.slug+' '+pose.key;
                const lining = wingLining[actor.slug];
                if (lining) assert.deepEqual(marks(lining),[wing,wing],id);
                if (actor.slug === 'sinoo') assert.deepEqual(marks('#ffe340').sort(),hands,id);
                if (actor.slug === 'sinoo' || actor.slug === 'uzudi') {
                    assert.ok(marks('clip').every(point => !hands.includes(point)),id);
                }
                assert.equal(marks('#2c222de0').length > 0,tattoos.has(actor.slug),id);
                if (actor.slug === 'pezhman') {
                    assert.deepEqual(marks(p.rear ? '#725549' : '#584337'),Array(p.rear ? 1 : 2).fill(pointKey(x,y)),id);
                }
                const watch = marks('#b08e6d');
                assert.equal(watch.length,Number(watches.has(actor.slug)),id);
                if (watch.length && !p.runner) {
                    const arm = p.arms.find(row => leftWrist(p,row));
                    assert.equal(watch[0],pointKey(...arm[4]),id);
                }
            }
        }
    }
});

test('each supporting silhouette follows both ankle pivots in all eight headings, runner and combat', t => {
    mockPaths(t);
    assert.deepEqual(Object.keys(silhouettes).sort(),subjects.map(a => a.slug).sort());
    const variants = new Set(Object.values(silhouettes).map(cut => JSON.stringify(cut)));
    assert.equal(variants.size,subjects.length);
    const details = {
        zohre:['#ea4565'], negar:['#fedc52'], dandelox:['#c7937552'], hanna:['#cfadc13c'],
        elaheh:['#dbb5afae'], marjan:['#f8e6bf'], mobina:['MEOW!','CATS','SQUAD','#99aac6'],
        tiam:['DEMIAN','#24102cc0'], setayesh:['DEMIAN'], darya:['DEMIAN'],
        ainaz:['#f3ddb7'], yalda:['Club','Sports','#ccb6a4a8'], kiana:['#774557'], mohana:['#dcd3c6','#f4dfc8'],
        hossein:['#a39fa5ae'], uzudi:['FEAR OF GOD'], amin:['#077364'], iman:['#b99b77'],
    };
    for (const [name,group] of Object.entries(motion.groups)) {
        const clips = group.clips.filter(c => c.name === (name==='combat'?'combat-run':'run') || (name==='world'&&c.name==='idle'));
        assert.ok(clips.length);
        if (name==='world') assert.equal(new Set(clips.map(c => c.direction)).size,8);
        for (const clip of clips) {
            const pose = samplePose(motion,clip,Math.floor(clip.frames.length/4));
            const p = fitHeliaRunner(pose);
            for (const actor of subjects) {
                const marks = render(actor,pose);
                const cut = silhouettes[actor.slug];
                const id = actor.slug+' '+pose.key;
                for (const leg of p.legs) {
                    assert.ok(marks(p.rear?'#140f19':cut.trim).includes(pointKey(...leg[4])),id+' ankle');
                }
                if (clip.name==='idle' && clip.direction==='s') for (const mark of details[actor.slug] ?? []) {
                    assert.ok(marks(mark).length,id+' '+mark);
                }
                if (clip.name==='idle' && clip.direction==='n' && actor.slug==='dandelox') {
                    assert.ok(marks('#d7a38255').length>=2,id+' brocade');
                }
            }
        }
    }
});
