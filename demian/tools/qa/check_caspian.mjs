import { observeRunnerHeads, eyeCenters } from './observe_runner_heads.mjs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';
import { requestWorkerFromPage } from '../../tests/js/helpers/PwaWorkerClient.js';
import { RUNNER_CONFIG } from '../../resources/js/game/games/dino-run/DinoRunModel.js';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { CLASSIC_PRACTICE_CAST } from '../../resources/js/game/characters/ReleaseCast.js';
import { encounterInput } from '../../resources/js/game/games/dino-run/RunnerUltimateCourse.js';
import Runner from '../../resources/js/game/games/dino-run/RunnerUltimateModel.js';
import manifest from '../../resources/game/caspian.json' with { type: 'json' };

const higgsfield = process.argv.includes('--higgsfield');
const suffix = higgsfield ? '/?cast=higgsfield' : '';
const activeArt = { ...manifest.art, ...manifest.classic };
const out = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? 'storage/app/qa', 'caspian');
await mkdir(out, { recursive: true });
const model = new Runner(271);
const inputs = [];
for (let tick = 1; tick <= 650; tick++) {
    const e = model.course.findLast(e => e.anchor <= tick + 18);
    const input = e ? encounterInput(e, tick, e.witnessOffset) : { jump: tick === 1 };
    model.step(1 / 60, input);
    inputs.push([input, model.score, model.y]);
}

const site = resolve(process.env.DEMIAN_QA_SITE ?? '_site');
const server = serveLoadingSite(site);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;

