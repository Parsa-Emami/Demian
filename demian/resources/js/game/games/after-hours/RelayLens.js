import { rallyOn } from '../../rendering2d/RallySettings.js';

const lenses = new WeakMap();
const turn = Math.PI * 2;

function makeLens(doc, dark) {
    const canvas = doc.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.translate(64, 64);
    const brass = ctx.createLinearGradient(-42, -42, 42, 42);
    const colors = dark ? ['#74a6bd', '#cbe5ff', '#475581', '#183050', '#82cceb', '#132540']
        : ['#b37635', '#ffefad', '#a55d20', '#573020', '#ffc973', '#632511'];
    colors.forEach((color, i) => brass.addColorStop(i / 5, color));
    const glass = ctx.createRadialGradient(-9, -12, 1, 0, 0, 34);
    glass.addColorStop(0, dark ? '#428aaf' : '#ffc550');
    glass.addColorStop(.48, dark ? '#1d394e' : '#d46c19');
    glass.addColorStop(1, dark ? '#041329' : '#51121a');
    for (const [r, fill] of [[53, '#080f1e'], [49, brass], [43, '#1a111b'], [37, brass], [34, glass]]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, turn);
        ctx.fillStyle = fill;
        ctx.fill();
    }
    for (let i = 0; i < 16; i++) {
        ctx.rotate(turn / 16);
        ctx.fillStyle = i % 4 ? '#ffffff73' : '#0c152a';
        ctx.fillRect(i % 4 ? -1 : -3, -48, i % 4 ? 2 : 6, 5);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 29, 3.56, 4.77);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff9d2c8';
    ctx.stroke();
    return canvas;
}

export function relayLens(ctx, dark) {
    const doc = ctx.canvas?.ownerDocument;
    if (!doc || !rallyOn('grade')) return false;
    let pair = lenses.get(doc);
    if (!pair) lenses.set(doc, pair = []);
    const lens = pair[Number(dark)] ??= makeLens(doc, dark);
    if (!lens) return false;
    if (rallyOn('shadows')) {
        ctx.fillStyle = '#080515a8';
        ctx.beginPath();
        ctx.ellipse(.08, .21, .88, .86, 0, 0, turn);
        ctx.fill();
    }
    ctx.drawImage(lens, -1, -1, 2, 2);
    return true;
}
