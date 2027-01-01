import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { verifyClassicSheet } from './classic_sheet_standard.mjs';
import standard from '../../docs/character-standards/cqa-01/classic-pair-3.42.0.json' with { type: 'json' };

const site = resolve(process.env.DEMIAN_QA_SITE || '_site');
const character = process.argv[3] ?? 'helia';
assert.ok(['helia', 'hannaneh'].includes(character), 'Expected a Classic character');
const output = resolve(process.argv[2] || 'storage/app/qa/' + character + '-sheets');
const modules = resolve(import.meta.dirname,'../../resources/js/game');
const server = serveLoadingSite(site);
const {version, releaseId, sourceCommit} = JSON.parse(readFileSync(join(site,'release-version.json')));
const record = { version, releaseId, sourceCommit, tickRate:60, character, pages:[], clips:[] };
const columns = 12;
const capacity = columns ** 2;
mkdirSync(output,{recursive:true});

async function prepare({group, character}) {
    const app = window.demianGameApplication;
    await app.launchGame(group === 'world' ? 'open-world' : group === 'runner' ? 'dino-run' : 'boss-arena', {seed:271});
    app.runtime.pause({ notifyGame:false });
    const game = app.activeGame;
    const actor = group === 'world' ? game.characterManager.activeEntity : game.avatar;
    if ((actor.slug ?? actor.atlas.meta.slug) !== character) throw Error('Unexpected actor');
    const atlas = actor.atlas;
    const entries = new Map();
    const clips = [];
    const slot = (key,draw) => {
        if (!entries.has(key)) entries.set(key, {id:entries.size,key,draw});
        return entries.get(key).id;
    };
    if (group === 'combat') {
        const pack = game.referenceAnimation.pack;
        if (pack.classicContours?.slug !== character) throw Error('Missing Classic combat');
        const plain = document.createElement('canvas').getContext('2d');
        for (const set of [pack,pack.directionalJump]) {
            for (const [direction,all] of Object.entries(set.clips)) {
                for (const [name,clip] of Object.entries(all)) {
                    const frames = [], ticks = [];
                    clip.frames.forEach((first,i) => {
                        const mid = clip.midpoints[i];
                        const duration = clip.durations[i];
                        for (const rect of mid ? [first,mid] : [first]) {
                            const key = direction + '/' + name + '_' + i + (rect === first ? '' : '~');
                            frames.push(slot(key, (ctx,size) => {
                                plain.drawImage = (...args) => ctx.drawImage(...args);
                                ctx.translate(size/2,size*.88);
                                const sample = {id:name,frame:i,direction,image:set.images[direction],rect,
                                    pivot:pack.pivot,bodyHeight:pack.bodyHeight};
                                game.renderer.drawPlayer(plain,{status:'bake',player:{bodyHeight:size*.60}},
                                    actor,0,0,1,{sample:()=>sample},false);
                            }));
                            ticks.push(!mid ? duration : rect === first ? Math.ceil(duration/2) : Math.floor(duration/2));
                        }
                    });
                    clips.push({group,name,direction,frames,ticks,loop:!!clip.loop});
                }
            }
        }
    } else {
        const { drawHeliaAirPose } = await import('/source/rendering2d/HeliaAirPose.js');
        const { drawClassicRunner } = await import('/source/rendering2d/HeliaNocturne.js');
        const { drawHannanehRunner } = await import('/source/rendering2d/HannanehClassic.js');
        const { runnerContact } = await import('/source/games/dino-run/RunnerContact.js');
        const world = group === 'world';
        if ((world ? atlas.contours?.turnaround : atlas.classicRunner)?.naturalWidth !== 1920) throw Error('Missing Classic texture');
        const base = world ? await fetch('assets/characters/'+character+'/'+character+'-atlas-v16-detail.json').then(r=>r.json()) : atlas;
        for (const [name,clip] of Object.entries({...base.animations,...(world ? base.arenaAnimations : {})})) {
            for (const [direction,keys] of Object.entries(clip.framesByDirection)) {
                const frames = [];
                const airborne = /^(jump|fall|hover|hop)$/.test(name);
                const speed = airborne ? .86 : name === 'sprint' ? 1 : name === 'run' ? .9 : name === 'walk' ? .72 : 0;
                const doubled = world && ['walk','run','sprint'].includes(name);
                for (const key of keys) {
                    for (const frameName of doubled ? [key,key+'~'] : [key]) {
                        const frame = atlas.frames[frameName];
                        if (!frame) throw Error('Missing ' + frameName);
                        frames.push(slot(frameName,(ctx,size) => {
                            if (world) {
                                const flight = { clock:0, amount:speed, drift:0, airborne };
                                if (!drawHeliaAirPose(ctx,atlas,{frameName},flight,0,0,size,size,false)) throw Error(frameName);
                            } else if (character === 'hannaneh') {
                                drawHannanehRunner(ctx, atlas.classicRunner, key, 0, 0, size, size, { state:name });
                            } else {
                                drawClassicRunner(ctx,actor,frame,key,0,size*runnerContact(key,!airborne),size,size,name,false);
                            }
                        }));
                    }
                }
                clips.push({group,name,direction,frames,fps:clip.fps * (doubled ? 2 : 1),loop:!!clip.loop});
            }
        }
    }
    window.exposures = [...entries.values()];
    return { count:entries.size, clips };
}

