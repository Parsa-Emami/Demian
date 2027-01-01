import { lightTier } from './CityLight.js';
import { rallyOn } from './RallySettings.js';

export const salonRoute = [
    [.36,-4.68], [.36,-23], [3.24,-25.88], [3.24,-30.6], [3.24,-50.2], [5,-51.96],
    [5,-63], [.36,-67.64], [.36,-68.76], [2.66,-68.76], [5,-71.1], [5,-87.88],
    [3.96,-88.92], [3.96,-103.4], [12.9,-112.34], [12.9,-114.9], [8.64,-119.16], [6.12,-119.16],
];

export const panelRoutes = {
    exit: [[.4,-3.9], [.4,-6.5], [2.9,-9], [.4,-11.5], [.4,-16.5]],
    counter: [[.4,-16.5], [.4,-49.9], [-1.8,-52.1], [-3.95,-54.25], [-3.95,-55.5]],
    storage: [[-3.95,-55.5], [-3.95,-63.2], [-5.55,-64.8], [-5.55,-72.9], [-7.6,-74.95], [-11.6,-74.95]],
};

const finishes = {
    salon: ['#3014249c', '#ffce7f9d', '#0f4649bd', '#ffecb1d6'],
    service: ['#2a1224b3', '#ffd18b', '#853f20', '#fff6bc'],
    powered: ['#120e27a8', '#f0a757bf', '#4c2529', '#ffd68b'],
    dark: ['#010315bd', '#96b8fc6e', '#0d183b', '#719ddb'],
};

export function floorRoute(ctx, camera, points, finish, quality) {
    const p = camera.pixelsPerUnit;
    if (p < 6 || lightTier(quality) || !rallyOn('normals')) return;
    const { x, y } = camera.worldToScreen({ x: 0, z: 0 });
    const west = -x / p - .6, east = west + camera.viewportWidth / p + 1.2;
    const north = -y / p - .6, south = north + camera.viewportHeight / p + 1.2;
    const [bed, gold, enamel, highlight] = finishes[finish];
    const service = finish === 'service', off = finish === 'dark';
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(p, p);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.strokeStyle = bed;
    ctx.lineWidth = service ? .42 : .32;
    ctx.stroke();
    if (off) ctx.setLineDash([.7, .58]);
    ctx.lineWidth = service ? .26 : .2;
    ctx.strokeStyle = gold;
    ctx.stroke();
    ctx.lineWidth = .11;
    ctx.strokeStyle = enamel;
    ctx.stroke();
    if (off) ctx.setLineDash([]);
    ctx.beginPath();
    for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1], [bx, bz] = points[i];
        if (Math.max(az, bz) < north || Math.min(az, bz) > south || Math.max(ax, bx) < west || Math.min(ax, bx) > east) continue;
        const dx = bx - ax, dz = bz - az;
        const count = Math.floor(Math.hypot(dx, dz) / (service ? 1.7 : 2.4));
        for (let j = 0; j < count; j++) {
            const u = (j + .5) / count;
            const cx = ax + dx * u, cz = az + dz * u;
            if (cx < west || cx > east || cz < north || cz > south) continue;
            if (service) {
                const r = .35 / Math.hypot(dx, dz);
                ctx.moveTo(cx - dz*r - dx*r, cz + dx*r - dz*r);
                ctx.lineTo(cx + dx*r, cz + dz*r);
                ctx.lineTo(cx + dz*r - dx*r, cz - dx*r - dz*r);
                ctx.lineTo(cx - dx*r*.25, cz - dz*r*.25);
            } else {
                ctx.moveTo(cx, cz - .35);
                ctx.lineTo(cx + .27, cz);
                ctx.lineTo(cx, cz + .35);
                ctx.lineTo(cx - .27, cz);
            }
            ctx.closePath();
        }
    }
    ctx.lineWidth = .085;
    ctx.strokeStyle = service ? bed : highlight;
    ctx.fillStyle = service ? highlight : enamel;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}
