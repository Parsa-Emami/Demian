const turn = Math.PI * 2;
const palettes = [
    ['#ffe6b1', '#ec785e', '#53bcb9'],
    ['#ffda88', '#f69447', '#fb5f83'],
    ['#d3faff', '#997ce5', '#4adbe2'],
];
const petals = [
    'M0 -88Q-21 -69 -14 -51Q-9 -37 0 -33Q9 -37 14 -51Q21 -69 0 -88Z',
    'M0 -80Q-17 -59 0 -45Q17 -59 0 -80Z',
    'M0 -89Q-10 -81 0 -73Q10 -81 0 -89ZM0 -52L5 -41L0 -35L-5 -41Z',
    'M0 -95L4 -87L0 -81L-4 -87ZM0 -32Q-9 -23 0 -9Q9 -23 0 -32Z',
];
const panes = new Map();

function rose(doc, variant) {
    const canvas = doc.createElement('canvas');
    const ink = canvas?.getContext('2d');
    if (!ink) return null;
    canvas.width = canvas.height = 288;
    ink.translate(144, 144);
    ink.scale(1.44, 1.44);
    const [rim, glass, jewel] = palettes[variant];
    const cuts = petals.map(path => new Path2D(path));
    const spill = ink.createRadialGradient(0, 0, 8, 0, 0, 100);
    spill.addColorStop(0, rim + '84');
    spill.addColorStop(.63, glass + '31');
    spill.addColorStop(1, jewel + '00');
    ink.fillStyle = spill;
    ink.fillRect(-100, -100, 200, 200);
    ink.strokeStyle = rim;
    for (const radius of [7, 28, 93, 96]) {
        ink.lineWidth = radius === 93 ? 2 : .95;
        ink.beginPath();
        ink.arc(0, 0, radius, 0, turn);
        ink.stroke();
    }
    for (let ray = 0; ray < 12; ray++) {
        ink.fillStyle = ray % 2 ? glass : jewel;
        ink.fill(cuts[0]);
        ink.stroke(cuts[0]);
        ink.fillStyle = rim;
        ink.fill(cuts[1]);
        ink.fillStyle = ray % 2 ? jewel : glass;
        ink.fill(cuts[2]);
        ink.rotate(turn / 24);
        ink.fillStyle = rim;
        ink.fill(cuts[3]);
        ink.beginPath();
        ink.moveTo(0, -30);
        ink.lineTo(0, -85);
        ink.stroke();
        ink.rotate(turn / 24);
    }
    return canvas;
}

export function roseWindow(ctx, x, y, radius, variant) {
    if (!globalThis.Path2D || !ctx.canvas?.ownerDocument || !palettes[variant] || !(radius > 0)) return;
    if (!panes.has(variant)) {
        const image = rose(ctx.canvas.ownerDocument, variant);
        if (!image) return;
        panes.set(variant, image);
    }
    ctx.drawImage(panes.get(variant), x - radius, y - radius, radius * 2, radius * 2);
}