function paint({ offset, count, size, columns }) {
    const sheet = document.createElement('canvas');
    const frames = window.exposures.slice(offset,offset+count);
    sheet.width = size * columns;
    sheet.height = size * Math.ceil(frames.length/columns);
    const out = sheet.getContext('2d');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const keys = [], bounds = [];
    frames.forEach(({key,draw},i) => {
        ctx.clearRect(0,0,size,size);
        ctx.save();
        draw(ctx,size);
        ctx.restore();
        const pixels = ctx.getImageData(0,0,size,size).data;
        let l = size, r = -1, top = size, bottom = -1;
        for (let j=3;j<pixels.length;j+=4) if (pixels[j]>63) {
            const n = j >> 2, x = n%size, y = Math.floor(n/size);
            if (x < l) l = x;
            if (x > r) r = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
        }
        if (r-l < 12 || bottom-top < 12 || !l || !top || r === size-1 || bottom === size-1) throw Error([key,l,top,r,bottom].join('/'));
        keys.push(key);
        bounds.push([l,top,r+1,bottom+1]);
        out.drawImage(canvas,i%columns*size,Math.floor(i/columns)*size);
    });
    const png = sheet.toDataURL().split(',')[1];
    sheet.width = sheet.height = 1;
    return {png,keys,bounds};
}

let browser;
try {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE});
    record.browser = browser.version();
    for (const [group, spec] of Object.entries(standard.groups)) {
        const expected = spec.frames;
        for (let start=0; start<expected; start+=capacity*5) {
            const page = await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
            page.on('requestfailed', r=>console.error('Unavailable', r.url(), r.failure()));
            await page.route('**/game/*.json', route => {
                const path = new URL(route.request().url()).pathname;
                if (!/^\/game\/[a-z0-9-]+\.json$/.test(path)) return route.abort();
                return route.fulfill({contentType:'application/json', path:join(modules,'../..',path)});
            });
            await page.route('**/source/**',route=>{
                const path = new URL(route.request().url()).pathname;
                if (!/^\/source\/(?:rendering2d|characters|characters\/(?:motion|manifests)|games\/dino-run)\/[A-Za-z0-9]+\.js$/.test(path)) return route.abort();
                return route.fulfill({contentType:'text/javascript',path:join(modules,path.slice(8))});
            });
            await page.addInitScript(slug=>localStorage.setItem('demian.character.slug.v1',slug), character);
            await page.goto('http://127.0.0.1:'+server.address().port);
            await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
            const { count, clips } = await page.evaluate(prepare,{group, character});
            assert.equal(count,expected,group);
            assert.ok(clips.every(c=>c.frames.length && (c.fps>0 || c.ticks.every(t=>t>0))));
            if (!start) record.clips.push(...clips);
            const { cell:size, pivot } = spec;
            for (let offset=start;offset<Math.min(count,start+capacity*5);offset+=capacity) {
                const {png,keys,bounds} = await page.evaluate(paint,{offset,count:capacity,size,columns});
                const name = group+'-'+String(1+offset/capacity).padStart(2,'0')+'.png';
                const bytes = Buffer.from(png,'base64');
                writeFileSync(join(output,name),bytes);
                const sha256 = createHash('sha256').update(bytes).digest('hex');
                record.pages.push({group,name,offset,size,columns,pivot,sha256,keys,bounds});
            }
            await page.close();
            console.log(group,start,count,clips.length);
        }
    }
    verifyClassicSheet(record, output);
    writeFileSync(join(output,'atlas.json'),JSON.stringify(record)+'\n');
} finally {
    await browser?.close();
    server.close();
}
