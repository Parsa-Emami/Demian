import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { enter } from './enter-world.mjs';

const { values: { url, baseline, out } } = parseArgs({ options: {
    url: { type: 'string' }, baseline: { type: 'string' }, out: { type: 'string' },
} });
assert(url && baseline && out, 'Pass --url and --baseline for two local exports and --out for the JSON report');

function measure(candidate) {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const manager = game.characterManager;
    const hero = manager.activeEntity;
    const m = hero.animator;
    const renderer = game.pixelRenderer;
    const { queue } = renderer;
    const params = { characterManager: { activeEntity: hero, entities: new Map([['helia', hero]]) },
        discovery: game.discovery, environmentPractice: true };
    const headings = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
    const sequence = ['walk', 'run', 'sprint', 'walk', 'sprint', 'run', 'walk'];
    const poses = new Set(), checkpoints = [];
    let ticks = 0, stationaryPhase = 0, backwards = 0, overshoot = 0, peak = 0, contacts = 0, rendered = 0;
    let body;
    const add = queue.add;
    const canvas = document.createElement('canvas');
    const ink = canvas.getContext('2d', { willReadFrequently: true });
    function draw() {
        body = null;
        game.focusCharacter();
        if (!renderer.render(params) || !body?.silhouette || body.y !== hero.position.z) throw Error('Missing ground contact');
        const { left, top, right, bottom } = body.bounds;
        canvas.width = right - left;
        canvas.height = bottom - top;
        ink.translate(-left, -top);
        body.silhouette(ink);
        const pixels = ink.getImageData(0, 0, canvas.width, canvas.height).data;
        if (!pixels.some((v, i) => i % 4 === 3 && v > 128)) throw Error('Empty sprite');
        rendered++;
    }
    if (candidate && !m.worldLocomotion) throw Error('World locomotion is detached');
    hero.setMovementResolver(null);
    hero.velocity.set(0, 0);
    queue.add = function (item) {
        if (item.kind === 'player') body = item;
        return add.call(this, item);
    };
    try {
        for (const [index, heading] of headings.entries()) {
            const angle = index * Math.PI / 4;
            manager.setPosition({ x: -10 * Math.cos(angle), z: -12 - 10 * Math.sin(angle) });
            for (const gait of sequence) {
                const magnitude = gait === 'run' ? .74 : 1;
                const input = { x: magnitude * Math.cos(angle), z: magnitude * Math.sin(angle), run: gait !== 'walk' };
                for (let i = 0; i < 36; i++) {
                    const phase = m.locomotionPhase;
                    hero.update(1 / 60, input);
                    ticks++;
                    const difference = m.locomotionPhase - phase;
                    const advance = difference - Math.round(difference);
                    peak = Math.max(peak, advance);
                    if (Math.abs(advance) < 1e-8) stationaryPhase++;
                    if (advance < -1e-8) backwards++;
                    if (advance > 1.55 / 60 + 1e-8) overshoot++;
                    if (candidate) {
                        if (m.worldLocomotion.contact) contacts++;
                        if (!hero.atlas.frames[m.sample(.5).frameName]) throw Error('Missing intermediate frame');
                        if (i === 5 || i === 35) draw();
                    }
                }
                if (candidate && (hero.direction !== heading || m.animationName !== gait ||
                    !m.animation.framesByDirection[heading].includes(m.currentFrameName()))) throw Error(heading + '/' + gait);
                poses.add(m.animationName + '/' + hero.direction);
                checkpoints.push([hero.position.x, hero.position.z, hero.state]);
            }
        }
    } finally {
        queue.add = add;
    }
    if (app.runtime.errorCounts.size) throw Error('Runtime error');
    return { ticks, stationaryPhase, backwards, overshoot, peak, checkpoints, ...(candidate ? { contacts, rendered, poses: poses.size } : {}) };
}

const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--disable-gpu', '--disable-dev-shm-usage'] });
async function sample(site, width, height, mobile, reduced, candidate) {
    const { version, sourceCommit } = await (await fetch(new URL('release-version.json', site))).json();
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile,
        deviceScaleFactor: mobile ? 2 : 1, reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    try {
        const actor = await enter(page, mobile, site);
        const data = await page.evaluate(measure, candidate);
        assert.equal(actor.revision, '16.18');
        assert.equal(actor.reduced, reduced);
        assert.deepEqual(errors, []);
        return { version, sourceCommit, width, height, actor, ...data };
    } finally {
        await page.close();
    }
}

try {
    const { checkpoints, ...before } = await sample(baseline, 1280, 720, false, false, false);
    const after = [];
    for (const layout of [[1280, 720, false, false], [390, 844, true, false], [844, 390, true, true]]) {
        const { checkpoints: actual, ...report } = await sample(url, ...layout, true);
        assert.deepEqual(actual, checkpoints);
        assert.equal(report.poses, 24);
        assert.equal(report.stationaryPhase, 0);
        assert.equal(report.backwards, 0);
        assert.equal(report.overshoot, 0);
        assert.ok(report.contacts > 60);
        assert.equal(report.rendered, 112);
        after.push(report);
    }
    const report = { browser: browser.version(), checkpoints: checkpoints.length, before, after };
    await writeFile(out, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
} finally {
    await browser.close();
}
