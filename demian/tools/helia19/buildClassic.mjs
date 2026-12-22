import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dest = root + 'public/assets/classic/helia/17.0/';
const source = root + 'sources/helia-v17/';
mkdirSync(dest, { recursive: true });

function bake(file, input, args, quality) {
    const target = dest + file + '.webp';
    execFileSync('convert', [source + input + '.webp', ...args, '-define', 'webp:method=5', '-quality', String(quality), target]);
    console.log(file, 'sha256-' + createHash('sha256').update(readFileSync(target)).digest('base64'));
}

const slots = [333, 713, 1079, 1444, 1829];
const cells = [];
for (const center of slots) {
    cells.push('(', '-clone', '0');
    for (const [y, height, target] of [[0, 222, 286], [222, 118, 158], [340, 369, 348]]) {
        cells.push('(', '-clone', '0', '-crop', '318x' + height + '+' + (center - 159) + '+' + y, '+repage',
            '-resize', '384x' + target + '!', ')');
    }
    cells.push('-delete', '0', '-append', '-background', 'none', '-extent', '384x800', ')');
}
bake('turnaround', 'views', [...cells, '-delete', '0', '+append'], 91);
bake('nocturne', 'key-art', ['-resize', 'x1230'], 92);
bake('portrait', 'key-art', ['-crop', '520x520+36+0', '+repage', '-resize', '688x688'], 92);
