import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build } from 'vite';
import { subjects } from './subjects.mjs';
import { buildMotion } from './timeline.mjs';

const root = resolve(import.meta.dirname, '../..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = file => sha(readFileSync(join(root, file)));
const read = file => readFileSync(join(import.meta.dirname, file), 'utf8');
const run = (binary, args) => execFileSync(binary, args, { maxBuffer: 8 * 1024 * 1024 });

export function prepareSubject(actor) {
    const { source, slug, layout, order, top, bottom, chin, gaze, centers, offsets } = actor;
    const file = join(root, source);
    const [w,h] = String(run('identify',['-format','%w %h',file])).split(' ').map(Number);
    const columns = source.endsWith('.png') || slug === 'mojtaba' ? 8 : 4;
    const unit = (bottom - top) / 190;
    const span = Math.min(Math.round(unit * 168), Math.floor(w / columns * .96));
    const args = [file];
    for (const index of order) {
        const i = Math.abs(index);
        const center = centers?.[i] ?? (w / columns) * (i % columns + .5);
        const x = Math.round(center + unit * (offsets?.[i] ?? 0) - span / 2);
        const y = Math.round((i >= columns ? h / 2 : 0) + top - unit * 4);
        const size = span + 'x' + Math.round(200 * unit);
        const signed = n => (n >= 0 ? '+' : '') + n;
        args.push('(', '-clone', '0', '-background', 'none', '-gravity', 'NorthWest',
            '-extent', size + signed(x) + signed(y), '+repage', '-resize', 'x200',
            '-gravity', 'North', '-extent', '168x208+0-2');
        if (index < 0) args.push('-flop');
        args.push(')');
    }
    const strip = run('convert', [...args, '-delete', '0', '+append', '-quality', '94', 'webp:-']);
    if (strip.length > 334360) throw Error('Oversized source strip for ' + slug);
    const eyes = [(168 - gaze[0]) * 384 / 168, gaze[1] * 276 / chin];
    return { ...actor, sheetSha256: digest(source), layoutSha256: digest(layout), eyes,
        widthPx: 1344, heightPx: 208, bytes: strip.length, stripSha256: sha(strip),
        texture: 'data:image/webp;base64,' + strip.toString('base64') };
}

export async function renderLab(output, site) {
    const motion = buildMotion(site);
    const cast = subjects.map(prepareSubject);
    const bundle = await build({ configFile: false, publicDir: false, logLevel:'error', build: {
        write:false, lib:{entry:join(import.meta.dirname,'review.mjs'), name:'ClassicLab', formats:['iife']},
        target: 'es2022', minify:'oxc',
    }});
    const script = bundle[0].output.find(item => item.type === 'chunk').code;
    const payload = JSON.stringify({ motion, cast }).replaceAll('<','\\u003c');
    const page = read('review.html').replace('DATA_BLOCK', () => payload).replace('SCRIPT_BLOCK', () => script);
    mkdirSync(dirname(output), { recursive:true });
    writeFileSync(output,page);
    console.log(cast.length, 'review candidates at', output, Buffer.byteLength(page), 'bytes');
}

if (import.meta.filename === resolve(process.argv[1] ?? '.')) {
    await renderLab(resolve(process.argv[2] ?? join(root,'storage/app/qa/cast-3481/index.html')), process.argv[3]);
}
