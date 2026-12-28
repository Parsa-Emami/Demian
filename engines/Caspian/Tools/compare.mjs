import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '../../../demian/node_modules/playwright/index.mjs';
import { serveLoadingSite } from '../../../demian/tools/check_loading_budget.mjs';

const root = resolve(import.meta.dirname, '..');
const site = resolve(process.env.DEMIAN_QA_SITE ?? join(root,'../../playable'));
const json = path => JSON.parse(readFileSync(path,'utf8'));
const digest = data => createHash('sha256').update(data).digest('hex');
const roster = json(join(root,'Roster.json'));
const art = ['Arcade','Helia','Hannaneh','Props','Kit'];
const windows = process.platform === 'win32';

export function compile(output) {
    const core = join(root,'Source/DinoRun59/Private/Run');
    const inputs = ['Course','Simulation','Stage','Canvas'].map(name=>join(core,name+'.cpp'));
    inputs.push(join(root,'Tests/PracticeComparison.cpp'));
    const executable = join(output, windows ? 'frames.exe' : 'frames');
    const options = windows
        ? ['/nologo','/std:c++20','/EHsc','/fp:strict','/I'+core,...inputs,'/Fe'+executable]
        : ['-std=c++20','-ffp-contract=off','-Wall','-Wextra','-Werror','-I'+core,...inputs,'-o',executable];
    execFileSync(process.env.CXX || (windows ? 'cl' : 'g++'),options,{cwd:output});
    const rows = execFileSync(executable,[],{encoding:'utf8',maxBuffer:4*1024*1024}).trim().split('\n').map(line=>JSON.parse(line));
    assert.equal(rows.length,64);
    return rows;
}

function capture(run, output) {
    if (!process.env.UE_ROOT) throw Error('Set UE_ROOT to a built Unreal 5.9 installation for --editor');
    const engine = join(resolve(process.env.UE_ROOT),'Engine');
    const version = json(join(engine,'Build/Build.version'));
    assert.deepEqual([version.MajorVersion,version.MinorVersion],[5,9]);
    const editor = join(engine,'Binaries',windows ? 'Win64/UnrealEditor.exe' : 'Linux/UnrealEditor');
    const log = join(output,'editor.log');
    mkdirSync(join(output,'editor'));
    execFileSync(editor,[join(root,'DinoRun59.uproject'),'-game','-windowed','-ForceRes','-ResX=1280','-ResY=720',
        '-unattended','-NoSound','-NoSplash','-NoScreenMessages','-nop4','-abslog='+log,'-CaspianComparison='+run],
        {cwd:root,timeout:180000,stdio:'inherit'});
    const bytes=readFileSync(log);
    return {log:bytes.toString(bytes[0]===255 && bytes[1]===254 ? 'utf16le' : 'utf8'),version:version.PatchVersion};
}

export function checkCapture(log, run, rows) {
    const prefix = 'Caspian frame '+run+' ';
    const actual = log.split(/\r?\n/).filter(s=>s.includes(prefix)).map(s=>s.slice(s.indexOf(prefix)+prefix.length).trim());
    assert.equal(actual.length,16,'Incomplete Editor HUD capture');
    assert.deepEqual(actual,rows.filter(r=>!r.reduced && r.width===1280)
        .map(r=>[r.hero,r.tick,r.slot,r.width,r.height].join(' ')),'Editor viewport, subject, tick or frame mismatch');
}

export async function setupPage(browser, origin, images, width, height, slug, reduced) {
    const page = await browser.newPage({viewport:{width,height},serviceWorkers:'block',
        reducedMotion:reduced ? 'reduce' : 'no-preference'});
    await page.route('**/native/*.png',route=>{
        const sheet=Number(new URL(route.request().url()).pathname.split('/').pop().split('.')[0]);
        return route.fulfill({body:images[sheet],contentType:'image/png'});
    });
    await page.goto(origin+'/caspian/index.html?manual&qa&seed=271&hero='+slug);
    await page.waitForFunction(()=>window.qa);
    await page.evaluate(async () => {
        window.originals=await Promise.all([0,1,2,3,4].map(async id=>{
            const image = new Image();
            image.src='/native/'+id+'.png';
            await image.decode();
            return image;
        }));
    });
    return page;
}

