export function subjectLight(ctx, x, y, radius, tint) {
    if (!(radius > 0) || !ctx.createRadialGradient) return;
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, tint);
    light.addColorStop(1, 'transparent');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function shadeTouchZone(ctx, width, height) {
    if (width >= height || !ctx.createLinearGradient) return;
    const shade = ctx.createLinearGradient(0, height * .74, 0, height);
    shade.addColorStop(0, '#11152c00');
    shade.addColorStop(1, '#11152c88');
    ctx.fillStyle = shade;
    ctx.fillRect(0, height * .74, width, height * .26);
}

export function runnerView(width, height) {
    const portrait = width < height;
    const scale = Math.min(height / 430, width / 420);
    const zoom = portrait ? Math.min(1.055, height / (430 * scale)) : 1;
    return { scale: scale * zoom, shift: width * (1 - zoom), trackWidth: width / scale,
        ground: height * (portrait ? .69 : .74) };
}