async function session(browser, mobile, slug, mode) {
    const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        deviceScaleFactor: mobile ? 2 : 1, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
    const errors = [], requests = [];
    page.on('pageerror', e => {
        if (mode === 'broken' && e.message.includes('/' + manifest.art.scene.path)
            && e.message.includes('due to access control checks')) return;
        errors.push(e.message);
    });
    page.on('request', r => { if (r.url().includes('/caspian-v1/')) requests.push(r.url()); });
    try {
        await page.addInitScript(({slug, mode}) => {
            localStorage.setItem('demian.character.slug.v1', slug);
            if (mode === 'save') Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
        }, {slug, mode});
        await page.addInitScript(observeRunnerHeads, eyeCenters[slug]);
        if (mode === 'broken') await page.route('**/caspian-v1/*.wasm', r => r.fulfill({ body: 'invalid' }));
        await page.goto(origin + suffix);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        assert.equal(requests.length, 0);
        await page.evaluate(() => window.demianGameApplication.launchGame('dino-run', { seed: 271 }));
        await page.waitForFunction(id => window.demianGameApplication.activeGame?.avatar?.slug === id, slug);
        if (mode !== 'save') await page.waitForFunction(() => {
            const c = window.demianGameApplication.activeGame.caspian;
            return Boolean(c?.active || c?.failure);
        }, null, {timeout: 12000});
        const data = await page.evaluate(async ({inputs, mode, playerX}) => {
            const app = window.demianGameApplication, g = app.activeGame;
            app.runtime.pause({notifyGame:false});
            await g.startSession({seed:271});
            if (mode === 'broken' && !g.caspian?.failure) throw Error('Invalid module accepted');
            if (mode === 'normal' && !g.caspian?.active) throw Error(g.caspian?.failure ?? 'Scene missing');
            const frames = new Set(), states = new Set();
            const { context2d, stagingContext, bufferContext } = g.context.renderer;
            const contexts = new Map([context2d, stagingContext, bufferContext]
                .filter(Boolean).map(ctx => [ctx, ctx.drawImage]));
            let crop, transform, livePose;
            for (const [ctx, draw] of contexts) ctx.drawImage = function (image, ...args) {
                const layers = g.caspian?.active?.sheets;
                if (image === layers?.[1]) {
                    crop = args;
                    transform = this.getTransform();
                }
                if (layers && !layers.includes(image) && window.runnerHeads.has(image)) livePose = true;
                draw.call(this, image, ...args);
            };
            for (const [i, [input, score, y]] of inputs.entries()) {
                g.fixedUpdate(1/60, input);
                if (g.model.score !== score || g.model.tick !== i+1 || Math.abs(g.model.y-y)>1e-8) throw Error('Game changed on tick ' + i);
                const name = g.runnerFrameAt(1);
                const sample = g.avatar.animator.sample(1);
                const action = g.avatar.animator.animationName;
                const sliding = action === 'slide-enter' || action.startsWith('slide-exit');
                if (sliding && !g.environment.reducedMotion) {
                    const { animations, motion } = g.avatar.atlas;
                    const entry = animations['slide-enter'].framesByDirection.e.indexOf(sample.frameName);
                    const clip = action === 'slide-enter' ? motion.slideExitClips[entry] : action;
                    const arc = animations[clip]?.framesByDirection.e;
                    if (arc?.length !== 10) throw Error('Missing slide arc for ' + sample.frameName);
                    const row = arc.indexOf(name);
                    if (row < 0 || (g.slideDepth <= .5 && row < 5) || (g.slideDepth > .5 && row >= 5)) {
                        throw Error('Abrupt slide ' + name + ' at ' + g.slideDepth + ' on ' + clip);
                    }
                } else if (name !== sample.frameName && (name !== sample.nextFrameName || sample.progress < .5)) {
                    throw Error('Unrelated runner exposure ' + name + ' for ' + sample.frameName);
                }
                if (frames.has(name) && i !== inputs.length-1) continue;
                frames.add(name);
                crop = null;
                livePose = false;
                g.render(1);
                const r = g.context.renderer;
                const direct = r.canPresentDirect && r.presentationMode === 'smooth'
                    && r.logicalWidth === r.canvas.width && r.logicalHeight === r.canvas.height;
                if ((r.bufferCanvas === r.canvas) !== direct) throw Error('Wrong runner canvas');
                if (mode === 'normal') {
                    const state = g.caspian.active;
                    if (!state || state.avatar !== g.avatar) throw Error(g.caspian.failure ?? 'Wrong character');
                    const slot = state.indices.get(name);
                    if (slot !== undefined) {
                        if (g.caspian.lastFrame !== slot || !crop) throw Error('Unmatched pose '+name);
                        const [u,v,w,h,x,y,sw,sh] = crop;
                        const phase = (slot - 14) % 16;
                        const moving = slot >= 14 && slot < 78;
                        const sole = moving && phase >= 11 && phase <= 13 ? 176 :
                            moving && (phase === 10 || phase === 14 || (phase === 9 && slot >= 46)) ? 178 : 180;
                        const pivot = g.avatar.slug === 'helia' && g.model.grounded ? sole / 192 : .94;
                        const travel = g.environment.cinema && !g.environment.reducedMotion
                            ? Math.floor(Math.min(g.height * .045, g.scale * 26)) : 0;
                        const progress = Math.min(1, Math.max(0, (g.model.y - 18) / 204));
                        const lift = travel * progress * progress * (3 - 2 * progress);
                        const contact = transform.transformPoint({ x: x + sw * .5, y: y + sh * pivot });
                        if (Math.abs(transform.a - g.scale) > .0001 || Math.abs(transform.d - g.scale) > .0001
                            || transform.b !== 0 || transform.c !== 0
                            || Math.abs(contact.x - g.shift - playerX * g.scale) > .003
                            || Math.abs(contact.y - g.ground - lift + g.model.y * g.scale) > .003) {
                            throw Error('Wrong projected runner contact ' + name);
                        }
                        if (u !== slot%14*192 || v !== Math.floor(slot/14)*192 || w !== 192 || h !== 192
                            || Math.abs(sw-state.size)>.001 || sw !== sh || Math.abs(x+sw*.5-playerX)>.001
                            || Math.abs(y+sh*pivot-(g.ground+travel)/g.scale+g.model.y)>.001) throw Error('Wrong runner crop or pivot '+name);
                    } else if (!livePose || crop || g.caspian.lastFrame !== -1) {
                        throw Error('Missing live transition '+name);
                    }
                    states.add(g.avatar.animator.animationName);
                }
            }
            for (const [ctx, draw] of contexts) ctx.drawImage = draw;
            g.updateHud();
            return { score:g.model.score, count:frames.size, states:[...states], active:Boolean(g.caspian?.active) };
        }, {inputs,mode,playerX:RUNNER_CONFIG.playerX});
        assert.equal(data.active,mode === 'normal');
        if (mode === 'save') assert.equal(requests.length,0);
        if (mode === 'normal') {
            assert.ok(requests.some(url => url.endsWith(activeArt[slug].path)));
            assert.ok(!requests.some(url => url.endsWith(manifest.art[slug].path)));
            assert.ok(!requests.some(url => CLASSIC_PRACTICE_CAST.some(id => id!==slug && url.endsWith(activeArt[id].path))));
            for (const clip of ['run','sprint','slide','jump']) assert.ok(data.states.includes(clip),clip);
            const key = [browser.browserType().name(), mobile?'phone':'desktop', slug].join('-');
            await page.screenshot({path:resolve(out,key+'.png')});
            await page.evaluate(() => {
                const g = window.demianGameApplication.activeGame;
                g.environment.reducedMotion = true;
                g.render(1);
                if (g.caspian.lastFrame !== -1 || !g.caspian.active) throw Error('Reduced motion failed');
                g.environment.reducedMotion = false;
                g.caspian.active.sheets[0]=null;
                g.render(1);
                if (!g.caspian.failure || g.caspian.active) throw Error('No fallback after drawing failure');
            });
        }
        assert.deepEqual(errors,[]);
        console.log(browser.browserType().name(), mobile?'phone':'desktop', slug, mode, data.count, data.score);
    } finally { await page.close(); }
}

