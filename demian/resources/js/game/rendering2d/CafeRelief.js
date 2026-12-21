import { CAFE_STATIC_COLLIDERS } from '../shared/cafe/CafeReferenceLayout.js';

const brass = '#d19a56';
const glint = '#ffe4a5';
const ink = '#291c26';
const shade = '#1d13315c';
const tau = 2 * Math.PI;

function ramp(ctx, x, y, w, h, ...colors) {
    const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
}

function panel(ctx, color, x, y, width, height, radius = 0) {
    ctx.fillStyle = color;
    if (!radius || !ctx.roundRect) return ctx.fillRect(x, y, width, height);
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
}

function oval(ctx, color, x, y, rx, ry, angle = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, tau);
    ctx.fill();
}

function lamp(ctx, x, y, size) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, size);
    glow.addColorStop(0, '#fff2b8f2');
    glow.addColorStop(.18, '#ffbc55af');
    glow.addColorStop(.52, '#ffa13644');
    glow.addColorStop(1, '#ff994000');
    panel(ctx, glow, x - size, y - size, 2 * size, 2 * size);
    oval(ctx, '#fff7d6', x, y, .13, .19);
}

function porcelain(ctx, x, y) {
    oval(ctx, shade, x + .13, y + .2, .57, .43);
    oval(ctx, '#876550', x, y + .06, .52, .4);
    oval(ctx, '#ffedc5', x, y, .52, .39);
    oval(ctx, '#be9672', x, y, .41, .31);
    oval(ctx, '#fff7de', x + .33, y - .13, .18, .09, -.4);
    oval(ctx, '#ffedd2', x, y - .12, .34, .29);
    oval(ctx, '#6a331f', x, y - .14, .27, .2);
    oval(ctx, '#efba79', x - .03, y - .15, .18, .11);
    oval(ctx, '#fff1d2', x - .07, y - .16, .1, .05, -.6);
}

function book(ctx, x, y, tilt, cover) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    panel(ctx, shade, -.45, -.52, 1.25, 1.67, .08);
    panel(ctx, '#402327', -.61, -.72, 1.22, 1.6, .06);
    panel(ctx, '#ffe4af', -.53, -.64, 1.1, 1.45);
    panel(ctx, cover, -.61, -.9, 1.22, 1.58, .05);
    panel(ctx, '#ffffff44', -.5, -.89, .05, 1.55);
    panel(ctx, brass, -.26, -.55, .61, .04);
    panel(ctx, brass, -.26, .32, .61, .04);
    oval(ctx, glint, .04, -.12, .08, .18, .5);
    ctx.restore();
}

function chair(ctx, x, z, side, detail) {
    panel(ctx, shade, x - .68, z - .82, 1.97, 2.24, .24);
    panel(ctx, ink, x - .92, z - 1.12, 1.84, 2.29, .23);
    panel(ctx, brass, x - .84, z - 1.08, 1.68, 2.11, .2);
    panel(ctx, ramp(ctx, x, z - 1, 0, 2, '#519288', '#21555a', '#113239'), x - .8, z - 1.01, 1.6, 2, .19);
    const back = x + side * .71;
    panel(ctx, '#3e2120', back - .18, z - 1.35, .36, 2.51, .12);
    panel(ctx, '#b87543', back - .16, z - 1.34, .14, 2.35, .06);
    if (detail) {
        for (const offset of [-.45, .43]) {
            oval(ctx, '#19232a', x, z + offset, .09, .08);
            oval(ctx, brass, x - .02, z + offset - .02, .045, .045);
        }
        oval(ctx, glint, back, z - 1.22, .07, .07);
    }
}

