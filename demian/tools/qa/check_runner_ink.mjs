import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, webkit } from 'playwright';

const game = resolve(import.meta.dirname,'../../resources/js/game');
const source = resolve(process.env.DEMIAN_QA_SITE ?? resolve(import.meta.dirname,'../../../playable'));
const directory = join(source,'assets/characters/helia/dino-run-v16');
const atlas = JSON.parse(readFileSync(join(directory,'atlas.json')));
const image = path => 'data:image/webp;base64,' + readFileSync(path).toString('base64');
const data = { atlas, sheet: image(join(directory,atlas.meta.image)),
    turnaround: image(join(source,'assets/classic/helia/17.0/turnaround.webp')) };

async function inspect({ atlas, sheet, turnaround }) {
    const { drawClassicRunner } = await import('/rendering2d/HeliaNocturne.js');
    const { drawClassicRunner: drawMotion } = await import('/rendering2d/MeshRunner.js');
    const reference = await import('/rendering2d/HeliaNocturne.js?reference');
    const [image,art] = await Promise.all([sheet,turnaround].map(async src => {
        const element = new Image();
        element.src = src;
        await element.decode();
        return element;
    }));
    const avatar = { slug:'helia', atlas:{classicRunner:art}, texture:{image} };
    const cell = document.createElement('canvas');
    cell.width = cell.height = 192;
    const ctx = cell.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingQuality = 'high';
    function render(draw, name, frame, reduced = false) {
        ctx.clearRect(0,0,192,192);
        draw(ctx,avatar,frame,name,0,0,192,192,undefined,reduced);
        return new Uint32Array(ctx.getImageData(0,0,192,192).data.buffer);
    }
    const frames = Object.entries(atlas.frames);
    for (const [name,frame] of frames) {
        const actual = render(drawClassicRunner,name,frame);
        const expected = render(reference.drawClassicRunner,name,frame);
        if (!actual.some(Boolean)) throw Error('Empty frame ' + name);
        for (let i=0; i<actual.length; i++) {
            if (actual[i] !== expected[i]) throw Error(name + ' differs from 3.37 at pixel ' + i);
        }
        for (const reduced of [false, true]) {
            const next = render(drawMotion,name,frame,reduced);
            let changed = 0, ink = 0;
            for (let i=0; i<next.length; i++) {
                if (next[i] !== actual[i]) changed++;
                if (!next[i]) continue;
                if (i < 192 || i >= 191*192 || i%192 === 0 || i%192 === 191) throw Error('Clipped pose ' + name);
                ink++;
            }
            if (changed < 100 || ink < 500) throw Error('Missing live runner ' + name);
        }
    }
    return frames.length;
}

for (const engine of process.argv.includes('--webkit') ? [chromium,webkit] : [chromium]) {
    const browser = await engine.launch(engine === chromium ? { executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE } : {});
    try {
        const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
        await page.route('http://caspian.test/**',route => {
            const {pathname:path, search} = new URL(route.request().url());
            if (search === '?reference' && /^\/rendering2d\/Helia(Nocturne|RunnerArms)\.js$/.test(path)) {
                const archive = join(game, '../../../sources/helia-pre-travel-338', path.split('/').pop());
                const body = readFileSync(archive,'utf8').replace('./HeliaRunnerArms.js','./HeliaRunnerArms.js?reference');
                return route.fulfill({contentType:'text/javascript',body});
            }
            if (path === '/') return route.fulfill({ contentType:'text/html', body:'<!doctype html>' });
            if (!/^\/(?:characters|rendering2d)\/[a-zA-Z0-9/]+\.js$/.test(path)) return route.abort();
            return route.fulfill({contentType:'text/javascript',path:join(game,path)});
        });
        await page.goto('http://caspian.test/');
        const result = await page.evaluate(inspect,data);
        assert.equal(result,708);
        console.log(engine.name(),result);
    } finally {
        await browser.close();
    }
}
