import { route } from './lantern_route.mjs';
import { LanternTrial } from '../../resources/js/game/games/boss-arena/LanternTrial.js';
import { INPUT } from '../../resources/js/game/combat/CombatRules.js';
import { chromium } from 'playwright';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { serveLoadingSite } from '../check_loading_budget.mjs';
import { techniques } from '../../resources/js/game/games/boss-arena/LanternPresentation.js';

const root = resolve(process.env.DEMIAN_QA_SITE ?? '_site');
const output = resolve(process.env.DEMIAN_QA_REPORT_DIR ?? 'storage/app/qa/court');
mkdirSync(output, { recursive: true });
const server = serveLoadingSite(root);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE });
try {
    for (const slug of ['helia', 'hannaneh']) for (const mobile of [false, true]) {
        const viewport = mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 };
        const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile,
            reducedMotion: mobile ? 'reduce' : 'no-preference' });
        const errors = [];
        page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
        await page.addInitScript(({ slug, mobile }) => {
            localStorage.setItem('demian.character.slug.v1', slug);
            if (mobile) Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
        }, {slug,mobile});
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
        await page.evaluate(async()=>{
            const app=window.demianGameApplication;
            await app.launchGame('boss-arena',{seed:271});
            app.runtime.pause({notifyGame:false});
        });
        const entry=page.locator('[data-boss-entry]');
        let passes=0, ticks=0;
        for (const [level, choice] of ['story','standard','expert'].entries()) for (const style of techniques.keys()) {
            if (passes) await page.evaluate(()=>window.demianGameApplication.activeGame.startSession({seed:271}));
            await entry.locator('[name=mode]').selectOption('lantern-arena');
            await entry.locator('[name=boss]').selectOption('style-'+style);
            await entry.locator('[name=difficulty]').selectOption(choice);
            await page.locator('[data-boss-start]')[mobile?'tap':'click']();
            await page.waitForFunction(()=>window.demianGameApplication.activeGame.trial);
            const t=new LanternTrial(), inputs=[];
            t.start(0,Number(slug==='hannaneh'),level,271,style);
            while (!t.result && t.tick<4000) {
                const mask=route(t);
                inputs.push({ x:mask&INPUT.right?1:mask&INPUT.left?-1:0, light:!!(mask&INPUT.light), heavy:!!(mask&INPUT.heavy),
                    guard:!!(mask&INPUT.guard),parry:!!(mask&INPUT.parry),jump:!!(mask&INPUT.jump),special:!!(mask&INPUT.special) });
                t.step(mask);
            }
            assert.equal(t.result,1);
            const result=await page.evaluate(({inputs,takeShot})=>{
                const g=window.demianGameApplication.activeGame;
                const state=g.trial, phases=new Set();
                let shot=null;
                for (const input of inputs) {
                    g.fixedUpdate(1/60,input);
                    phases.add(state.phase);
                    if (state.tick%9===0 || state.event || state.result || state.tick===68) g.render(1);
                    if (takeShot && state.tick===68) shot=g.renderer.surface.bufferCanvas.toDataURL('image/png').split(',')[1];
                }
                return {shot,phases:[...phases],slug:g.trialActors[0].pack.character,
                    stats:[state.technique,state.tick,state.hp,state.life,state.result,state.score,state.level]};
            },{inputs,takeShot:level===1});
            assert.deepEqual(result.stats,[style,t.tick,t.hp,0,1,t.score,level]);
            assert.equal(result.slug,slug);
            assert.deepEqual(result.phases,Array.from({length:t.phases},(_,i)=>i+1));
            assert.deepEqual(errors,[]);
            if (result.shot) writeFileSync(resolve(output,slug+'-'+viewport.width+'-'+style+'.png'),Buffer.from(result.shot,'base64'));
            passes++;
            ticks+=t.tick;
        }
        console.log({slug,mobile,passes,ticks});
        await page.close();
    }
} finally {
    await browser.close();
    server.close();
}
