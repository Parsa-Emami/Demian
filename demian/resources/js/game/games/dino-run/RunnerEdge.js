import { lightTier } from '../../rendering2d/CityLight.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';

const cell = 192;
const capacity = 40;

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
    ink.clearRect(0, 0, cell, cell);
    ink.save();
    ink.drawImage(image, u, v, cell, cell, 0, 0, cell, cell);
    ink.globalCompositeOperation = 'destination-out';
    ink.drawImage(image, u, v, cell, cell, 2, 2, cell, cell);
    ink.globalCompositeOperation = 'source-in';
    const sun = ink.createLinearGradient(46, 10, 106, 175);
    sun.addColorStop(0, '#fff3bfcc');
    sun.addColorStop(.26, '#ffb564b0');
    sun.addColorStop(.59, '#f4a4764f');
    sun.addColorStop(.93, '#a0ace891');
    sun.addColorStop(1, '#a0ace800');
    ink.fillStyle = sun;
    ink.fillRect(0, 0, cell, cell);
    ink.restore();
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
