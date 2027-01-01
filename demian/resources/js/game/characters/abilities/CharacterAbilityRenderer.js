/** Bounded Canvas presentation; no images, timers or particles allocated per frame. */
export function drawCharacterAbility(ctx, metrics, state, reducedMotion = false) {
    const effect = state?.ability?.effect;
    const insight = effect === 'insight-boost';
    const focusAura = effect === 'focus-aura' || insight;
    if (!focusAura) return;
    const progress = Math.min(1, Math.max(0, state.progress));
    const alpha = Math.min(1, progress * 8) * Math.min(1, (1 - progress) * 4);
    const size = metrics.bodyHeight;
    const still = reducedMotion;
    const count = still ? 4 : Math.min(18, Math.max(4, Number(state.ability.particleCount) || 14));
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(metrics.anchorX, metrics.anchorY - size * .58);
    for (let i = 0; i < count; i += 1) {
        const angle = i * Math.PI * 2 / count + (still ? 0 : state.elapsed * .9);
        const radius = size * (still ? .45 : .28 + progress * .44);
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius * .65 - (still ? 0 : progress * size * .28);
        const unit = Math.max(1.5, size * (.027 + (i % 3) * .006));
        ctx.save();
        ctx.translate(x, y);
        if (!still) ctx.rotate(Math.sin(i + state.elapsed * 2) * .35);
        if (insight) {
            ctx.fillStyle = i % 2 ? '#ff569b' : '#ffd563';
            ctx.beginPath();
            for (let point = 0; point < 8; point++) {
                const ray = point * Math.PI / 4;
                const reach = unit * (point % 2 ? .55 : 1.8);
                ctx.lineTo(Math.cos(ray) * reach, Math.sin(ray) * reach);
            }
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#fff1be';
            ctx.fillRect(-unit * .3, -unit * .3, unit * .6, unit * .6);
        } else {
            ctx.fillStyle = i % 3 === 0 ? '#ffe2a1' : '#d8a4fa';
            ctx.beginPath();
            ctx.moveTo(0, -unit * 1.8);
            ctx.lineTo(unit, 0);
            ctx.lineTo(0, unit * 1.8);
            ctx.lineTo(-unit, 0);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }
    ctx.restore();
}
