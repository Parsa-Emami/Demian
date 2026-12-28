let shape;

export function silkMoth(ctx, x, y, span, angle, spread, tint) {
    if (!globalThis.Path2D || !(span > 0)) return;
    if (!shape) {
        shape = {
            wing: new Path2D('M0 0Q8 -14 27 -17Q27 -4 17 1Q22 10 8 15Q2 12 0 0'),
            edge: new Path2D('M1 0Q10 -12 25 -15L16 -9L17 -6ZM2 2L15 2Q16 10 8 12Z'),
            spot: new Path2D('M17 -5L21 -10L22 -6L18 -2ZM7 5L13 5L10 9Z'),
            body: new Path2D('M0 -3Q2 -9 8 -11L3 -6L2 -2L1 11L-1 12L-2 -2L-3 -6L-8 -11Q-2 -9 0 -3'),
        };
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(span / 54, span / 54);
    for (const sign of [-1, 1]) {
        ctx.save();
        ctx.scale(spread * sign, 1);
        ctx.fillStyle = tint;
        ctx.fill(shape.wing);
        ctx.strokeStyle = '#422445bd';
        ctx.lineWidth = 1.7;
        ctx.stroke(shape.wing);
        ctx.fillStyle = '#fff6cf';
        ctx.fill(shape.edge);
        ctx.fillStyle = '#a75649';
        ctx.fill(shape.spot);
        ctx.restore();
    }
    ctx.fillStyle = '#6f3642';
    ctx.fill(shape.body);
    ctx.restore();
}
