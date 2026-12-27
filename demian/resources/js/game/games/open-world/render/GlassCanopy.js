import { rallyOn } from '../../../rendering2d/RallySettings.js';

let canopy;

function panes() {
    if (canopy) return canopy;
    const fan = new Path2D('M0 -89 C-17 -68 -19 -44 0 -19 C19 -44 17 -68 0 -89Z');
    const outer = new Path2D('M-16 -96 Q0 -102 16 -96 L14 -78 L0 -93 L-14 -78Z');
    const stem = new Path2D('M-9 -12 C-25 -28 -24 -54 -19 -65 L-13 -76 C-22 -46 -11 -28 -9 -12Z');
    const lattice = new Path2D('M0 -13 Q2 -2 13 0 Q2 2 0 13 Q-2 2 -13 0 Q-2 -2 0 -13Z');
    const petals = [new Path2D(), new Path2D(), new Path2D()];
    const rim = new Path2D();
    for (let i = 0; i < 12; i++) {
        const rotation = new DOMMatrix().rotate(i * 30);
        petals[i % 3].addPath(fan, rotation);
        lattice.addPath(outer, rotation);
        rim.addPath(stem, rotation);
        rim.addPath(stem, rotation.scale(-1, 1));
    }
    return canopy = { petals, rim, lattice };
}

const amber = ['#ffd376', '#ff9c6e', '#87deda'];
const blue = ['#84eaff', '#969dff', '#ecd8a5'];

export function projectedCanopy(ctx, x, z, cold) {
    if (!rallyOn('sky') || !globalThis.DOMMatrix?.prototype?.rotate || !globalThis.Path2D?.prototype?.addPath) return;
    const { petals, lattice, rim } = panes();
    const palette = cold ? blue : amber;
    ctx.save();
    ctx.transform(.068, .026, -.022, .049, x, z);
    ctx.rotate(z * .12);
    const paint = (path, color) => {
        const wash = ctx.createRadialGradient(-12, 12, 1, 0, 0, 101);
        wash.addColorStop(0, color + '21');
        wash.addColorStop(.52, color + '52');
        wash.addColorStop(1, color + '05');
        ctx.fillStyle = wash;
        ctx.fill(path);
    };
    for (let i = 0; i < petals.length; i++) paint(petals[i], palette[i]);
    paint(lattice, cold ? '#c1eaff' : '#ffe5a7');
    ctx.fillStyle = '#fce4c21c';
    ctx.fill(rim);
    ctx.restore();
}
