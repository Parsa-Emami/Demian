import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const [url, character, output] = process.argv.slice(2);
assert.ok(url && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(character), 'Usage: node tools/qa/check_sheet_routes.mjs URL SLUG [OUTPUT]');
const folder = resolve(output ?? 'docs/character-standards/sheet-reviews/' + character);
const read = path => JSON.parse(readFileSync(path));
const review = read(resolve(folder, 'review.json'));
const seal = read('docs/character-standards/acceptance/' + character + '.json');
const { artRevision, artSha256 } = review;
assert.equal(review.character, character);
assert.equal(artRevision, seal.artRevision);
const sheet = readFileSync(review.sheet.path);
assert.equal(createHash('sha256').update(sheet).digest('hex'), review.sheet.sha256);
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_CHROMIUM_PATH });
const images = [];
const reports = [];
const headings = ['s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se'];
const gaits = ['walk', 'run', 'sprint'];
const viewport = { width: 390, height: 844 };
try {
    for (const saveData of [false, true]) {
        const mode = saveData ? 'save-data' : 'normal';
        const page = await browser.newPage({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(flag => Object.defineProperty(navigator, 'connection', { value: { saveData: flag } }), saveData);
        await page.goto(url);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(async slug => {
            const app = window.demianGameApplication;
            await app.launchGame('open-world');
            await app.activeGame.characterManager.select('builtin-' + slug);
        }, character);
        await page.waitForFunction(slug => {
            const game = window.demianGameApplication.activeGame;
            const actor = game.characterManager.activeEntity;
            return game.firstFrameRendered && actor?.atlas?.meta?.slug === slug
                && actor.atlas.meta.classicRevision && actor.atlas.contours?.turnaround?.naturalWidth;
        }, character);
        await page.waitForTimeout(1000);
        const capture = await page.evaluate(({ headings, gaits }) => {
            const app = window.demianGameApplication;
            const game = app.activeGame;
            const world = game.pixelRenderer;
            const entity = game.characterManager.activeEntity;
            const renderer = game.context.renderer;
            const { x, z } = game.manifest.spawn;
            const { variant, imageRevision, classicRevision, artRevision } = entity.atlas.meta;
            const log = [];
            const canvas = document.createElement('canvas');
            const size = 184;
            canvas.width = headings.length * size;
            canvas.height = (gaits.length + 1) * size;
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingQuality = 'high';
            app.runtime.pause({ notifyGame: false });
            let actorMetrics;
            const original = world.queueCharacter;
            world.queueCharacter = function (...args) {
                const metrics = original.apply(this, args);
                if (args[0] === entity) actorMetrics = metrics;
                return metrics;
            };
            function sample(direction, gait, stop, input) {
                const expected = stop ? 'idle' : gait;
                const animator = entity.animator;
                let tick = 0;
                for (; tick < 90; tick++) {
                    game.fixedUpdate(1 / 60, input);
                    if (tick >= 12 && animator.animationName === expected && entity.direction === direction) break;
                }
                if (tick === 90) throw Error([direction, expected, entity.direction, animator.animationName].join('/'));
                actorMetrics = null;
                if (!game.renderScene({ alpha: 1, deltaTime: 1 / 60 }) || !actorMetrics) throw Error('Missing world draw');
                const { anchorX, anchorY, frameWidth, frameHeight } = actorMetrics;
                const label = direction + ' ' + (stop ? gait + ' stop' : gait);
                log.push([label, renderer.presentedFrames, app.sessionState, entity.direction,
                    animator.animationName, animator.currentFrameName(), frameHeight]);
                if (!stop || gait === 'walk') {
                    const row = stop ? 0 : 1 + gaits.indexOf(gait);
                    ctx.drawImage(renderer.canvas, anchorX - frameWidth / 2, anchorY - frameHeight * .94,
                        frameWidth, frameHeight, headings.indexOf(direction) * size, row * size, size, size);
                }
            }
            for (const gait of gaits) {
                for (const dir of headings) {
                    entity.position.x = x;
                    entity.position.z = z;
                    const dx = +dir.includes('e') - +dir.includes('w'), dz = +dir.includes('s') - +dir.includes('n');
                    const magnitude = (gait === 'run' ? .81 : 1) / Math.hypot(dx, dz);
                    sample(dir, gait, false, { x: dx * magnitude, z: dz * magnitude, run: gait !== 'walk' });
                    sample(dir, gait, true, { x: 0, z: 0, run: false });
                }
            }
            return { profile: variant, imageRevision, classicRevision, artRevision, saveData: navigator.connection.saveData,
                log, image: canvas.toDataURL(), renderFailures: game.renderFailureCount };
        }, { headings, gaits });
        const { image, ...data } = capture;
        assert.equal(data.imageRevision, seal.profiles[data.profile].imageSha256);
        assert.equal(data.artRevision, artRevision);
        assert.equal(data.saveData, saveData);
        assert.equal(data.renderFailures, 0);
        assert.equal(data.log.length, 48);
        assert.deepEqual(errors, []);
        images.push(image);
        reports.push({ character, artSha256, mode, browser: browser.version(), viewport, physicalDeviceMeasured: false, ...data, errors });
        await page.close();
    }
    const page = await browser.newPage();
    const comparison = await page.evaluate(async ({ images, headings, sheet, reports }) => {
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 1510;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#071227';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = 'high';
        const load = async src => {
            const image = new Image();
            image.src = src;
            await image.decode();
            return image;
        };
        const source = await load(sheet);
        ctx.drawImage(source, 0, 0, 720, source.height / source.width * 720);
        ctx.fillStyle = '#fff1cf';
        ctx.font = 'bold 36px sans-serif';
        ctx.fillText(reports[0].character.toUpperCase() + '   /   OPEN WORLD', 770, 100);
        ctx.font = '24px sans-serif';
        ctx.fillText('Classic artwork    •    ' + reports[0].classicRevision, 770, 155);
        ctx.fillText('Motion    •    ' + reports[0].artRevision, 770, 198);
        ctx.fillText('Rows    •    idle, walk, run, sprint', 770, 241);
        ctx.fillText('Both runs use 390 × 844 Chromium emulation', 770, 284);
        ctx.fillText('Each crop uses the same in-game frame bounds.', 770, 327);
        for (let i = 0; i < images.length; i++) {
            const report = reports[i];
            const y = 604 + 470 * i;
            ctx.fillStyle = '#fda4bd';
            ctx.fillText(report.mode.toUpperCase() + '    /    ' + report.profile, 28, y - 32);
            headings.forEach((dir, index) => ctx.fillText(dir.toUpperCase(), 443 + index * 149, y - 32));
            ctx.fillStyle = '#fff1cf';
            ['IDLE', 'WALK', 'RUN', 'SPRINT'].forEach((label, row) => ctx.fillText(label, 208, y + 59 + 100 * row));
            const motion = await load(images[i]);
            for (let col = 0; col < 8; col++) {
                for (let row = 0; row < 4; row++) {
                    ctx.drawImage(motion, col * 184, row * 184, 184, 184, 406 + col * 149, y + row * 100, 98, 98);
                }
            }
        }
        return canvas.toDataURL('image/webp', .95).split(',')[1];
    }, { images, headings, sheet: 'data:image/webp;base64,' + sheet.toString('base64'), reports });
    writeFileSync(resolve(folder, 'comparison.webp'), Buffer.from(comparison, 'base64'));
    for (const report of reports) {
        writeFileSync(resolve(folder, report.mode + '.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(character, report.mode, report.profile, report.log.length / 2, 'movement/stop pairs');
    }
} finally {
    await browser.close();
}
