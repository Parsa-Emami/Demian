export function drawUltimateTrack(ctx, frame, { ground, height, width, scale, night }) {
    ctx.save();
    ctx.translate(0, ground);
    ctx.scale(scale, scale);
    const viewWidth = width / scale;
    const floorDepth = (height - ground) / scale;
    for (const { x, w } of frame.gaps) {
        if (x > viewWidth || x + w < 0) continue;
        ctx.fillStyle = night > .5 ? '#131b22' : '#2f2827';
        ctx.fillRect(x, 0, w, floorDepth);
        ctx.fillStyle = '#d0a066';
        ctx.fillRect(x - 3, 0, 3, 13);
        ctx.fillRect(x + w, 0, 3, 13);
        ctx.strokeStyle = '#815c3e';
        ctx.beginPath();
        ctx.moveTo(x, 11);
        ctx.lineTo(x + 8, 24);
        ctx.moveTo(x + w, 11);
        ctx.lineTo(x + w - 8, 24);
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
        ctx.fillStyle = value > 25 ? '#ffe88b' : '#ce905e';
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
