import assert from 'node:assert/strict';
import { runnerContact } from '../../resources/js/game/games/dino-run/RunnerContact.js';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';
import { CLASSIC_PRACTICE_CAST, LEAD } from '../../resources/js/game/characters/ReleaseCast.js';
import { serveLoadingSite } from '../check_loading_budget.mjs';

const eyeCenters = { helia: [161, 184.5], hannaneh: [142, 168] };

function observeRunnerHeads([eyeX, eyeY]) {
    const heads = new WeakMap();
    window.runnerHeads = heads;
    for (const kind of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
        if (!kind) continue;
        const draw = kind.prototype.drawImage;
        kind.prototype.drawImage = function (image, ...args) {
            if (image?.naturalWidth === 1920 && image.naturalHeight === 800 && args.length === 8 && args[0] % 384 === 0) {
                const { a, b, c, d, e, f } = this.getTransform();
                const [u, v, w, h, x, y, dw, dh] = args;
                const px = x + dw * eyeX / w, py = y + dh * (eyeY - v) / h;
                heads.set(this.canvas, { view: u / 384, facing: Math.sign(a), pitch: Math.atan2(b * Math.sign(a), Math.abs(a)),
                    eyeX: a * px + c * py + e, eyeY: b * px + d * py + f });
            }
            return draw.call(this, image, ...args);
        };
    }
}

async function sampleRun() {
    const app = window.demianGameApplication, game = app.activeGame;
    app.runtime.pause({ notifyGame: false });
    await game.startSession({ seed: 271 });
    const { avatar, model, context } = game;
    const ctx = context.renderer.bufferContext;
    const raw = ctx.drawImage, trace = [], samples = {}, actions = new Set(['run', 'jump', 'slide', 'sprint']);
    let draw, sprint;
    model.course = [];
    model.nextEncounter = Infinity;
    ctx.drawImage = function (image, ...args) {
        raw.call(this, image, ...args);
        if (args.length === 4) draw = { image, args, matrix: this.getTransform(), smoothing: this.imageSmoothingEnabled };
    };
    try {
        for (let i = 0; i < 2500; i++) {
            game.fixedUpdate(1 / 60, {
                jump: i === 0 || i === 170, jumpHeld: i < 20 || (i >= 170 && i < 199), duck: i >= 255 && i < 325,
            });
            if (model.status !== 'running') throw Error('Runner stopped on tick ' + i);
            const tag = avatar.animator.animationName, logical = avatar.animator.sample(1).frameName;
            const name = game.runnerFrameAt(1);
            if (avatar.slug !== 'helia' && name !== logical) throw Error('Unexpected companion pose');
            trace.push([model.tick, model.y, model.distance, avatar.state, tag, logical, model.playerBounds()]);
            if (tag === 'sprint') sprint ??= i;
            if (i > sprint + 110) break;
            if (!actions.has(tag) || samples[name]) continue;
            draw = null;
            game.render(1);
            if (!draw) throw Error('No runner draw for ' + name);
            const { image, args: [dx, dy, w, h], matrix, smoothing } = draw;
            const head = window.runnerHeads.get(image);
            if (!head) throw Error('Missing head transform for ' + name);
            const frame = avatar.atlas.frames[name], crop = avatar.slug === 'helia';
            const cell = crop ? 96 * w / frame.w : w;
            const x = dx - (crop ? frame.trim.x * cell / 96 : 0);
            const y = dy - (crop ? frame.trim.y * cell / 96 : 0);
            if (Math.abs(x + cell * .5) > .00001 || Math.abs(y + cell * .94) > .00001) throw Error('Runner pivot drift ' + name);
            samples[name] = { tag, ...head, smoothing, grounded: model.grounded,
                gazeX: (dx - x + w * head.eyeX / image.width) * 96 / cell,
                gazeY: (dy - y + h * head.eyeY / image.height) * 96 / cell,
                width: cell, height: crop ? 96 * h / frame.h : h,
                x: matrix.e, y: matrix.f + model.y * game.scale * matrix.d, sx: matrix.a, sy: matrix.d };
        }
    } finally {
        ctx.drawImage = raw;
    }
    return { trace, samples };
}

async function capture(browser, url, slug, mobile) {
    const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        deviceScaleFactor: mobile ? 2 : 1, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
        await page.addInitScript(id => localStorage.setItem('demian.character.slug.v1', id), slug);
        assert.ok(eyeCenters[slug], 'Register the eye center in the three-quarter slot for ' + slug);
        await page.addInitScript(observeRunnerHeads, eyeCenters[slug]);
        await page.goto(url + '#runner=classic');
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(() => window.demianGameApplication.launchGame('dino-run', { seed: 271 }));
        await page.waitForFunction(id => {
            const avatar = window.demianGameApplication.activeGame?.avatar;
            return avatar?.slug === id && avatar.atlas?.classicRunner?.naturalWidth === 1920;
        }, slug);
        assert.equal(await page.locator('[data-cast-choice],meta[name="demian-cast"]').count(), 0);
        assert.ok(!await page.evaluate(() => performance.getEntriesByType('resource')
            .some(r => /\/caspian\/(helia|hannaneh)\//.test(r.name))));
        const result = await page.evaluate(sampleRun);
        assert.deepEqual(errors, []);
        return result;
    } finally {
        await page.close();
    }
}

function compare(reference, candidate) {
    assert.deepEqual(candidate.trace, reference.trace);
    assert.deepEqual(Object.keys(candidate.samples).sort(), Object.keys(reference.samples).sort());
    const totals = {};
    for (const [name, expected] of Object.entries(reference.samples)) {
        const sample = candidate.samples[name];
        totals[sample.tag] = (totals[sample.tag] ?? 0) + 1;
        assert.equal(sample.grounded, expected.grounded);
        const offset = runnerContact(name, expected.grounded) * expected.height * expected.sy;
        assert.ok(offset >= 0 && offset <= expected.height * expected.sy * .024);
        assert.ok(Math.abs(expected.y - offset - sample.y) < .0001, name + ' ground contact');
        assert.equal(sample.view, expected.view, name);
        assert.equal(sample.facing, expected.facing, name);
        assert.equal(sample.smoothing, expected.smoothing, name);
        for (const key of ['pitch', 'gazeX', 'gazeY', 'width', 'height', 'x', 'sx', 'sy']) {
            assert.ok(Math.abs(sample[key] - expected[key]) < .00001, name + ' ' + key);
        }
    }
    assert.deepEqual(totals, { run: 32, sprint: 32, slide: 8, jump: 7 });
}

const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE ?? '_site'));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
    const url = 'http://127.0.0.1:' + server.address().port + (process.argv.includes('--higgsfield') ? '/?cast=higgsfield' : '');
    for (const engine of process.argv.includes('--webkit') ? [chromium, webkit] : [chromium]) {
        const browser = await engine.launch(engine === chromium ? { executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE } : {});
        try {
            for (const mobile of [true, false]) {
                const reference = await capture(browser, url, LEAD, mobile);
                for (const slug of CLASSIC_PRACTICE_CAST.filter(id => id !== LEAD)) {
                    const candidate = await capture(browser, url, slug, mobile);
                    compare(reference, candidate);
                    console.log(engine.name(), mobile ? 'phone' : 'desktop', slug, candidate.trace.length, 'ticks,',
                        Object.keys(candidate.samples).length, 'matched draws');
                }
            }
        } finally {
            await browser.close();
        }
    }
} finally {
    server.close();
}
