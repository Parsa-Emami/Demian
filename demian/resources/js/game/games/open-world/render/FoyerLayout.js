import { CAFE_STATIC_COLLIDERS } from '../../../shared/cafe/CafeReferenceLayout.js';
import { freezeCafe } from '../../../shared/cafe/CafeWalkthroughScene.js';

function footprint(id, ...ids) {
    const cells = ids.map(id => CAFE_STATIC_COLLIDERS.find(cell => cell.id === 'fbx-solid-' + id));
    const x = Math.min(...cells.map(cell => cell.position.x - cell.halfExtents.x));
    const z = Math.min(...cells.map(cell => cell.position.z - cell.halfExtents.z));
    const right = Math.max(...cells.map(cell => cell.position.x + cell.halfExtents.x));
    const depth = Math.max(...cells.map(cell => cell.position.z + cell.halfExtents.z));
    return { x, z, width: right - x, height: depth - z, depth, ids, id };
}

export const FOYER = freezeCafe({
    table: footprint('foyer-table', 239, 240, 241, 242, 245, 246, 247, 248, 249, 250, 252, 253, 254,
        255, 256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 266),
    counter: footprint('foyer-counter', 251),
    returnCounter: footprint('foyer-returnCounter', 244),
    cabinet: footprint('foyer-cabinet', 243),
    railing: footprint('foyer-railing', 283, 284),
    planters: [
        footprint('foyer-planter-0', 286, 289, 291, 292, 294, 295, 297),
        footprint('foyer-planter-1', 287, 290, 293, 296, 298),
        footprint('foyer-planter-2', 299, 301, 303, 304, 305, 307, 308, 310),
        footprint('foyer-planter-3', 300, 302, 306, 309, 311),
    ],
});

export function projectFoyerPiece(camera, piece, elevation = 0, padding = 0) {
    const { x, y } = camera.worldToScreen({ x: piece.x, z: piece.z - elevation });
    const foot = camera.worldToScreen({ x: piece.x + piece.width, z: piece.depth });
    const margin = padding * camera.pixelsPerUnit;
    if (foot.x <= -margin || foot.y <= -margin
        || x >= camera.viewportWidth + margin || y >= camera.viewportHeight + margin) return null;
    return { x, y, width: foot.x - x, height: foot.y - y };
}
