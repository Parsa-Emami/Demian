import { FOYER, projectFoyerPiece } from './FoyerLayout.js';

const north = FOYER.returnCounter.z;
const south = 13.32;
const half = 15.84;
const tau = Math.PI * 2;
const table = [1254, 15, 11, 568, 1232];
const bar = [1254, 592, 10, 659, 461];
const magnolia = [1254, 590, 478, 661, 738];
const rail = [1536, 0, 0, 1536, 506];
const garland = [1536, 0, 510, 1536, 514];
const canopies = [
    { x: -16.2, z: -8.5, width: 10.2, height: 3.41, depth: -5.09 },
    { x: 6, z: -13.8, width: 10.2, height: 3.41, depth: -10.39 },
];

function paint(ctx, image, rect, x, y, width, height) {
    const [sourceWidth, left, top, w, h] = rect;
    const ratio = image.naturalWidth / sourceWidth;
    ctx.drawImage(image, left * ratio, top * ratio, w * ratio, h * ratio, x, y, width, height);
}

function box(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
}

function glow(ctx, x, y, rx, ry, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const ramp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    ramp.addColorStop(0, color);
    ramp.addColorStop(1, color.slice(0, 7) + '00');
    box(ctx, ramp, -1, -1, 2, 2);
    ctx.restore();
}

function groundShadows(ctx) {
    const { table, counter, railing } = FOYER;
    glow(ctx, table.x + table.width / 2 + .4, table.z + 8, 6.6, 11.6, '#0c091ee8');
    for (const side of [-1, 1]) {
        const x = table.x + table.width / 2 + side * 3.35;
        for (let i = 0; i < 4; i++) {
            const z = table.z + 2.44 + i * 3.57;
            glow(ctx, x + .6, z, 2.42, 1.93, '#110820e7');
            glow(ctx, x, z, 1.12, .48, '#100814fa');
        }
        glow(ctx, table.x + table.width / 2 + side * 2.08, table.depth - .1, 1.32, .56, '#110821f9');
        glow(ctx, side * 11.6, railing.depth, 2.82, 1.22, '#0e0a21f0');
    }
    glow(ctx, table.x + table.width / 2 + .33, table.depth - .18, 4.4, 1.49, '#120a1feb');
    glow(ctx, counter.x + counter.width / 2, counter.depth, 8.7, 1.24, '#0c0e1ff9');
    for (const dx of [.67, counter.width - .67]) glow(ctx, counter.x + dx, counter.depth, 1.5, .62, '#0c091df7');
    glow(ctx, 0, railing.depth, railing.width, .81, '#070719ef');
}

function skylight(ctx) {
    ctx.save();
    ctx.transform(1, .51, 0, 1, -half, -24.8);
    for (const [y, height, strength] of [[2.3, 2.32, .13], [4.92, .28, .17], [11.1, 3, .19], [14.52, 1.1, .11]]) {
        const band = ctx.createLinearGradient(0, y, 0, y + height);
        band.addColorStop(0, '#ffca6200');
        band.addColorStop(.1, '#ffdf91');
        band.addColorStop(.79, '#ffcb79');
        band.addColorStop(1, '#ffcb7900');
        ctx.globalAlpha = strength;
        box(ctx, band, 0, y, half * 2, height);
    }
    ctx.restore();
    glow(ctx, -.43, -6.1, 5.8, 4.28, '#ffd57650');
    glow(ctx, -11.8, -22.22, 6, 8.47, '#ffc73b4f');
}

