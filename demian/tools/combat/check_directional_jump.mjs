import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { INPUT } from '../../resources/js/game/combat/CombatRules.js';

const variants = [[0,'vertical'],[1,'forward'],[-1,'backward']];

async function openArena(page, url, gesture = 'click') {
    await page.goto(url);
    await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
    await page.locator('[data-screen="cafe-menu"] [data-shell-action="play"]')[gesture]();
    await page.locator('[data-screen="game-selection"] [data-game-launch="boss-arena"]')[gesture]();
    await page.locator('[data-boss-entry]').waitFor({ state: 'visible' });
}

async function newRound(page, slug = 'darya', gesture = 'click') {
    await page.evaluate(async () => window.demianGameApplication.activeGame.startSession({ seed: 42 }));
    await page.locator('[data-boss-entry] [name="mode"]').selectOption('practice');
    await page.locator('[data-boss-entry] [name="difficulty"]').selectOption('story');
    await page.locator('[data-boss-entry] [name="character"]').selectOption(slug);
    await page.locator('[data-boss-start]')[gesture]();
    await page.waitForFunction(() => window.demianGameApplication.activeGame?.running === true);
    assert.equal(await page.evaluate(() => !!window.demianGameApplication.activeGame.referenceAnimation?.pack.directionalJump), true);
}

async function observeFlight(page, sign, variant, initialX) {
    const sample = await page.waitForFunction(expected => {
        const game = window.demianGameApplication.activeGame;
        const frame = game.referenceAnimation?.sample();
        if (game.model.player.y <= 0 || frame?.id !== 'jump' || frame.variant !== expected || frame.phase !== 'apex') return false;
        return { x: game.model.player.x, y: game.model.player.y, direction: frame.direction, variant: frame.variant, frame: frame.frame };
    }, variant);
    const apex = await sample.jsonValue();
    assert.equal(apex.direction, 'right');
    assert.equal(Math.sign(apex.x - initialX), sign);
    if (sign) assert.ok(Math.abs(apex.x - initialX) >= 20);
    return apex;
}

async function observeHold(page) {
    const landed = await page.waitForFunction(() => {
        const game = window.demianGameApplication.activeGame;
        return game.model.player.y === 0 && game.model.player.landingUntil > 0 ? game.model.tick : false;
    });
    const tick = await landed.jsonValue();
    await page.waitForFunction(tick => window.demianGameApplication.activeGame.model.tick >= tick + 8, tick);
    assert.equal(await page.evaluate(jump => window.demianGameApplication.activeGame.frames
        .reduce((sum,[count,mask]) => sum + (mask & jump ? count : 0),0), INPUT.jump), 1);
}

