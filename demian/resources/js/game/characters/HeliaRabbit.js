let strip;

export function rabbitPose(time, moving, reducedMotion) {
    if (!moving || reducedMotion) return { frame: 0, lift: 0 };
    const t = (time * 2.45) % 1;
    const flight = Math.max(0, Math.min(1, (t - .17) / .64));
    const frame = t < .17 ? 1 : t < .35 ? 2 : t < .71 ? 3 : 4;
    return { frame, lift: 4 * flight * (1 - flight) };
}

export function drawHeliaRabbit(ctx, x, ground, size, facing, time, moving, reducedMotion, pass = 'all') {
    if (!strip && typeof Image !== 'undefined') {
        strip = new Image();
        strip.src = new URL('./helia-rabbit.png?inline', import.meta.url).href;
    }
    if (strip && !strip.complete) return false;
    if (!strip?.naturalWidth) return;
    const { frame, lift } = rabbitPose(time, moving, reducedMotion);
    const side = Math.max(12, Math.round(size));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(ground));
    if (facing < 0) ctx.scale(-1, 1);
    if (pass !== 'body') {
        ctx.fillStyle = '#160e205c';
        ctx.beginPath();
        ctx.ellipse(0, 0, side * (.36 - lift * .1), side * .08, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    if (pass !== 'ground') {
        ctx.drawImage(strip, frame * 64, 0, 64, 64, -Math.round(side / 2),
            -Math.round(side * (62 / 64 + lift * .34)), side, side);
    }
    ctx.restore();
}
