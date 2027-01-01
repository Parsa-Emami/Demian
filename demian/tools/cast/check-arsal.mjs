import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { heliaFamily } from './motion-family.mjs';
import { classicRunnerPose } from '../../resources/js/game/characters/motion/ClassicRunnerMotion.js';
import { fitHeliaRunner } from '../../resources/js/game/characters/motion/HeliaRunnerFit.js';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { nextRunnerEncounter } from '../../resources/js/game/games/dino-run/RunnerUltimateCourse.js';

const overhead = nextRunnerEncounter(177, () => .5);
assert.equal(overhead.kind, 'overhead');

function observeSprites() {
    const heads = new WeakMap(), cuffs = new WeakMap();
    window.arsalProbe = { heads, cuffs };
    for (const kind of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
        if (!kind) continue;
        const proto = kind.prototype, draw = proto.drawImage, clear = proto.clearRect;
        proto.drawImage = function (image, ...args) {
            if (args.length === 8 && image?.naturalWidth === 1344 && image.naturalHeight === 208)
                heads.set(this.canvas, new URL(image.src).pathname);
            if (args.length === 8 && image?.naturalWidth === 1920 && image.naturalHeight === 800)
                heads.set(this.canvas, 'helia');
            return draw.call(this, image, ...args);
        };
        proto.clearRect = function (...args) {
            heads.delete(this.canvas);
            cuffs.delete(this.canvas);
            return clear.apply(this, args);
        };
        for (const method of ['stroke', 'fill']) {
            const paint = proto[method];
            proto[method] = function (...args) {
                if (this.canvas.width === 320 && this[method + 'Style'] === '#ffe09b') {
                    const details = cuffs.get(this.canvas) ?? { stroke:0, fill:0 };
                    details[method]++;
                    cuffs.set(this.canvas, details);
                }
                return paint.apply(this, args);
            };
        }
    }
}

async function play({ look, overhead, caspian, save }) {
    const app = window.demianGameApplication, game = app.activeGame;
    const { heads, cuffs } = window.arsalProbe;
    const { metrics } = window.demianPreview;
    app.runtime.pause({ notifyGame:false });
    await game.startSession({ seed:271 });
    game.resize();
    const { avatar, model, context:{ renderer } } = game;
    if (avatar.slug !== 'helia' || game.environment.reducedMotion !== save) throw Error('Wrong rig or motion preset');
    model.course = [overhead];
    model.nextEncounter = Infinity;
    const trace = [], frames = new Map();
    const surfaces = new Map([renderer.context2d, renderer.stagingContext, renderer.bufferContext]
        .filter(Boolean).map(ctx => [ctx, ctx.drawImage]));
    let draw;
    for (const [ctx, raw] of surfaces) ctx.drawImage = function (image, ...args) {
        raw.call(this, image, ...args);
        const sheet = image === game.caspian?.active?.sheets[1];
        if (sheet || heads.has(image)) draw = { image, sheet, args, matrix:this.getTransform() };
    };
    try {
        for (let tick = 1; tick <= 246; tick++) {
            game.fixedUpdate(1/60, { jump:tick === 1, duck:tick >= 91 && tick <= 92 || tick >= 146 && tick <= 207 });
            if (model.tick !== tick || model.status !== 'running') throw Error('Stopped on tick ' + tick);
            const phase = avatar.animator.animationName, name = game.runnerFrameAt(1);
            trace.push({ tick, phase, name, mid:game.runnerFrameAt(.5), bounds:model.playerBounds(),
                surface:model.body.surface, y:model.y, vy:model.vy, duck:model.duck,
                depth:game.slideDepth, score:model.score, passed:model.passed });
            const recovered = tick === 104 || tick === 219;
            if (!recovered && (!phase.startsWith('slide') || frames.has(name))) continue;
            if (!model.grounded || model.y !== 0) throw Error('Ungrounded slide on tick ' + tick);
            const before = metrics.runner;
            draw = null;
            game.render(1);
            if (!draw || !!game.caspian?.active !== caspian) throw Error('Missing runner on ' + name);
            const { image, sheet, args, matrix } = draw;
            if (look === 'arsal' && (heads.get(image) !== '/ensemble/arsal.webp'
                || metrics.runner !== before + 1 || metrics.last.key !== name)) throw Error('Wrong Arsal draw on ' + name);
            const cuff = cuffs.get(image);
            if (recovered) {
                if (cuff) throw Error('Slide accent did not clear on ' + name);
                continue;
            }
            const [x, y, w, h] = args.slice(-4);
            const crop = avatar.atlas.frames[name];
            const bottom = look === 'arsal' ? .94 : sheet ? 90/96 : (90-crop.trim.y)/crop.h;
            const floor = matrix.transformPoint({ x:x+w/2, y:y+h*bottom }).y;
            if (Math.abs(floor - game.ground) > .003) throw Error('Off floor ' + name + ' ' + (floor-game.ground));
            const soles = [];
            if (look === 'arsal') {
                const { width, height } = image;
                const row = Math.round(height * .94) - 1;
                const pixels = image.getContext('2d').getImageData(0,row,width,1).data;
                for (let x=0; x<width; x++) {
                    if (pixels[x*4+3] >= 128) soles.push((x + .5 - width/2) * 160 / width);
                }
            }
            frames.set(name, { name, phase, cuff, soles });
        }
    } finally {
        for (const [ctx, raw] of surfaces) ctx.drawImage = raw;
    }
    return { trace, frames:[...frames.values()] };
}

