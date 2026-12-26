const search = new URLSearchParams(globalThis.location?.search);
export const cityEnabled = search.get('city') !== 'off';
const intensity = Number(search.get('rain') ?? .48);
export const rain = Number.isFinite(intensity) ? Math.min(1, Math.max(intensity, 0)) : .48;

export function lightTier(quality) {
    return quality === 'performance' || globalThis.navigator?.connection?.saveData === true;
}

const tile = 128;
const stride = tile + 4;
let sheet;

function atlas() {
    if (sheet) return sheet;
    const canvas = globalThis.document?.createElement?.('canvas');
    const g = canvas?.getContext?.('2d');
    if (!g?.createRadialGradient || !g?.createLinearGradient) return null;
    canvas.width = stride * 4;
    canvas.height = stride;
    const colors = ['#ffda82', '#84c5ed', '#130d21'];
    colors.forEach((color, i) => {
        const x = i * stride + 2;
        const tint = g.createRadialGradient(x+64,66,0,x+64,66,64);
        tint.addColorStop(0, i === 0 ? '#fff1be' : color);
        tint.addColorStop(.21,color+'bc');
        tint.addColorStop(.55,color+'4c');
        tint.addColorStop(1,color+'00');
        g.fillStyle = tint;
        g.fillRect(x,2,tile,tile);
    });
    const ox = stride * 3 + 2;
    for (let y = 0; y < tile; y++) {
        const k = y / tile;
        const half = 13 + 51 * k;
        const light = g.createLinearGradient(ox+64-half,0,ox+64+half,0);
        light.addColorStop(0,'#ffb96700');
        light.addColorStop(.23,'#ffd688b0');
        light.addColorStop(.32,'#ffe9b680');
        light.addColorStop(.4,'#ffdf95eb');
        light.addColorStop(.88,'#ffd18842');
        light.addColorStop(1,'#ffb96700');
        g.globalAlpha = Math.min(1,k*22) * (1-k)**1.4;
        g.fillStyle = light;
        g.fillRect(ox,2+y,tile,1);
    }
    return sheet = canvas;
}

export function halo(ctx, x, y, rx, ry, strength, tint = 0) {
    if (!cityEnabled || !(rx > 0 && ry > 0 && strength > 0)) return;
    const image = atlas();
    if (!image) return;
    const opacity = ctx.globalAlpha;
    const sampling = ctx.imageSmoothingQuality;
    if (sampling) ctx.imageSmoothingQuality = 'low';
    ctx.globalAlpha = opacity * strength;
    ctx.drawImage(image, 2+stride*tint, 2, tile, tile, x-rx, y-ry, 2*rx, 2*ry);
    ctx.globalAlpha = opacity;
    if (sampling) ctx.imageSmoothingQuality = sampling;
}

export function beam(ctx, x, y, reach, width, lean, strength) {
    if (!cityEnabled || !ctx.transform || !atlas()) return;
    ctx.save();
    ctx.imageSmoothingQuality = 'low';
    ctx.transform(1,0,lean,1,x,y);
    ctx.globalAlpha *= strength;
    ctx.drawImage(sheet, 2+3*stride, 2, tile, tile, -width/2, 0, width, reach);
    ctx.restore();
}

export function windowLight(ctx, w, h, night) {
    if (!cityEnabled) return;
    const size = Math.min(w,h);
    for (const side of [-1,1]) {
        const x = w * (.5 + .43*side);
        halo(ctx,x,0,size*.38,size*.62,.32,night ? 1 : 0);
        if (!night) beam(ctx,x,0,size*.89,size*.32,-side*.19,.22);
        for (let i=0; i<5; i++) {
            const y = size * (.065+.053*i);
            halo(ctx,x + size*.019*Math.cos(i*8),y,size*.02,size*.02,.5,night ? 1 : 0);
        }
    }
}

export function rainBehind(ctx, x, y, w, h, time, reduced, quality, offset = 0) {
    if (!cityEnabled || !rain || reduced || !(w>0 && h>0) || !Number.isFinite(time)) return;
    const light = lightTier(quality);
    const length = Math.min(11, h*.048);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x,y,w,h);
    ctx.clip();
    for (let layer = light ? 1 : 0; layer < 2; layer++) {
        const count = Math.ceil(Math.min(light ? 10 : 52, w*h/1800)*rain);
        ctx.strokeStyle = layer ? '#e2f5ff63' : '#94bed94d';
        ctx.lineWidth = layer ? 1 : .72;
        ctx.beginPath();
        for (let i=0; i<count; i++) {
            const phase = i*.618034 + layer*.43;
            const fall = (i*.313 + time*(.39 + layer*.37 + i%5*.04)) % 1;
            const drift = phase + offset - fall*.073;
            const u = x + w*(drift-Math.floor(drift));
            const v = y + fall*(h+length);
            const d = length*(layer ? 1 : .56);
            ctx.moveTo(u+d*.18,v-d);
            ctx.lineTo(u,v);
        }
        ctx.stroke();
    }
    ctx.restore();
}
