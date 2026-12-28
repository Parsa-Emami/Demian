import { lightTier } from '../../rendering2d/CityLight.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';

const cell = 192;
const capacity = 39;
const bounceTiles = new WeakMap();

function paintRim(ink, image, u, v, dx, dy, tint) {
    ink.clearRect(0, 0, cell, cell);
    ink.save();
    ink.drawImage(image, u, v, cell, cell, 0, 0, cell, cell);
    ink.globalCompositeOperation = 'destination-out';
    ink.drawImage(image, u, v, cell, cell, dx, dy, cell, cell);
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = tint;
    ink.fillRect(0, 0, cell, cell);
    ink.restore();
}

export function edgeTile(cache, image, u, v, create = () => document.createElement('canvas')) {
    const key = v * image.naturalWidth + u;
    if (cache.has(key)) return cache.get(key);
    let tile;
    if (cache.size === capacity) {
        const first = cache.keys().next().value;
        tile = cache.get(first);
        cache.delete(first);
    } else {
        tile = create();
        tile.width = tile.height = cell;
    }
    const ink = tile.getContext('2d');
    if (!ink) return null;
    let bounce = bounceTiles.get(cache);
    if (!bounce) {
        bounce = create();
        bounce.width = bounce.height = cell;
        bounceTiles.set(cache, bounce);
    }
    const fill = bounce.getContext('2d');
    if (!fill) return null;
    const sun = ink.createLinearGradient(46, 10, 106, 175);
    sun.addColorStop(0, '#fff3bfcc');
    sun.addColorStop(.26, '#ffb564b0');
    sun.addColorStop(.59, '#f4a4764f');
    sun.addColorStop(.93, '#a0ace891');
    sun.addColorStop(1, '#a0ace800');
    paintRim(ink, image, u, v, 2, 2, sun);
    const sky = fill.createLinearGradient(100, 8, 118, 178);
    sky.addColorStop(0, '#ceaeff75');
    sky.addColorStop(.33, '#afa8fa62');
    sky.addColorStop(.66, '#79a7ec50');
    sky.addColorStop(.92, '#7ce4ffac');
    sky.addColorStop(1, '#7ce4ff00');
    paintRim(fill, image, u, v, -2, -1, sky);
    ink.drawImage(bounce, 0, 0);
    cache.set(key, tile);
    return tile;
}

export function paintRunnerEdge(ctx, state, j, contact, environment) {
    if (environment.reducedMotion || lightTier(environment.tier) || !rallyOn('normals') || state.edges === false) return;
    const { values, sheets } = state;
    try {
        const tile = edgeTile(state.edges ??= new Map(), sheets[1], values[j + 5], values[j + 6]);
        if (tile) ctx.drawImage(tile, values[j + 1], values[j + 2] + contact, values[j + 3], values[j + 4]);
        else state.edges = false;
    } catch {
        state.edges = false;
    }
}
