export function loadPainting(src) {
    if (typeof Image === 'undefined' || globalThis.navigator?.connection?.saveData) return null;
    const image = new Image();
    image.decoding = 'async';
    image.fetchPriority = 'low';
    image.src = src;
    return image;
}

export function drawPainting(ctx, image, w, h, opacity, night) {
    if (!image?.naturalWidth || !image.naturalHeight || !w || !h) return;
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const left = (w - width) * (w < h ? .86 : .5);
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, left, (h - height) * .5, width, height);
    ctx.globalAlpha = 1;
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, night ? '#0e1735b5' : '#09111d61');
    fade.addColorStop(.57, night ? '#0e193b82' : '#130f2600');
    fade.addColorStop(1, night ? '#060b1aef' : '#170f20a8');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
}
