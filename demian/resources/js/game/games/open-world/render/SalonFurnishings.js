import { cityEnabled, halo } from '../../../rendering2d/CityLight.js';
import { SALON_PIECES, SALON_WALLS } from './SalonLayout.js';
import { stamp } from './SalonAtlas.js';
import { glow, steam, enqueue } from './SalonCanvas.js';

const elevations = {
    dining: 1.08, reading: 1.55, armchair: 1.48, coffee: .73, sofa: 1.23,
    counter: 1.18, espresso: .69, shelving: 1.83, bookcase: 0, basin: 3.36, planter: 3.35,
};
const furnishings = SALON_PIECES.flatMap(piece => {
    if (piece.kind !== 'shelving' || piece.id === 'shelving-lounge') return piece;
    const rise = elevations.shelving;
    const count = Math.max(1, Math.round((piece.height + rise) / (piece.width * .89)));
    const height = (piece.height + rise) / count;
    return Array.from({ length: count }, (_, i) => {
        const depth = piece.depth - (count - 1 - i) * height;
        return { ...piece, id: piece.id + '-' + i, kind: 'bookcase', z: depth - height, depth, height };
    });
});

const ornament = (name, x, depth, width, height) => ({
    overhead: name === 'garland', id: `${name}-${x - width / 2}-${depth}`, name, x: x - width / 2, z: depth - .3, depth, width, height: .3, rise: height - .3,
});
const ornaments = [
    ornament('arch', -.05, -167.25, 30.4, 8.95),
    ornament('shelves', -7.2, -142.2, 15.8, 4.37),
    ornament('arch', 11.44, -142.2, 7.6, 2.8),
    ornament('shelves', -7.23, -112.68, 14.47, 4.05),
    ornament('rail', 5.6, -112.68, 12.5, 3.98),
    ornament('arch', 7.74, -135, 14.68, 4.07),
    ornament('rail', 5.9, -121.32, 11.65, 3.48),
    ornament('garland', -9.62, -151.2, 11.9, 4.02),
    ornament('garland', 10.57, -132.9, 10.42, 3.5),
    ornament('garland', -10.4, -100.6, 10.72, 3.56),
    ornament('garland', 10.36, -78.8, 10.84, 3.63),
    ornament('garland', -10.21, -52.45, 11.26, 3.79),
    ornament('garland', 10.47, -44.28, 10.73, 3.6),
    ornament('garland', -11.86, -28.36, 7.92, 2.65),
];
for (const side of [-1, 1]) {
    for (const z of [-164, -145, -116, -97, -77, -56.2, -29.4, -14.33]) {
        ornaments.push(ornament('lamp', side * 14.11, z, 3.05, 5.98));
    }
}
for (const wall of SALON_WALLS) {
    if (wall.kind === 'post' && Math.abs(wall.x) < 1 && wall.height > 1.3 && wall.width > 1.3) {
        if (wall.id !== 'dining-post') ornaments.push(ornament('lamp', wall.x + wall.width / 2, wall.depth, 2.64, 5.23));
    }
}

export const lamps = ornaments.filter(item=>item.name==='lamp')
    .map(item=>[item.x+item.width*.5,item.depth]);
lamps.push([-.43,-6.1],[-11.8,-22.22]);

export function characterLighting({ x,z }) {
    let energy = 0, horizontal = 0, depth = 0;
    for (const [lx,lz] of lamps) {
        const dx = lx-x, dz = lz-z, d2 = dx*dx+dz*dz;
        if (d2>=144) continue;
        const weight = (1-d2/144)**2;
        energy += weight;
        horizontal += weight*dx;
        depth += weight*dz;
    }
    const length = Math.sqrt(horizontal*horizontal+depth*depth+4);
    return { x:horizontal/length, z:depth/length, energy:Math.min(1,energy) };
}

function furnishing(ctx, images, p, width, height, scale, time, animate) {
    const { id, kind } = p;
    const draw = (name, x = 0, y = 0, w = width, h = height) => stamp(ctx, images, name, x, y, w, h);
    if (id === 'sofa-west' || id === 'reading' || id === 'dining-west-south') {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
    }
    if (kind === 'armchair') {
        const diagonal = id.startsWith('armchair-west');
        const angle = id.endsWith('north') ? .54 : -.54;
        ctx.translate(width / 2, height / 2);
        ctx.rotate(diagonal ? angle : angle * .29);
        const w = width * (diagonal ? .69 : .92);
        const h = height * (diagonal ? .76 : .95);
        draw('armchair', -w / 2, -h / 2, w, h);
    } else if (kind === 'bookcase') {
        draw('bookcase', 0, 0, width, height + .5);
    } else if (kind === 'dining') {
        draw('dining');
        if (animate) steam(ctx, width * .47, height * .29, scale * .85, time + p.x * .02 + 1);
    } else if (kind === 'reading') {
        draw('reading');
        glow(ctx, width * .53, height * .316, 2.2 * scale, 2.2 * scale, '#ffd33c6c');
        if (animate) steam(ctx, width * .65, height * .46, scale, time);
    } else if (kind === 'espresso') {
        draw('case', -width * .04, 0, width * 1.08, height);
    } else if (id === 'counter-head') {
        draw('counter');
    } else if (id === 'counter') {
        draw('espresso', -width * .05, 0, width * 1.1, height);
        if (animate) steam(ctx, width * .76, height * .31, scale * .78, time + .66);
    } else if (kind === 'planter') {
        draw('tree', -width * .33, 0, width * 1.66, height);
    } else {
        draw(kind === 'shelving' ? 'shelves' : kind);
    }
}

export function queueSalon(queue, camera, images, { time, quality, reducedMotion }) {
    const detailed = camera.pixelsPerUnit >= 8;
    const animate = detailed && !reducedMotion && quality !== 'performance';
    for (const piece of furnishings) {
        const rise = piece.kind === 'dining' ? Math.max(elevations.dining, piece.width - piece.height) : elevations[piece.kind];
        enqueue(queue, camera, piece, rise, 1.25, (ctx, w, h, scale) => {
            furnishing(ctx, images, piece, w, h, scale, time, animate);
        });
    }
    for (const item of ornaments) {
        const { name, rise } = item;
        if (!detailed && (name === 'lamp' || name === 'garland')) continue;
        enqueue(queue, camera, item, rise, 2, (ctx, w, h, scale) => {
            if (item.x > 0 && (name === 'garland' || name === 'lamp')) {
                ctx.translate(w, 0);
                ctx.scale(-1, 1);
            }
            stamp(ctx, images, name, 0, 0, w, h);
            if (name === 'lamp' && quality !== 'performance') {
                const radius = scale * (animate ? 2.46 + .13 * Math.sin(time * 1.8 + item.depth) : 2.46);
                if (cityEnabled) {
                    halo(ctx, w*.7, h*.26, radius*1.25, radius*1.22, .58);
                    halo(ctx, w*.7, h*.26, w*.21, h*.12, .68);
                } else glow(ctx, w * .7, h * .26, radius, radius, '#ffb64091');
            }
        });
    }
}
