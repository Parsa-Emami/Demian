import { rallyOn } from './RallySettings.js';

const side = 64;
const surface = {
    stone: [.8, 8, 8, .23],
    wood: [.56, 4, 16, .26],
    metal: [.2, 4, 8, .53],
    ice: [.08, 12, 4, .72],
};

const hash = (x, y) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + 173;
    n = Math.imul(n ^ n >>> 13, 1274126177);
    return ((n ^ n >>> 16) >>> 0) / 4294967296;
};
const ease = t => t * t * (3 - 2*t);
const mix = (a, b, t) => a + t * (b - a);

function periodic(u, v, w, h) {
    const x = u * w, y = v * h;
    const i = Math.floor(x), j = Math.floor(y);
    const a = i % w, b = j % h, c = (i + 1) % w, d = (j + 1) % h;
    const t = ease(x - i);
    return mix(mix(hash(a,b), hash(c,b), t), mix(hash(a,d), hash(c,d), t), ease(y - j));
}

export function relief(u, v, kind) {
    const [, w, h] = surface[kind];
    const x = u - Math.floor(u), y = v - Math.floor(v);
    let value = 0;
    for (let k = 1; k <= 8; k *= 2) value += periodic(x, y, w*k, h*k) / k;
    return value / 1.875;
}

const fields = new Map();
const tiles = new Map();
const index = (x,y) => (y & 63) * side + (x & 63);

function heights(kind) {
    if (!fields.has(kind)) {
        const field = new Float32Array(side * side);
        for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
            field[index(i,j)] = relief(i/side, j/side, kind);
        }
        fields.set(kind, field);
    }
    return fields.get(kind);
}

export function surfaceNormal(kind, x, y) {
    const grid = heights(kind);
    const a = 2.4 * (grid[index(x-1,y)] - grid[index(x+1,y)]);
    const b = 2.4 * (grid[index(x,y-1)] - grid[index(x,y+1)]);
    const scale = 1 / Math.sqrt(1 + a*a + b*b);
    return [a*scale, b*scale, scale];
}

function tile(ctx, kind, noise, normals, highlights) {
    const key = Number(noise) + 2 * normals + 4 * highlights;
    const hit = tiles.get(kind);
    if (hit?.key === key) return hit;
    const canvas = ctx.canvas?.ownerDocument?.createElement?.('canvas');
    const ink = canvas?.getContext?.('2d');
    if (!ink?.createImageData) return;
    canvas.width = canvas.height = side;
    const pixels = ink.createImageData(side, side);
    const field = heights(kind);
    const [roughness, , , reflectance] = surface[kind];
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
        const i = index(x,y);
        const h = field[i];
        let value = noise ? (h-.5) * 112 : 0;
        if (normals) {
            const [nx,ny,nz] = surfaceNormal(kind, x, y);
            value += (.4 * nx - .76 * ny + .5 * (nz-1)) * 65;
        }
        if (highlights) {
            const polish = periodic(x/side,y/side,4,2);
            const patch = Math.max(0, 1 - 4.5 * Math.abs(polish - .62));
            const rough = roughness * (.42 + h);
            value += reflectance * (165 * patch ** (1 + rough * 6) - 24);
        }
        pixels.data[4*i] = value > 0 ? kind === 'ice' ? 166 : 255 : 22;
        pixels.data[4*i+1] = value > 0 ? 224 : 18;
        pixels.data[4*i+2] = value > 0 ? kind === 'ice' ? 255 : 171 : 42;
        pixels.data[4*i+3] = Math.min(115, Math.abs(value));
    }
    ink.putImageData(pixels, 0, 0);
    const result = { key, canvas, patterns: new WeakMap() };
    tiles.set(kind, result);
    return result;
}

export function paintMaterial(ctx,x,y,width,height,{kind='stone',scale=1,offsetX=0,offsetY=0,alpha=1}={}) {
    const noise = rallyOn('noise'), normals = rallyOn('normals'), highlights = rallyOn('roughness');
    if (!(noise || normals || highlights) || !ctx.createPattern || !(scale > 0 && width > 0 && height > 0 && alpha > 0)) return;
    const detail = tile(ctx, kind, noise, normals, highlights);
    if (!detail) return;
    if (!detail.patterns.has(ctx)) detail.patterns.set(ctx,ctx.createPattern(detail.canvas,'repeat'));
    const pattern = detail.patterns.get(ctx);
    if (!pattern) return;
    const unit = 2 * scale;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(offsetX,offsetY);
    ctx.scale(unit,unit);
    ctx.fillStyle = pattern;
    ctx.fillRect((x-offsetX)/unit,(y-offsetY)/unit,width/unit,height/unit);
    ctx.restore();
}
