const turn = Math.PI * 2;

const cuts = new Map();

function shape(ctx, path, color, outline, weight) {
    if (!cuts.has(path)) cuts.set(path, new Path2D(path));
    const cut = cuts.get(path);
    ctx.fillStyle = color;
    ctx.fill(cut);
    if (!outline) return;
    ctx.strokeStyle = outline;
    ctx.lineWidth = weight;
    ctx.stroke(cut);
}

export function hangingLamp(ctx, gold, tint, zone) {
    ctx.save();
    const bronze = ctx.createLinearGradient(-14, 0, 14, 0);
    bronze.addColorStop(0, '#442c29');
    bronze.addColorStop(.24, gold);
    bronze.addColorStop(.42, '#714324');
    bronze.addColorStop(.82, '#f2b56c');
    bronze.addColorStop(1, '#281e24');
    shape(ctx, 'M0 -27L3 -21L2 -18Q4 -14 12 -11L14 -8L12 -6L11 7L13 9L6 13L0 21L-6 13L-13 9L-11 7L-12 -6L-14 -8L-12 -11Q-4 -14 -2 -18L-3 -21Z', '#0a1424', bronze, 1.15);
    shape(ctx, 'M0 -11L8 0L0 11L-8 0Z', tint, gold, .7);
    shape(ctx, 'M0 -8Q1 -2 5 0Q1 2 0 8Q-1 2 -5 0Q-1 -2 0 -8', '#fffadd');
    shape(ctx, 'M-12 -9L-1 -17H1L12 -9L5 -12H-5ZM-12 9L-4 12H4L12 9L0 16Z', bronze);
    for (const sign of [-1, 1]) {
        ctx.save();
        ctx.scale(sign, 1);
        shape(ctx, 'M9 -7Q4 -9 5 -10L10 -8L11 0L9 8L5 9L8 6Z', bronze);
        shape(ctx, 'M8 -2L5 -7L8 -6ZM8 2L5 7L8 6Z', tint);
        for (let n = 0; n < zone; n++) {
            ctx.fillStyle = gold;
            ctx.fillRect(10 + n * 3, 10, .7, 6 - n * 3);
            ctx.beginPath();
            ctx.arc(10 + n * 3, 16 - n * 3, 1.2, 0, turn);
            ctx.fill();
        }
        ctx.restore();
    }
    ctx.restore();
}

export function celestialFloor(ctx, span, gold, mist) {
    ctx.save();
    ctx.translate(0, 35);
    ctx.scale(1, .155);
    const metal = ctx.createLinearGradient(-218, 0, 218, 0);
    metal.addColorStop(0, '#7963533d');
    metal.addColorStop(.29, gold + '81');
    metal.addColorStop(.58, mist + '65');
    metal.addColorStop(.78, gold + '6f');
    metal.addColorStop(1, '#a299702c');
    ctx.lineWidth = 2.3;
    ctx.strokeStyle = metal;
    ctx.beginPath();
    for (const r of [69, 84, 150, 161, 197]) {
        ctx.moveTo(r, 0);
        ctx.arc(0, 0, r, 0, turn);
    }
    for (let i = 0; i < 48; i++) {
        if (i) ctx.rotate(turn / 48);
        ctx.moveTo(163, 0);
        ctx.lineTo(i % 3 === 0 ? 179 : 169, 0);
        if (i % 6 === 0) {
            ctx.moveTo(193, 0);
            ctx.quadraticCurveTo(120, 23, 71, 0);
            ctx.quadraticCurveTo(120, -23, 193, 0);
            ctx.moveTo(54, 0);
            ctx.lineTo(0, 0);
        }
    }
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= .54;
    ctx.fillStyle = gold;
    if (span > 197) {
        ctx.fillRect(-span, 38, span - 197, .47);
        ctx.fillRect(197, 38, span - 197, .47);
    }
    for (let x = -306; x >= -span - 84; x -= 162) {
        for (const side of [-1, 1]) {
            ctx.save();
            ctx.translate(x * side, 38);
            shape(ctx, 'M-58 0Q-20 1 0 6Q20 1 58 0Q20 -1 0 -6Q-20 -1 -58 0Z', '#122337', metal, 1);
            shape(ctx, 'M-14 0L0 3L14 0L0 -3Z', gold);
            ctx.restore();
        }
    }
    ctx.restore();
}

export function shelfInlay(ctx, x, y, court) {
    ctx.save();
    ctx.translate(x, y);
    shape(ctx, 'M-56 4H56L48 11H25L0 18L-25 11H-48Z', court.ink, '#d09a5e', 1);
    shape(ctx, 'M-43 7H-12L0 15L12 7H43L8 10L0 17L-8 10Z', '#ffdb95');
    shape(ctx, 'M0 4L6 10L0 16L-6 10Z', court.accent, '#17162a', 1.5);
    ctx.fillStyle = '#fff6d8';
    ctx.fillRect(-1, 7, 2, 4);
    ctx.fillRect(-52, 4, 3, 5);
    ctx.fillRect(49, 4, 3, 5);
    ctx.restore();
}

export function gateInlay(ctx, x, y, court, closed) {
    ctx.save();
    ctx.translate(x, y);
    const trim = closed ? '#8e91a4' : '#f9d692';
    shape(ctx, 'M-15 0V-41Q-16 -54 0 -57Q16 -54 15 -41V0Z', closed ? '#192132cc' : court.ink + 'a8');
    shape(ctx, 'M-19 0H-12V-41Q-12 -50 0 -55Q12 -50 12 -41V0H19V-41Q19 -51 0 -64Q-19 -51 -19 -41Z', '#151627', trim, 1);
    shape(ctx, 'M-21 -36H-10V-40H-21ZM21 -36H10V-40H21ZM0 -69L5 -62L0 -56L-5 -62Z', trim, '#171829', .9);
    if (closed) {
        shape(ctx, 'M-6 -30V-35A6 6 0 0 1 6 -35V-30H3V-35A3 3 0 0 0 -3 -35V-30Z', trim);
        shape(ctx, 'M-8 -31H8V-19H-8Z', trim, '#191928', 1);
        ctx.fillStyle = '#171829';
        ctx.fillRect(-1.5,-28,3,6);
    } else {
        shape(ctx, 'M0 -47L9 -28L0 -10L-9 -28Z', court.accent, '#0f1b2c', 1);
        shape(ctx, 'M0 -40L4 -28L0 -16L-4 -28Z', '#fffce7');
    }
    ctx.restore();
}

export function steamVent(ctx, x) {
    ctx.save();
    ctx.translate(x, 0);
    shape(ctx, 'M-29 0L-25 -5H25L29 0Z', '#402638', '#ffba6f', 1);
    for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate((i - 1) * 17, -4);
        if (i !== 1) ctx.scale(-1, .84);
        shape(ctx, 'M-3 -1C-11 -9 5 -11 -1 -18C9 -10 -4 -9 3 -1Z', '#fff2bf');
        ctx.restore();
    }
    ctx.restore();
}
