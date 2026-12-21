import hashes from './HeliaStarlightHashes.json' with { type: 'json' };
import { HELIA_GOLDEN_PREVIEW } from './manifests/CharacterManifestRegistry.js';

export const HELIA_PRESENTATION = '16.19';
export const HELIA_ART_ROOT = 'assets/starlight/helia/' + HELIA_PRESENTATION + '/';

export function useStarlight(revision) {
    return revision === HELIA_GOLDEN_PREVIEW
        && globalThis.document?.querySelector?.('meta[name="demian-helia-presentation"]')?.content === HELIA_PRESENTATION;
}

export function starlightFiles(group, profile) {
    const dir = HELIA_ART_ROOT + group + '/';
    if (group === 'world') return [dir + profile + '.json', dir + profile + '.webp'];
    return [dir + 'manifest.json', dir + profile + '.json', dir + profile + '-right.webp', dir + profile + '-left.webp'];
}

export async function starlightAsset(path, signal) {
    const integrity = hashes[path.slice(HELIA_ART_ROOT.length)];
    if (!path.startsWith(HELIA_ART_ROOT) || !integrity) throw Error('Unknown Helia presentation asset');
    const url = new URL(path, document.baseURI);
    const response = await fetch(url, { signal, integrity, credentials: 'same-origin' });
    if (!response.ok) throw Error('Helia presentation asset unavailable');
    if (path.endsWith('.json')) return response.json();
    const src = URL.createObjectURL(await response.blob());
    try {
        const image = new Image();
        image.src = src;
        await image.decode();
        signal?.throwIfAborted();
        return image;
    } finally {
        URL.revokeObjectURL(src);
    }
}

export function bindWorldArt(atlas, index, image) {
    const { meta } = atlas;
    const { cell, variant, frames, revision, rig } = index;
    const w = image.naturalWidth, h = image.naturalHeight;
    if (meta.slug !== 'helia' || meta.variant === 'runner' || meta.variant !== variant
        || revision !== HELIA_PRESENTATION || rig !== HELIA_GOLDEN_PREVIEW || rig !== meta.artRevision
        || w !== index.image.width || h !== index.image.height || !w || !h || w > 4096 || h > 4096
        || !Number.isInteger(cell) || cell <= 0 || cell > 256 || !/^[a-f0-9]{64}$/.test(index.image.sha256)) {
        throw Error('Incompatible Helia presentation');
    }
    const packed = {};
    for (const [name, rect] of Object.entries(frames)) {
        const [x, y, width, height, dx, dy] = rect;
        if (rect.length !== 6 || ![x, y, width, height].every(Number.isInteger) || x < 0 || y < 0
            || width <= 0 || height <= 0 || x + width > w || y + height > h
            || !Number.isFinite(dx) || !Number.isFinite(dy) || dx < 0 || dy < 0 || dx + width > cell || dy + height > cell) {
            throw Error('Invalid Helia crop');
        }
        packed[name] = { x, y, w: width, h: height, trim: { x: dx, y: dy, w: cell, h: cell } };
    }
    for (const key of Object.keys(atlas.frames)) {
        if (!packed[key]) throw Error('Missing Helia pose ' + key);
    }
    for (const gait of ['walk', 'run', 'sprint']) {
        for (const route of Object.values(atlas.animations[gait].framesByDirection)) {
            for (const [i, key] of route.entries()) {
                if (!packed[key + '~']) throw Error('Missing Helia stride');
                packed[key].intermediateTo = route[(i + 1) % route.length];
            }
        }
    }
    return {
        ...atlas, frames: packed,
        meta: {
            ...meta, presentationRevision: revision, motionImageRevision: meta.imageRevision,
            image: variant + '.webp', imageRevision: index.image.sha256, size: { w, h },
            frameSize: { w: cell, h: cell }, decodedBytes: w * h * 4,
            generatedFrameCount: Object.keys(packed).length, packedPhysicalFrameCount: index.physicalFrames,
        },
    };
}

export async function loadWorldArt(atlas, signal) {
    const [indexUrl, spriteUrl] = starlightFiles('world', atlas.meta.variant);
    const [index, image] = await Promise.all([starlightAsset(indexUrl, signal), starlightAsset(spriteUrl, signal)]);
    return { atlas: bindWorldArt(atlas, index, image), image, spriteUrl, indexUrl };
}
