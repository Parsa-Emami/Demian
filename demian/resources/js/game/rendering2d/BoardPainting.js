import { cafePennant } from './CafePennant.js';
import { silkMoth } from './SilkMoth.js';
import { glint } from './CutGlass.js';
import { coffeeBranches } from './CoffeeBranch.js';
import { coastline } from './CaspianBeacon.js';
import { swallows } from './Horizon.js';
import { rallyOn } from './RallySettings.js';
import { floorProjection, sunGlow } from './RallyLight.js';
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

function horizon(ctx, left, top, width, height, night) {
    if (!rallyOn('sky')) return;
    ctx.save();
    ctx.translate(left, top);
    ctx.globalAlpha *= .84;
    coastline(ctx, width * .385, height * .425, height * .111, rallyOn('reflection'));
    if (night) {
        const r = height * .024;
        ctx.fillStyle = '#fff6db';
        ctx.beginPath();
        ctx.arc(width * .268, height * .351, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#faffead1';
        for (let i = 0; i < 36; i++) {
            const x = width * (.322 + ((19 * i) % 37) * .00965);
            const y = height * (.192 + .094 * Math.sin(i * 5.7) ** 2);
            const side = height * (.002 + i % 4 * .00073);
            ctx.fillRect(x, y, side, side);
        }
    } else swallows(ctx, width * .395, height * .236, width / 517);
    ctx.restore();
}

function pendants(ctx, w, h, garden, night) {
    const r = Math.min(w * .022, h * .031);
    if (r < 5 || !rallyOn('normals')) return;
    for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
            const x = w * .5 + side * (w * .5 - (2.1 + i * 1.94) * r);
            const y = h * (.19 + side * .018 + (garden ? .083 : -.054) * (1 - i));
            const size = r * (i === 1 ? 1 : .58);
            const mint = garden ? i !== 1 : i === 1;
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(size, size);
            ctx.lineWidth = .094;
            ctx.strokeStyle = '#ffdb91d6';
            ctx.beginPath();
            ctx.moveTo(0, -y / size);
            ctx.lineTo(0, -1.02);
            ctx.moveTo(0, .94);
            ctx.lineTo(0, 1.53);
            ctx.stroke();
            ctx.fillStyle = mint ? '#12575fd1' : '#873a2cd1';
            ctx.beginPath();
            ctx.moveTo(0, -1.06);
            ctx.lineTo(.64, -.21);
            ctx.lineTo(.48, .55);
            ctx.lineTo(0, 1.06);
            ctx.lineTo(-.48, .55);
            ctx.lineTo(-.64, -.21);
            ctx.lineTo(0, -1.06);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = mint ? '#91f2d8' : '#ffc06a';
            ctx.beginPath();
            ctx.moveTo(0, -.87);
            ctx.lineTo(.27, -.19);
            ctx.lineTo(0, .89);
            ctx.lineTo(-.27, -.19);
            ctx.fill();
            ctx.fillRect(-.11, 1.52, .22, .22);
            ctx.restore();
            glint(ctx, x, y - size * .15, size * 1.22, mint || night, .92);
        }
    }
}

export function drawPainting(ctx, image, w, h, scene, night, quality, cinema = false) {
    if (!image?.naturalWidth || !image.naturalHeight || !w || !h) return;
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const focus = scene === 'patisserie' ? .792 : .332;
    const left = Math.max(w - width, Math.min(0, w * .5 - width * focus));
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
        if (scene === 'conservatory') horizon(ctx, left, top, width, height, night);
        else coffeeBranches(ctx, { x: 0, y: 0, width: w, height: h }, h * .33, quality);
        if (rallyOn('particles')) {
            const [u, v] = lamps[scene][0];
            const side = scene === 'patisserie' ? -1 : 1;
            const x = left + u * width, y = top + v * height;
            silkMoth(ctx, x + side * height * .11, y + height * .059, height * .042, -side * .68, 1, night ? '#81dfe7' : '#fbc475');
            silkMoth(ctx, x + side * height * .077, y + height * .092, height * .03, -side * .19, .8, '#b8f5de');
        }
        if (cinema) {
            const rail = Math.min(w * .24, h * .31);
            for (const side of [-1, 1]) {
                floorProjection(ctx, scene, w * .5 + side * (w * .5 - rail * .48), h * .69, rail, rail * .64, .48, night);
            }
            pendants(ctx, w, h, scene === 'conservatory', night);
        }
        const pennant = Math.min(w * .15, h * .226);
        for (const side of [-1, 1]) {
            cafePennant(ctx, w * .5 + side * (w * .5 - pennant * .325), h * .35, pennant,
                scene === 'conservatory' ? 'garden' : 'orchard');
        }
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