export async function inspect({row,editor}) {
    const {width,height,hero,tick,slot,clip,score,draws,reduced} = row;
    const {api,draw,key,field} = window.qa;
    const check = (v,reason) => { if (!v) throw Error(hero+'/'+tick+' '+reason); };
    const surface = document.querySelector('canvas');
    check(surface.width===width && surface.height===height,'viewport');
    while (field(0)<tick) {
        const step = field(0)+1;
        if (step===1 || step===2) key(0,step===1);
        if (step===65 || step===89) key(1,step===65);
        api._advance(1/60);
        check(field(0)===step,'stalled replay');
    }
    check(field(0)===tick && field(1)===score && field(2)===1 && field(3)===hero &&
        field(4)===clip && field(5)===slot && field(11)===reduced,'simulation');
    draw();
    check(api._paint(width,height)===draws.length,'draw count');
    let at = api._data()>>>2, worst = 0;
    const canvas = () => {
        const node = document.createElement('canvas');
        node.width = width;
        node.height = height;
        return node.getContext('2d',{willReadFrequently:true});
    };
    const native = canvas();
    let actor;
    for (const op of draws) {
        const [sheet,x,y,w,h,u,v,du,dv,alpha,color] = op;
        check((api.HEAPU32[at]|0)===sheet && api.HEAPU32[at+10]===color,'sheet or tint');
        for (let i=1;i<=9;i++) worst = Math.max(worst,Math.abs(op[i]-api.HEAPF32[at+i]));
        at+=11;
        native.globalAlpha = alpha;
        if (sheet===-1) {
            native.fillStyle = '#'+color.toString(16).padStart(6,'0');
            native.fillRect(x,y,w,h);
        } else {
            if (sheet===1 || sheet===2) {
                check(!actor && sheet===hero+1 && du===192 && dv===192 &&
                    u===slot%14*192 && v===Math.floor(slot/14)*192,'hero atlas window');
                actor = op;
                if (sheet===1) native.imageSmoothingQuality='high';
            }
            native.drawImage(window.originals[sheet],u,v,du,dv,x,y,w,h);
        }
    }
    check(worst<=.001 && actor,'projection drift or missing runner');
    const mask = canvas();
    mask.drawImage(window.originals[hero+1],...actor.slice(5,9),...actor.slice(1,5));
    const pixels = ctx=>ctx.getImageData(0,0,width,height).data;
    const alpha = pixels(mask), expected = pixels(native), shipped = pixels(surface.getContext('2d'));
    function difference(other, reference=expected) {
        let total=0, runner=0, count=0, low=255, high=0;
        for (let i=0;i<expected.length;i+=4) {
            let delta=0;
            for (let j=i;j<i+3;j++) delta+=Math.abs(reference[j]-other[j]);
            total+=delta;
            if (alpha[i+3]>=192) {
                count++;
                runner+=delta;
                low=Math.min(low,other[i]);
                high=Math.max(high,other[i]);
            }
        }
        check(count>100 && high-low>50,'blank runner');
        return {mean:total/(3*width*height),heroMean:runner/(3*count),maskedPixels:count};
    }
    const web = difference(shipped);
    check(web.mean<=5 && web.heroMean<=2,'browser pixel mismatch '+JSON.stringify(web));
    let unreal=null;
    if (editor) {
        const image = new Image();
        image.src=editor;
        await image.decode();
        check(image.width===width && image.height===height,'Editor image size');
        const captured=canvas();
        captured.drawImage(image,0,0);
        const rgba=pixels(captured);
        unreal={...difference(rgba),vsWeb:difference(rgba,shipped)};
        for (const pair of [unreal,unreal.vsWeb])
            check(pair.mean<=35 && pair.heroMean<=35,'Editor image diverged '+JSON.stringify(pair));
    }
    return {worst,web,unreal,canvas:surface.toDataURL(),replay:native.canvas.toDataURL()};
}

