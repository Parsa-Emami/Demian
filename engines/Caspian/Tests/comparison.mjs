import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { chromium } from '../../../demian/node_modules/playwright/index.mjs';
import { serveLoadingSite } from '../../../demian/tools/check_loading_budget.mjs';
import { compile, checkCapture, inspect, setupPage } from '../Tools/compare.mjs';

const root = resolve(import.meta.dirname,'..');
const temp = mkdtempSync(join(tmpdir(),'caspian-fixture-'));
let rows;
try {
    rows = compile(temp);
} finally {
    rmSync(temp,{recursive:true,force:true});
}

test('standalone HUD trace must belong to this session and match every hero, tick, slot and viewport',()=>{
    const session = 'capture_000000000000000000000123';
    const trace = rows.filter(r=>!r.reduced && r.width===1280).map(r=>
        'LogTemp: Display: Caspian frame '+[session,r.hero,r.tick,r.slot,r.width,r.height].join(' '));
    const log = trace.join('\r\n');
    checkCapture(log,session,rows);
    assert.throws(()=>checkCapture(log,'older',rows),/Incomplete/);
    assert.throws(()=>checkCapture(trace.slice(1).join('\n'),session,rows),/Incomplete/);
    assert.throws(()=>checkCapture([...trace,trace[0]].join('\n'),session,rows),/Incomplete/);
    for (const corrupt of ['1 4 102','0 5 102','0 4 101']) {
        assert.throws(()=>checkCapture(log.replace('0 4 102',corrupt),session,rows),/mismatch/);
    }
    assert.throws(()=>checkCapture(log.replace('1280 720','1280 800'),session,rows),/mismatch/);
});

test('draw-list and image checks reject drift, blank frames and misaligned captures',async t=>{
    const server = serveLoadingSite(resolve(process.env.DEMIAN_QA_SITE ?? join(root,'../../playable')));
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(()=>server.close());
    const browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,args:['--disable-gpu']});
    t.after(()=>browser.close());
    const art = ['Arcade','Helia','Hannaneh','Props','Kit'].map(name=>readFileSync(join(root,'Content/Run',name+'.png')));
    const row = rows[0];
    const page = await setupPage(browser,'http://127.0.0.1:'+server.address().port,art,1280,720,'helia',0);
    const {replay,unreal} = await page.evaluate(inspect,{row});
    assert.equal(unreal,null);
    const fixture = await page.evaluate(inspect,{row,editor:replay});
    assert.equal(fixture.unreal.mean,0);
    assert.equal(fixture.unreal.vsWeb.mean,fixture.web.mean);
    assert.equal(fixture.unreal.vsWeb.heroMean,fixture.web.heroMean);
    await assert.rejects(page.evaluate(inspect,{row:{...row,slot:row.slot+1}}),/simulation/);
    const draws = structuredClone(row.draws);
    draws.find(op=>op[0]===1)[2]+=1;
    await assert.rejects(page.evaluate(inspect,{row:{...row,draws}}),/projection drift/);
    const images = await page.evaluate(()=>{
        const frame=document.createElement('canvas');
        const small=frame.toDataURL();
        frame.width=1280;
        frame.height=720;
        const blank=frame.toDataURL();
        frame.getContext('2d').drawImage(document.querySelector('canvas'),130,0);
        return [small,blank,frame.toDataURL()];
    });
    for (const editor of images)
        await assert.rejects(page.evaluate(inspect,{row,editor}),/Editor image size|blank runner|image diverged/);
});
