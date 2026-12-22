import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const crops = {
    ainaz: [107,70,29,96,105,98,33,145],
    amin: [126,80,40,120,126,116,43,177],
    amirreza: [114,62,26,89,114,89,31,151],
    arsal: [71,96,51,141,80,89,15,113],
    dandelox: [120,86,20,104,117,105,18,142],
    darya: [205,114,45,155,205,163,51,236],
    elaheh: [88,74,20,94,88,95,20,124],
    hanna: [113,62,22,80,111,82,20,124],
    hannaneh: [81,75,38,114,222,140,56,260],
    hossein: [134,114,40,148,125,147,44,201],
    iman: [127,76,37,113,125,110,42,166],
    kiana: [106,72,19,89,106,89,19,131],
    marjan: [100,64,17,78,97,79,18,109],
    mobina: [113,71,26,96,112,99,27,145],
    mohana: [102,80,24,100,103,103,22,141],
    mojtaba: [111,87,20,108,111,108,20,145],
    mori: [100,92,32,117,100,118,30,177],
    negar: [98,98,46,141,236,156,56,269],
    rez: [112,72,14,88,112,91,23,142],
    sadro: [126,72,33,98,125,99,30,150],
    setayesh: [95,76,23,98,94,100,24,137],
    tiam: [105,79,22,100,110,103,24,145],
    uzudi: [82,67,16,85,80,85,17,110],
    yalda: [115,91,24,113,114,115,23,160],
    zohre: [66,70,34,101,222,182,52,280],
};

const native = { hannaneh:'hannaneh', negar:'negar', zohre:'zohre-v16-clean-rc1', rez:'rez', mojtaba:'mojtaba-v1618' };
const browser = await chromium.launch({ executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || undefined });
const audit = [];
try {
    const page = await browser.newPage();
    await page.setContent('<canvas width="640" height="960"></canvas>');
    for (const [slug, points] of Object.entries(crops)) {
        const input = native[slug] ? 'sources/' + native[slug] + '/turnaround-native.webp'
            : slug === 'darya' ? 'sources/darya-v16-1/turnaround.webp'
            : 'public/assets/characters/' + slug + (['arsal','uzudi'].includes(slug) ? '/source-v15/poses.webp' : '/source-v14/master.png');
        const face = slug === 'arsal' ? 'sources/arsal-v16-rebuild/face-native.webp'
            : ['hannaneh','negar','zohre'].includes(slug) ? 'sources/' + native[slug] + '/face-native.webp' : input;
        const sources = [...new Set([face,input])];
        const files = await Promise.all(sources.map(path => readFile(path)));
        await page.evaluate(async ({ slot, points, data }) => {
            const ctx = document.querySelector('canvas').getContext('2d');
            ctx.setTransform(1,0,0,1,(slot%5)*128,Math.floor(slot/5)*192);
            const [x,y,r,chin,tx,ty,w,hem] = points;
            const images = await Promise.all(data.map(async url => {
                const img = new Image();
                img.src = url;
                await img.decode();
                return img;
            }));
            const d = chin-y;
            ctx.drawImage(images[0],x-r,y-d*1.35,r*2,d*2.35,0,0,128,112);
            ctx.drawImage(images.at(-1),tx-w,ty,w*2,hem-ty,0,112,128,80);
        }, { slot: audit.length, points, data: files.map((bytes,i) =>
            'data:image/' + sources[i].split('.').pop() + ';base64,' + bytes.toString('base64')) });
        audit.push({ slug, sources: sources.map((path,i) => ({ path, sha256:createHash('sha256').update(files[i]).digest('hex') })) });
    }
    const encoded = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/webp',.98));
    if (!encoded.startsWith('data:image/webp;')) throw Error('Expected WebP');
    await writeFile('resources/js/game/helia3d/WorldFaces.webp',Buffer.from(encoded.split(',')[1],'base64'));
    process.stdout.write(JSON.stringify(audit,null,2)+'\n');
} finally {
    await browser.close();
}
