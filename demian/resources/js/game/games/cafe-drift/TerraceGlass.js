import { rallyOn } from '../../rendering2d/RallySettings.js';
import { halo } from '../../rendering2d/CityLight.js';

function mosaic(ctx, side, far, near, depth) {
    const edge = ctx.createLinearGradient(0, 0, 0, depth);
    edge.addColorStop(0, '#ffe69b62');
    edge.addColorStop(.21, '#803c3a');
    edge.addColorStop(.46, '#ffc166');
    edge.addColorStop(.71, '#ffe7a4');
    edge.addColorStop(1, '#8b5b3f');
    ctx.save();
    ctx.scale(side, 1);
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(.72, far * .013);
    for (let i = 0; i < 14; i++) {
        const t = (i / 14) ** 2, u = ((i + 1) / 14) ** 2;
        const a = far + (near - far) * t;
        const b = far + (near - far) * u;
        const c = (a + b) * .5;
        const y = depth * (t + u) * .5;
        ctx.beginPath();
        ctx.moveTo(a * .94, t * depth);
        ctx.lineTo(a * 1.04, t * depth);
        ctx.lineTo(b * 1.04, u * depth);
        ctx.lineTo(b * .94, u * depth);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? '#092f38ad' : '#1748569c';
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(a * .99, t * depth);
        ctx.lineTo(c * 1.029, y);
        ctx.lineTo(b * .99, u * depth);
        ctx.lineTo(c * .951, y);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? '#3d989e8a' : '#981f423d';
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff2c3';
        ctx.fillRect(c * .99 - 1, y - .5, 2, 1);
    }
    ctx.restore();
}

export function glazeRoad(ctx, view) {
    const { center, horizon, height, playerY, halfRoad } = view;
    const depth = height - horizon;
    if (!(halfRoad > 0 && depth > 0 && playerY > horizon)) return;
    const far = view.project(0, 0).size;
    const near = view.project(0, depth / (playerY - horizon)).size;
    ctx.save();
    ctx.translate(center, horizon);
    if (rallyOn('normals')) {
        mosaic(ctx, -1, far, near, depth);
        mosaic(ctx, 1, far, near, depth);
    }
    if (rallyOn('reflection')) {
        ctx.beginPath();
        ctx.moveTo(-far, 0);
        ctx.lineTo(far, 0);
        ctx.lineTo(near, depth);
        ctx.lineTo(-near, depth);
        ctx.clip();
        if (rallyOn('scattering')) {
            halo(ctx, 0, depth * .041, far * 1.4, depth * .46, .55);
            halo(ctx, 0, depth * .29, far * .83, depth * .52, .36);
        }
        const light = ctx.createLinearGradient(0, 0, 0, depth * .87);
        light.addColorStop(0, '#fff2aace');
        light.addColorStop(.12, '#ffbe6c88');
        light.addColorStop(.56, '#ff9c614a');
        light.addColorStop(1, '#f18c7100');
        ctx.fillStyle = light;
        for (let i = 1; i <= 83; i++) {
            const t = (i / 83) ** 1.65;
            const x = far * (.132 + t * .32) * Math.sin(19.15 * i);
            const span = far * (.083 + .2 * (1 + Math.sin(62 * i))) * (1 + t);
            ctx.fillRect(x - span / 2, depth * t * .87, span, .6 + t * depth * .004);
        }
        for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(side * far * .6, 0);
            ctx.lineTo(side * near * .87, depth);
            ctx.lineTo(side * near * .72, depth);
            ctx.closePath();
            ctx.globalAlpha = .47;
            ctx.fill();
        }
    }
    ctx.restore();
}

export function terracePetals(ctx, view, tick) {
    if (!(tick > 0) || !rallyOn('particles') || !rallyOn('motion')) return;
    const { center, horizon, width, height } = view;
    const spread = Math.min(width * .013, height * .008);
    ctx.save();
    for (let i = 0; i < 12; i++) {
        const near = i % 3 === 0;
        const age = (i * .381966 + tick / (near ? 330 : 546)) % 1;
        const angle = i * 7.91 + age * 8;
        const side = i % 2 ? 1 : -1;
        const x = center + side * width * ((near ? .31 : .19) + .08 * Math.cos(i) + .092 * age + .04 * Math.sin(angle));
        const y = horizon * (.35 + age * (near ? 1.37 : .64));
        const size = spread * (near ? 1.34 : .68);
        ctx.globalAlpha = Math.sin(Math.PI * age) * (near ? .94 : .8);
        ctx.fillStyle = near ? '#f28078' : '#ffcb99';
        ctx.beginPath();
        ctx.ellipse(x, y, size, size * (.14 + .32 * Math.abs(Math.cos(angle * 1.68))), angle, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillStyle = '#ffebba';
        ctx.fillRect(x, y, size * .33, size * .19);
    }
    ctx.restore();
}
