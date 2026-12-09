import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
import {renderStaticTemplate} from '../static_template.mjs';
const contract=JSON.parse(readFileSync('tests/fixtures/branding-contract.json','utf8'));
const module=readFileSync('resources/js/ui/TenantBranding.js','utf8');
const mediaModule=readFileSync('resources/js/ui/BrandMedia.js','utf8');
const css=readFileSync('resources/css/tenant-branding.css','utf8');
const icon=readFileSync('public/icons/demian-192.png');
const shell='<html lang="fa" dir="rtl"><head><meta charset="UTF-8"><meta name="demian-brand-profile" content="">@vite([])<style>'+css+'</style></head><body><div data-demian-brand hidden><img data-brand-logo alt="" hidden><span data-brand-name></span><span class="brand__caption">Demian</span></div></body></html>';
const browser=await chromium.launch({headless:true});
const results=[];
try{
    for(const base of ['/','/Demian/']){
        const context=await browser.newContext({viewport:{width:375,height:667},serviceWorkers:'block'});
        const page=await context.newPage();const requested=[];const errors=[];page.on('pageerror',error=>errors.push(error.message));
        const origin='https://branding.example.test';
        await context.route('**/*',async route=>{
            const url=new URL(route.request().url());requested.push(url.pathname);
            if(url.origin!==origin)return route.abort();
            if(url.pathname===base)return route.fulfill({contentType:'text/html; charset=utf-8',body:renderStaticTemplate(shell,{entry:{file:'brand.js'},brandProfile:contract.valid[0]})});
            if(url.pathname===base+'build/BrandMedia.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:mediaModule});
            if(url.pathname===base+'build/brand.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:module+'\nmountBrand(document);'});
            if(url.pathname===base+'icons/demian-192.png')return route.fulfill({contentType:'image/png',body:icon});
            return route.abort();
        });
        await page.goto(origin+base);
        await page.locator('[data-demian-brand]').waitFor({state:'visible'}).catch(error=>{throw Error('Brand fixture did not mount: '+JSON.stringify({errors,requested}),{cause:error});});
        assert.equal(await page.locator('[data-brand-name]').textContent(),contract.valid[0].name);
        await page.waitForFunction(()=>document.querySelector('[data-brand-logo]').naturalWidth>0);
        assert.equal(await page.locator('[data-demian-brand]').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(20, 33, 61)');
        assert.ok(requested.includes(base+'icons/demian-192.png'));
        assert.ok(requested.every(p=>[base,base+'build/brand.js',base+'build/BrandMedia.js',base+'icons/demian-192.png','/favicon.ico'].includes(p)));
        const logo={mime:'image/png',sha256:createHash('sha256').update(icon).digest('hex'),base64:icon.toString('base64')};
        await page.evaluate(async logo=>{const m=await import('./build/BrandMedia.js');await m.applyBrandMedia(document,{font:'system-serif',logo});},logo);
        await page.waitForFunction(()=>document.querySelector('[data-brand-logo]').src.startsWith('data:image/png;base64,')&&document.querySelector('[data-brand-logo]').naturalWidth>0);
        assert.equal(await page.locator('[data-demian-brand]').getAttribute('data-brand-font'),'system-serif');
        await page.evaluate(async logo=>{const m=await import('./build/BrandMedia.js');await m.applyBrandMedia(document,{font:'system-sans',logo:{...logo,sha256:'0'.repeat(64)}});},logo);
        assert.equal(await page.locator('[data-brand-logo]').getAttribute('src'),'icons/demian-192.png');
        await page.evaluate(async()=>{const m=await import('./build/brand.js');m.applyBrand(document,{logo:'https://evil.example/x'});});
        assert.equal(await page.locator('[data-demian-brand]').isHidden(),true);
        assert.equal(await page.locator('[data-brand-logo]').getAttribute('src'),null);
        results.push({base,passed:true});
        await context.close();
    }
}finally{await browser.close();}
mkdirSync('docs/acceptance-lab',{recursive:true});
writeFileSync('docs/acceptance-lab/dea35-branding-browser.json',JSON.stringify({schema:1,phase:'DEA-35',sourceSha:process.env.GITHUB_SHA??null,results,productionAuthorized:false},null,2)+'\n');