function walnut(ctx, x, z, w, h, detail) {
    panel(ctx, shade, x + .15, z + .32, w + .54, h + .29, .21);
    panel(ctx, '#321c22', x, z, w, h, .14);
    panel(ctx, '#6b3627', x + .11, z + h - .76, w - .22, .48);
    for (const post of [x + .12, x + w - .46]) {
        panel(ctx, ink, post, z + h - .69, .34, .76);
        panel(ctx, brass, post, z + h - .12, .34, .09);
    }
    panel(ctx, '#ae693a', x, z - .42, w, h - .14, .16);
    const wood = ramp(ctx, x, z, w * 1.6, h * .37, '#c8844c', '#925438', '#633226', '#8e5137');
    panel(ctx, wood, x, z - .44, w, h - .26, .14);
    panel(ctx, '#f8bc76', x + .11, z - .44, w - .22, .064);
    panel(ctx, brass, x + .12, z + h - .73, w - .24, .045);
    if (detail) {
        for (let i = 1; i < 20; i++) {
            const grain = i % 4 === 0 ? '#4f1f1e5e' : '#ffb4662b';
            const length = (h - .54) * (.6 + .36 * Math.sin(i * 9));
            oval(ctx, grain, x + w * i / 20, z + h / 2 - .52, .014 + i % 3 * .007, length / 2);
        }
        ctx.strokeStyle = '#edc47e99';
        ctx.lineWidth = .038;
        ctx.strokeRect(x + .23, z - .2, w - .46, h - .74);
    }
}

function libraryTable(ctx, w, h, detail, rows) {
    const span = rows === 4 ? 5.04 : 4.16;
    for (let row = 0; row < rows; row++) {
        for (const side of [-1, 1]) {
            chair(ctx, w / 2 + side * (span / 2 + .61), h / 2 + (row - (rows - 1) / 2) * 3.6, side, detail);
        }
    }
    const center = w / 2;
    walnut(ctx, center - span / 2, 0, span, h, detail);
    porcelain(ctx, center + 1.06, 1.65);
    porcelain(ctx, center - 1.15, h - 2.6);
    book(ctx, center - .56, h * .48, -.16, '#86393a');
    book(ctx, center - .22, h * .45, .16, '#194648');
    if (!detail) return;
    book(ctx, center + 1, h - 2.02, -.25, '#75343a');
    oval(ctx, shade, center + 1.2, h * .57 + .23, .57, .35);
    oval(ctx, '#754128', center + 1, h * .57, .41, .34);
    oval(ctx, brass, center + 1, h * .57 - .08, .34, .31);
    lamp(ctx, center + 1, h * .57 - .25, 2.2);
}

function counter(ctx, w, h, detail) {
    panel(ctx, shade, .2, .29, w + .46, h + .32, .19);
    panel(ctx, ink, 0, -.27, w, h + .27, .13);
    panel(ctx, '#815039', .11, h - 1.62, w - .22, 1.42);
    for (let x = .2; x < w - .2; x += .39) {
        panel(ctx, '#49242a', x, h - 1.45, .12, 1.27);
        if (detail) panel(ctx, '#d1915a', x - .04, h - 1.45, .05, 1.27);
    }
    panel(ctx, brass, .04, h - .3, w - .08, .09);
    panel(ctx, brass, 0, -.32, w, h - .85, .13);
    panel(ctx, ramp(ctx, 0, 0, w, h, '#648e7c', '#165053', '#173340'), .06, -.42, w - .12, h - .89, .13);
    panel(ctx, glint, .12, -.4, w - .24, .06);
    if (h < w) {
        for (const x of [.74, 1.86, 3.06]) porcelain(ctx, x, .53);
        if (detail) book(ctx, w - 1.32, .57, .05, '#bc6747');
    } else if (detail) {
        for (const dx of [.3, w - .3]) panel(ctx, '#97bfa38c', dx, -.28, .042, h - 1.25);
        for (const y of [.52, 1.62]) porcelain(ctx, w / 2, y);
    }
}

