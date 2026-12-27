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
    const { runnerBodyPose, runnerSlidePose } = await import('/rendering2d/HeliaRunnerArms.js');
    const { classicRunnerPose } = await import('/characters/motion/ClassicRunnerMotion.js');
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
    let count = 0, samples = 0;
    for (const [name,frame] of Object.entries(atlas.frames)) {
        const { head, mirror } = classicRunnerPose(name);
        const center = 48 + (mirror ? -1 : 1) * head.center - frame.trim.x;
        const pose = runnerBodyPose(name,frame) ?? runnerSlidePose(name,frame,center);
        if (!pose) continue;
        count++;
        ctx.clearRect(0,0,192,192);
        drawClassicRunner(ctx,avatar,frame,name,0,0,192,192);
        const pixels = ctx.getImageData(0,0,192,192).data;
        const alpha = (x,y) => pixels[(y * 192 + x) * 4 + 3];
        let last = pixels.length - 1;
        while (last >= 0 && pixels[last] < 91) last -= 4;
        const row = 1 + Math.floor(last / (192 * 4));
        if (row !== 2 * Math.max(pose.near.floor,pose.far.floor)) throw Error(name + ' sole at ' + row);
        for (let y=0; y<192; y++) {
            const left = frame.trim.x * 2 - 10;
            const right = (frame.trim.x + frame.w) * 2 + 9;
            if (alpha(left,y) > 127 || alpha(right,y) > 127) throw Error(name + ' clipped at row ' + y);
        }
        const links = [[pose.neck,pose.hip]];
        for (const { shoulder, elbow, hand } of [pose.rear,pose.front])
            links.push([pose.neck,shoulder],[shoulder,elbow],[elbow,hand]);
        for (const { knee, foot } of [pose.near,pose.far]) links.push([pose.hip,knee],[knee,foot]);
        for (const [a,b] of links) for (let t=0; t<=20; t++) {
            const axis = i => Math.round(2 * (a[i] + (b[i] - a[i]) * t / 20));
            const x = mirror ? 191 - axis(0) : axis(0), y = axis(1);
            samples++;
            if (!(alpha(x,y) >= 128)) throw Error(name + ' seam at ' + x + ',' + y);
        }
    }
    return { count, samples };
}

for (const engine of process.argv.includes('--webkit') ? [chromium,webkit] : [chromium]) {
    const browser = await engine.launch(engine === chromium ? { executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE } : {});
    try {
        const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
        await page.route('http://caspian.test/**',route => {
            const path = new URL(route.request().url()).pathname;
            if (path === '/') return route.fulfill({ contentType:'text/html', body:'<!doctype html>' });
            if (!/^\/(?:characters|rendering2d)\/[a-zA-Z0-9/]+\.js$/.test(path)) return route.abort();
            return route.fulfill({contentType:'text/javascript',path:join(game,path)});
        });
        await page.goto('http://caspian.test/');
        const result = await page.evaluate(inspect,data);
        assert.deepEqual(result,{count:544,samples:125664});
        console.log(engine.name(),result);
    } finally {
        await browser.close();
    }
}
