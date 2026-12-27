import { sunGlow } from './RallyLight.js';
import { lightTier } from './CityLight.js';

const lamps = {
    patisserie: [[.792,.064,.13], [.194,.21,.045], [.169,.287,.032], [.757,.25,.036]],
    conservatory: [[.235,.153,.088], [.767,.153,.088], [.841,.207,.04]],
};

export function loadPainting(src) {
    if (typeof Image === 'undefined' || globalThis.navigator?.connection?.saveData) return null;
    const image = new Image();
    image.decoding = 'async';
    image.fetchPriority = 'low';
    image.src = src;
    return image;
}

export function drawPainting(ctx, image, w, h, scene, night, quality) {
    if (!image?.naturalWidth || !image.naturalHeight || !w || !h) return;
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const left = (w - width) * (w < h ? .86 : .5);
    const top = (h - height) * .5;
    ctx.save();
    ctx.globalAlpha = scene === 'patisserie' ? .94 : night ? .6 : .71;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, left, top, width, height);
    ctx.globalAlpha = 1;
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, night ? '#0e1735b5' : '#09111d61');
    fade.addColorStop(.57, night ? '#0e193b82' : '#130f2600');
    fade.addColorStop(1, night ? '#060b1aef' : '#170f20a8');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    if (!lightTier(quality)) {
        ctx.globalCompositeOperation = 'screen';
        for (const [u, v, r] of lamps[scene]) {
            const x = left + u * width, y = top + v * height;
            const size = width * r;
            if (x + size < 0 || x - size > w || y + size < 0) continue;
            sunGlow(ctx, x, y, size, size, .57);
            sunGlow(ctx, x, y, size * .29, size * .36, .73);
            sunGlow(ctx, x, y, size * 1.15, size * .027, .31);
        }
        if (scene === 'conservatory') {
            sunGlow(ctx, left + .27 * width, top + .36 * height, width * .21, height * .32, .39, night);
            sunGlow(ctx, left + .94 * width, top + .708 * height, width * .11, height * .25, .32);
        } else {
            sunGlow(ctx, left + .69 * width, top + .636 * height, width * .119, height * .24, .33);
            sunGlow(ctx, left + .136 * width, top + .53 * height, width * .09, height * .27, .33);
        }
    }
    ctx.restore();
}
