import { cardSource } from './lobby-art.mjs';
import { benchmarks } from './lock.mjs';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build } from 'vite';
import { subjects } from './released-subjects.mjs';
import { buildMotion } from './timeline.mjs';

const root = resolve(import.meta.dirname, '../..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = file => sha(readFileSync(join(root, file)));
const read = file => readFileSync(join(import.meta.dirname, file), 'utf8');

export function prepareSubject(actor) {
    const strip = readFileSync(join(root,actor.source));
    if (sha(strip)!==actor.stripSha256 || strip.length!==actor.bytes || strip.length>334360) {
        throw Error('Invalid turnaround for '+actor.slug);
    }
    return { ...actor, layoutSha256:digest(actor.layout),
        texture:'data:image/webp;base64,'+strip.toString('base64') };
}

export async function renderLab(output, site, external=false) {
    const motion = buildMotion(site);
    const cast = subjects.map(prepareSubject);
    const pairMotion = { name:'cast-pair-motion', enforce:'pre', resolveId(id,importer) {
        if (id==='./HeliaJointFit.js' && importer?.startsWith(join(root,'resources/js/game/rendering2d/'))) return join(import.meta.dirname,'fit.mjs');
    }};
    const bundle = await build({ configFile: false, publicDir: false, plugins:[pairMotion], logLevel:'error', build: {
        write:false, lib:{entry:join(import.meta.dirname,'review.mjs'), name:'ClassicLab', formats:['iife']},
        target: 'es2022', minify:'oxc',
    }});
    const script = bundle[0].output.find(item => item.type === 'chunk').code;
    const directory=site ?? resolve(root,'../playable');
    const { references, runner } = benchmarks(directory);
    for(const actor of [...cast,...references]) {
        const path=actor.baseline?'assets/classic/'+actor.slug+'/17.0/portrait.webp':'cards/'+actor.slug+'-tile.webp';
        actor.thumbnail=external?(actor.baseline?path:'ensemble/'+path)
            :'data:image/webp;base64,'+readFileSync(actor.baseline ? join(directory,path) : cardSource(actor.slug+'-tile.webp')).toString('base64');
    }
    if (external) {
        for (const actor of cast) actor.texture='ensemble/'+actor.slug+'.webp';
        for (const actor of references) actor.texture='assets/classic/'+actor.slug+'/17.0/turnaround.webp';
        runner.texture='assets/characters/helia/dino-run-v16/sprites.webp';
    }
    const payload = JSON.stringify({ motion, cast, references, runner }).replaceAll('<','\\u003c');
    const page = read('review.html').replace('DATA_BLOCK', () => payload).replace('SCRIPT_BLOCK', () => script);
    mkdirSync(dirname(output), { recursive:true });
    writeFileSync(output,page);
    console.log(cast.length, 'review candidates at', output, Buffer.byteLength(page), 'bytes');
}

if (import.meta.filename === resolve(process.argv[1] ?? '.')) {
    await renderLab(resolve(process.argv[2] ?? join(root,'storage/app/qa/cast-3481/index.html')), process.argv[3]);
}