function espresso(ctx, w, h, detail) {
    panel(ctx, '#242630', 0, -.48, w, h + .48, .16);
    panel(ctx, ramp(ctx, 0, 0, w, 0, '#55867e', '#1f4849', '#142b39'), .11, -.42, w - .22, h - .36, .14);
    panel(ctx, brass, .07, -.42, .07, h - .39);
    panel(ctx, '#0d222c', .27, 1.49, w - .54, 2.34, .08);
    for (const dx of [w * .32, w * .68]) {
        oval(ctx, '#522c23', dx, .64, .44, .45);
        oval(ctx, brass, dx, .59, .44, .43);
        oval(ctx, '#ffe3b5', dx, .59, .34, .34);
        oval(ctx, ink, dx + .06, .55, .18, .044, -.7);
        panel(ctx, '#ad6841', dx - .28, 1.42, .56, .56, .07);
        panel(ctx, glint, dx - .28, 1.47, .56, .065);
        panel(ctx, brass, dx - .1, 1.96, .2, .25);
        porcelain(ctx, dx, 3.08);
    }
    panel(ctx, brass, .23, 3.8, w - .46, .15);
    if (detail) {
        for (let row = 0; row < 3; row++) panel(ctx, ink, .7, 4.32 + .25 * row, w - 1.4, .12);
        lamp(ctx, .45, 4.59, .72);
    }
}

function entrance(ctx, w, detail) {
    const span = w / 8;
    const glass = ramp(ctx, 0, -.5, 0, 1.55, '#87b6aa', '#3a6e70', '#183744');
    panel(ctx, shade, .34, .52, w + .06, 1.1, .15);
    panel(ctx, ink, 0, -.64, w, 1.89, .09);
    panel(ctx, glass, .08, -.41, w - .16, 1.35);
    for (let i = 0; i < 8; i++) {
        const x = i * span;
        panel(ctx, '#432c2a', x - .1, -.58, .22, 1.73);
        panel(ctx, brass, x - .09, -.58, .065, 1.65);
        if (!detail) continue;
        const center = x + span / 2;
        ctx.strokeStyle = '#ffdb85cc';
        ctx.lineWidth = .044;
        ctx.beginPath();
        ctx.ellipse(center, .9, span * .43, 1.24, 0, Math.PI, tau);
        for (let ray = 1; ray <= 7; ray++) {
            const angle = ray * Math.PI / 8;
            ctx.moveTo(center, .9);
            ctx.lineTo(center + Math.cos(angle) * span * .43, .9 - 1.24 * Math.sin(angle));
        }
        ctx.stroke();
        oval(ctx, brass, center, .89, .36, .26);
        oval(ctx, glint, center - .08, .83, .19, .12);
    }
    panel(ctx, '#ad6941', 0, -.66, w, .13);
    panel(ctx, glint, 0, -.64, w, .048);
    panel(ctx, '#402428', 0, .91, w, .23);
    panel(ctx, brass, 0, .91, w, .058);
    for (const x of [0, 2 * span, 6 * span, w]) {
        panel(ctx, '#291f25', x - .28, -.93, .56, 2.21, .09);
        panel(ctx, brass, x - .19, -.9, .38, 1.92, .07);
        panel(ctx, '#7f472e', x - .09, -.76, .25, 1.62);
        oval(ctx, '#402029', x, -.56, .37, .31);
        lamp(ctx, x - .04, -.65, 2);
    }
}

const leaves = ['#1d4847', '#36634e', '#608250', '#93a657', '#c3b767'];