function terrace(ctx, runner) {
    const sky = ctx.createLinearGradient(0, 0, 0, south);
    sky.addColorStop(0, '#132536');
    sky.addColorStop(.4, '#337677');
    sky.addColorStop(1, '#133547');
    box(ctx, sky, -half, 0, half * 2, south);
    ctx.save();
    ctx.lineWidth = .044;
    ctx.strokeStyle = '#b2c4957a';
    ctx.beginPath();
    for (let n = -10; n <= 10; n++) {
        for (const side of [-1, 1]) {
            ctx.moveTo(2.16 * n, 0);
            ctx.lineTo(2.16 * n + side * south, south);
        }
    }
    ctx.stroke();
    for (const side of [-1, 1]) {
        for (const x of [3.93, 4.09, 10.27, 12.79]) box(ctx, '#d69e5e', x * side, 0, .052, south);
        for (const x of [5.4, 7.56, 9.72, 11.88]) {
            for (let i = 1; i < 6; i++) {
                ctx.save();
                ctx.translate(x * side, 2.16 * i);
                ctx.rotate(Math.PI / 4);
                box(ctx, '#163346', -.17, -.17, .34, .34);
                box(ctx, '#ffc273', -.085, -.085, .17, .17);
                ctx.restore();
            }
        }
    }
    ctx.restore();
    if (runner) ctx.drawImage(runner, -3.66, -.25, 7.32, 11.02);
    for (const p of FOYER.planters) {
        glow(ctx, p.x + p.width * .64, p.depth - .33, 2.8, 1.18, '#0f1021ed');
        glow(ctx, p.x + p.width * .5, p.depth - .3, 1.56, .56, '#04051aff');
    }
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        box(ctx, '#17202a', 3.6, 10.67, 9.72, 2.65);
        for (let i = 0; i < 9; i++) {
            const x = 3.73 + i * 1.06;
            box(ctx, '#38202b', x, 11, 1.03, 2.32);
            box(ctx, '#734232', x + .1, 11.08, .82, 1.9);
            box(ctx, '#271d2a', x + .17, 11.16, .7, 1.75);
            box(ctx, '#e8a355', x + .46, 11.91, .12, .2);
        }
        box(ctx, '#ac7743', 3.6, 13.06, 9.72, .08);
        ctx.restore();
    }
    for (const z of [10.4, 10.8]) {
        box(ctx, '#392332', -half, z, 2 * half, .4);
        box(ctx, '#dda866', -half, z, 2 * half, .09);
    }
}

function pilaster(ctx, x, top, height, side) {
    ctx.save();
    ctx.translate(x, top);
    ctx.scale(side, 1);
    const edge = ctx.createLinearGradient(0, 0, 3.2, 0);
    edge.addColorStop(0, '#080f21ea');
    edge.addColorStop(1, '#080f2100');
    box(ctx, edge, 0, 0, 3.2, height);
    box(ctx, '#19101e', 0, 0, .81, height);
    box(ctx, '#603528', .1, 0, .53, height);
    for (const dx of [.08, .27, .64]) box(ctx, '#dd9751', dx, 0, .05, height);
    for (let z = .2; z < height; z += 5.76) {
        box(ctx, '#281824', 0, z, .97, .66);
        box(ctx, '#eab572', .03, z + .04, .88, .1);
        box(ctx, '#945133', .03, z + .43, .88, .13);
    }
    ctx.restore();
}

function backBar(ctx) {
    const { x, z, width, height } = FOYER.returnCounter;
    box(ctx, '#221922', x, z, width, height);
    box(ctx, '#265054', x + .14, z, width - .28, height);
    for (const dx of [.08, .27, width - .24, width - .08]) box(ctx, '#d39350', x + dx, z, .05, height);
    for (let i = 0; i < 3; i++) {
        const y = z + .45 + i * .57;
        box(ctx, '#211723', x + .48, y + .07, 1.87, .48);
        box(ctx, i === 1 ? '#7d2629' : '#734b34', x + .43, y, 1.85, .43);
        for (const off of [.63, 1.94]) box(ctx, '#f0bb72', x + off, y, .09, .41);
    }
    const cabinet = FOYER.cabinet;
    box(ctx, '#311e24', cabinet.x, z, cabinet.width, height);
    for (let i = 0; i < 9; i++) {
        const y = z + i * .66;
        box(ctx, '#905335', cabinet.x + .12, y, cabinet.width - .19, .57);
        box(ctx, '#d59955', cabinet.x + .12, y, cabinet.width - .19, .064);
    }
}

function intersects(camera) {
    const radius = camera.viewportHeight / (2 * camera.pixelsPerUnit) + 2;
    return camera.position.z + radius >= north && camera.position.z - radius <= south;
}

export function drawFoyerFloor(ctx, camera, images) {
    if (!intersects(camera)) return;
    const origin = camera.worldToScreen({ x: 0, z: 0 });
    const scale = camera.pixelsPerUnit;
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(images.get('parquet'), -half, north, half * 2, -north);
    skylight(ctx);
    terrace(ctx, images.get('runner'));
    const dusk = ctx.createLinearGradient(-half, 0, half, 0);
    dusk.addColorStop(0, '#1613356e');
    dusk.addColorStop(.32, '#c5662012');
    dusk.addColorStop(.65, '#13294920');
    dusk.addColorStop(1, '#1211388a');
    box(ctx, dusk, -half, north, half * 2, south - north);
    const lintel = ctx.createLinearGradient(0, north - 2, 0, north + 2);
    lintel.addColorStop(0, '#22192c00');
    lintel.addColorStop(.5, '#22192cbb');
    lintel.addColorStop(1, '#22192c00');
    box(ctx, lintel, -half, north - 2, half * 2, 4);
    box(ctx, '#40212c', -half, north, half * 2, .44);
    for (const dz of [.04, .29]) box(ctx, '#ebb568', -half, north + dz, half * 2, .06);
    backBar(ctx);
    for (const side of [-1, 1]) {
        pilaster(ctx, side * half, north, -north, -side);
        pilaster(ctx, side * 13.32, 0, south, -side);
        glow(ctx, side * 11.4, -3.4, 5.8, 5.8, '#ffb24a75');
    }
    groundShadows(ctx);
    ctx.restore();
}

