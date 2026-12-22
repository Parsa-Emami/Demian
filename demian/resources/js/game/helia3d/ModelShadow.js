const masks = new WeakMap();

export function castShadow(ctx, canvas, frame, metrics, light) {
    if (metrics.bodyHeight < 40 || !ctx.canvas?.ownerDocument) return;
    let mask = masks.get(canvas);
    if (!mask) {
        const image = ctx.canvas.ownerDocument.createElement('canvas');
        image.width = 96;
        image.height = 112;
        const ink = image.getContext('2d');
        if (!ink) return;
        const wash = ink.createLinearGradient(0,0,0,112);
        wash.addColorStop(0,'rgba(39,26,55,.07)');
        wash.addColorStop(1,'rgba(23,14,39,.46)');
        mask = { image, ink, wash };
        masks.set(canvas,mask);
    }
    const { image,ink,wash } = mask;
    if (mask.frame !== frame) {
        ink.globalCompositeOperation = 'copy';
        ink.drawImage(canvas,0,0,96,112);
        ink.globalCompositeOperation = 'source-in';
        ink.fillStyle = wash;
        ink.fillRect(0,0,96,112);
        mask.frame = frame;
    }
    const { screen, anchorY, bodyHeight } = metrics;
    const h = bodyHeight * 448/388, w = h * canvas.width / canvas.height;
    const lift = Math.max(0,screen.y-anchorY);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha *= 1/(1+lift/bodyHeight);
    const weight = light?.energy ?? 0;
    const dx = .37*(1-weight)+.38*weight*-(light?.x??0);
    const dz = .23*(1-weight)+.27*weight*-(light?.z??0);
    ctx.transform(.92,0,-dx,-dz,screen.x+dx*lift,screen.y+dz*lift);
    ctx.drawImage(image,-w*.5,-h*422/448,w,h);
    ctx.restore();
}
