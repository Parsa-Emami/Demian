import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const pair = [
    { slug:'helia',name:'هلیا',source:'sources/helia-v1615/helia.webp',reference:'مرجع حرکت · گردنبند نقره‌ای، شلوار پیلی‌دار و ساعت روی مچ چپ',
        sheetSha256:'a0a0055590c81cf24ec3b3faa0eba02c673f1a2fe7079c575f72c28667875a8e' },
    { slug:'hannaneh',name:'حنانه',source:'sources/hannaneh-v17/hannaneh.webp',reference:'موی کوتاه دورنگ، یقهٔ بافت و پوتین بنددار',
        sheetSha256:'d90355b05536363e2e9ce6f11ed71ab05bf3835d10e9a7bd8a072f5cc7d72717' },
];

const pinned = {
    'classic/helia/17.0/turnaround.webp':'1f47b93ef2846e72ff27219f55e3da47d38827b6883677b48ec18a930f6fe608',
    'classic/hannaneh/17.0/turnaround.webp':'b807c49d8cd8fb339e3073c3c53223a9bbd31fd0718d481daf1ddd9634f41852',
    'characters/helia/dino-run-v16/sprites.webp':'fcd235e3daf9d3f363797ee5022a82031a984047e6362a32479d8a57f052e2ad',
    'characters/helia/dino-run-v16/atlas.json':'3b432d1f13d936c9ba815c6dbee21be42ec79d6ec702386c2a07bb4068ed2774',
    'starlight/helia/16.19/world/contours.json':'56231679a8ea22f7055593c27610190370ada63bb134f6b288ef5887a6498813',
    'starlight/helia/16.19/world/detail.json':'22f15bf43679427574cc64100e2addf6b9ed5bd72044ea0718b155a8bd2d572b',
    'starlight/helia/16.19/world/faces.json':'f110942a0cfda8bb46e7ad88b44a0a1971602d0e75a52ab09dcec5ffe44fd29f',
};

export function benchmarks(site) {
    const bytes = file => readFileSync(join(site,'assets',file));
    for (const [file,expected] of Object.entries(pinned)) {
        if (createHash('sha256').update(bytes(file)).digest('hex')!==expected) throw Error('Classic reference changed in '+file);
    }
    const url = file => 'data:image/webp;base64,'+bytes(file).toString('base64');
    const references=pair.map(a=>{
        const sheet=readFileSync(join(import.meta.dirname,'../..',a.source));
        if(createHash('sha256').update(sheet).digest('hex')!==a.sheetSha256) throw Error('Unreviewed sheet for '+a.slug);
        return {...a,baseline:true,texture:url('classic/'+a.slug+'/17.0/turnaround.webp')};
    });
    const runner='characters/helia/dino-run-v16/';
    return { references, runner:{ frames:JSON.parse(bytes(runner+'atlas.json')).frames, texture:url(runner+'sprites.webp') } };
}