function planter(ctx, w, h, detail, seed, image) {
    const x = w / 2, y = h / 2;
    oval(ctx, shade, x + .4, y + .73, x * .95, y * .78);
    if (image) {
        const width = w * (1.12 + .04 * Math.sin(seed));
        const height = width * image.naturalHeight / image.naturalWidth;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(image, x - width / 2, y + h * .38 - height, width, height);
        return;
    }
    oval(ctx, '#162d35', x, y + .3, x * .91, y * .83);
    oval(ctx, brass, x, y + .12, x * .97, y * .81);
    oval(ctx, '#111f26', x, y + .09, x * .87, y * .72);
    const count = detail ? 58 : 20;
    for (let i = count; i > 0; i--) {
        const angle = i * 2.39996 + seed;
        const a = Math.cos(angle), b = Math.sin(angle);
        const reach = Math.sqrt(i / count) * (1.18 + .15 * Math.cos(i * 13));
        const light = Math.max(0, Math.min(4, Math.floor(1.95 - a - b + Math.cos(i * 12))));
        oval(ctx, leaves[light], x + a * reach, y + b * reach * .81 - .63, .61, detail ? .19 : .31, angle);
        if (detail && light >= 2 && i % 4 === 0) {
            oval(ctx, '#fac281', x + a * reach, y + b * reach * .81 - .68, .105, .09);
        }
    }
}

function coffeeTable(ctx, w, h, detail) {
    walnut(ctx, 0, 0, w, h, detail);
    porcelain(ctx, w * .3, h * .23);
    if (detail) book(ctx, w * .62, h * .56, .23, '#1f5052');
}

function dining(ctx, w, h, detail, seed) {
    const center = w / 2;
    const top = h / 2 - 1.98;
    for (const side of [-1, 1]) chair(ctx, center + side * 2.55, h / 2, side, detail);
    walnut(ctx, center - 2, top, 4, 4, detail);
    porcelain(ctx, center - .99, top + 1.09);
    if (Math.cos(seed) < 0) porcelain(ctx, center + .83, top + 2.33);
    else if (detail) lamp(ctx, center + .63, top + 1.78, 1.74);
}

function piece(draw, ...ids) {
    const cells = ids.map(id => CAFE_STATIC_COLLIDERS.find(c => c.id === 'fbx-solid-' + id));
    if (cells.some(c => !c)) return null;
    const x = Math.min(...cells.map(c => c.position.x - c.halfExtents.x));
    const z = Math.min(...cells.map(c => c.position.z - c.halfExtents.z));
    const width = Math.max(...cells.map(c => c.position.x + c.halfExtents.x)) - x;
    const height = Math.max(...cells.map(c => c.position.z + c.halfExtents.z)) - z;
    return { draw, x, z, width, height };
}

const commonPieces = [
    piece(coffeeTable, 114), piece(dining, 107),
    piece(dining, 154), piece(dining, 161),
    piece(coffeeTable, 169), piece(dining, 173), piece(dining, 184),
    piece((ctx, w, h, detail) => libraryTable(ctx, w, h, detail, 2), 211, 213, 217, 219),
    piece(counter, 222), piece(espresso, 223, 237),
].filter(Boolean);

const pieces = [
    ...commonPieces,
    piece(counter, 244), piece(counter, 251),
    piece((ctx, w, h, detail) => libraryTable(ctx, w, h, detail, 4), 239, 241, 266),
    piece((ctx, w, h, detail) => entrance(ctx, w, detail), 283, 284),
    piece(planter, 286, 291, 297), piece(planter, 287, 293, 298),
    piece(planter, 301, 304, 310), piece(planter, 302, 306, 311),
].filter(Boolean);

export function drawCafeRelief(ctx, camera, { quality = 'balanced', planterImage, foyer = false } = {}) {
    const scale = camera.pixelsPerUnit;
    if (!Number.isFinite(scale) || scale < 8) return 0;
    const detail = quality !== 'performance' && scale >= 14;
    const margin = scale * 3;
    let draws = 0;
    for (const piece of foyer ? commonPieces : pieces) {
        const point = camera.worldToScreen(piece);
        if (point.x > camera.viewportWidth + margin || point.y > camera.viewportHeight + margin
            || point.x + piece.width * scale < -margin || point.y + piece.height * scale < -margin) continue;
        ctx.save();
        ctx.translate(point.x, point.y);
        ctx.scale(scale, scale);
        piece.draw(ctx, piece.width, piece.height, detail, piece.x + piece.z, planterImage);
        ctx.restore();
        draws++;
    }
    return draws;
}
