import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '../../../demian/node_modules/playwright/index.mjs';
import { serveLoadingSite } from '../../../demian/tools/check_loading_budget.mjs';
import manifest from '../../../demian/resources/game/caspian.json' with { type: 'json' };

const root = resolve(import.meta.dirname, '..');
const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE ?? resolve(root, '../../demian/_site')));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
const games = [
    ['open-world'], ['dino-run', '.runner-ready [data-input-press="jump"]'],
    ['after-hours','[data-shift-action="confirm"]'], ['cafe-rush','[data-rush-action="confirm"]'],
    ['cafe-critters','[data-critters-dialog-action="confirm"]', true], ['coffee-crash','[data-coffee-dialog-action="start"]', true],
    ['cafe-drift','[data-drift-start]', true], ['boss-arena','[data-boss-start]'],
];
async function exercise(slug, mobile, mode) {
    const dest = resolve(root, 'Saved/Characters', slug + '-' + mode + (mobile ? '-phone' : '-desktop'));
    mkdirSync(dest,{recursive:true});
    const page = await browser.newPage({ viewport: mobile ? { width:390, height:844 } : { width:1440, height:900 },
        hasTouch:mobile, isMobile:mobile, serviceWorkers:'block', reducedMotion: mode === 'economy' ? 'reduce' : 'no-preference' });
    const urls = [], errors = [];
    page.setDefaultTimeout(16000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.ok()) urls.push(new URL(r.url()).pathname.slice(1)); });
    const candidate = manifest.cast[slug];
    try {
        await page.addInitScript(({slug, mode}) => {
            localStorage.setItem('demian.character.slug.v1', slug);
            window.airPasses = 0;
            for (const type of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
                if (!type) continue;
                const radial = type.prototype.createRadialGradient;
                type.prototype.createRadialGradient = function (...args) {
                    const game = window.demianGameApplication;
                    if (game?.activeGameId !== 'open-world' && args[5] === .38 && args[2] === 0) window.airPasses++;
                    return radial.apply(this, args);
                };
            }
            if (mode === 'economy') Object.defineProperty(navigator,'connection',{ value:{saveData:true} });
        },{slug,mode});
        if (mode === 'broken') await page.route('**/caspian/' + slug + '/*', r => r.abort());
        await page.goto(origin+'/?cast=higgsfield');
        await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
        const expected = 'assets/classic/'+slug+'/17.0/portrait.webp';
        await page.waitForFunction(path=>document.querySelector('[data-lobby-active-avatar]')?.src.endsWith(path), expected);
        if (mode === 'classic') {
            assert.ok(urls.includes('assets/classic/'+slug+'/17.0/nocturne.webp'));
            await page.screenshot({path:resolve(dest,'lobby.jpg')});
            await page.locator('.menu-character-button').click();
            await page.locator('[data-helia-view]').waitFor({state:'visible'});
            assert.equal(await page.locator('[data-cast-choice],meta[name="demian-cast"]').count(),0);
            await page.screenshot({path:resolve(dest,'choice.jpg')});
            await page.locator('[data-helia-view]').click();
            const canvas = page.locator('[data-orbit-canvas]');
            await page.waitForFunction(()=>document.querySelector('[data-orbit-canvas]')?.dataset.revision==='17.0');
            await page.locator('[data-orbit-motion="run"]').click();
            const headings = new Set();
            for (let i=0; i<8; i++) {
                const last = await canvas.getAttribute('data-direction');
                headings.add(last);
                await canvas.screenshot({path:resolve(dest,last+'.png')});
                await page.keyboard.press('ArrowRight');
                await page.waitForFunction(previous=>document.querySelector('[data-orbit-canvas]').dataset.direction!==previous,last);
            }
            assert.equal(headings.size,8);
            assert.ok(urls.includes('assets/classic/'+slug+'/17.0/turnaround.webp'));
            await page.locator('[data-orbit-close]').click();
            await page.reload();
            await page.waitForFunction(()=>window.demianGameApplication?.sessionState==='menu');
        }
        for(const [id,button,portrait] of games) {
            await page.evaluate(id=>window.demianGameApplication.launchGame(id,{seed:127}),id);
            if(button) await page.locator(button).first().click();
            if(portrait) await page.waitForFunction(({slug,expected})=>{
                const img=document.querySelector('[data-player-portrait]');
                return img?.dataset.playerPortrait===slug && img.naturalWidth===688 && img.src.endsWith(expected);
            },{slug,expected});
            else await page.waitForFunction(({slug,id})=>{
                const app=window.demianGameApplication, game=app.activeGame;
                const actor=game?.avatar??game?.avatars?.player??game?.characterManager?.activeEntity;
                const atlas=actor?.atlas;
                return app.activeGameId===id && atlas?.meta.slug===slug &&
                    (atlas.contours?.turnaround??atlas.classicRunner)?.naturalWidth===1920;
            },{slug,id});
            if (portrait) {
                const animated = page.locator('canvas[data-helia-portrait]');
                if (slug === 'helia' && mode !== 'economy') {
                    await animated.waitFor({ state: 'visible' });
                    const snapshot = await animated.evaluate(c => c.toDataURL());
                    await page.waitForFunction(first => document.querySelector('canvas[data-helia-portrait]')?.toDataURL() !== first, snapshot);
                } else {
                    assert.equal(await animated.count(), 0);
                    assert.ok(await page.locator('[data-player-portrait]').isVisible());
                }
            }
            if(id==='dino-run' && mode==='classic') {
                await page.waitForFunction(()=>window.demianGameApplication.activeGame?.caspian?.active);
                assert.ok(urls.includes(manifest.classic[slug].path));
            }
            if(['open-world','after-hours','cafe-rush'].includes(id)){
                const before = await page.evaluate(id => {
                    if (id === 'open-world') {
                        const renderer = window.demianGameApplication.activeGame.pixelRenderer;
                        const queue = renderer.queueCharacter;
                        renderer.queueCharacter = function (...args) {
                            const metrics = queue.apply(this, args);
                            if (args[2] === 'player' && metrics?.flight?.lift > .015) window.airPasses++;
                            return metrics;
                        };
                    }
                    return window.airPasses;
                }, id);
                await page.keyboard.down('ArrowRight');
                if (slug === 'helia' && (id === 'open-world' || mode !== 'economy')) {
                    await page.waitForFunction(n => window.airPasses > n, before, { timeout: 3500 });
                } else {
                    await page.waitForTimeout(330);
                    assert.equal(await page.evaluate(() => window.airPasses), before);
                }
                await page.keyboard.up('ArrowRight');
            }
            assert.ok(await page.evaluate(()=>!window.demianGameApplication.activeGame?.renderFailureCount));
            if(mode==='classic')await page.screenshot({path:resolve(dest,id+'.jpg')});
            console.log(slug,mobile?'phone':'desktop',mode,id);
        }
        if(mode==='economy')assert.ok(!urls.some(path=>path.startsWith('caspian/')));
        assert.ok(!urls.includes(manifest.art[slug].path));
        for (const key of ['portrait','figure','views']) assert.ok(!urls.includes(candidate[key].path));
        assert.deepEqual(errors,[]);
    } catch (error) {
        console.error(slug,mode,errors);
        await page.screenshot({path:resolve(dest,'failure.jpg')});
        throw error;
    } finally { await page.close(); }
}

try {
    for(const mode of ['classic','economy','broken']){
        for(const slug of Object.keys(manifest.cast)){
            await exercise(slug,true,mode);
            if(mode==='classic')await exercise(slug,false,mode);
        }
    }
} finally { await browser.close(); server.close(); }
