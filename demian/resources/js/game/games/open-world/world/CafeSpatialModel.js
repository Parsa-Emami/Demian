import { CAFE_STATIC_COLLIDERS } from '../../../shared/cafe/CafeReferenceLayout.js';
import { COLLISION_LAYERS } from '../../../shared/collision/CollisionLayers.js';

function boundaries({ minX, maxX, minZ, maxZ }) {
    const x = (minX + maxX) / 2;
    const z = (minZ + maxZ) / 2;
    const half = .4;
    const width = (maxX - minX) / 2 + 1;
    const depth = (maxZ - minZ) / 2 + 1;
    const wall = (side, x, z, halfX, halfZ) => ({
        id: 'cafe-' + side, kind: 'world-boundary', position: { x, z }, halfExtents: { x: halfX, z: halfZ },
    });
    return [
        wall('north', x, minZ - half, width, half),
        wall('south', x, maxZ + half, width, half),
        wall('west', minX - half, z, half, depth),
        wall('east', maxX + half, z, half, depth),
    ];
}

export function createCafeSpatialModel(bounds, collisionScope, navigationScope) {
    const staticColliders = [...CAFE_STATIC_COLLIDERS, ...boundaries(bounds)].map(
        ({ id, position, halfExtents, kind }) => collisionScope.addStaticAabb(id, position, halfExtents, {
            layer: COLLISION_LAYERS.WORLD, mask: COLLISION_LAYERS.CHARACTER, userData: { kind },
        })
    );
    const navigationGrid = navigationScope.createGrid('demian-reference-cafe', {
        ...bounds, cellSize: .72, allowDiagonal: true,
    });
    navigationGrid.rasterizeColliders(staticColliders, { padding: .68 });
    return { staticColliders, navigationGrid };
}
