const turn = Math.PI * 2;

export function compass(ctx, radius, awake) {
    ctx.save();
    ctx.scale(radius, radius);
    const metal = ctx.createLinearGradient(-.87, -.8, .7, 1);
    metal.addColorStop(0, '#795533');
    metal.addColorStop(.23, '#fff1b8');
    metal.addColorStop(.46, '#c38446');
    metal.addColorStop(.76, awake ? '#fff5c1' : '#dfbf90');
    metal.addColorStop(1, '#9a5b2c');
    ctx.strokeStyle = '#1c1724a6';
    ctx.lineWidth = .124;
    ctx.beginPath();
    ctx.arc(0, 0, .876, 0, turn);
    ctx.stroke();
    ctx.strokeStyle = metal;
    ctx.lineWidth = .022;
    for (const r of [.93, .82, .61]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, turn);
        ctx.stroke();
    }
    ctx.lineWidth = .013;
    for (let i = 0; i < 8; i++) {
        ctx.rotate(turn / 8);
        ctx.fillStyle = awake ? '#0a555bca' : '#2f2130a8';
        ctx.beginPath();
        ctx.moveTo(-.1, -.69);
        ctx.lineTo(0, -1);
        ctx.lineTo(.1, -.69);
        ctx.lineTo(0, -.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = metal;
        ctx.beginPath();
        ctx.moveTo(0, -.99);
        ctx.lineTo(.099, -.69);
        ctx.lineTo(0, -.46);
        ctx.fill();
        for (let n = 1; n <= 5; n++) {
            const a = turn * n / 48;
            const d = n === 3 ? .093 : .045;
            ctx.beginPath();
            ctx.moveTo(.906 * Math.cos(a), .906 * Math.sin(a));
            ctx.lineTo((.906 - d) * Math.cos(a), (.906 - d) * Math.sin(a));
            ctx.stroke();
        }
    }
    ctx.restore();
}
