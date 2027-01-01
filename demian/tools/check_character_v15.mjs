import { releaseCastForMarkup } from '../resources/js/game/characters/ReleaseCast.js';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import {
    DARYA_ART_PREVIEW, DARYA_ART_REVISION, DARYA_SELECTION_PORTRAIT,
    characterAssetDirectory, characterPackVersion, characterReferenceBodyHeightRatio,
} from '../resources/js/game/characters/CharacterVisualContract.js';
import { characterManifestEntry, HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW, heliaProfileRevision } from '../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { PRACTICE_CHARACTERS, practiceCharacterMeta } from '../resources/js/game/characters/manifests/PracticeCharacterRoster.js';
import { requestWorkerFromPage } from '../tests/js/helpers/PwaWorkerClient.js';

import { arenaCases, runnerCases } from './qa/cqa02_scenarios.mjs';
import { HELIA_CLASSIC_INTEGRITY } from '../resources/js/game/characters/HeliaStarlight.js';
import { trackHeliaCrops } from './qa/track_helia_crops.mjs';
import { checkAcceleration, checkWeightedJumps } from './qa/helia_acceleration.mjs';

const character = process.argv[2] ?? 'arsal';
const negar = characterManifestEntry('negar');
const practiceCandidate = PRACTICE_CHARACTERS.find(({ slug }) => slug === character);
const candidate = practiceCandidate ?? (character === negar.slug ? negar : null);
assert.ok(candidate || ['arsal', 'darya', 'uzudi', 'helia'].includes(character));
const arsalCandidate = character === 'arsal' && process.env.DEMIAN_QA_ARSAL_V16 === 'true';
const dedicatedRunner = character !== 'arsal' || arsalCandidate;
const checksLowSlide = character !== 'arsal';
const checksAirAndSlideExtension = candidate || ['darya', 'helia'].includes(character);
const checksRunnerAir = checksAirAndSlideExtension || arsalCandidate;
const project = resolve(import.meta.dirname, '..');
const playable = resolve(process.env.DEMIAN_QA_SITE ?? resolve(project, '../playable'));
const index = await readFile(resolve(playable, 'index.html'), 'utf8');
const cast = releaseCastForMarkup(index);
const expectedCards = cast.map(slug => 'builtin-' + slug);
if (index.includes('data-cast-entry')) expectedCards.push('builtin-arsal');
if (practiceCandidate) assert.ok(index.includes(practiceCharacterMeta(practiceCandidate)));
const daryaCandidate = character === 'darya' && index.includes(DARYA_ART_PREVIEW);
if (character === 'darya' && process.env.DEMIAN_QA_REQUIRE_DARYA_PREVIEW === 'true') {
    assert.ok(daryaCandidate, 'Darya practice release must select the expected candidate revision');
}
const packVersion = arsalCandidate ? 16 : characterPackVersion(character, daryaCandidate, Boolean(practiceCandidate));
const pagesPreview = character === 'helia' ? index
    .match(/<meta name="demian-helia-preview" content="([a-z0-9.-]+)">/)?.[1] : undefined;
const candidateRevision = character === 'helia'
    ? process.env.DEMIAN_QA_HELIA_ART_REVISION ?? pagesPreview
    : candidate ? candidate.artRevision : arsalCandidate ? process.env.DEMIAN_QA_ARSAL_ART_REVISION ?? '16.0'
        : daryaCandidate ? DARYA_ART_REVISION : undefined;
const mojtaba = character === 'mojtaba' && candidateRevision === HELIA_GOLDEN_PREVIEW;
const legacyHelia = character === 'helia' && candidateRevision === '16.4';
const unifiedHelia = mojtaba || character === 'helia' && [HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(candidateRevision);
const actionVersion = unifiedHelia ? 'v' + candidateRevision.replace('.', '') : 'v166';
const rigHelia = character === 'helia' && candidateRevision === HELIA_RIG_PREVIEW;
const starlight = character === 'helia' && index.includes('name="demian-helia-presentation" content="16.19"');
const dedicatedArena = rigHelia || starlight;
const restoredHelia = character === 'helia' && [HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(candidateRevision);
const heliaV166Actions = restoredHelia || rigHelia || ['16.6', HELIA_FINAL_PREVIEW].includes(candidateRevision);
const finalReview = candidateRevision === HELIA_FINAL_PREVIEW
    ? JSON.parse(await readFile(resolve(playable, 'helia-final-review.json'), 'utf8')) : null;
const heliaAudit = character === 'helia' && (process.env.DEMIAN_QA_HELIA_ALL_GAMES === 'true'
    || (heliaV166Actions && process.env.VITE_DEMIAN_COMBAT_PREVIEW === '1'));
const compare = process.env.DEMIAN_QA_CQA02 === 'true';
if (compare) assert.ok(['helia', 'rez', 'zohre'].includes(character) && (candidate || heliaV166Actions));
const auditGames = heliaAudit || compare || (mojtaba && process.env.VITE_DEMIAN_COMBAT_PREVIEW === '1');
const traceEnabled = Boolean(finalReview || compare);
const sealPath = restoredHelia ? `cqa-01/helia-v${candidateRevision.replace('.', '')}.json`
    : (compare || mojtaba) && candidate ? 'acceptance/' + character + '.json' : null;
const candidateSeals = sealPath && JSON.parse(await readFile(
    resolve(project, 'docs/character-standards', sealPath), 'utf8')).profiles;
const release = candidate || finalReview || auditGames
    ? JSON.parse(await readFile(resolve(playable, 'release-version.json'), 'utf8')) : null;
if (candidate || auditGames) assert.equal(release.characterRevisions[character], candidateRevision);
if (finalReview) {
    assert.equal(finalReview.artRevision, candidateRevision);
    assert.equal(finalReview.releaseId, release.releaseId);
    assert.equal(finalReview.sourceCommit, release.sourceCommit);
    for (const row of Object.values(finalReview.shippedAtlases)) {
        const sha = async path => createHash('sha256').update(await readFile(
            resolve(playable, 'assets/characters/helia', path))).digest('hex');
        assert.equal(await sha(row.path), row.atlasSha256);
        assert.equal(await sha(row.image), row.imageSha256);
    }
}
const arsalGaitRefinement = arsalCandidate && candidateRevision === '16.1';
const out = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? resolve(project, 'docs/dcs-v15'));
const renderTraces = [];
const screenshots = resolve(process.env.DEMIAN_QA_SCREENSHOT_DIR ?? resolve(tmpdir(), `demian-${character}-v${packVersion}`));
const { chromium } = await import(process.env.DEMIAN_PLAYWRIGHT_MODULE
    ? pathToFileURL(process.env.DEMIAN_PLAYWRIGHT_MODULE).href : 'playwright');
const referenceFile = resolve(project, 'public/assets/characters/arsal/arsal-atlas-v15-mobile.json');
const referenceRunner = character === 'helia' ? null : JSON.parse(await readFile(referenceFile, 'utf8')).sideViewAnimations;
const zohreRunner = character === 'darya'
    ? JSON.parse(await readFile(resolve(project, 'public/assets/characters/zohre/zohre-atlas-v14-mobile.json'), 'utf8')).animations
    : null;
const daryaRunner = daryaCandidate
    ? JSON.parse(await readFile(resolve(project, 'public/assets/characters/darya/dino-run-v15/atlas.json'), 'utf8')).animations
    : null;
const heliaRunner = character === 'helia'
    ? JSON.parse(await readFile(resolve(project, 'public/assets/characters/helia/source-v15/layout.json'), 'utf8')).runner_clips
    : null;
const practiceRunner = Boolean(practiceCandidate)
    ? JSON.parse(await readFile(resolve(playable, 'assets/characters/helia/dino-run-v16/atlas.json'), 'utf8')).animations
    : candidate === negar
        ? JSON.parse(await readFile(resolve(project, 'public/assets/characters/negar/dino-run-v16/atlas.json'), 'utf8')).animations
        : null;
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
    '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg', '.woff2':'font/woff2', '.webmanifest':'application/manifest+json' };
