import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dest = root + 'public/assets/classic/hannaneh/17.0/';
const source = root + 'sources/hannaneh-v17/';
mkdirSync(dest, { recursive: true });

function bake(file, input, args, quality) {
    const target = dest + file + '.webp';
    execFileSync('convert', [source + input + '.webp', ...args, '-define', 'webp:method=5', '-quality', String(quality), target]);
    console.log(file, 'sha256-' + createHash('sha256').update(readFileSync(target)).digest('base64'));
}

const cells = [];
for (const center of [250, 677, 1090, 1507, 1927]) {
    cells.push('(', '-clone', '0');
    for (const [y, height, target] of [[30, 190, 276], [220, 213, 203], [433, 271, 321]]) {
        cells.push('(', '-clone', '0', '-crop', '264x' + height + '+' + (center - 132) + '+' + y, '+repage',
            '-resize', '384x' + target + '!', ')');
    }
    cells.push('-delete', '0', '-append', ')');
}
bake('turnaround', 'views', [...cells, '-delete', '0', '+append'], 92);
bake('nocturne', 'key-art', ['-crop', '544x1774+172+0', '+repage', '-bordercolor', 'none', '-border', '10x24', '-resize', 'x1230'], 93);
bake('portrait', 'key-art', ['-crop', '508x496+181+0', '+repage', '-bordercolor', 'none', '-border', '0x6', '-resize', '688x688'], 93);