async function capture(browser, url, look, { mobile, caspian, save }) {
    const page = await browser.newPage({
        viewport:mobile ? { width:390, height:844 } : { width:1440, height:900 },
        isMobile:mobile, hasTouch:mobile, deviceScaleFactor:1, serviceWorkers:'block',
        reducedMotion:save ? 'reduce' : 'no-preference'
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.addInitScript(observeSprites);
        if (save) await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value:{ saveData:true } }));
        await page.goto(url + (process.argv.includes('--lobby') ? '/' : '/play.html') + '?measure=1&look=' + look + (save || caspian ? '' : '#runner=classic'));
        await page.waitForFunction(id => document.documentElement.dataset.lookReady === id
            && window.demianGameApplication?.sessionState === 'menu', look);
        assert.equal(await page.evaluate(() => window.demianPreview.look), look);
        await page.evaluate(() => window.demianGameApplication.launchGame('dino-run', { seed:271 }));
        await page.waitForFunction(wasm => {
            const g = window.demianGameApplication.activeGame;
            return g.avatar?.atlas?.classicRunner?.naturalWidth === 1920 && (!wasm || g.caspian?.active);
        }, caspian);
        const result = await page.evaluate(play, { look, overhead, caspian, save });
        assert.deepEqual(errors, []);
        return result;
    } finally { await page.close(); }
}

function verify({ trace, frames }, reference) {
    assert.deepEqual(trace, reference.trace);
    const transitions = trace.filter((step, i) => step.phase !== trace[i-1]?.phase && step.tick >= 91);
    assert.deepEqual(transitions.map(({ tick, phase }) => [tick, phase]), [
        [91, 'slide-enter'], [93, 'slide-exit-1'], [104, 'run'],
        [146, 'slide-enter'], [154, 'slide'], [208, 'slide-exit-3'], [219, 'run']
    ]);
    assert.equal(trace.at(-1).passed, 1);
    assert.ok(trace[176].bounds.h < trace.at(-1).bounds.h);
    assert.equal(trace.at(-1).depth, 0);
    for (const { name, soles } of frames) {
        const { legs } = fitHeliaRunner(classicRunnerPose(name), name);
        const [, , , , [x], pitch] = legs[0];
        const angle = pitch / 1000;
        const heel = x - 5.4 * Math.cos(angle) - 6.85 * Math.sin(angle);
        assert.ok(soles.some(px => Math.abs(px - heel) <= 1), 'Missing heel contact on ' + name);
    }
    const held = frames.filter(row => row.phase === 'slide');
    assert.equal(held.length, 8);
    for (const { name, cuff } of held) {
        assert.ok(cuff?.fill && cuff.stroke >= 2, 'Missing Arsal cuff, salute or glasses on ' + name);
    }
    assert.ok(!reference.frames.some(row => row.cuff), 'Arsal artwork leaked into Helia');
}

