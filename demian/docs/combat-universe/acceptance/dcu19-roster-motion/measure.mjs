import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createReadStream, readFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import assert from 'node:assert/strict';
import { capture, compare } from './matched.mjs';

const mime = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.json':'application/json',
    '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2' };
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--enable-precise-memory-info'] });

async function profile(root, candidate) {
    const metadata = JSON.parse(readFileSync(resolve(root,'offline-packs.json')));
    const {version} = JSON.parse(readFileSync(resolve(root,'release-version.json')));
    const server = createServer((request,response) => {
        const path = new URL(request.url, 'http://localhost').pathname;
        const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
        if (!file.startsWith(root + sep)) { response.writeHead(404); response.end(); return; }
        response.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
        response.setHeader('Cache-Control', 'public, max-age=3600');
        createReadStream(file).on('error', () => { response.writeHead(404); response.end(); }).pipe(response);
    });
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    const observations = [];
    let captures;
    try {
        for (const cache of ['cold','warm']) {
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.goto('http://127.0.0.1:' + server.address().port + '/');
            await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
            await page.locator('[data-screen="cafe-menu"] [data-shell-action="play"]').tap();
            await page.locator('[data-screen="game-selection"] [data-game-launch="boss-arena"]').tap();
            await page.locator('[data-boss-entry]').waitFor();
            const data = await page.evaluate(async () => {
                const app = window.demianGameApplication;
                const game = app.activeGame;
                app.runtime.pause({notifyGame:false});
                try {
                    await game.startSession({seed:42});
                    const begin = performance.now();
                    await game.begin({slug:'helia',choice:'story',mode:'practice',bossId:'clockwork-guardian'});
                    if (!game.running || game.avatar.slug !== 'helia') throw Error('Helia unavailable');
                    const ready = performance.now();
                    const intervals = [], draws = [];
                    let last;
                    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
                    for (const [x,action] of [[0,'jump'],[1,'jump'],[-1,'jump'],[0,'light'],[0,'heavy'],[-1,'dodge']]) {
                        game.startRound(42,'story');
                        for (let tick=0; tick<40; tick++) {
                            const now = await frame();
                            if (last !== undefined) intervals.push(now-last);
                            last = now;
                            const start = performance.now();
                            game.fixedUpdate(1/60, {x, [action]:tick===0});
                            game.render(1);
                            draws.push(performance.now()-start);
                        }
                    }
                    const percentile = (samples,p) => +samples.toSorted((a,b)=>a-b)[Math.ceil(samples.length*p)-1].toFixed(2);
                    return {
                        navigationToReadyMs: Math.round(ready), fighterBeginMs: +(ready-begin).toFixed(2),
                        samples: draws.length, renderLoopFps: +(1000*intervals.length/intervals.reduce((a,b)=>a+b)).toFixed(2),
                        frameP95Ms: percentile(intervals,.95), updateAndDrawP95Ms: percentile(draws,.95),
                        jsHeapUsedBytes: performance.memory?.usedJSHeapSize ?? null,
                        profile: game.referenceAnimation?.pack.profile ?? game.avatar.atlas.meta.variant,
                        layeredRig: !!game.referenceAnimation?.pack.rig,
                    };
                } finally { app.runtime.resume({notifyGame:false}); }
            });
            if (cache==='warm') captures=await capture(page,candidate);
            assert.deepEqual(errors, []);
            observations.push({cache, ...data});
            await page.close();
        }
        return {version, captures, release: metadata.release, coreBytes: metadata.coreBytes,
            arenaBytes: metadata.games.find(pack => pack.id==='boss-arena').bytes, observations};
    } finally {
        await context.close();
        server.close();
    }
}

try {
    const results = [];
    for (const path of process.argv.slice(2)) results.push(await profile(resolve(path),results.length===1));
    assert.equal(results.length,2);
    assert.ok(results[0].observations.every(sample=>!sample.layeredRig));
    assert.ok(results[1].observations.every(sample=>sample.layeredRig));
    await compare(browser,results[0].captures,results[1].captures,results.map(r=>r.version));
    for (const result of results) delete result.captures;
    console.log(JSON.stringify({ browser: browser.version(), physicalDeviceMeasured:false,
        fighter:'helia', viewport:[390,844], dpr:2, serviceWorkers:'blocked', renderer:'software', results },null,2));
} finally {
    await browser.close();
}
