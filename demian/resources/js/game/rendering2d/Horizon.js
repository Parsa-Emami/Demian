const birds = [[-26, 3, 5], [-12, 8, 3.8], [0, 0, 7.3], [16, -6, 4], [27, -4, 3]];

export function swallows(ctx, x, y, scale, drift = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#281733bd';
    ctx.beginPath();
    for (const [u, v, size] of birds) {
        const rise = size * (.3 + .24 * Math.sin(drift + u));
        ctx.moveTo(u - size, v - rise);
        ctx.quadraticCurveTo(u - .4 * size, v - rise - 1, u, v);
        ctx.quadraticCurveTo(u + .4 * size, v - rise - 2, u + size, v - rise - 1);
        ctx.quadraticCurveTo(u + .4 * size, v - rise, u, v + size * .29);
        ctx.quadraticCurveTo(u - .4 * size, v - rise + 1, u - size, v - rise);
    }
    ctx.fill();
    ctx.restore();
}
