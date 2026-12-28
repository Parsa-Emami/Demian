import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { crc32 } from 'node:zlib';
import { chromium } from '../../../demian/node_modules/playwright/index.mjs';
import { serveLoadingSite } from '../../../demian/tools/check_loading_budget.mjs';
import { compile, checkCapture, checkImageList, checkMotionPairs, editorFilename, inspect, setupPage } from '../Tools/compare.mjs';

const root = resolve(import.meta.dirname,'..');
const temp = mkdtempSync(join(tmpdir(),'caspian-fixture-'));
let rows;
try {
    rows = compile(temp);
} finally {
    rmSync(temp,{recursive:true,force:true});
}

for (const [width,height] of [[1280,720],[390,844]]) {
    test('standalone '+width+'x'+height+' trace verifies session, hero, tick, slot, viewport and motion',()=>{
        const session = 'capture_000000000000000000000123';
        const frames = rows.filter(r=>r.width===width && r.height===height);
        const trace = frames.map(r=>
            'LogTemp: Display: Caspian frame '+[session,r.hero,r.tick,r.slot,r.width,r.height,r.reduced].join(' '));
        const log = trace.join('\r\n');
        checkCapture(log,session,frames);
        assert.throws(()=>checkCapture(log,'older',frames),/mismatch/);
        assert.throws(()=>checkCapture(trace.slice(1).join('\n'),session,frames),/Incomplete/);
        assert.throws(()=>checkCapture([...trace,trace[0]].join('\n'),session,frames),/Incomplete/);
        assert.throws(()=>checkCapture(log,session,rows.filter(r=>r.width!==width)),/mismatch/);
        for (const corrupt of ['1 4 102','0 5 102','0 4 101']) {
            assert.throws(()=>checkCapture(log.replace('0 4 102',corrupt),session,frames),/mismatch/);
        }
        const duplicate = [...trace.slice(0,16),...trace.slice(0,16)];
        assert.throws(()=>checkCapture(duplicate.join('\n'),session,frames),/mismatch/);
    });
}

test('standalone screenshot names cover both viewports and motion modes exactly once',()=>{
    const names = rows.map(editorFilename);
    assert.equal(new Set(names).size,64);
    assert.equal(names[0],'0-4-1280x720-0.png');
    assert.equal(names.at(-1),'1-96-390x844-1.png');
    checkImageList(names.reverse(),rows);
    assert.throws(()=>checkImageList(names.slice(1),rows),/missing/);
    assert.throws(()=>checkImageList([...names,'old.png'],rows),/Unexpected/);
    assert.throws(()=>checkImageList([...names.slice(1),names[1]],rows),/missing/);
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
    await page.close();
    const portrait = rows.at(-1);
    const reduced = await setupPage(browser,'http://127.0.0.1:'+server.address().port,art,390,844,'hannaneh',1);
    await t.test('rejects a reused normal frame with different PNG metadata at the same reduced-motion slot',async ()=>{
        const normal = await setupPage(browser,'http://127.0.0.1:'+server.address().port,art,390,844,'hannaneh',0);
        const [a,b] = rows.filter(r=>r.hero===1 && r.width===390 && r.tick===4);
        assert.equal(a.slot,b.slot);
        const frame = await normal.evaluate(inspect,{row:a});
        const original = await normal.evaluate(inspect,{row:a,editor:frame.replay});
        await normal.close();
        const png = Buffer.from(frame.replay.split(',')[1],'base64');
        const chunk = Buffer.from('tEXtNote\0Copy');
        const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
        length.writeUInt32BE(chunk.length-4);
        checksum.writeUInt32BE(crc32(chunk));
        const bytes = Buffer.concat([png.subarray(0,-12),length,chunk,checksum,png.subarray(-12)]);
        const editor = 'data:image/png;base64,'+bytes.toString('base64');
        const reused = await reduced.evaluate(inspect,{row:b,editor});
        const distinct = await reduced.evaluate(inspect,{row:b,editor:reused.replay});
        const first = {...a,unreal:original.unreal};
        const second = {...b,unreal:distinct.unreal};
        assert.equal(checkMotionPairs([first,second]),1);
        assert.throws(()=>checkMotionPairs([first,{...b,unreal:reused.unreal}]),/Reused Editor pixels/);
        assert.throws(()=>checkMotionPairs([first]),/Inconclusive/);
        assert.throws(()=>checkMotionPairs([first,{...second,unreal:{...distinct.unreal,
            referencePixelSha256:original.unreal.referencePixelSha256}}]),/Inconclusive/);
    });
    await assert.rejects(reduced.evaluate(inspect,{row:portrait,editor:replay}),/Editor image size/);
    const image = await reduced.evaluate(inspect,{row:portrait});
    const result = await reduced.evaluate(inspect,{row:portrait,editor:image.replay});
    assert.equal(result.unreal.heroMean,0);
    assert.equal(result.unreal.vsWeb.heroMean,result.web.heroMean);
});
