const tints = { charged: '#ffcb81', special: '#a2f6d0', ultimate: '#ffe9a7' };

export function strikePose(attack, clock, reducedMotion) {
    if (!attack || reducedMotion) return 0;
    const { move, startedAt, direction } = attack;
    const age = clock - startedAt;
    if (age < 0 || age >= move.windup + move.active + move.recovery) return 0;
    if (age < move.windup) return -direction * .047 * Math.sin(Math.PI * age / move.windup);
    const spent = age - move.windup;
    if (spent < move.active) return direction * .075 * Math.sin(Math.PI * .5 * spent / move.active);
    const t = (spent - move.active) / move.recovery;
    return direction * .075 * (1 - t) ** 2 * Math.cos(t * Math.PI);
}

export function paintSlash(ctx, event, age, reducedMotion) {
    if (age >= 9) return;
    const t = reducedMotion ? .5 : age / 9;
    const reach = event.reach;
    const height = event.move === 'ultimate' ? 28 : 20;
    ctx.save();
    ctx.translate(event.x, -event.y);
    ctx.scale(event.direction, 1);
    ctx.globalAlpha = .9 * (1 - age / 9);
    ctx.fillStyle = tints[event.move] ?? '#ff4286';
    ctx.strokeStyle = '#ffe4d7';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(reach * (.28 + .24 * t), -height);
    ctx.bezierCurveTo(reach * .86, -height, reach, height * .44, reach * .34, height);
    ctx.bezierCurveTo(reach * .82, height * .27, reach * .74, -height * .59, reach * (.28 + .24 * t), -height);
    ctx.fill();
    ctx.stroke();
    if (!reducedMotion) {
        ctx.beginPath();
        ctx.moveTo(reach * .63, -height * 1.14);
        ctx.quadraticCurveTo(reach * (1 + t * .1), -height * .16, reach * .71, height * .69);
        ctx.stroke();
    }
    ctx.restore();
}

export function paintImpact(ctx, event, age, reducedMotion) {
    if (reducedMotion || age >= 12 || !['boss-hit', 'player-hit', 'perfect-parry'].includes(event.type)) return;
    const t = age / 12;
    ctx.save();
    ctx.translate(event.x, -36);
    ctx.fillStyle = event.type === 'player-hit' ? '#ff978b' : '#fff1be';
    ctx.globalAlpha = (1 - t) ** 2;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4 + .21;
        const x = Math.cos(angle), y = Math.sin(angle);
        const size = i % 2 ? 10 : 18;
        const tip = size * (1 + t), base = tip - size * (1 - t);
        ctx.moveTo(x * base - y * 2, y * base + x * 2);
        ctx.lineTo(x * tip, y * tip);
        ctx.lineTo(x * base + y * 2, y * base - x * 2);
        ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
}
