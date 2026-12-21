import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';

const { createCanvas, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas');
const root = new URL('../../', import.meta.url);
const assets = new URL('public/assets/starlight/helia/16.19/world/', root);
const sources = new URL('sources/helia-v1619/', root);
const rear = new URL('rear-quarter.webp', sources);
const hash = (bytes, format = 'hex') => createHash('sha256').update(bytes).digest(format);
const webp = canvas => execFileSync('convert', ['png:-', '-define', 'webp:lossless=true', 'webp:-'],
    { input: canvas.toBuffer('image/png') });

if (process.argv[2]) {
    const source = await loadImage(process.argv[2]);
    if (source.width !== 1024 || source.height !== 1536) throw Error('Expected the original rear-quarter drawing');
    const cell = createCanvas(192, 400);
    const c = cell.getContext('2d');
    c.imageSmoothingQuality = 'high';
    for (const [y, h, dest, height, width] of [[97, 408, 4, 139, 173], [505, 245, 143, 82, 166], [750, 744, 225, 173, 166]]) {
        c.drawImage(source, 276, y, 460, h, 96 - width / 2, dest, width, height);
    }
    const p = c.getImageData(0, 0, 192, 400);
    for (let i = 3; i < p.data.length; i += 4) p.data[i] = (p.data[i] - 90) * 1.65;
    c.putImageData(p, 0, 0);
    writeFileSync(rear, webp(cell));
}
const source = readFileSync(new URL('../helia-v1615/helia.webp', sources));
if (hash(source) !== 'a0a0055590c81cf24ec3b3faa0eba02c673f1a2fe7079c575f72c28667875a8e') throw Error('Unexpected Helia sheet');
const sheet = await loadImage(source);
const page = createCanvas(960, 400);
const ctx = page.getContext('2d');
for (const [slot, center] of [620, 850, 1083, 1303].entries()) {
    ctx.drawImage(sheet, center - 96, 266, 192, 396, slot * 192, 0, 192, 396);
}
const pixels = ctx.getImageData(0, 0, 768, 400);
const bytes = pixels.data;
for (let i = 0; i < bytes.length; i += 4) {
    const [r, g, b] = bytes.subarray(i, i + 3);
    const y = Math.floor(i / (768 * 4));
    const x = i / 4 % 768;
    const slot = Math.floor(x / 192);
    const u = x % 192;
    if (u < 5 || u > 188) {
        bytes[i + 3] = 0;
        continue;
    }
    const eyes = [[54, 138], [43, 119], [51, 79], [0, 0]][slot];
    if (y >= 74 && y <= 103 && u > eyes[0] && u < eyes[1]) continue;
    if (y >= 211 && y <= 231 && u > (slot === 0 ? 77 : 63) && u < (slot === 0 ? 113 : 88) && slot < 2) continue;
    const paper = Math.min(g - 114, b - 96, 85 - r + b);
    if (paper > 0) bytes[i + 3] = 255 - paper * 12;
    if (y >= 382) {
        const shoes = [[25, 73, 98, 149], [34, 78, 109, 149], [46, 126], [37, 84, 105, 151]][slot];
        if (!shoes.some((a, j) => j % 2 === 0 && u >= a && u <= shoes[j + 1])) bytes[i + 3] = 0;
    }
}
ctx.putImageData(pixels, 0, 0);
ctx.drawImage(await loadImage(readFileSync(rear)), 768, 0);
const texture = webp(page);
const descriptor = JSON.stringify({ image: { width: page.width, height: page.height, sha256: hash(texture) },
    source: hash(source), rear: hash(readFileSync(rear)) }) + '\n';
const pins = new URL('resources/js/game/characters/HeliaStarlightHashes.json', root);
const hashes = JSON.parse(readFileSync(pins));
for (const [ext, contents] of [['webp', texture], ['json', descriptor]]) {
    const file = 'turnaround.' + ext;
    writeFileSync(new URL(file, assets), contents);
    hashes['world/' + file] = 'sha256-' + hash(contents, 'base64');
}
writeFileSync(pins, JSON.stringify(hashes, null, 2) + '\n');
