import { CAFE_STATIC_COLLIDERS } from '../../../shared/cafe/CafeReferenceLayout.js';
import { FOYER } from './FoyerLayout.js';
import { SALON_PIECES, SALON_WALLS } from './SalonLayout.js';

const seam = FOYER.returnCounter.z;
const rect = (x, z, width, height) => Object.freeze({ x, z, width, height });
const strip = (id, kind, { x, z, width, height }) => Object.freeze({ id, kind, x, z, width, height, depth: z + height });

function region(id, kind, parts) {
    if (parts.length === 1) return strip(id, kind, parts[0]);
    const x = Math.min(...parts.map(p => p.x));
    const z = Math.min(...parts.map(p => p.z));
    const width = Math.max(...parts.map(p => p.x + p.width)) - x;
    const depth = Math.max(...parts.map(p => p.z + p.height));
    return Object.freeze({ id, kind, x, z, depth, width, height: depth - z, parts: Object.freeze(parts) });
}

function pilasters(name, edge, z, bottom, width, trim, offset, step, height) {
    return [-1, 1].map(side => {
        const slab = (start, w, h) => rect(side < 0 ? -edge : edge - w, start, w, h);
        const parts = [slab(z, width, bottom - z)];
        for (let y = z + offset; y < bottom; y += step) {
            parts.push(slab(y, trim, Math.min(height, bottom - y)));
        }
        return region(name + side, 'pilaster', parts);
    });
}

const foyerArchitecture = Object.freeze([
    strip('return-counter', 'counter', FOYER.returnCounter),
    strip('cabinet', 'shelving', rect(FOYER.cabinet.x, seam, FOYER.cabinet.width, FOYER.returnCounter.height)),
    ...pilasters('foyer', 15.84, seam, 0, .81, .97, .2, 5.76, .66),
    ...pilasters('terrace', 13.32, 0, 13.32, .81, .97, .2, 5.76, .66),
]);

const architecture = Object.freeze([
    ...SALON_WALLS.filter(p => p.kind !== 'wall'),
    ...pilasters('salon', 15.84, -171.72, seam, 1.43, 1.56, 1, 3.57, .79),
    ...foyerArchitecture,
]);
const empty = Object.freeze([]);

export function architectureDepthPieces(foyer, salon) {
    return salon ? architecture : foyer ? foyerArchitecture : empty;
}

const cells = new Map(CAFE_STATIC_COLLIDERS.map(c => [c.id, c]));

function baked({ id, kind, ids, x, z, width, depth }) {
    const parts = ids.map(n => {
        const { position: p, halfExtents: h } = cells.get('fbx-solid-' + n);
        const left = Math.max(x, p.x - h.x), top = Math.max(z, p.z - h.z);
        return rect(left, top, Math.min(x + width, p.x + h.x) - left, Math.min(depth, p.z + h.z) - top);
    });
    return region(id, kind, parts);
}

function raised(p) {
    const parts = p.parts ? [...p.parts] : [p];
    const center = p.x + p.width / 2;
    switch (p.kind) {
    case 'dining': {
        const seat = parts.reduce((a, b) => a.width > b.width ? a : b);
        const z = seat.z + seat.height / 2;
        parts.push(rect(center - 2, z - 2.42, 4, 4.44), rect(center - 3.47, z - 1.12, 6.94, 2.29));
        break;
    }
    case 'reading': {
        const long = p.id === 'library';
        const width = long ? 5.04 : 4.16;
        const start = cells.get('fbx-solid-211');
        const top = long ? p.z : start.position.z - start.halfExtents.z;
        const end = cells.get('fbx-solid-219');
        const bottom = long ? p.depth : end.position.z + end.halfExtents.z;
        parts.push(rect(center - width / 2, top - .44, width, bottom - top + .44));
        const rows = long ? 4 : 2;
        for (let i = 0; i < rows; i++) {
            const y = (top + bottom) / 2 + (i - (rows - 1) / 2) * 3.6;
            parts.push(rect(center - width / 2 - 1.53, y - 1.12, width + 3.06, 2.29));
        }
        break;
    }
    case 'coffee':
    case 'counter':
    case 'espresso': {
        if (p.id === 'counter-head') return p;
        const lift = p.kind === 'espresso' ? .48 : p.kind === 'coffee' ? .44 : .42;
        return strip(p.id, p.kind, rect(p.x, p.z - lift, p.width, p.height + lift));
    }
    case 'railing': {
        const rail = [rect(p.x, p.z - .66, p.width, 1.91)];
        for (const fraction of [0, .25, .75, 1]) rail.push(rect(p.x + fraction * p.width - .28, p.z - .93, .56, 2.21));
        return region(p.id, p.kind, rail);
    }
    default:
        return p;
    }
    return region(p.id, p.kind, parts);
}

const salon = [...SALON_WALLS, ...SALON_PIECES].map(baked);
const foyer = [
    { ...FOYER.table, id: 'library', kind: 'reading' },
    { ...FOYER.returnCounter, id: 'return-counter', kind: 'counter' },
    { ...FOYER.counter, id: 'entrance-bar', kind: 'counter' },
    { ...FOYER.cabinet, z: seam, id: 'cabinet', kind: 'shelving' },
    { ...FOYER.railing, id: 'railing', kind: 'railing' },
    ...FOYER.planters.map((p, i) => ({ ...p, id: 'magnolia-' + i, kind: 'planter' })),
].map(baked);
for (const n of [267, 268, 269, 270, 271, 274, 275, 276, 277]) {
    const { position: p, halfExtents: h } = cells.get('fbx-solid-' + n);
    foyer.push(strip('entrance-wall-' + n, 'wall', rect(p.x - h.x, p.z - h.z, h.x * 2, h.z * 2)));
}
const overview = Object.freeze([...salon, ...foyer]);
function woodwork(id, edge, z, bottom) {
    const firstLamp = Math.ceil((z - 4) / 11) * 11 + 4;
    return pilasters(id, edge, z, bottom, .65, 1.07, firstLamp - .79 - z, 11, 1.58);
}

const commonRelief = Object.freeze([...salon.map(raised), ...woodwork('hall', 15.84, -171.36, seam)]);
const fullRelief = Object.freeze([
    ...commonRelief, ...foyer.map(raised),
    ...woodwork('entrance', 15.84, seam, 0),
    ...woodwork('terrace', 13.32, .36, 13.32),
]);

export function legacyDepthPieces(foyer, scale) {
    return scale < 8 ? overview : foyer ? commonRelief : fullRelief;
}
