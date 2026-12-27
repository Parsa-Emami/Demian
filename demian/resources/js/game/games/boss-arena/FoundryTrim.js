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