async function gallery(browser, url) {
    const page = await browser.newPage({ reducedMotion:'reduce', serviceWorkers:'block' });
    try {
        await page.addInitScript(observeSprites);
        await page.goto(url + '/cast.html?pose=slide#arsal');
        await page.waitForSelector('#stage[aria-busy=false]');
        assert.equal(await page.locator('#action').inputValue(), 'slide');
        assert.equal(await page.locator('#cast [aria-pressed=true]').getAttribute('data-slug'), 'arsal');
        const result = await page.evaluate(async () => {
            const el = id => document.getElementById(id);
            const checks = [];
            const slugs = [...el('cast').children].map(button => button.dataset.slug).sort();
            const availability = [...el('cast').children].filter(button => {
                button.click();
                return !el('signature').hidden;
            }).map(button => button.dataset.slug);
            el('cast').querySelector('[data-slug=arsal]').click();
            for (const still of [true, false]) {
                if (el('still').checked !== still) el('still').click();
                for (const action of ['slide', 'run']) {
                    el('action').value = action;
                    el('action').dispatchEvent(new Event('change'));
                    for (const direction of ['e', 'w']) {
                        el('direction').value = direction;
                        el('direction').dispatchEvent(new Event('change'));
                        if (el('direction').value !== direction) throw Error('Missing facing ' + direction);
                        for (let i=0; i<(action === 'slide' ? 8 : 1); i++) {
                            el('seek').value = i;
                            el('seek').dispatchEvent(new Event('input'));
                            await el('family-open').onclick();
                            const tiles = [...el('sheet').querySelectorAll('[data-slug]')];
                            const marked = tiles.filter(tile => window.arsalProbe.cuffs.has(tile.querySelector('canvas')));
                            checks.push({ action, slugs:tiles.map(tile => tile.dataset.slug).sort(), marked:marked.map(tile => tile.dataset.slug) });
                            el('family-close').click();
                        }
                    }
                }
            }
            el('signature').click();
            return { checks, slugs, availability, action:el('action').value, facing:el('direction').value };
        });
        assert.deepEqual(result.availability, ['arsal']);
        assert.deepEqual(result.slugs, [...heliaFamily].sort());
        assert.equal(result.action, 'slide');
        assert.equal(result.facing, 'w');
        for (const { action, slugs, marked } of result.checks) {
            assert.deepEqual(slugs, result.slugs);
            assert.deepEqual(marked, action === 'slide' ? ['arsal'] : []);
        }
        console.log(result.checks.length, 'group sheets with isolated Arsal signature');
    } finally { await page.close(); }
}

const root = process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../../playable');
const server = serveLoadingSite(resolve(root));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
    const url = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({ executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE });
    try {
        await gallery(browser, url);
        for (const mobile of [false, true]) for (const mode of ['classic', 'caspian', ...(mobile ? ['save'] : [])]) {
            const view = { mobile, caspian:mode === 'caspian', save:mode === 'save' };
            const reference = await capture(browser, url, 'helia', view);
            const arsal = await capture(browser, url, 'arsal', view);
            verify(arsal, reference);
            console.log(mobile ? 'phone' : 'desktop', mode, arsal.trace.length, 'ticks,', arsal.frames.length, 'matched draws');
        }
    } finally { await browser.close(); }
} finally { server.close(); }