function veil(focus, piece, elevation) {
    const edge = Math.min(focus.x - piece.x, piece.x + piece.width - focus.x);
    const cover = Math.min(edge + 1.5, focus.z - piece.z + elevation);
    const fade = Math.min(1, (cover - .7) / 1.45, (piece.depth - focus.z) / .85);
    return 1 - .63 * Math.max(0, fade);
}

function steam(ctx, x, y, size, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff4da';
    const alpha = ctx.globalAlpha;
    for (let i = 0; i < 3; i++) {
        const t = (time * .43 + i / 3) % 1;
        const drift = Math.cos(time * 1.7 + i * 3) * .17;
        ctx.globalAlpha = alpha * Math.sin(t * Math.PI) * .46;
        ctx.lineWidth = .032 + .04 * t;
        ctx.beginPath();
        ctx.moveTo(drift * .5, -t);
        ctx.bezierCurveTo(-.21 + drift, -.17 - t, .14 + drift, -.3 - t, drift, -.54 - t);
        ctx.stroke();
    }
    ctx.restore();
}

function enqueue(queue, camera, piece, elevation, pad, draw) {
    const rect = projectFoyerPiece(camera, piece, elevation, pad);
    if (!rect) return;
    queue.add({ layer: 20, y: piece.depth, draw: ctx => {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.translate(rect.x, rect.y);
        draw(ctx, rect.width, rect.height, camera.pixelsPerUnit);
        ctx.restore();
    } });
}

export function queueFoyer(queue, camera, images, { focus, time, quality, reducedMotion }) {
    if (!intersects(camera)) return;
    const props = images.get('salon');
    const trim = images.get('loggia');
    const animate = !reducedMotion && quality !== 'performance';
    const pulse = animate ? 1 + .04 * Math.sin(time * 1.93) : 1;
    enqueue(queue, camera, FOYER.table, 1.96, 1, (ctx, w, h, scale) => {
        ctx.globalAlpha = veil(focus, FOYER.table, 1.96);
        paint(ctx, props, table, 0, 0, w, h);
        glow(ctx, w * .52, h * .325, 2.3 * scale * pulse, 2.3 * scale * pulse, '#ffb22d62');
        if (animate) steam(ctx, w * .65, h * .46, scale, time);
    });
    enqueue(queue, camera, FOYER.counter, 3.5, 1, (ctx, w, h, scale) => {
        ctx.globalAlpha = veil(focus, FOYER.counter, 3.5);
        paint(ctx, props, bar, 0, 0, w, h);
        if (animate) steam(ctx, w * .69, h * .48, scale, time + .4);
    });
    enqueue(queue, camera, FOYER.railing, 4.42, 2.4, (ctx, w, h, scale) => {
        ctx.globalAlpha = veil(focus, FOYER.railing, Math.abs(focus.x) > 9.65 ? 4.42 : 1.06);
        paint(ctx, trim, rail, -.04 * w, 0, 1.08 * w, 1.15 * h);
        for (const u of [.06, .94]) glow(ctx, u * w, h * .25, scale * 2.6 * pulse, scale * 2.6 * pulse, '#ffbc4599');
    });
    for (const [index, p] of FOYER.planters.entries()) {
        const height = index < 2 ? 1.65 : 3.3;
        enqueue(queue, camera, p, height, 2, (ctx, w, h, scale) => {
            ctx.globalAlpha = veil(focus, p, height);
            ctx.translate(w / 2, h);
            if (index % 2) ctx.scale(-1, 1);
            if (index < 2 && images.has('planter')) {
                ctx.drawImage(images.get('planter'), -scale * 2.38, -h, scale * 4.76, h);
            } else {
                paint(ctx, props, magnolia, -h * .42, -h, h * .9, h);
            }
        });
    }
    for (const b of canopies) {
        enqueue(queue, camera, b, 0, 1, (ctx, w, h, scale) => {
            ctx.globalAlpha = veil(focus, b, 0);
            if (b.x > 0) {
                ctx.translate(w, 0);
                ctx.scale(-1, 1);
            }
            paint(ctx, trim, garland, 0, 0, w, h);
            for (const u of [.36, .65]) glow(ctx, u * w, h * .68, scale * 1.6 * pulse, scale * 1.6 * pulse, '#ffb72799');
        });
    }
}
