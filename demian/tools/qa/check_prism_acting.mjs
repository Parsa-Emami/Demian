import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import manifest from '../../resources/game/caspian.json' with { type: 'json' };

const game = resolve(import.meta.dirname, '../../resources/js/game');
const site = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname, '../../../playable'));
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
try {
    const page = await browser.newPage();
    await page.route('http://classic.test/**', route => {
        const url = new URL(route.request().url()).pathname;
        const path = url.replace(/^\/prior\//, '/');
        if (path === '/contours') return route.fulfill({ path: join(site, 'assets/starlight/helia/16.19/world/contours.json') });
        if (url !== path && /^\/rendering2d\/(HeliaTurnaround|HannanehClassic)\.js$/.test(path)) {
            return route.fulfill({ contentType: 'text/javascript', path: join(game, '../../../sources/helia-pre-prism', path.split('/').pop()) });
        }
        if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
        const [, slug, sheet] = /^\/(helia|hannaneh)\/(face|runner)$/.exec(path) ?? [];
        if (slug) return route.fulfill({ contentType: 'image/webp', path: join(site, sheet === 'face'
            ? 'assets/classic/' + slug + '/17.0/turnaround.webp' : manifest.art[slug].path) });
        if (!/^\/(?:games\/dino-run|rendering2d|characters\/motion)\/[a-zA-Z0-9]+\.js$/.test(path)) return route.abort();
        return route.fulfill({ contentType: 'text/javascript', path: join(game, path) });
    });
    await page.goto('http://classic.test/');
    const result = await page.evaluate(async preview => {
        const { paintClassicActing } = await import('/rendering2d/ClassicActing.js');
        const { paintHairLight } = await import('/rendering2d/ClassicHairLight.js');
        const { edgeTile } = await import('/games/dino-run/RunnerEdge.js');
        const sheet = async path => {
            const image = new Image();
            image.src = path;
            await image.decode();
            return image;
        };
        const surface = (w, h) => {
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            return canvas.getContext('2d', { willReadFrequently: true });
        };
        const ctx = surface(384, 276), cell = surface(192, 192);
        const [live, prior] = await Promise.all(['', '/prior'].map(async prefix => {
            const { decodeContour, paintContour } = await import(prefix + '/rendering2d/HeliaContours.js');
            const { paintHannanehContour } = await import(prefix + '/rendering2d/HannanehClassic.js');
            return { helia: paintContour, hannaneh: (ctx, row, ...args) => paintHannanehContour(ctx, decodeContour(row), ...args) };
        }));
        const contours = await fetch('/contours').then(response => response.json());
        const stage = surface(320, 320);
        const draws = [];
        const draw = stage.drawImage.bind(stage);
        stage.drawImage = (image, ...args) => {
            if (args[1] === 0 && args[3] >= 276) draws.push([...stage.getTransform().toFloat64Array(), ...args]);
            draw(image, ...args);
        };
        let compared = 0;
        function compare(slug, art, direction, key) {
            const arena = direction === 'left' || direction === 'right';
            const name = 'world_' + direction + '_' + key;
            const face = { x: 80, y: 76, scale: 1 / 2.25, side: direction === 'left' ? -1 : 1 };
            const world = arena ? null : { name, art, lateral: contours.joints[contours.world['world_e_' + key]] };
            const combat = arena ? { expression: key, art } : null;
            const row = contours.joints[arena ? contours.combat[direction][key][0] : contours.world[name]];
            function sample(api) {
                stage.clearRect(0, 0, 320, 320);
                api[slug](stage, row, face, 2, combat, world);
                return { anchors: JSON.stringify(draws.splice(0)), pixels: stage.getImageData(0, 0, 320, 320).data };
            }
            const before = sample(prior);
            const after = sample(live);
            if (before.anchors === '[]' || before.anchors !== after.anchors) throw Error(slug + ' moved head ' + name);
            let changed = 0;
            for (let i = 0; i < before.pixels.length; i++) {
                if (before.pixels[i] === after.pixels[i]) continue;
                if (i >= 320 * 168 * 4) throw Error(slug + ' body changed ' + name);
                changed++;
            }
            if (!changed) throw Error(slug + ' missing acting ' + name);
            compared++;
        }
        const board = preview && surface(1440, 1392);
        if (board) {
            board.fillStyle = '#211829';
            board.fillRect(0, 0, board.canvas.width, board.canvas.height);
        }
        const poses = [16, 51, 82, 109, 130, 170];
        let faces = 0, exposures = 0;
        for (const slug of ['helia', 'hannaneh']) {
            const face = await sheet('/' + slug + '/face');
            for (const direction of ['s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se']) {
                for (const key of ['idle-v1618-00', 'blink-v1618-01', 'blink-v1618-02', 'blink-v1618-04',
                    'walk-v1618-00', 'run-v1618-08~', 'sprint-v1618-16', 'jump-v1618-03']) compare(slug, face, direction, key);
            }
            for (const direction of ['left', 'right']) {
                for (const key of ['combat-idle_0', 'light-1_2', 'light-1_6', 'hit-reaction_1', 'victory_3', 'defeat_1']) {
                    compare(slug, face, direction, key);
                }
            }
            const helia = slug === 'helia';
            const views = helia ? ['s', 'se', 'e', 'n', 'ne'] : ['s', 'se', 'e', 'ne', 'n'];
            for (const [slot, view] of views.entries()) {
                ctx.resetTransform();
                ctx.clearRect(0, 0, 384, 276);
                ctx.drawImage(face, -slot * 384, 0);
                const base = ctx.getImageData(0, 0, 384, 276);
                ctx.scale(2, 2);
                for (const reverse of [false, true]) {
                    for (const flow of [-1, 0, 1]) for (const flutter of [0, 1]) {
                        for (const phase of [0, 1, 2, 3.5, 5]) {
                            const pose = { view, phase, action: 'blink', flutter };
                            ctx.clearRect(0, 0, 192, 138);
                            paintClassicActing(ctx, slug, pose, reverse, flow);
                            const ink = ctx.getImageData(0, 0, 384, 276).data;
                            let area = 0;
                            for (let i = 3; i < ink.length; i += 4) {
                                if (ink[i] < 8) continue;
                                area++;
                                if (base.data[i] < 192) throw Error([slug, view, flow, phase, 'bleed', (i >> 2) % 384, Math.floor(i / 1536)].join(' '));
                            }
                            if (!area || area > ink.length * .025) throw Error([slug, view, phase, 'area', area].join(' '));
                            faces++;
                        }
                    }
                }
                if (!board || slot >= 3) continue;
                for (const [column, phase] of [0, 1, 2, 3.5, 5].entries()) {
                    ctx.putImageData(base, 0, 0);
                    paintHairLight(ctx, slug, view, false);
                    paintClassicActing(ctx, slug, { view, phase, action: 'blink' }, false);
                    board.drawImage(ctx.canvas, column * 288, (slot + (helia ? 0 : 3)) * 207, 288, 207);
                }
            }
            const runner = await sheet('/' + slug + '/runner');
            const cache = new Map();
            for (let i = 0; i < 174; i++) {
                const x = (i % 14) * 192, y = Math.floor(i / 14) * 192;
                cell.clearRect(0, 0, 192, 192);
                cell.drawImage(runner, x, y, 192, 192, 0, 0, 192, 192);
                const source = cell.getImageData(0, 0, 192, 192).data;
                const rim = edgeTile(cache, runner, x, y);
                const ink = rim.getContext('2d').getImageData(0, 0, 192, 192).data;
                let warm = 0, cool = 0;
                for (let j = 0; j < ink.length; j += 4) {
                    if (ink[j+3] < 8) continue;
                    if (!source[j+3]) throw Error(slug + ' detached rim at frame ' + i);
                    if (ink[j] > ink[j+2] + 20) warm++;
                    if (ink[j+2] > ink[j] + 20) cool++;
                }
                if (Math.min(warm, cool) < 40) throw Error([slug, i, warm, cool].join(' '));
                exposures++;
                if (board && poses.includes(i)) {
                    cell.drawImage(rim, 0, 0);
                    board.drawImage(cell.canvas, (helia ? 0 : 720) + poses.indexOf(i) * 120, 1257, 120, 120);
                }
            }
        }
        return { faces, exposures, compared, preview: board && board.canvas.toDataURL() };
    }, Boolean(process.env.DEMIAN_ACTING_PREVIEW));
    if (result.preview) writeFileSync(process.env.DEMIAN_ACTING_PREVIEW, Buffer.from(result.preview.split(',')[1], 'base64'));
    console.log('Classic acting passed', result.compared, 'matched frames,', result.faces, 'head overlays and', result.exposures, 'dual-lit Caspian exposures');
} finally {
    await browser.close();
}