async function compare(editor) {
    const run = 'capture_'+randomBytes(12).toString('hex');
    const output = join(root,'Saved/Comparison',run);
    mkdirSync(output,{recursive:true});
    const source = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
    const modified = Boolean(execFileSync('git',['status','--porcelain','--','.'],{cwd:root,encoding:'utf8'}).trim());
    const release = json(join(site,'release-version.json'));
    const images = art.map(name=>readFileSync(join(root,'Content/Run',name+'.png')));
    const manifest = json(join(root,'../../demian/resources/game/caspian.json'));
    for (const [i,key] of ['interior','helia','hannaneh','props','kit'].entries()) {
        const entry = manifest.classic[key] ?? manifest.art[key];
        assert.equal(digest(images[i]),entry.sourceSha256);
        assert.equal('sha256-'+createHash('sha256').update(readFileSync(join(site,entry.path))).digest('base64'),entry.integrity);
    }
    const wasm = readFileSync(join(root,'Preview/play.wasm'));
    assert.equal(digest(wasm),json(join(root,'Preview/build.json')).sha256);
    assert.ok(readFileSync(join(site,'caspian/index.html'),'utf8').includes(wasm.toString('base64')));
    const rows = compile(output);
    const captured = editor ? capture(run,output) : null;
    if (captured) checkCapture(captured.log,run,rows);
    const report = {source,modified,release:release.releaseId,version:release.version,run,seed:271,
        wasm:digest(wasm),editor:captured ? '5.9.'+captured.version : null,
        imageReview:'pending',hardwareCertified:false,renderer:'C++ HUD list replayed on Canvas2D vs shipped Caspian preview',samples:[]};
    const server = serveLoadingSite(site);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    let browser;
    try {
        browser = await chromium.launch({executablePath:process.env.DEMIAN_BROWSER_EXECUTABLE,args:['--disable-gpu']});
        report.chromium = browser.version();
        for (const width of [1280,390]) for (const reduced of [0,1]) for (const hero of [0,1]) {
            const subset = rows.filter(r=>r.hero===hero && r.reduced===reduced && r.width===width);
            assert.deepEqual(subset.map(r=>r.tick),[4,12,24,36,60,68,80,96]);
            const slug = roster.characters[hero].slug;
            const page = await setupPage(browser,'http://127.0.0.1:'+server.address().port,
                images,width,subset[0].height,slug,reduced);
            for (const row of subset) {
                const {tick,slot,clip,height,draws} = row;
                const name = [slug,width,reduced?'reduced':'normal',tick].join('-');
                const image = captured && !reduced && width===1280 ? readFileSync(join(output,'editor',hero+'-'+tick+'.png')) : null;
                const {canvas,replay,...result} = await page.evaluate(inspect,{row,
                    editor:image?'data:image/png;base64,'+image.toString('base64'):null});
                for (const [label,png] of [['canvas',canvas],['replay',replay]])
                    writeFileSync(join(output,name+'-'+label+'.png'),Buffer.from(png.split(',')[1],'base64'));
                report.samples.push({name,width,height,tick,slot,action:roster.clips[clip],drawCount:draws.length,
                    editorSha256:image?digest(image):null,...result});
            }
            await page.close();
        }
    } finally {
        await browser?.close();
        server.close();
    }
    report.summary = {
        samples:report.samples.length,
        editorFrames:report.samples.filter(s=>s.unreal).length,
        draws:report.samples.reduce((sum,s)=>sum+s.drawCount,0),
        maxDrawParameterDrift:Math.max(...report.samples.map(s=>s.worst)),
        maxSceneMean:Math.max(...report.samples.map(s=>s.web.mean)),
        maxRunnerMean:Math.max(...report.samples.map(s=>s.web.heroMean))
    };
    assert.equal(report.summary.editorFrames,editor ? 16 : 0);
    writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(output, report.samples.length+' comparisons',report.editor?'Editor capture needs visual review':'Editor not run');
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
    assert.ok(process.argv.length===2 || (process.argv.length===3 && process.argv[2]==='--editor'));
    await compare(process.argv[2]==='--editor');
}