async function offline(browser) {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors = [], served = new Set();
    const source = serveLoadingSite(site);
    source.listen(0,'127.0.0.1');
    await once(source,'listening');
    page.on('pageerror', e => errors.push(e.message));
    try {
        await page.goto('http://127.0.0.1:'+source.address().port+suffix);
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        const installed = await requestWorkerFromPage(page,'DEMIAN_PACK_DOWNLOAD','dino-run');
        assert.equal(installed.games['dino-run'],true);
        const closed = once(source,'close');
        source.close();
        source.closeAllConnections();
        await closed;
        assert.equal(source.listening,false);
        await page.context().setOffline(true);
        page.on('response', r => {
            if (r.ok() && r.fromServiceWorker()) served.add(new URL(r.url()).pathname.slice(1));
        });
        const navigation = await page.reload();
        assert.ok(navigation?.ok() && navigation.fromServiceWorker(), 'Offline shell missing');
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(() => window.demianGameApplication.launchGame('dino-run',{seed:271}));
        for (const slug of CLASSIC_PRACTICE_CAST) {
            await page.evaluate(async id => {
                const app = window.demianGameApplication, g = app.activeGame;
                app.runtime.pause({notifyGame:false});
                await g.startSession({seed:271});
                await g.selectCharacter(id);
            },slug);
            await page.waitForFunction(id => window.demianGameApplication.activeGame.caspian?.active?.avatar.slug === id, slug);
            await page.evaluate(async ({inputs, slug}) => {
                const g = window.demianGameApplication.activeGame;
                await g.startSession({seed:271});
                for (const [input, score, y] of inputs) {
                    g.fixedUpdate(1/60, input);
                    if (g.model.score !== score || Math.abs(g.model.y - y) > 1e-8) throw Error('Offline input mismatch');
                }
                if (g.avatar.slug !== slug || 'replay' in g || 'playback' in g) throw Error('Expected live offline character');
                g.render(1);
                if (g.caspian.lastFrame < 0 || !g.caspian.active) throw Error('Offline scene unavailable');
            },{inputs,slug});
        }
        await page.evaluate(async () => {
            const g = window.demianGameApplication.activeGame;
            await g.startSession({seed:271});
            if (g.model.tick !== 0 || g.model.score !== 0 || g.model.status !== 'ready') throw Error('Offline reset failed');
            g.fixedUpdate(1/60,{jump:true});
            g.render(1);
            if (g.model.y <= 0 || g.caspian?.active?.avatar !== g.avatar) throw Error('Offline live jump failed');
        });
        for (const {path} of Object.values(activeArt)) {
            assert.ok(served.has(path),'Missing service worker response for '+path);
        }
        assert.deepEqual(errors,[]);
        console.log('Offline Caspian, character switching and live restart passed');
    } finally {
        if (source.listening) source.close();
        await page.close();
    }
}

try {
    for (const engine of process.argv.includes('--webkit') ? [chromium,webkit] : [chromium]) {
        const browser = await engine.launch(engine===chromium?{executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE}:{});
        try {
            for (const mobile of [false,true]) for (const slug of CLASSIC_PRACTICE_CAST) await session(browser,mobile,slug,'normal');
            await session(browser,true,'helia','broken');
            await session(browser,true,'hannaneh','save');
            if (engine === chromium) await offline(browser);
        } finally { await browser.close(); }
    }
} finally { server.close(); }
