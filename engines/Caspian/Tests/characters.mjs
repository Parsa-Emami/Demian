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
            await page.locator('[data-selection-hero][data-selected-slug="' + slug + '"]').waitFor();
            assert.equal(await page.locator('[data-selection-hero] button, .character-selection dialog').count(),0);
            assert.equal(await page.locator('[data-cast-choice],meta[name="demian-cast"]').count(),0);
            await page.screenshot({path:resolve(dest,'choice.jpg')});
            await page.locator('.character-sheet-close').click();
            await page.evaluate(async()=>window.demianGameApplication.launchGame('dino-run',{seed:127}));
            await page.waitForFunction(()=>window.demianGameApplication.sessionState==='playing');
            await page.keyboard.press('Escape');
            await page.locator('[data-pause-orbit]').click();
            const canvas = page.locator('[data-orbit-canvas]');
            await page.waitForFunction(()=>document.querySelector('[data-orbit-canvas]')?.dataset.revision==='17.0');
            await page.locator('[data-orbit-motion="run"]').click();
            const headings = new Set();
            for (let i=0; i<8; i++) {
                const last = await canvas.getAttribute('data-direction');
                headings.add(last);
                await canvas.screenshot({path:resolve(dest,last+'.png')});
                assert.ok(await canvas.evaluate(c => {
                    const rgba = c.getContext('2d').getImageData(300, 240, 240, 500).data;
                    let ink = 0;
                    for (let k=0; k<rgba.length; k+=4) if (rgba[k]<48 && rgba[k+1]<44 && rgba[k+2]<50 && rgba[k+3]>200) ink++;
                    return ink > 3500;
                }), 'Missing central silhouette ' + last);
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
            assert.equal(await page.locator('[data-manager-shell]').getAttribute('data-sidebar-state'),'collapsed');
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
                if (mode !== 'economy') {
                    await animated.waitFor({ state: 'visible' });
                    assert.equal(await animated.getAttribute('data-helia-portrait'), slug);
                    assert.equal(await animated.count(), 1);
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
                await page.evaluate(id => {
                    const game = window.demianGameApplication.activeGame;
                    const actor = game.avatar ?? game.avatars?.player ?? game.characterManager?.activeEntity;
                    const stats = window.steps = { contacts: 0, drift: 0, start: { ...actor.position } };
                    if (id !== 'open-world') return;
                    const renderer = game.pixelRenderer;
                    const queue = renderer.queueCharacter;
                    renderer.queueCharacter = function (...args) {
                        const metrics = queue.apply(this, args);
                        if (args[2] === 'player' && metrics?.flight?.amount > .05 && !metrics.jumpHeight) {
                            stats.contacts++;
                            stats.drift = Math.max(stats.drift, Math.abs(metrics.anchorY - metrics.screen.y));
                        }
                        return metrics;
                    };
                }, id);
                await page.keyboard.down('ArrowRight');
                await page.waitForFunction(() => {
                    const game = window.demianGameApplication.activeGame;
                    const actor = game.avatar ?? game.avatars?.player ?? game.characterManager?.activeEntity;
                    return Math.abs(actor.position.x - window.steps.start.x) > .05;
                }, null, { timeout: 5000 });
                if (id === 'open-world' && slug === 'helia') {
                    await page.waitForFunction(() => window.steps.contacts >= 2, null, { timeout: 5000 });
                    assert.ok(await page.evaluate(() => window.steps.drift <= .126));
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
