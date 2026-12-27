import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { FloatType } from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const bytes = readFileSync(process.argv[2]);
const sha = createHash('sha256').update(bytes).digest('hex');
if (sha !== '0b7b1eaf967f8130bf90b766eea4cc35d2167e171c4c593fc5f98ac1425bfb76') throw Error('Expected the supplied Rally sky.hdr');
const { width, data } = new HDRLoader().setDataType(FloatType).parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const probe = Buffer.alloc(64 * 28 * 3);
for (let y = 0; y < 28; y++) for (let x = 0; x < 64; x++) {
    for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) {
            sum += data[4 * ((116 + 5*y + j) * width + 266 + 6*x + i) + c];
        }
        probe[3 * (y*64+x)+c] = Math.min(255, Math.round(42 * Math.log2(1 + sum/30)));
    }
}
writeFileSync(new URL('../resources/js/game/rendering2d/RallySky.js', import.meta.url),
    "export const skyRadiance = '" + probe.toString('base64') + "';\n");
