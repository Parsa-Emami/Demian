export function drawUltimateTrack(ctx, frame, { ground, height, width, scale, night }) {
    ctx.save();
    ctx.translate(0, ground);
    ctx.scale(scale, scale);
    const viewWidth = width / scale;
    const floorDepth = (height - ground) / scale;
    for (const { x, w, double } of frame.gaps) {
        if (x > viewWidth || x + w < 0) continue;
        const well = ctx.createLinearGradient(0, 0, 0, Math.min(75, floorDepth));
        well.addColorStop(0, night > .5 ? '#091121' : '#1f151d');
        well.addColorStop(1, night > .5 ? '#202835' : '#473436');
        ctx.fillStyle = well;
        ctx.fillRect(x, 0, w, floorDepth);
        ctx.fillStyle = double ? '#ff9e74' : '#efc281';
        ctx.fillRect(x - 3, 0, 3, 13);
        ctx.fillRect(x + w, 0, 3, 13);
        ctx.strokeStyle = '#815c3e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 11);
        ctx.lineTo(x + 8, 24);
        ctx.moveTo(x + w, 11);
        ctx.lineTo(x + w - 8, 24);
        ctx.stroke();
        ctx.strokeStyle = double ? '#ffab7b' : '#ffda94';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (const edge of [x, x + w]) {
            const side = edge === x ? -1 : 1;
            ctx.moveTo(edge, 0);
            ctx.lineTo(edge + side * 22, 0);
        }
        for (let offset = 0; offset < (double ? 2 : 1); offset++) {
            const axis = x + Math.min(w * .5, 28);
            const y = 16 + offset * 9;
            ctx.moveTo(axis - 7, y);
            ctx.lineTo(axis, y - 6);
            ctx.lineTo(axis + 7, y);
        }
        ctx.stroke();
    }
    for (const { x, y, w } of frame.platforms) {
        if (x > viewWidth || x + w < 0) continue;
        ctx.fillStyle = '#d0a66d';
        ctx.fillRect(x, -y, w, 3);
        ctx.fillStyle = '#594338';
        ctx.fillRect(x, 3 - y, w, 11);
        ctx.fillStyle = '#899f77';
        ctx.fillRect(x + 7, 6 - y, w - 14, 3);
    }
    for (const { x, y, w, h, value } of frame.pickups) {
        if (x > viewWidth || x + w < 0) continue;
        ctx.save();
        ctx.translate(x + w / 2, -y - h / 2);
        ctx.rotate(.52);
        const gloss = ctx.createLinearGradient(-5, -5, 5, 5);
        gloss.addColorStop(0, '#fff3cd');
        gloss.addColorStop(.4, value > 25 ? '#ffe455' : '#e39c63');
        gloss.addColorStop(1, value > 25 ? '#d78228' : '#965338');
        ctx.fillStyle = gloss;
        ctx.strokeStyle = '#442f2b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-1, -4);
        ctx.quadraticCurveTo(3, 0, -1, 4);
        ctx.stroke();
        ctx.restore();
    }
    ctx.restore();
}
