import { FOYER } from './FoyerLayout.js';
import { SALON_PIECES, SALON_WALLS, SALON_THRESHOLD } from './SalonLayout.js';
import { stamp } from './SalonAtlas.js';
import { box, glow } from './SalonCanvas.js';

const half = 15.84;
const north = -171.72;
const south = FOYER.returnCounter.z;
const threshold = -142.92;
const edge = -96.48;
const gold = '#edb765';
const rooms = [
    [north, threshold, 'ceramic', '#0d174479'],
    [threshold, edge, 'ceramic', '#0a263f7d'],
    [edge, -76.32, 'walnut', '#361e4094'],
    [-76.32, SALON_THRESHOLD, 'walnut', '#201b308c'],
    [SALON_THRESHOLD, south, 'walnut', '#321c2a89'],
];
const rugs = [
    [-13.6, -93.3, 11.9, 15.2], [5, -90.4, 9, 9.8],
    [4.88, -75.9, 9.7, 19.1], [-12.2, -49, 9.36, 12.2],
    [3.62, -111.4, 8.94, 14.07], [-12.7, -109.5, 9.24, 10.74],
];
const pools = [
    [.6, -31, 6, '#ffb84865'], [-6, -46, 7, '#ffa73677'], [8.5, -65, 7.3, '#e88d3657'],
    [-9.8, -62, 5, '#f8bf5657'], [-9.8, -72, 5, '#f8bf5657'], [-7, -86, 8, '#ed793c72'],
    [8.9, -86, 6.2, '#ffc1626a'], [7.6, -100, 7.1, '#ffbf6059'], [3, -126, 6, '#56e6ff55'],
    [12, -126, 5, '#58edfa63'], [4.3, -142.2, 6.8, '#8fdaff80'], [0, -168.9, 12, '#70c8ffaa'],
];

function band(ctx, z) {
    box(ctx, '#150f22', -half, z - .25, half * 2, .5);
    for (const dy of [-.21, .12]) box(ctx, gold, -half, z + dy, 2 * half, .066);
    for (let x = -12; x <= 12; x += 3) {
        ctx.save();
        ctx.translate(x, z);
        ctx.rotate(Math.PI / 4);
        box(ctx, '#ce9756', -.22, -.22, .44, .44);
        box(ctx, '#105759', -.135, -.135, .27, .27);
        ctx.restore();
    }
}

function roundel(ctx, images, cx, z, size) {
    const r = size / 2;
    ctx.save();
    ctx.translate(cx, z);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    stamp(ctx, images, 'orrery', -r, -r, size, size);
    box(ctx, '#10123b43', -r, -r, size, size);
    ctx.strokeStyle = gold;
    ctx.lineWidth = .14;
    ctx.stroke();
    ctx.restore();
}

function floors(ctx, images, visible) {
    box(ctx, '#142034', -half, north, 2 * half, south - north);
    for (const [start, end, texture, color] of rooms) {
        if (!visible(start, end)) continue;
        const count = texture === 'ceramic' ? 2 : 1;
        const rows = texture === 'ceramic' ? Math.round((end - start) / 15) : 1;
        const width = 2 * half / count, height = (end - start) / rows;
        for (let row = 0; row < rows; row++) for (let col = 0; col < count; col++) {
            stamp(ctx, images, texture, -half + width * col, start + row * height, width + .01, height + .01);
        }
        box(ctx, color, -half, start, half * 2, end - start);
        band(ctx, start);
    }
    if (visible(threshold, edge)) {
        stamp(ctx, images, 'walnut', -half, threshold, half + .6, edge - threshold);
        box(ctx, '#221432bb', -half, threshold, half + .6, edge - threshold);
        roundel(ctx, images, -7.35, -126.4, 12);
        roundel(ctx, images, 6.6, -117.35, 5.45);
    }
    if (visible(north, threshold)) roundel(ctx, images, 0, -156, 22.6);
    if (visible(SALON_THRESHOLD, south)) roundel(ctx, images, .4, -51.78, 6.5);
    for (const [x, z, width, height] of rugs) {
        if (!visible(z, z + height)) continue;
        box(ctx, '#160d1d93', x + .2, z + .35, width + .09, height);
        stamp(ctx, images, 'rug', x, z, width, height);
        box(ctx, '#30102554', x, z, width, height);
    }
    for (const side of [-1, 1]) {
        for (const x of [12.89, 13.02, 13.42]) box(ctx, '#e8b572aa', side * x, north, .054, south - north);
    }
}

