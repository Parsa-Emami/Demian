const panels = [
    ['#422139', 'M-8 -32Q0 -38 8 -32C33 -27 36 -4 21 15L10 30H-10L-21 15C-36 -4 -33 -27 -8 -32Z'],
    ['#ae3847', 'M-7 -30C-31 -26 -32 -3 -20 12L-9 27H8L19 12C33 -7 28 -25 6 -30Z'],
    ['#1b4754', 'M-9 -29Q-31 -10 -10 18L-6 28L-14 17Q-36 -14 -9 -29M4 -30Q15 -11 4 25L9 25Q32 -16 4 -30'],
    ['#ff914e', 'M-6 -30Q-18 -14 -5 25L-9 21Q-28 -18 -6 -30M-3 -30Q6 -8 -2 17Q-11 -6 -3 -30'],
    ['#ffd681', 'M-25 -9Q-14 2 -10 -5Q0 6 10 -5Q18 2 25 -9Q19 6 10 -1Q0 11 -10 -1Q-20 5 -25 -9M-21 8Q0 21 21 8L18 13Q0 24 -18 13ZM-10 23H10V26H-10ZM-6 -33H6V-30H-6Z'],
    ['#ffe9ae', 'M-22 -15Q-21 -23 -11 -26L-17 -15ZM-4 8L0 3L4 8L0 13Z'],
];

let envelope;
let basket;

export function skyFerry(ctx, x, y, height, phase) {
    if (!globalThis.Path2D || !(height > 0)) return;
    if (!envelope) {
        envelope = panels.map(([color, d]) => [color, new Path2D(d)]);
        basket = new Path2D('M-9 -1H-7L-5 9H5L7 -1H9L7 9H9L6 18H-6L-9 9H-7Z');
    }
    ctx.save();
    ctx.translate(x, y + Math.sin(phase) * height * .048);
    ctx.scale(height / 83, height / 83);
    ctx.rotate(.047 * Math.sin(phase * .76));
    for (const [color, path] of envelope) {
        ctx.fillStyle = color;
        ctx.fill(path);
    }
    ctx.translate(0, 29);
    ctx.rotate(.12 * Math.sin(phase * 1.24 - .8));
    ctx.fillStyle = '#412039';
    ctx.fill(basket);
    ctx.fillStyle = '#ffd36e';
    ctx.fillRect(-6, 11, 12, 2);
    ctx.restore();
}
