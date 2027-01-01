import { rallyOn } from './RallySettings.js';

const banners = {
    orchard: ['#270b27', '#98253c', '#ff6451', 'M0 -10L-5 -15L-3 -9C-17 -6 -13 12 0 12S17 -6 3 -9L5 -15ZM0 -9V-15', 'M-6 -4L-5 -2M0 -5L1 -3M5 -4L6 -2M-3 1L-2 3M2 1L3 3M0 6L1 8'],
    garden: ['#041e2f', '#0d6360', '#4acea1', 'M0 12Q-19 5 -12 -7Q-3 -4 0 6Q2 -4 12 -7Q17 7 0 12M0 3Q-10 -7 0 -15Q10 -7 0 3Z', 'M0 11V-9M-10 -3L0 11L10 -3'],
    harbor: ['#051d36', '#0a5183', '#4cdeef', 'M-14 5L14 4L8 10H-8ZM-2 1L-2 -16L-12 1ZM2 1V-12Q11 -4 11 1Z', 'M-10 13Q-5 10 0 13Q5 16 10 13'],
    tower: ['#130d36', '#513068', '#d0b4fd', 'M0 -16L11 -2L0 15L-11 -2ZM0 -8L5 -2L0 7L-5 -2Z', 'M0 -16V-8M0 7V15M5 -2H11M-5 -2H-11'],
};
const paths = new Map();

function path(data) {
    if (!paths.has(data)) paths.set(data, new Path2D(data));
    return paths.get(data);
}

export function cafePennant(ctx, x, y, height, kind) {
    if (height < 30 || !globalThis.Path2D || !rallyOn('normals')) return;
    const [shadow, color, accent, figure, detail] = banners[kind];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(height / 100, height / 100);
    const cloth = ctx.createLinearGradient(-21, 0, 21, 4);
    for (const [position, tone] of [[0,shadow], [.15,color], [.3,shadow], [.64,color], [1,shadow]]) {
        cloth.addColorStop(position, tone);
    }
    const shape = (data, fill, line, weight = 1) => {
        const drawing = path(data);
        if (fill) {
            ctx.fillStyle = fill;
            ctx.fill(drawing);
        }
        if (line) {
            ctx.lineWidth = weight;
            ctx.strokeStyle = line;
            ctx.stroke(drawing);
        }
    };
    const amber = '#f4c57c', pearl = '#fff2bc';
    ctx.lineJoin = 'round';
    shape('M-24 0L0 -17L24 0M0 -17V-600', null, '#583329c7', 2);
    shape('M-24 0L0 -17L24 0M0 -17V-600', null, '#ffd187d9', .85);
    shape('M-3 -17L0 -22L3 -17L0 -12Z', amber, '#603737');
    shape('M-20 1V60Q-11 68 0 86Q11 68 20 60V1Z', cloth, '#160d20', 3);
    shape('M-18 1V59L0 82L18 59V1M-15 2V57L0 76L15 57V2M0 82V98', null, amber, 1.3);
    shape('M-26 0H26M-21 5H21', null, '#261725', 5);
    shape('M-27 -1H27M-21 4H21', null, amber, 2);
    shape('M-14 12Q-7 13 0 23Q7 13 14 12M-14 55Q-7 55 0 66Q7 55 14 55', null, amber);
    shape('M-4 100L0 88L4 100ZM-3 72L0 66L3 72L0 76Z', amber, '#733e38');
    shape('M-12 13Q-3 8 0 21Q3 8 12 13Q4 6 0 12Q-4 6 -12 13', accent, amber, .8);
    ctx.translate(0, 37);
    shape(figure, accent, amber, 1.35);
    shape(detail, null, pearl, 1.65);
    ctx.restore();
}