function architecture(ctx, visible) {
    for (const wall of SALON_WALLS) {
        const { x, z, width, height, kind, depth } = wall;
        if (!visible(z - 1, depth + 2)) continue;
        box(ctx, '#0a0c219e', x + .45, z + .4, width + .3, height + .27);
        if (kind === 'wall') continue;
        box(ctx, '#140f24', x - .035, z - .04, width + .07, height + .08);
        box(ctx, '#77452f', x + .04, z + .035, width - .08, height - .07);
        box(ctx, '#1c303a', x + .14, z + .13, width - .28, height - .26);
        for (const dx of [.08, width - .13]) box(ctx, '#d99a53', x + dx, z, .05, height);
        if (width > height || kind === 'post') {
            for (const dz of [.055, height - .13]) box(ctx, gold, x, z + dz, width, .065);
        }
        if (width < height) {
            for (let y = z + .49; y < depth; y += 1.86) box(ctx, '#d89349', x, y, width, .073);
        }
    }
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        const shadow = ctx.createLinearGradient(10, 0, half, 0);
        shadow.addColorStop(0, '#160d2400');
        shadow.addColorStop(1, '#0e091cf2');
        box(ctx, shadow, 10, north, half - 10, south - north);
        box(ctx, '#191320', 14.41, north, half - 14.41, south - north);
        box(ctx, '#643028', 14.69, north, .95, south - north);
        for (const x of [14.53, 14.76, 15.32, 15.63]) box(ctx, gold, x, north, .065, south - north);
        for (let z = north + 1; z < south - 1; z += 3.57) {
            if (!visible(z, z + 1)) continue;
            box(ctx, '#1f1728', 14.28, z, 1.56, .79);
            box(ctx, '#f2bc67', 14.31, z + .05, 1.53, .088);
            box(ctx, '#9d5e37', 14.31, z + .52, 1.53, .11);
        }
        ctx.restore();
    }
}

function skylights(ctx, visible) {
    for (const start of [-167.7, -147, -136, -114, -98, -93.7, -75, -57.6, -44]) {
        if (!visible(start, start + 24)) continue;
        ctx.save();
        ctx.transform(1, .48, 0, 1, -half, start);
        const light = ctx.createLinearGradient(0, 0, 2 * half, 0);
        const tint = start < edge ? '#72ddfe' : '#ffca7b';
        light.addColorStop(0, tint + '1e');
        light.addColorStop(.28, tint + '4a');
        light.addColorStop(1, tint + '00');
        for (const [y, h] of [[0, .46], [.7, 2.1], [3.18, 1.77], [5.31, .63]]) {
            box(ctx, light, 0, y, half * 2, h);
        }
        ctx.restore();
    }
}

function contact(ctx, piece) {
    const { x, z, depth, width, height } = piece;
    const cx = x + width / 2;
    glow(ctx, cx + .63, z + height * .64, width * .86, height * .82, '#080319ed');
    glow(ctx, cx, depth - .18, width * .71, 1.12, '#0c031af0');
    for (const dx of [-.33, .33]) glow(ctx, cx + width * dx, depth - .17, width * .22, .56, '#0a0618e6');
}

export function drawSalonFloor(ctx, camera, images, quality) {
    const scale = camera.pixelsPerUnit;
    const origin = camera.worldToScreen({ x: 0, z: 0 });
    const top = -origin.y / scale, bottom = (camera.viewportHeight - origin.y) / scale;
    if (top > south || bottom < north) return;
    const visible = (a, b) => a <= bottom + 1 && b >= top - 1;
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.rect(-half, north, half * 2, south - north + .05);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    floors(ctx, images, visible);
    const color = ctx.createLinearGradient(0, north, 0, south);
    color.addColorStop(0, '#21328373');
    color.addColorStop(.36, '#0324413b');
    color.addColorStop(.6, '#2210363d');
    color.addColorStop(1, '#27122120');
    box(ctx, color, -half, north, half * 2, south - north);
    if (quality !== 'performance' && scale >= 8) skylights(ctx, visible);
    for (const [x, z, r, tint] of pools) if (visible(z - r, z + r)) glow(ctx, x, z, r, r, tint);
    architecture(ctx, visible);
    for (const p of SALON_PIECES) if (visible(p.z - 4, p.depth + 5)) contact(ctx, p);
    ctx.restore();
}
