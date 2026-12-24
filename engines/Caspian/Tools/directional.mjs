import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import roster from '../Roster.json' with { type: 'json' };

const project = resolve(import.meta.dirname, '..');
const out = join(project, 'Saved/Directional');
const layouts = {
    helia: [
        [0, 310, 298, 37, 15, 281],
        [1, 311, 297, 49, 24, 284],
        [2, 320, 313, 40, 13, 285],
        [4, 328, 299, 28, 11, 286],
        [3, 320, 299, 12, 14, 288, true],
    ],
    hannaneh: [
        [0, 328, 287, 28, 10, 279],
        [1, 325, 286, 18, 25, 279],
        [2, 315, 282, 30, 11, 283],
        [3, 328, 286, 29, 11, 284],
        [4, 333, 287, 25, 10, 283],
    ],
};
const collars = {
    helia: [
        '0,305 140,289 170,281 191,287 213,281 247,291 384,312',
        '0,313 156,288 177,277 181,280 215,268 228,279 260,295 384,315',
        '0,317 146,321 159,296 167,293 209,276 225,290 384,315',
        '0,314 122,294 157,285 192,291 222,284 260,290 384,310',
        '0,316 127,302 158,283 186,278 222,273 241,285 384,319',
    ],
    hannaneh: [
        '0,300 121,284 129,269 141,264 163,275 195,278 219,274 251,264 267,279 288,291 384,311',
        '0,302 118,285 125,274 136,268 155,277 180,278 210,265 246,274 265,282 384,302',
        '0,311 120,298 121,280 135,265 151,271 193,266 228,273 260,282 384,305',
        '0,302 111,289 113,270 126,265 188,277 262,276 266,290 384,315',
        '0,303 112,286 121,274 177,277 255,274 269,284 384,303',
    ],
};
const convert = (args, dest) => execFileSync('convert', [...args, '-strip', '-define', 'webp:method=5',
    '-quality', '94', join(out, dest + '.webp')]);

mkdirSync(out, { recursive: true });
for (const { slug, atlas: name } of roster.characters) {
    const source = join(project, 'Art', name + 'Heads.webp');
    const base = resolve(project, '../../demian/public/assets/classic', slug, '17.0/turnaround.webp');
    const cells = [];
    for (const [slot, [view, width, height, x, y, neck, flip]] of layouts[slug].entries()) {
        cells.push('(', '-size', '384x800', 'xc:none',
            '(', source, '-crop', '450x563+' + Math.round(view * 450.6) + '+0', '+repage',
            '-channel', 'A', '-black-threshold', '5%', '+channel', '-trim', '+repage',
            ...(flip ? ['-flop'] : []), '-resize', width + 'x' + height + '!',
            '-crop', width + 'x' + (neck + 8 - y) + '+0+0', '+repage', ')',
            '-geometry', '+' + x + '+' + y, '-composite',
            '(', base, '-crop', '384x800+' + slot * 384 + '+0', '+repage',
            '(', '-size', '384x800', 'xc:none', '-fill', 'white', '-draw',
            'polygon ' + collars[slug][slot] + ' 384,800 0,800', ')',
            '-geometry', '+0+0', '-compose', 'DstIn', '-composite', ')',
            '-compose', 'Over', '-geometry', '+0+0', '-composite', ')');
    }
    convert([...cells, '+append'], name + 'Views');
    const selection = join(project, 'Content/Run', name + 'Select.png');
    convert([selection, '-crop', '352x352+80+0', '+repage', '-resize', '688x688'], name + 'Portrait');
    convert([selection], name + 'Figure');
}