export async function checkDirectionalJumps(browser, url, output) {
    const mobile = await browser.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true,
        deviceScaleFactor:2, reducedMotion:'reduce' });
    const desktop = await browser.newContext({ viewport:{width:1440,height:900} });
    const report = { physicalDeviceMeasured:false, touch:[], gamepad:[], roster:[] };
    const errors = [];
    try {
        const phone = await mobile.newPage();
        phone.on('pageerror', error => errors.push(error.message));
        await openArena(phone,url,'tap');
        const session = await mobile.newCDPSession(phone);
        for (const [sign,variant] of variants) {
            await newRound(phone,'darya','tap');
            const control = phone.locator('[data-boss-touch] [data-virtual-stick]');
            await control.waitFor({ state: 'visible' });
            const stick = await control.boundingBox();
            assert.ok(stick && stick.width >= 64 && stick.height >= 64);
            const center = { x:stick.x+stick.width/2,y:stick.y+stick.height/2,id:21 };
            const target = { ...center,x:center.x+sign*stick.width*.29,y:center.y-stick.height*.29 };
            const initialX = await phone.evaluate(() => window.demianGameApplication.activeGame.model.player.x);
            await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center]});
            await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[target]});
            const apex = await observeFlight(phone,sign,variant,initialX);
            await phone.screenshot({path:resolve(output,`directional-jump-${variant}.jpg`),type:'jpeg',quality:82});
            await observeHold(phone);
            await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            report.touch.push({variant,apex,heldNoRepeat:true});
        }

        const page=await desktop.newPage();
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => {
            window.directionalTestPad = { enabled:false,x:0,z:0 };
            const real = navigator.getGamepads.bind(navigator);
            Object.defineProperty(navigator,'getGamepads',{value:()=>{
                const {enabled,x,z}=window.directionalTestPad;
                return enabled ? [{connected:true,mapping:'standard',index:0,axes:[x,z],
                    buttons:Array.from({length:16},()=>({pressed:false}))}] : real();
            }});
        });
        await openArena(page,url);
        await page.bringToFront();
        for (const [sign,variant] of variants) {
            await newRound(page,'arsal');
            await page.evaluate(()=>Object.assign(window.directionalTestPad,{enabled:true,x:0,z:0}));
            await page.waitForFunction(() => !window.demianGameApplication.input.gamepad.gated);
            const initialX=await page.evaluate(()=>window.demianGameApplication.activeGame.model.player.x);
            await page.evaluate(sign=>Object.assign(window.directionalTestPad,{x:sign*.8,z:-.8}),sign);
            const apex=await observeFlight(page,sign,variant,initialX);
            await observeHold(page);
            await page.evaluate(()=>Object.assign(window.directionalTestPad,{enabled:false,x:0,z:0}));
            await page.waitForFunction(()=>window.demianGameApplication.input.gamepad.gated);
            report.gamepad.push({variant,apex,heldNoRepeat:true});
        }
        await newRound(page,'arsal');
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(()=>window.demianGameApplication.activeGame.referenceAnimation?.sample().variant==='vertical');
        report.keyboard=true;

        report.roster=await page.evaluate(async () => {
            const app=window.demianGameApplication, game=app.activeGame;
            const slugs=[...game.hud.character.options].map(option=>option.value);
            const rows=[];
            app.runtime.pause({notifyGame:false});
            try{
                for(const slug of slugs){
                    await game.startSession({seed:42});
                    await game.begin({slug,choice:'story',mode:'practice',bossId:'clockwork-guardian'});
                    if(!game.running||game.avatar.slug!==slug)throw Error('Unable to load '+slug);
                    const observations=[];
                    for(const [x,variant] of [[0,'vertical'],[1,'forward'],[-1,'backward']]){
                        game.startRound(42,'story');
                        const initialX=game.model.player.x;
                        const frames=new Set();
                        const phases=new Set();
                        for(let tick=0;tick<32;tick++){
                            game.fixedUpdate(1/60,{x,jump:tick===0});
                            const animation=game.referenceAnimation;
                            const air=animation?.air??game.air;
                            if(air?.variant!==variant)throw Error(slug+' wrong variant '+variant);
                            phases.add(air.phase);
                            const sample=animation?.sample();
                            if(sample)frames.add(sample.frame);
                            else frames.add(game.avatar.animator.sample(1).frameName);
                            game.render(1);
                        }
                        if(Math.sign(game.model.player.x-initialX)!==x||frames.size<2||phases.size!==3)
                            throw Error(slug+' invalid jump '+variant);
                        observations.push({variant,distinctFrames:frames.size,phases:[...phases]});
                    }
                    const actions={};
                    const legacy=slug==='helia'&&!game.referenceAnimation;
                    for (const [name,input] of [['light-1',{light:true}],['heavy',{heavy:true}],
                        ['dodge-roll',{dodge:true}],['guard-idle',{guard:true}],['jump-attack',{light:true}]]) {
                        if(legacy) break;
                        game.startRound(42,'story');
                        if(name==='jump-attack') game.fixedUpdate(1/60,{jump:true});
                        const frames=new Set();
                        for(let tick=0;tick<14;tick++){
                            game.fixedUpdate(1/60,tick===0||name==='guard-idle'?{...input,x:-1}:{x:-1});
                            const sample=game.referenceAnimation?.sample();
                            if(sample?.id!==name || sample.direction!=='left') throw Error(slug+' wrong left action '+name);
                            frames.add(sample.frame);
                            game.render(1);
                        }
                        if(frames.size<2) throw Error(slug+' static action '+name);
                        actions[name]=frames.size;
                    }
                    rows.push({slug,actions,independentJumpArt:Boolean(game.referenceAnimation?.pack.directionalJump),
                        articulated:Boolean(game.referenceAnimation?.pack.rig),observations});
                }
            }finally{app.runtime.resume({notifyGame:false});}
            return rows;
        });
        assert.equal(report.roster.length,26);
        const helia = await page.evaluate(() => document.querySelector('meta[name="demian-helia-preview"]')?.content);
        assert.deepEqual(report.roster.filter(row => row.independentJumpArt).map(row => row.slug).sort(),
            helia === '16.7' ? ['arsal', 'darya', 'helia'] : ['arsal', 'darya']);
        assert.equal(report.roster.filter(row=>row.articulated).length,23);
        assert.ok(report.roster.filter(row=>row.articulated||row.independentJumpArt).every(row=>row.observations.every(arc=>arc.distinctFrames===12)));
        assert.deepEqual(errors,[]);
        return report;
    } finally { await desktop.close(); await mobile.close(); }
}