await mkdir(out, { recursive:true });
await mkdir(screenshots, { recursive:true });
const server = createServer(async (request, response) => {
    try {
        let path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        if (path.endsWith('/')) path += 'index.html';
        const file = resolve(playable, `.${path}`);
        if (!file.startsWith(`${playable}/`)) throw new Error('Outside export');
        const bytes = await readFile(file);
        response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
        response.end(bytes);
    } catch { response.writeHead(404); response.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ headless:true,
    ...(process.env.DEMIAN_BROWSER_EXECUTABLE ? { executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE } : {}),
    args:process.env.DEMIAN_BROWSER_ARGS ? JSON.parse(process.env.DEMIAN_BROWSER_ARGS) : ['--no-sandbox','--disable-gpu'] });
const report = { character, packVersion, candidateRevision, browser:browser.version(), physicalPhoneMeasured:false,
    ...(release && { releaseId: release.releaseId, sourceCommit: release.sourceCommit }), viewports:[], status:'running' };
async function visibleBodyScale(page, mode) {
    const { meta, render } = await page.evaluate(mode => {
        const app = window.demianGameApplication;
        const atlas = (mode === 'runner' ? app.activeGame.avatar : app.characterManager.activeEntity).atlas;
        return { meta: atlas.meta, render: atlas.render };
    }, mode);
    const canonicalMeta = arsalCandidate ? { ...meta, version: characterPackVersion(character) } : meta;
    const runnerRatio = characterReferenceBodyHeightRatio({ meta: canonicalMeta, render }, { sideView: true });
    return page.evaluate(({ mode, runnerRatio }) => {
        const app = window.demianGameApplication;
        const entity = mode === 'runner' ? app.activeGame.avatar : app.characterManager.activeEntity;
        const atlas = entity.atlas, image = entity.texture.image;
        const referenceRatio = mode === 'runner' ? runnerRatio : atlas.display.worldHeight / entity.baseHeight;
        const clips = entity.animator.animations;
        const cell = atlas.meta.frameSize.w;
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = cell;
        const ctx = canvas.getContext('2d', {willReadFrequently:true});
        function height(name) {
            const f=atlas.frames[name]; ctx.clearRect(0,0,cell,cell);
            const trim = f.trim;
            ctx.drawImage(image, f.x, f.y, f.w, f.h, trim?.x ?? 0, trim?.y ?? 0, trim ? f.w : cell, trim ? f.h : cell);
            const pixels=ctx.getImageData(0,0,cell,cell).data;
            let top=cell,bottom=-1;
            for(let y=0;y<cell;y++)for(let x=0;x<cell;x++)if(pixels[(y*cell+x)*4+3]>32){top=Math.min(top,y);bottom=Math.max(bottom,y);}
            return (bottom-top+1)/cell;
        }
        const ratios = {};
        for(const state of ['idle','walk','run','sprint']) {
            const heights=clips[state].frames.map(height).sort((a,b)=>a-b);
            const n=heights.length;
            ratios[state]=(heights[Math.floor((n-1)/2)]+heights[Math.floor(n/2)])/2/referenceRatio;
        }
        return {ratios,jumpRecoveryRatio:height(clips.land.frames.at(-1))/referenceRatio,
            runHandoffRatio:height(clips.run.frames[0])/referenceRatio,
            airborneRatio:clips.jump.frames.map(height).sort((a,b)=>a-b)[Math.floor(clips.jump.frames.length/2)]/referenceRatio,
            frameWorldHeight:entity.baseHeight??null,
            currentWorldHeight:mode==='world'?height(entity.animator.currentFrameName())*entity.baseHeight:null,
            bodyScale:entity.bodyRoot?.scale?.y??1,variant:atlas.meta.variant,pixelRatio:1/(cell*referenceRatio)};
    }, { mode, runnerRatio });
}
async function withFixedWorldClock(page, check) {
    await page.evaluate(() => {
        const { runtime } = window.demianGameApplication;
        runtime.cancelScheduledFrame();
        runtime.resetClock();
    });
    const untilDrawn = target => page.evaluate(({ state, suffix, exact, walking }) => {
        const { runtime, activeGame } = window.demianGameApplication;
        const actor = activeGame.characterManager.activeEntity;
        const matches = suffix ? frame => frame.endsWith(suffix) : frame => frame.includes('_' + state + '-');
        for (let tick = 0; tick < 90; tick++) {
            runtime.inputRouter.poll?.();
            runtime.step(runtime.fixedStep);
            if (runtime.faulted || runtime.errorCounts.size) throw Error('World simulation or render failed');
            if (walking) {
                if (actor.state === 'walk' && actor.direction === walking) return;
            } else if (exact ? window.atlasDraws.seen.has(exact) : [...window.atlasDraws.seen].some(matches)) return;
        }
        throw Error('Missing ' + (exact ?? suffix ?? state ?? 'walk ' + walking) + ', last pose ' + actor.animator.currentFrameName()
            + ', observed ' + [...window.atlasDraws.seen].join(', '));
    }, target);
    try {
        return await check(untilDrawn);
    } finally {
        await page.evaluate(() => {
            const { runtime } = window.demianGameApplication;
            runtime.resetClock();
            runtime.scheduleFrame();
        });
    }
}

async function checkLegacyWalk(page) {
    await withFixedWorldClock(page, async untilDrawn => {
        await page.keyboard.down('d');
        try {
            await untilDrawn({ state: 'start' });
            await untilDrawn({ state: 'walk' });
        } finally {
            await page.keyboard.up('d');
        }
        await untilDrawn({ state: 'stop' });
    });
}

async function watchAtlasDraws(page, gameId, states) {
    await page.evaluate(({ gameId, states, candidateRevision, traceEnabled }) => {
        const app = window.demianGameApplication;
        const game = app.activeGame;
        if (gameId === 'dino-run' && game.caspian) throw Error('This atlas check requires the classic renderer');
        const avatar = gameId === 'open-world' ? game.characterManager.activeEntity : game.avatar ?? game.avatars.player;
        const ctx = game.context.renderer.bufferContext;
        const draw = ctx.drawImage;
        const key = ({ x, y, w, h }) => [x, y, w, h].join(',');
        const seen = new Set();
        const regions = new Set();
        const smoothing = new Set();
        const frames = new Map();
        const names = new Set();
        let observedAtlas;
        const trace = [];
        let renderAlpha = 1;
        const render = game.render;
        const capture = traceEnabled && ['open-world', 'dino-run'].includes(gameId);
        const followPose = avatar.atlas.meta.presentationRevision === '16.19';
        const followRunner = gameId === 'dino-run' && avatar.slug === 'helia' && typeof game.runnerFrameAt === 'function';
        const slots = { s: 0, se: 1, e: 2, n: 3, ne: 4 };
        const translate = ctx.translate, scale = ctx.scale;
        let placement, projected, classicSource;
        if (followPose) {
            ctx.translate = function (x, y) {
                translate.call(this, x, y);
                placement = { x, y, transform: this.getTransform() };
            };
            ctx.scale = function (x, y) {
                scale.call(this, x, y);
                const pivot = avatar.atlas.pivot;
                if (placement && x > 0 && y > 0 && Math.abs(placement.x + 160 * x * pivot.x) < .001
                    && Math.abs(placement.y + 160 * y * pivot.y) < .001) {
                    projected = { transform: placement.transform, width: 160 * x, height: 160 * y };
                }
                placement = null;
            };
        }
        if (capture || followPose || followRunner) game.render = function (alpha, ...rest) {
            renderAlpha = Number.isFinite(alpha) ? alpha : 1;
            return render.call(this, alpha, ...rest);
        };
        const layer = gameId === 'open-world' && game.pixelRenderer.playerLayer;
        const prepare = layer?.prepare;
        let pending = [];
        if (layer) layer.prepare = function (target, bounds, paint) {
            pending = [];
            return prepare.call(this, target, bounds, ink => {
                const originals = { drawImage: ink.drawImage, translate: ink.translate, scale: ink.scale };
                const prior = [placement, projected];
                placement = projected = null;
                if (followPose) {
                    ink.translate = ctx.translate;
                    ink.scale = ctx.scale;
                }
                ink.drawImage = function (image, ...args) {
                    originals.drawImage.call(this, image, ...args);
                    pending.push({ image, args, pose: projected, matrix: this.getTransform(), smooth: this.imageSmoothingEnabled });
                };
                try {
                    paint(ink);
                } finally {
                    Object.assign(ink, originals);
                    [placement, projected] = prior;
                }
            });
        };
        ctx.drawImage = function (image, ...args) {
            draw.call(this, image, ...args);
            if (pending.length && image === layer.ink.canvas && args.length === 2) {
                const stamp = this.getTransform().translate(args[0], args[1]);
                const prior = projected;
                for (const op of pending) {
                    projected = op.pose && { ...op.pose, transform: stamp.multiply(op.pose.transform) };
                    observe(op.image, op.args, op.smooth, () => stamp.multiply(op.matrix));
                }
                projected = prior;
                pending = [];
                return;
            }
            observe(image, args, this.imageSmoothingEnabled, () => this.getTransform());
        };
        function observe(image, args, smooth, transform) {
            const crop = window.heliaCrops?.get(image);
            if (crop && args.length === 4) {
                image = crop.source;
                args = [...crop.box, ...args];
            }
            const direct = followPose && projected && image === avatar.atlas.contours?.turnaround
                && image.naturalWidth === 1920 && image.naturalHeight === 800 && args[1] === 0
                && args[2] === 384 && args[3] >= 288 && args[3] <= 446;
            if (args.length !== 8 || (!direct && image !== avatar.texture.image)) return;
            if (observedAtlas !== avatar.atlas) {
                observedAtlas = avatar.atlas;
                frames.clear();
                names.clear();
                for (const state of states) {
                    const clip = avatar.animator.animations[state];
                    for (const name of [...clip.frames, ...Object.values(clip.framesByDirection ?? {}).flat()]) {
                        names.add(name);
                        frames.set(key(observedAtlas.frames[name]), name);
                    }
                }
            }
            const rect = args.slice(0, 4).join(',');
            const sample = followPose && avatar.animator.sample(renderAlpha);
            let currentFrame = followRunner ? game.runnerFrameAt(renderAlpha)
                : sample?.frameName ?? avatar.animator.currentFrameName();
            const projection = direct ? projected : null;
            if (direct) {
                const data = observedAtlas.contours.data;
                const row = data.joints[data.world[currentFrame]];
                const matrix = transform();
                if (!row || args[0] !== slots[row[0]] * 384 || !Number.isFinite(matrix.e + matrix.f)
                    || Math.abs(matrix.a * matrix.d - matrix.b * matrix.c) < 1e-9) {
                    throw Error('Wrong Classic view or degenerate transform for ' + currentFrame);
                }
                classicSource = image.src;
                projected = null;
            }
            if (!direct && sample && names.has(currentFrame)) {
                const mid = currentFrame + '~';
                if (observedAtlas.frames[mid] && key(observedAtlas.frames[mid]) === rect) {
                    names.add(mid);
                    currentFrame = mid;
                } else if (sample.nextFrameName && key(observedAtlas.frames[sample.nextFrameName]) === rect) {
                    currentFrame = sample.nextFrameName;
                }
            }
            const frame = direct ? names.has(currentFrame) && currentFrame : candidateRevision
                ? names.has(currentFrame) && key(observedAtlas.frames[currentFrame]) === rect && currentFrame
                : frames.get(rect);
            if (frame) {
                window.atlasDraws.last = frame;
                seen.add(frame);
                regions.add(rect);
                smoothing.add(smooth);
                if (capture && trace.length < 4096) {
                    const atlas = observedAtlas;
                    const packed = atlas.frames[frame];
                    const cell = atlas.meta.frameSize.w;
                    const trim = packed.trim ?? { x: 0, y: 0, w: cell, h: cell };
                    const [,, sw, sh, dx, dy, dw, dh] = args;
                    const m = projection?.transform ?? transform();
                    // Recover the logical canvas, not the trimmed crop.
                    const sx = projection ? projection.width / cell : dw / sw;
                    const sy = projection ? projection.height / cell : dh / sh;
                    const originX = projection ? 0 : dx - trim.x * sx;
                    const originY = projection ? 0 : dy - trim.y * sy;
                    const canvas = [m.a*sx, m.b*sx, m.c*sy, m.d*sy,
                        m.a*originX+m.c*originY+m.e, m.b*originX+m.d*originY+m.f];
                    const camera = gameId === 'open-world' ? game.pixelRenderer.camera : null;
                    const runner = camera ? null : game.model.snapshot(renderAlpha);
                    const units = camera ? camera.pixelsPerUnit : game.scale;
                    const worldOrigin = camera
                        ? [camera.position.x-camera.viewportWidth/(2*units),
                            camera.position.z-camera.playfieldCenterY/units]
                        : [runner.distance, -game.ground/units];
                    const world = [canvas[0]/units, canvas[1]/units, canvas[2]/units,
                        canvas[3]/units, canvas[4]/units+worldOrigin[0], canvas[5]/units+worldOrigin[1]];
                    trace.push({ index:trace.length, frame, clip:avatar.animator.animationName,
                        direction:avatar.direction, frameIndex:avatar.animator.frameIndex,
                        phase:avatar.animator.locomotionPhase, variant:atlas.meta.variant,
                        imageSha256:atlas.meta.imageRevision, cell, timeMs:performance.now(),
                        unitsPerCanvasPixel:1/units, canvas, world,
                        logicalCanvasPixels:[sx*cell,sy*cell],
                        cameraPixelSnap:camera?.pixelSnap ?? false,
                        grounded:camera ? avatar.grounded === true : game.model.grounded ?? game.model.y === 0,
                        runnerDistance:runner?.distance ?? null, runnerY:runner?.y ?? null });
                }
            }
        }
        window.atlasDraws = {
            seen,
            regions,
            async stop() {
                ctx.drawImage = draw;
                if (layer) layer.prepare = prepare;
                if (followPose) { ctx.translate = translate; ctx.scale = scale; }
                if (capture || followPose || followRunner) game.render = render;
                if (capture) {
                    // The exposed binding lives in the test process across reloads.
                    await window.recordCharacterTrace({ gameId, states, truncated:trace.length===4096, samples:trace });
                }
                return { slug: avatar.character.slug, version: avatar.atlas.meta.version,
                    artRevision: avatar.atlas.meta.artRevision, variant: avatar.atlas.meta.variant, smoothing: [...smoothing],
                    revision: avatar.atlas.meta.imageRevision,
                    classicDrawn: Boolean(classicSource),
                    classicTexture: classicSource ? await window.heliaTextures.get(classicSource) : null,
                    presentation: avatar.atlas.meta.presentationRevision, motionImage: avatar.atlas.meta.motionImageRevision,
                    textureRevision: await window.heliaTextures?.get(avatar.texture.image.src)
                        ?? new URL(avatar.texture.image.src).searchParams.get('sprite_rev'),
                    frames: [...seen], ...(candidateRevision ? { distinctRegions: regions.size } : {}) };
            },
        };
    }, { gameId, states, candidateRevision, traceEnabled });
}

function assertDrawnAtlas(capture) {
    assert.equal(capture.slug, character);
    assert.equal(capture.version, packVersion);
    assert.ok(capture.revision);
    assert.equal(capture.textureRevision, capture.revision);
    assert.ok(capture.frames.length > 0);
    if (capture.classicDrawn) {
        const expected = Buffer.from(HELIA_CLASSIC_INTEGRITY.split('-')[1], 'base64').toString('hex');
        assert.equal(capture.classicTexture, expected, 'Classic head draw must use the pinned Helia texture');
    }
    if (capture.artRevision === '16.1' || candidateRevision) {
        assert.deepEqual(capture.smoothing, [character === 'helia' && capture.variant !== 'runner']);
    }
    if (candidateRevision) assert.equal(capture.artRevision, character === 'helia'
        ? heliaProfileRevision(candidateRevision, capture.variant) : candidateRevision);
    if (starlight && capture.variant !== 'runner') {
        assert.equal(capture.presentation, '16.19');
        assert.equal(capture.motionImage, candidateSeals[capture.variant].imageSha256);
    } else if (candidateSeals) assert.ok(Object.values(candidateSeals).some(row => row.imageSha256 === capture.revision),
        'Rendered image must match the candidate seal');
    if (finalReview) assert.ok(Object.values(finalReview.shippedAtlases)
        .some(row => row.imageSha256 === capture.revision), 'Rendered image must belong to the stamped review build');
}

async function waitForRunnerCycle(page, state, direction, expectedExposures) {
    if (!candidateRevision) {
        await page.waitForFunction(count => window.atlasDraws.seen.size === count, expectedExposures);
        return;
    }
    if ((starlight || legacyHelia) && !traceEnabled && (state === 'run' || state === 'sprint')) {
        const coverage = await page.evaluate(({ state, direction }) => {
            const game = window.demianGameApplication.activeGame;
            const { animator, atlas } = game.avatar;
            const route = animator.animations[state].framesByDirection[direction];
            const crops = new Set(route.map(name => {
                const { x, y, w, h } = atlas.frames[name];
                return [x, y, w, h].join(',');
            }));
            const { seen, regions } = window.atlasDraws;
            const missing = () => route.filter(name => !seen.has(name));
            for (let i = 0; i < 120 && missing().length; i++) {
                const tick = game.model.tick;
                game.fixedUpdate(1 / 60, {});
                if (game.model.tick !== tick + 1 || game.model.status !== 'running') throw Error('Runner stalled at ' + tick);
                for (const alpha of [.5, 1]) {
                    const frame = game.runnerFrameAt(alpha);
                    if (route.includes(frame) && !seen.has(frame)) game.render(alpha);
                }
            }
            return { missing: missing(), absent: [...crops].filter(rect => !regions.has(rect)),
                extra: [...regions].filter(rect => !crops.has(rect)) };
        }, { state, direction });
        assert.deepEqual(coverage, { missing: [], absent: [], extra: [] }, state + ' ' + direction);
        return;
    }
    const expectedRegions = await page.evaluate(({ state, direction }) => {
        const { atlas, animator } = window.demianGameApplication.activeGame.avatar;
        const route = animator.animations[state].framesByDirection[direction];
        return new Set(route.map(name => {
            const { x, y, w, h } = atlas.frames[name];
            return [x, y, w, h].join(',');
        })).size;
    }, { state, direction });
    await page.waitForFunction(count => window.atlasDraws.regions.size === count, expectedRegions);
}

try {
    for (const [width, height] of [[390,844], [1440,900]]) {
        const mobile = width < 1024;
        const context = await browser.newContext({ viewport:{width,height}, isMobile:mobile, hasTouch:mobile,
            deviceScaleFactor: mobile && (pagesPreview || daryaCandidate || candidate) ? 2 : 1 });
        const page = await context.newPage();
        if (character === 'helia') await page.addInitScript(trackHeliaCrops);
        if (traceEnabled) await page.exposeFunction('recordCharacterTrace', batch => renderTraces.push({width,height,...batch}));
        const press = locator => mobile ? locator.tap() : locator.click();
        const errors = [], failures = [];
        let selectionPortraitLoaded = false;
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', response => {
            const url = new URL(response.url());
            if (response.status() >= 400) failures.push(url.pathname);
            if (daryaCandidate && response.ok() && url.pathname === '/' + DARYA_SELECTION_PORTRAIT
                && url.searchParams.get('art_rev') === DARYA_ART_REVISION) selectionPortraitLoaded = true;
            if (candidate && response.ok() && url.pathname === '/' + candidate.selectionPortrait) {
                selectionPortraitLoaded = true;
            }
        });
        await page.goto(`http://127.0.0.1:${server.address().port}/#runner=classic`);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu', null, {timeout:45000});
        assert.equal(await page.title(), 'Demian Games');
        const id = 'builtin-' + character;
        await press(page.locator('.menu-character-button'));
        const rosterWidths = [];
        if (character === 'helia') {
            const cards = page.locator('[data-character-card]');
            await cards.first().waitFor({ state: 'visible' });
            for (const testWidth of mobile ? [width, 360] : [width]) {
                if (testWidth !== width) await page.setViewportSize({ width: testWidth, height });
                assert.deepEqual(await cards.evaluateAll(nodes => nodes.map(card => card.dataset.characterCard)), expectedCards);
                await page.waitForFunction(() => {
                    const card = document.querySelector('[data-character-card]');
                    return card && card.getBoundingClientRect().width > 40;
                }, null, { timeout: 5000 });
                await cards.first().click({ trial: true });
                const box = await cards.first().boundingBox();
                assert.ok(box && box.x >= 0 && box.width > 40 && box.x + box.width <= testWidth);
                assert.deepEqual(await page.evaluate(() => window.demianGameApplication.characterVisuals.rosterSlugs()), cast);
                rosterWidths.push(testWidth);
            }
            if (mobile) await page.setViewportSize({ width, height });
        }
        await page.locator(`[data-character-card="${id}"]`).scrollIntoViewIfNeeded();
        await page.waitForFunction(expected => document.querySelector(`[data-character-card="${expected}"] [data-character-preview]`)?.dataset.previewState === 'ready', id);
        if (daryaCandidate || candidate) {
            assert.ok(selectionPortraitLoaded, 'The card must load its dedicated portrait');
            const card = page.locator(`[data-character-card="${id}"]`);
            assert.equal(await card.locator('[data-character-preview]').getAttribute('data-portrait-standard'), 'v2');
            await card.screenshot({path:resolve(screenshots, `${character}-selection-${width}.png`)});
        }
        await press(page.locator(`[data-select-character="${id}"]`));
        await page.waitForFunction(slug => window.demianGameApplication.characterVisuals.activeSlug === slug, character);
        if (mojtaba) {
            await page.waitForFunction(() => {
                const hero = document.querySelector('[data-selection-hero][data-selected-slug="mojtaba"] [data-selection-art]');
                const avatar = document.querySelector('[data-lobby-active-slug="mojtaba"]');
                const player = document.querySelector('[data-lobby-figure]');
                return hero?.naturalWidth === 224 && hero.src.includes('mojtaba-selection-v16.png')
                    && avatar?.src === hero.src && avatar.complete && avatar.naturalWidth === 224
                    && player?.src.includes('/mojtaba/') && player.naturalHeight > 0 && !player.hidden;
            });
            await page.screenshot({path: resolve(screenshots, 'mojtaba-lobby-' + width + '.png')});
        }
        if (character === 'helia' && candidateRevision === '16.18') {
            await page.waitForFunction(() => {
                const hero = document.querySelector('[data-selection-hero][data-selected-slug="helia"] [data-selection-art]');
                const avatar = document.querySelector('[data-lobby-active-slug="helia"]');
                const player = document.querySelector('[data-lobby-figure]');
                const preview = document.querySelector('[data-character-card="builtin-helia"] [data-character-preview]');
                return preview?.dataset.previewState === 'ready'
                    && hero?.naturalWidth === 688 && hero.naturalHeight === 688
                    && avatar?.src === hero.src && avatar.complete && avatar.naturalWidth === 688
                    && player?.src.endsWith('/assets/classic/helia/17.0/nocturne.webp') && player.naturalHeight === 1230 && !player.hidden;
            });
            assert.equal(await page.locator('[data-character-card="builtin-helia"] [data-character-preview]')
                .getAttribute('data-portrait-standard'), 'v2');
        }
        assert.equal(await page.title(), 'Demian Games');
        if (!mobile) await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.querySelector('[data-character-manager]').dataset.sidebarState === 'collapsed');
        await page.evaluate(() => window.demianGameApplication.launchGame('dino-run', {seed:127}));
        await page.waitForFunction(() => window.demianGameApplication.activeGame?.model?.status === 'ready');
        assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.avatar.slug), character);
        if (dedicatedRunner) {
            assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.avatar.atlas.meta.variant), 'runner');
        }
        const refinedHelia = character === 'helia' && await page.evaluate(revision =>
            window.demianGameApplication.activeGame.avatar.atlas.meta.artRevision === (revision ?? '16.1'), heliaProfileRevision(candidateRevision, 'runner'));
        const runnerProbe = mojtaba || compare || restoredHelia || rigHelia ? await runnerCases(page, character) : undefined;
        const runnerTransitions = refinedHelia || daryaCandidate || candidate;
        const runnerGaits = await page.evaluate(() => {
            const { animations } = window.demianGameApplication.activeGame.avatar.animator;
            return Object.fromEntries(['run', 'sprint'].map(state => {
                const { frames, fps, cycleCount } = animations[state];
                return [state, { frames: frames.length, fps, cycleCount }];
            }));
        });
        for (const state of ['run', 'sprint']) {
            const { frames, frameCount, fps, cycleCount } = (heliaRunner ?? practiceRunner ?? daryaRunner ?? zohreRunner ?? referenceRunner)[state];
            const referenceCount = frameCount ?? frames.length;
            const expectedFrames = arsalGaitRefinement ? 24 : daryaCandidate || zohreRunner || arsalCandidate ? 32 : referenceCount;
            assert.equal(runnerGaits[state].frames, expectedFrames);
            assert.equal(runnerGaits[state].cycleCount, cycleCount);
            assert.ok(Math.abs(runnerGaits[state].frames / runnerGaits[state].fps - referenceCount / fps) < 1e-9);
        }
        const runnerBodyScale = await visibleBodyScale(page, 'runner');
        if (mojtaba || daryaCandidate || arsalGaitRefinement) {
            assert.equal(runnerBodyScale.jumpRecoveryRatio, runnerBodyScale.runHandoffRatio,
                'Runner landing must finish in the initial running contact pose');
        }
        if (!daryaCandidate) {
            assert.ok(runnerBodyScale.jumpRecoveryRatio >= .96 && runnerBodyScale.jumpRecoveryRatio <= 1.05,
                `Runner landing recovery differs from standing scale: ${JSON.stringify(runnerBodyScale)}`);
        }
        assert.ok(runnerBodyScale.airborneRatio >= .75 && runnerBodyScale.airborneRatio <= 1.05);
        for(const [state, ratio] of Object.entries(runnerBodyScale.ratios)) {
            const rounding = arsalCandidate || daryaCandidate ? runnerBodyScale.pixelRatio : 0;
            assert.ok(ratio >= .96 - rounding && ratio <= 1.05 + rounding,
                `Runner ${state} visible height must match the canonical body: ${ratio}`);
        }
        await press(page.locator('.runner-ready:not(.runner-lesson) [data-input-press="jump"]'));
        await page.waitForFunction(() => window.demianGameApplication.activeGame.model.status === 'running');
        await page.evaluate(() => { const model = window.demianGameApplication.activeGame.model; model.nextEncounter = Infinity; model.course = []; });
        await page.waitForFunction(() => window.demianGameApplication.activeGame.model.y === 0);
        const runnerDraws = {};
        if (runnerTransitions) {
            await page.keyboard.press('ArrowLeft');
            await page.waitForFunction(() => {
                const { avatar } = window.demianGameApplication.activeGame;
                return avatar.state === 'run' && avatar.direction === 'e' && avatar.facing === 1
                    && avatar.animator.currentFrameName().startsWith('side_run_e_');
            });
            if (mobile) await page.evaluate(() => window.demianGameApplication.input.setDevice('touch'));
        }
        if (dedicatedRunner) {
            for (const [direction, x] of [['e', 1], ['w', -1]]) {
                await page.evaluate(x => { window.demianGameApplication.activeGame.actor.forward.x = x; }, x);
                await page.waitForFunction(direction => window.demianGameApplication.activeGame.avatar.direction === direction, direction);
                await watchAtlasDraws(page, 'dino-run', ['run']);
                await waitForRunnerCycle(page, 'run', direction, runnerGaits.run.frames);
                const capture = await page.evaluate(() => window.atlasDraws.stop());
                assertDrawnAtlas(capture);
                assert.ok(capture.frames.every(name => name.startsWith(`side_run_${direction}_`)));
                runnerDraws[direction] = capture;
            }
            await page.evaluate(() => { window.demianGameApplication.activeGame.actor.forward.x = 1; });
            await page.waitForFunction(() => window.demianGameApplication.activeGame.avatar.direction === 'e');
            await page.screenshot({ path:resolve(screenshots, `${character}-runner-gait-${width}.png`) });
        }
        if (runnerTransitions) {
            const originalTime = await page.evaluate(() => {
                const { model } = window.demianGameApplication.activeGame;
                const prior = model.tick;
                model.tick = 30 * model.profile.tickRate;
                return prior;
            });
            await watchAtlasDraws(page, 'dino-run', ['sprint']);
            await waitForRunnerCycle(page, 'sprint', 'e', runnerGaits.sprint.frames);
            runnerDraws.sprint = await page.evaluate(() => window.atlasDraws.stop());
            assertDrawnAtlas(runnerDraws.sprint);
            assert.ok(runnerDraws.sprint.frames.every(name => name.startsWith('side_sprint_e_')));
            await page.evaluate(time => { window.demianGameApplication.activeGame.model.tick = time; }, originalTime);
        }
        let runnerAirDraw;
        if (checksRunnerAir) await watchAtlasDraws(page, 'dino-run', ['takeoff', 'jump', 'fall', 'land']);
        if (mobile) await page.locator('.runner-controls__jump').tap();
        else await page.keyboard.down('Space');
        await page.waitForFunction(() => window.demianGameApplication.activeGame.model.y > 8);
        if (!mobile) await page.keyboard.up('Space');
        await page.waitForFunction(() => window.demianGameApplication.activeGame.model.y === 0);
        if (checksRunnerAir) {
            await page.waitForFunction(() => [...window.atlasDraws.seen].some(frame => frame.startsWith('side_land_')));
            runnerAirDraw = await page.evaluate(() => window.atlasDraws.stop());
            assertDrawnAtlas(runnerAirDraw);
            for (const state of ['takeoff', 'jump', 'fall', 'land']) {
                assert.ok(runnerAirDraw.frames.some(frame => frame.startsWith(`side_${state}_`)), state);
            }
        }
        let touch;
        const enteringSlide = runnerTransitions ? page.waitForFunction(() =>
            window.demianGameApplication.activeGame.avatar.state === 'slide-enter') : null;
        if (mobile) {
            touch = await context.newCDPSession(page);
            const duck = page.locator('.runner-controls__duck');
            await duck.waitFor({state:'visible'});
            const box = await duck.boundingBox();
            assert.ok(box, 'The runner slide button must have a touch target');
            await touch.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
        } else await page.keyboard.down('ArrowDown');
        if (enteringSlide) await enteringSlide;
        await page.waitForFunction(() => window.demianGameApplication.activeGame.avatar.state === 'slide');
        await watchAtlasDraws(page, 'dino-run', ['slide']);
        if (checksLowSlide || arsalCandidate) await waitForRunnerCycle(page, 'slide', 'e', 8);
        await page.waitForFunction(() => window.atlasDraws.seen.size > 0);
        const slideDraw = await page.evaluate(() => window.atlasDraws.stop());
        assertDrawnAtlas(slideDraw);
        await page.evaluate(low => {
            const { model } = window.demianGameApplication.activeGame;
            model.course = [{ anchor: model.tick, pickups: [], hazards: [{
                anchor: model.tick, response: 'duck', appearance: low ? 'serving-tray' : 'pendant',
                x: model.distance + 30, y: low ? 42 : 46, w: 58, h: 22,
            }] }];
        }, checksLowSlide || arsalCandidate);
        await page.waitForFunction(() => {
            const { model } = window.demianGameApplication.activeGame;
            return model.status === 'over' || model.passed > 0;
        });
        assert.equal(await page.evaluate(() => window.demianGameApplication.activeGame.model.status), 'running');
        const pack = await page.evaluate(() => {
            const avatar = window.demianGameApplication.activeGame.avatar;
            return {variant:avatar.atlas.meta.variant, version:avatar.atlas.meta.version,
                actualRevision:new URL(avatar.texture.image.src).searchParams.get('sprite_rev'),
                expectedRevision:avatar.atlas.meta.imageRevision};
        });
        assert.equal(pack.actualRevision, pack.expectedRevision);
        assert.equal(pack.version, packVersion);
        if (dedicatedRunner) assert.equal(pack.variant, 'runner');
        assert.match(await page.evaluate(() => window.demianGameApplication.activeGame.avatar.animator.currentFrameName()), /^side_slide_e_/);
        await page.screenshot({path:resolve(screenshots, `${character}-slide-${width}.png`)});
        const exitingSlide = runnerTransitions ? page.waitForFunction(() =>
            window.demianGameApplication.activeGame.avatar.state === 'slide-exit') : null;
        if (touch) await touch.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
        else await page.keyboard.up('ArrowDown');
        if (exitingSlide) await exitingSlide;
        await page.waitForFunction(() => {
            const { model, avatar } = window.demianGameApplication.activeGame;
            return !model.duck && ['run', 'sprint'].includes(avatar.state);
        });
        await page.evaluate(() => window.demianGameApplication.launchGame('open-world'));
        await page.waitForFunction(() => window.demianGameApplication.activeGameId === 'open-world' && window.demianGameApplication.sessionState === 'playing');
        await page.waitForFunction(() => window.demianGameApplication.activeGame?.rabbit?.position);
        if (mobile && (pagesPreview || daryaCandidate || candidate)) {
            await page.waitForFunction(({ revision, slug }) => {
                const app = window.demianGameApplication;
                const atlas = app.characterManager.activeEntity?.atlas;
                const detail = slug === 'helia' && app.characterVisuals.openingVariant(slug) === 'detail';
                return atlas?.meta?.artRevision === revision && atlas.meta.variant === (detail ? 'detail' : 'runtime')
                    && atlas.meta.frameSize.w >= (detail ? 128 : 88);
            }, { revision: candidateRevision, slug: character });
        }
        const companion = await page.evaluate(() => {
            const game = window.demianGameApplication.activeGame;
            const manager = game.characterManager;
            const at = game.rabbit.position;
            return {
                roster: manager.characters.map(row => row.slug),
                separate: game.rabbit !== manager.activeEntity,
                entities: [...manager.entities.values()].map(entity => entity.character.slug),
                walkable: game.navigationGrid.lineWalkable(at, at),
                absent: !game.pishi,
            };
        });
        const { entities, ...worldCast } = companion;
        assert.deepEqual(worldCast, { roster: cast, separate: true, walkable: true, absent: true });
        assert.ok(entities.includes(character) && entities.every(slug => cast.includes(slug)));
        assert.equal(new Set(entities).size, entities.length);
        await page.evaluate(() => window.demianGameApplication.activeGame.focusCharacter({close:true}));
        await page.waitForFunction(slug => {
            const actor = window.demianGameApplication.characterManager.activeEntity;
            return actor.character.slug === slug && !actor.introActive && actor.grounded && actor.stateLock <= 0;
        }, character);
        let distance = 0;
        let worldMotionContinuity;
        if (['16.3', '16.4', '16.5'].includes(candidateRevision) || heliaV166Actions || daryaCandidate || candidate) {
            await page.waitForFunction(() => window.demianGameApplication.characterManager.activeEntity.state === 'idle');
            await watchAtlasDraws(page, 'open-world', ['start', 'walk', 'stop', 'stop-b']);
            if (legacyHelia) {
                await checkLegacyWalk(page);
            } else {
                await page.keyboard.down('d');
                await page.waitForFunction(() => [...window.atlasDraws.seen].some(frame => frame.includes('_start-')));
                await page.waitForFunction(() => [...window.atlasDraws.seen].some(frame => frame.includes('_walk-')));
                await page.keyboard.up('d');
                await page.waitForFunction(() => [...window.atlasDraws.seen].some(frame => frame.includes('_stop-')));
            }
            worldMotionContinuity = await page.evaluate(() => window.atlasDraws.stop());
            assertDrawnAtlas(worldMotionContinuity);
        }
        let walkScale, runScale;
        for (const key of ['d','a','w','s']) {
            const start = await page.evaluate(() => { const p=window.demianGameApplication.characterManager.activeEntity.group.position; return {x:p.x,z:p.z}; });
            await page.keyboard.down(key);
            await page.waitForTimeout(260);
            walkScale = await visibleBodyScale(page, 'world');
            await page.screenshot({path:resolve(screenshots, `${character}-walk-${width}.png`)});
            await page.keyboard.down('Shift');
            await page.waitForTimeout(300);
            runScale = await visibleBodyScale(page, 'world');
            await page.screenshot({path:resolve(screenshots, `${character}-run-${width}.png`)});
            distance = await page.evaluate(start => { const p=window.demianGameApplication.characterManager.activeEntity.group.position; return Math.hypot(p.x-start.x,p.z-start.z); }, start);
            await page.keyboard.up(key); await page.keyboard.up('Shift');
            if (distance > .03) break;
        }
        assert.ok(distance > .03, character + ' must move in the cafe');
        for(const scale of [walkScale,runScale]) {
            assert.ok(scale.currentWorldHeight >= 3.05 && scale.currentWorldHeight <= 4.05, 'Moving world silhouette must stay full-sized');
            assert.equal(scale.bodyScale,1);
            const rounding = arsalCandidate ? scale.pixelRatio : 0;
            for (const [state, minimum] of Object.entries({ idle: .95, walk: .88, run: .82 })) {
                const ratio = scale.ratios[state];
                assert.ok(ratio >= minimum - rounding && ratio <= 1.05 + rounding,
                    `Open World ${state} differs from canonical scale: ${JSON.stringify(scale)}`);
            }
        }
        assert.equal(walkScale.frameWorldHeight,runScale.frameWorldHeight);
        await page.waitForFunction(() => { const e=window.demianGameApplication.characterManager.activeEntity; return e.grounded && e.stateLock<=0; });
        await watchAtlasDraws(page, 'open-world', ['walk']);
        const headings = { d: 'e', ds: 'se', s: 's', as: 'sw', a: 'w', aw: 'nw', w: 'n', dw: 'ne' };
        const observed = new Set();
        for (const [keys, expected] of Object.entries(headings)) {
            await page.evaluate(() => {
                const game = window.demianGameApplication.activeGame;
                game.characterManager.setPosition(game.manifest.spawn);
                window.atlasDraws.last = null;
            });
            for (const key of keys) await page.keyboard.down(key);
            const sample = await page.waitForFunction(heading => {
                const actor = window.demianGameApplication.characterManager.activeEntity;
                const frame = actor.animator.currentFrameName();
                return actor.state === 'walk' && actor.direction === heading && frame?.startsWith('world_' + heading + '_walk-')
                    && window.atlasDraws.last?.startsWith('world_' + heading + '_walk-')
                    && { direction: actor.direction, frame, version: actor.atlas.meta.version };
            }, expected);
            const { direction, frame, version } = await sample.jsonValue();
            await sample.dispose();
            assert.equal(version, packVersion);
            assert.ok(frame.startsWith('world_' + direction + '_walk-'), frame);
            observed.add(direction);
            for (const key of keys) await page.keyboard.up(key);
        }
        assert.deepEqual([...observed].sort(), ['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w']);
        const worldDraw = await page.evaluate(() => window.atlasDraws.stop());
        assertDrawnAtlas(worldDraw);

        await watchAtlasDraws(page, 'open-world', ['crawl', 'crawl-idle']);
        await page.keyboard.down('z');
        const crawled = new Set();
        for (const [keys, expected] of Object.entries(headings)) {
            await page.evaluate(() => {
                const game = window.demianGameApplication.activeGame;
                game.characterManager.setPosition(game.manifest.spawn);
                window.atlasDraws.last = null;
            });
            for (const key of keys) await page.keyboard.down(key);
            const crawl = await page.waitForFunction(heading => {
                const actor = window.demianGameApplication.activeGame.characterManager.activeEntity;
                return actor.state === 'crawl' && actor.direction === heading
                    && actor.animator.currentFrameName().startsWith('world_' + heading + '_crawl')
                    && window.atlasDraws.last?.startsWith('world_' + heading + '_crawl') && actor.direction;
            }, expected);
            crawled.add(await crawl.jsonValue());
            await crawl.dispose();
            for (const key of keys) await page.keyboard.up(key);
        }
        assert.deepEqual([...crawled].sort(), ['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w']);
        const crawlDraw = await page.evaluate(() => window.atlasDraws.stop());
        assertDrawnAtlas(crawlDraw);
        await page.waitForFunction(() => window.demianGameApplication.activeGame.characterManager.activeEntity.state === 'crawl-idle');
        await page.screenshot({path:resolve(screenshots, character + '-crawl-' + width + '.png')});
        await page.keyboard.up('z');
        if (mobile) {
            await page.evaluate(() => window.demianGameApplication.input.setDevice('touch'));
            await press(page.locator('[data-mobile-actions-toggle]'));
            const point = async (selector, id) => {
                const box = await page.locator(selector).boundingBox();
                assert.ok(box, selector + ' must be visible for touch crawl');
                return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 };
            };
            const stick = await point('[data-virtual-stick]', 1);
            const crawl = await point('[data-input-hold="crawl"]', 2);
            const worldTouch = await context.newCDPSession(page);
            await worldTouch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [crawl, stick] });
            await worldTouch.send('Input.dispatchTouchEvent', {
                type: 'touchMove', touchPoints: [crawl, { ...stick, x: stick.x + 34 }],
            });
            await page.waitForFunction(() => window.demianGameApplication.activeGame.characterManager.activeEntity.state === 'crawl');
            await worldTouch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await page.waitForFunction(() => !window.demianGameApplication.activeGame.characterManager.activeEntity.state.startsWith('crawl'));
            await worldTouch.detach();
        }

        let worldSlideDraw;
        if (checksLowSlide) {
            await page.waitForFunction(() => {
                const actor = window.demianGameApplication.characterManager.activeEntity;
                return actor.grounded && actor.stateLock <= 0;
            });
            await watchAtlasDraws(page, 'open-world', ['slide']);
            worldSlideDraw = await withFixedWorldClock(page, async untilDrawn => {
                if (mobile) {
                    const button = page.locator('[data-control-surface="world"] [data-input-press="slide"]');
                    if (!await button.isVisible()) await press(page.locator('[data-mobile-actions-toggle]'));
                    await press(button);
                } else await page.keyboard.press('g');
                await untilDrawn({
                    suffix: (candidate && !mojtaba) || rigHelia ? '_slide-04' : heliaV166Actions || mojtaba ? `_slide-${actionVersion}-04`
                        : daryaCandidate ? '_slide-02' : refinedHelia ? '_slide-low' : '_slide-glide',
                });
                if (checksAirAndSlideExtension) {
                    await untilDrawn({
                        suffix: (candidate && !mojtaba) || rigHelia ? '_slide-06' : heliaV166Actions || mojtaba ? `_slide-${actionVersion}-06`
                            : daryaCandidate ? '_slide-05' : refinedHelia ? '_slide-hold' : '_slide-extend',
                    });
                    await page.screenshot({path:resolve(screenshots, `${character}-world-slide-${width}.png`)});
                }
                return page.evaluate(() => window.atlasDraws.stop());
            });
            assertDrawnAtlas(worldSlideDraw);
            await page.waitForFunction(() => window.demianGameApplication.characterManager.activeEntity.stateLock <= 0);
        }

        const worldActionDraws = {};
        if (heliaV166Actions || candidate) {
            for (const [state, key] of [['dodge', 'c'], ['wave', 'v']]) {
                await watchAtlasDraws(page, 'open-world', [state]);
                if (mobile && state === 'dodge') {
                    const button = page.locator(`[data-control-surface="world"] [data-input-press="${state}"]`);
                    if (!await button.isVisible()) await press(page.locator('[data-mobile-actions-toggle]'));
                    await press(button);
                } else await page.keyboard.press(key);
                await page.waitForFunction(suffix => [...window.atlasDraws.seen]
                    .some(frame => frame.endsWith(suffix) || frame.endsWith(suffix + '-final')),
                    (candidate && !mojtaba) || rigHelia ? `_${state}-04` : `_${state}-${actionVersion}-04`);
                const draw = await page.evaluate(() => window.atlasDraws.stop());
                assertDrawnAtlas(draw);
                assert.ok(draw.frames.length >= 3, state);
                worldActionDraws[state] = draw;
                await page.waitForFunction(() => window.demianGameApplication.characterManager.activeEntity.stateLock <= 0);
            }
            if (mobile) await page.evaluate(() => window.demianGameApplication.input.setDevice('touch'));
        }

        if (candidate === negar) {
            await page.keyboard.down('s');
            await page.waitForFunction(() => window.demianGameApplication.characterManager.activeEntity.direction === 's');
            await page.keyboard.up('s');
            await page.waitForFunction(() => window.demianGameApplication.characterManager.activeEntity.state === 'idle');
            await watchAtlasDraws(page, 'open-world', ['smile_bloom']);
            if (mobile) {
                await page.evaluate(() => window.demianGameApplication.input.setDevice('touch'));
                const button = page.locator('[data-control-surface="world"] [data-input-press="ability"]');
                if (!await button.isVisible()) await press(page.locator('[data-mobile-actions-toggle]'));
                await press(button);
            } else await page.keyboard.press('q');
            await page.waitForFunction(() => [...window.atlasDraws.seen]
                .some(frame => frame.includes('_smile_bloom-04')));
            const draw = await page.evaluate(() => window.atlasDraws.stop());
            assertDrawnAtlas(draw);
            worldActionDraws.smileBloom = draw;
            await page.waitForFunction(() => window.demianGameApplication.characterManager.activeEntity.stateLock <= 0);
        }

        let worldAirDraw, liveWorldAirDraw;
        if (checksAirAndSlideExtension) await watchAtlasDraws(page, 'open-world', ['takeoff', 'jump', 'fall', 'land']);
        await page.waitForFunction(() => {
            const actor = window.demianGameApplication.characterManager.activeEntity;
            return actor.grounded && actor.stateLock <= 0 && actor.state === 'idle';
        });
        if (mobile) {
            const more = page.locator('[data-mobile-actions-toggle]');
            if (await more.isVisible() && await more.getAttribute('aria-expanded') === 'true') await press(more);
            await page.locator('[data-control-surface="world"] [data-input-press="jump"]').tap({ trial: true });
        }
        const airborne = page.waitForFunction(() => !window.demianGameApplication.characterManager.activeEntity.grounded);
        if (mobile) await page.locator('[data-control-surface="world"] [data-input-press="jump"]').tap();
        else await page.keyboard.down('Space');
        await airborne;
        if (!mobile) await page.keyboard.up('Space');
        await page.waitForFunction(() => { const e=window.demianGameApplication.characterManager.activeEntity; return e.grounded && e.stateLock<=0; });
        if (checksAirAndSlideExtension) {
            const poses = runnerTransitions ? ['takeoff', 'jump', 'fall', 'land'] : ['launch', 'tuck', 'descend', 'impact'];
            const live = await page.evaluate(() => window.atlasDraws.stop());
            assertDrawnAtlas(live);
            worldAirDraw = live;
            if (legacyHelia) {
                // Preserve the live input, flight, landing and actual draw above.
                // Sample a second jump on the same clock as the legacy walk.
                // A long RAF can otherwise cross a short pose between draws.
                liveWorldAirDraw = live;
                for (const pose of ['takeoff', 'fall', 'land']) {
                    assert.ok(live.frames.some(frame => frame.includes(`_${pose}-`)), 'live ' + pose);
                }
                await watchAtlasDraws(page, 'open-world', ['takeoff', 'jump', 'fall', 'land']);
                worldAirDraw = await withFixedWorldClock(page, async untilDrawn => {
                    if (mobile) await page.locator('[data-control-surface="world"] [data-input-press="jump"]').tap();
                    else await page.keyboard.press('Space');
                    for (const pose of poses) {
                        await untilDrawn(runnerTransitions ? { state: pose } : { suffix: '_' + pose });
                    }
                    return page.evaluate(() => window.atlasDraws.stop());
                });
                assertDrawnAtlas(worldAirDraw);
                await page.waitForFunction(() => {
                    const actor = window.demianGameApplication.characterManager.activeEntity;
                    return actor.grounded && actor.stateLock <= 0;
                });
            }
            for (const pose of poses) {
                assert.ok(worldAirDraw.frames.some(frame => runnerTransitions ? frame.includes(`_${pose}-`) : frame.endsWith(`_${pose}`)), pose);
            }
        }
        let heliaReferenceDraw;
        if (character === 'helia') {
            await watchAtlasDraws(page, 'open-world', ['idle', 'celebrate']);
            const revision = [HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(candidateRevision)
                ? '-' + actionVersion + '-00' : rigHelia ? '-00' : '';
            await withFixedWorldClock(page, async untilDrawn => {
                for (const [direction, keys] of [['ne', ['d', 'w']], ['nw', ['a', 'w']], ['s', ['s']]]) {
                    for (const key of keys) await page.keyboard.down(key);
                    try {
                        await untilDrawn({ walking: direction });
                    } finally {
                        for (const key of keys) await page.keyboard.up(key);
                    }
                    await untilDrawn({ exact: `world_${direction}_idle${revision}` });
                }
            });
        }
        await page.keyboard.press('o');
        await page.waitForFunction(() => window.demianGameApplication.characterManager.activeEntity.state === 'celebrate');
        if (character === 'helia') {
            await page.waitForFunction(name => window.atlasDraws.seen.has(name),
                rigHelia ? 'world_s_celebrate-08' : heliaV166Actions ? `world_s_celebrate-${actionVersion}-08` : refinedHelia ? 'world_s_win' : 'world_s_victory');
            heliaReferenceDraw = await page.evaluate(() => window.atlasDraws.stop());
            assertDrawnAtlas(heliaReferenceDraw);
        }
        await page.screenshot({path:resolve(screenshots, `${character}-world-${width}.png`)});
        let eightWay;
        if ((mojtaba || character === 'helia') && [HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(candidateRevision)) {
            eightWay = await page.evaluate(() => {
                const live = window.demianGameApplication.characterManager.activeEntity;
                const entity = new live.constructor({ character: live.character, atlas: live.atlas });
                const step = (x, z, action = {}) => entity.update(1 / 60, { x, z, ...action });
                try {
                    const gaits = [];
                    for (const x of [.75, .89, .79, .73]) {
                        for (let i = 0; i < 32; i++) step(x, 0, { run: true });
                        gaits.push(entity.state);
                    }
                    const headings = [];
                    for (let i = 0; i < 8; i++) {
                        step(-1, 0);
                        if (entity.direction !== headings.at(-1)) headings.push(entity.direction);
                    }
                    const reversal = entity.lastMoveDirection.x;
                    step(0, -1, { dash: true });
                    return { gaits, headings, reversal, impulse: entity.state, impulseHeading: entity.direction,
                        impulseVelocity: entity.velocity.z };
                } finally {
                    entity.dispose();
                }
            });
            assert.deepEqual(eightWay.gaits, ['run', 'sprint', 'sprint', 'run']);
            assert.deepEqual(eightWay.headings, ['e', 'se', 's', 'sw', 'w']);
            assert.equal(eightWay.reversal, -1);
            assert.equal(eightWay.impulse, 'dash');
            assert.equal(eightWay.impulseHeading, 'n');
            assert.ok(eightWay.impulseVelocity < 0);
            if ([HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(candidateRevision) && !mobile && release) {
                const rows = await checkAcceleration(page);
                eightWay.jumps = await checkWeightedJumps(page);
                await writeFile(resolve(out, character + '-acceleration.json'), JSON.stringify({
                    release: release.releaseId, source: release.sourceCommit, browser: browser.version(),
                    revision: candidateRevision,
                    method: 'One second of input on an isolated actor from the exported Open World build. Fixed steps at 60 Hz grouped into synthetic 30, 60 and 120 Hz frame schedules. No collision resolver or physical frame timing.',
                    rows,
                }, null, 2) + '\n');
            }
        }
        let worldPhysics, arenaProbe;
        if (auditGames) {
            worldPhysics = await page.evaluate(() => {
                const actor = window.demianGameApplication.characterManager.activeEntity;
                return { radius: actor.colliderRadius, walk: actor.walkSpeed, run: actor.runSpeed, sprint: actor.sprintSpeed,
                    gravity: actor.gravity, jump: actor.jumpForce, airControl: actor.airControl, scale: actor.scaleFactor };
            });
            assert.deepEqual(worldPhysics, { radius: .72, walk: 3.55, run: 6.9, sprint: 7.6,
                gravity: 17.5, jump: 6.8, airControl: .58, scale: 1 });
        }
        const games = ['open-world', 'dino-run'];
        const renderedAtlases = { 'open-world': worldDraw, 'dino-run': slideDraw };
        const renderedPortraits = {};
        for (const gameId of ['after-hours','cafe-rush','cafe-critters','coffee-crash','cafe-drift']) {
            await page.evaluate(gameId => window.demianGameApplication.launchGame(gameId), gameId);
            await page.waitForFunction(gameId => window.demianGameApplication.activeGameId === gameId
                && window.demianGameApplication.sessionState === 'playing', gameId, {timeout: 45000});
            if (gameId === 'after-hours' || gameId === 'cafe-rush') {
                const analogGaits = (mojtaba || character === 'helia') && [HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(candidateRevision);
                await watchAtlasDraws(page, gameId, analogGaits ? ['idle', 'walk', 'run', 'sprint'] : ['idle', 'walk', 'sprint']);
                await page.waitForFunction(() => window.atlasDraws.seen.size > 0);
                await press(page.locator('[data-shift-action="confirm"]:visible'));
                for (const key of ['d', 'a', 'w', 's']) {
                    await page.keyboard.down(key);
                    await page.waitForTimeout(260);
                    await page.keyboard.up(key);
                    if (await page.evaluate(() => [...window.atlasDraws.seen].some(frame => frame.includes('_walk-')))) break;
                }
                if (analogGaits) {
                    const steer = x => page.evaluate(x => {
                        const input = window.demianGameApplication.input;
                        const stick = input.activeTouchStick()?.value ?? input.analog;
                        Object.assign(stick, { x, z: 0, magnitude: Math.abs(x) });
                        if (x) input.virtualHeld.add('run');
                        else input.virtualHeld.delete('run');
                    }, x);
                    for (const [x, gait] of [[-.75, 'run'], [1, 'sprint']]) {
                        await steer(x);
                        await page.waitForFunction(gait => [...window.atlasDraws.seen]
                            .some(frame => frame.includes('_' + gait + '-v')), gait, { timeout: 5000 });
                    }
                    await steer(0);
                }
                const drawing = await page.evaluate(() => window.atlasDraws.stop());
                assertDrawnAtlas(drawing);
                assert.ok(drawing.frames.every(frame => frame.startsWith('world_')));
                assert.ok(drawing.frames.some(frame => frame.includes('_walk-')), gameId + ' should draw walking art');
                renderedAtlases[gameId] = drawing;
            } else if (character === 'helia' || arsalCandidate || daryaCandidate || candidate) {
                const entry = gameId === 'cafe-drift'
                    ? page.locator('[data-drift-practice]')
                    : page.locator('[data-shift-action="confirm"]:visible');
                await press(entry);
                const portrait = page.locator('.play-toolbar [data-player-character-portrait]');
                await portrait.waitFor({ state: 'visible' });
                await page.waitForFunction(size => {
                    const image = document.querySelector('[data-player-character-portrait]');
                    return image.complete && image.naturalWidth === size && image.naturalHeight === size;
                }, character === 'helia' ? 688 : 224);
                const preview = await portrait.evaluate(image => ({ path: new URL(image.src).pathname, name: image.alt }));
                assert.deepEqual(preview, { path: character === 'helia' ? '/assets/classic/helia/17.0/portrait.webp'
                    : `/${characterAssetDirectory(character, Boolean(practiceCandidate))}${character}-preview-v${packVersion}.png`,
                    name: candidate ? candidate.displayName.split(' / ')[1] : daryaCandidate ? 'دریا' : arsalCandidate ? 'ارسل' : 'هلیا' });
                renderedPortraits[gameId] = preview;
                await page.screenshot({ path: resolve(screenshots, `${character}-${gameId}-${width}.png`) });
            }
            assert.equal(await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug), character);
            games.push(gameId);
        }
        if (auditGames) {
            const registered = await page.evaluate(() => window.demianGameApplication.registry.list().map(game => game.id));
            assert.deepEqual(registered.sort(), [...games, 'boss-arena'].sort());
            await page.evaluate(() => window.demianGameApplication.launchGame('boss-arena'));
            await page.waitForFunction(() => window.demianGameApplication.activeGameId === 'boss-arena'
                && window.demianGameApplication.sessionState === 'playing');
            await press(page.locator('[data-boss-start]'));
            await page.waitForFunction(() => window.demianGameApplication.activeGame.running);
            assert.equal(await page.evaluate(() => Boolean(window.demianGameApplication.activeGame.referenceAnimation)), dedicatedArena);
            if (dedicatedArena) {
                await page.evaluate(() => {
                    const game = window.demianGameApplication.activeGame;
                    const animation = game.referenceAnimation;
                    const ctx = game.context.renderer.bufferContext;
                    const draw = ctx.drawImage;
                    const seen = new Set();
                    if (animation.pack.character !== 'helia' || !animation.pack.directionalJump) throw Error('Missing Helia combat pack');
                    ctx.drawImage = function (image, ...args) {
                        draw.call(this, image, ...args);
                        const sample = animation.sample();
                        if (animation.pack.classicContours) {
                            const head = window.heliaCombatHeads.get(image);
                            if (!head || head.source !== sample.image || args.length !== 8) return;
                            const { a, b, c, d } = head.matrix;
                            const side = sample.direction === 'right' ? -1 : 1;
                            if (Math.sign(a * d - b * c) !== side) throw Error('Wrong classic fighter direction');
                            const [, , width, height, x, y] = sample.rect;
                            const bodyScale = game.model.player.bodyHeight / sample.bodyHeight;
                            const margin = Math.min(Math.ceil(sample.pivot[0] * 15 / 80), Math.floor((256 - Math.max(width, height)) / 2));
                            const w = width + margin * 2, h = height + margin * 2;
                            const expected = [0, 0, w * 2, h * 2, (x - sample.pivot[0] - margin) * bodyScale,
                                (y - sample.pivot[1] - margin) * bodyScale, w * bodyScale, h * bodyScale];
                            if (expected.some((n, i) => Math.abs(n - args[i]) > .001)) throw Error('Wrong classic fighter crop');
                            seen.add(sample.id + '/' + sample.direction + '/' + sample.frame);
                            return;
                        }
                        const crop = window.heliaCrops?.get(image);
                        if (crop && args.length === 4) {
                            image = crop.source;
                            args = [...crop.box, ...args];
                        }
                        if (image === sample.image && args.length === 8 && args.slice(0, 4).every((n, i) => n === sample.rect[i])) {
                            seen.add(sample.id + '/' + sample.direction + '/' + sample.frame);
                        }
                    };
                    window.atlasDraws = { seen, stop() {
                        ctx.drawImage = draw;
                        return { character: animation.pack.character, profile: animation.pack.profile, frames: [...seen],
                            presentation: animation.pack.presentationRevision };
                    } };
                });
            } else await watchAtlasDraws(page, 'boss-arena', unifiedHelia ? ['idle', 'arena-jab', 'arena-guard'] : ['idle', 'ready', 'wave', 'stop']);
            await page.waitForFunction(() => window.atlasDraws.seen.size > 0);
            if (mobile) await press(page.locator('[data-boss-touch] [data-input-press="light"]'));
            else await page.keyboard.press('j');
            await page.waitForFunction(token => [...window.atlasDraws.seen].some(name => name.includes(token)),
                dedicatedArena ? 'light-1/' : unifiedHelia ? '_arena-jab-' : '_wave');
            const combat = await page.evaluate(() => window.atlasDraws.stop());
            if (dedicatedArena) assert.equal(combat.character, 'helia');
            else assertDrawnAtlas(combat);
            if (starlight) assert.equal(combat.presentation, '16.19');
            renderedAtlases['boss-arena'] = combat;
            await page.screenshot({path:resolve(screenshots, `${character}-boss-arena-${width}.png`)});
            if (mojtaba || compare || restoredHelia || rigHelia) arenaProbe = await arenaCases(page, character, dedicatedArena);
            games.push('boss-arena');
        } else if (candidate && await page.evaluate(() => window.demianGameApplication.registry.has('boss-arena'))) {
            await page.evaluate(() => window.demianGameApplication.launchGame('boss-arena'));
            await page.waitForFunction(() => window.demianGameApplication.activeGameId === 'boss-arena');
            const sprite = await page.evaluate(() => window.demianGameApplication.activeGame.avatar?.atlas.meta);
            assert.equal(sprite.slug, character);
            assert.equal(sprite.artRevision, candidateRevision);
            assert.ok(sprite.frameSize.w >= 88);
            games.push('boss-arena');
        }
        await page.reload();
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        assert.equal(await page.evaluate(() => window.demianGameApplication.characterVisuals.activeSlug), character);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth+1), false);
        let offlineRunner, offlineWorld;
        if (mobile && (character === 'helia' || arsalCandidate || daryaCandidate || candidate)) {
            await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller));
            const { games: cached } = await requestWorkerFromPage(page, 'DEMIAN_PACK_DOWNLOAD', 'dino-run');
            assert.equal(cached['dino-run'], true);
            if (candidate || auditGames) {
                const { games: installed } = await requestWorkerFromPage(page, 'DEMIAN_PACK_DOWNLOAD', 'open-world');
                assert.equal(installed['open-world'], true);
            }
            await context.setOffline(true);
            await page.reload();
            await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
            assert.equal(await page.title(), 'Demian Games');
            await page.evaluate(() => window.demianGameApplication.launchGame('dino-run', { seed: 127 }));
            await page.waitForFunction(() => window.demianGameApplication.activeGame?.model?.status === 'ready');
            await watchAtlasDraws(page, 'dino-run', ['idle', 'run']);
            await press(page.locator('.runner-ready:not(.runner-lesson) [data-input-press="jump"]'));
            await page.waitForFunction(() => [...window.atlasDraws.seen].some(frame => frame.startsWith('side_run_')));
            offlineRunner = await page.evaluate(() => window.atlasDraws.stop());
            assertDrawnAtlas(offlineRunner);
            assert.equal(offlineRunner.revision, pack.expectedRevision);
            if (candidate || auditGames) {
                await page.evaluate(() => window.demianGameApplication.launchGame('open-world'));
                await page.waitForFunction(() => window.demianGameApplication.activeGameId === 'open-world'
                    && window.demianGameApplication.sessionState === 'playing');
                await watchAtlasDraws(page, 'open-world', ['idle']);
                await page.waitForFunction(() => window.atlasDraws.seen.size > 0);
                offlineWorld = await page.evaluate(() => {
                    const { atlas } = window.demianGameApplication.characterManager.activeEntity;
                    return { slug: atlas.meta.slug, variant: atlas.meta.variant, pixels: atlas.meta.frameSize.w };
                });
                assert.deepEqual(offlineWorld, character === 'helia'
                    ? { slug: 'helia', variant: 'lite', pixels: starlight ? 50 : 49 }
                    : { slug: character, variant: 'runtime', pixels: 88 });
                assertDrawnAtlas(await page.evaluate(() => window.atlasDraws.stop()));
            }
        }
        assert.deepEqual(errors, []); assert.deepEqual(failures, []);
        report.viewports.push({width,height,selectedViaUi:true,previewLoaded:true,runnerJump:'passed',
            slide:mobile?'native-touch-passed':'keyboard-passed',birdCleared:true,pack,
            cafeMovement:'passed',cafeJump:'passed',cafeCelebrate:'passed',selectionSurvivesReload:true,
            companion,runnerGaits,runnerDraws,runnerBodyScale,runnerAirDraw,walkScale,runScale,directions:[...observed],
            worldMotionContinuity,worldPhysics,eightWay,runnerProbe,arenaProbe,
            games,renderedAtlases,crawlDirections:[...crawled],crawlDraw,worldSlideDraw,worldActionDraws,worldAirDraw,liveWorldAirDraw,offlineRunner,offlineWorld,heliaReferenceDraw,
            ...(rosterWidths.length ? { rosterWidths } : {}),
            ...(Object.keys(renderedPortraits).length ? { renderedPortraits } : {}),
            ...(runnerTransitions ? { nativeForwardFacing: 'e', runnerSlideTransitions: ['slide-enter', 'slide', 'slide-exit'] } : {}),
            errors,failures});
        await context.close();
        console.log(`${character} browser QA passed: ${width}x${height}`);
    }
    report.status = 'passed';
} catch (error) {
    report.status='failed'; report.error=error.stack;
    for (const context of browser.contexts()) for (const page of context.pages()) {
        await page.screenshot({path:resolve(screenshots,'failure.png')}).catch(()=>{});
    }
    throw error;
} finally {
    await writeFile(resolve(out,character + '-browser-checks.json'), JSON.stringify(report,null,2)+'\n');
    if (traceEnabled) await writeFile(resolve(out,character + '-render-trace.json'), JSON.stringify({
        schema:1, character, sourceCommit:release.sourceCommit, releaseId:release.releaseId,
        artRevision:candidateRevision, coordinateSpace:'camera-compensated-world',
        physicalDeviceMeasured:false, batches:renderTraces,
    })+'\n');
    await browser.close(); await new Promise(done=>server.close(done));
}
