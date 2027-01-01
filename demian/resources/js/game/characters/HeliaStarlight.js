import hashes from './HeliaStarlightHashes.json' with { type: 'json' };
import { fetchPracticeAtlas, practiceAtlasPin } from './runtime/PracticeAtlas.js';
import { HELIA_GOLDEN_PREVIEW } from './manifests/CharacterManifestRegistry.js';

export const HELIA_PRESENTATION = '16.19';
export const HELIA_CLASSIC_PRESENTATION = '17.0';
export const HELIA_CLASSIC_TURNAROUND = 'assets/classic/helia/' + HELIA_CLASSIC_PRESENTATION + '/turnaround.webp';
export const HELIA_CLASSIC_INTEGRITY = 'sha256-uWT+xhquDb+6FAmoKnVB7O8vH7NCJQpymFuS3sMNHls=';
export const HELIA_ART_ROOT = 'assets/starlight/helia/' + HELIA_PRESENTATION + '/';
export const startupMotionPath = variant => HELIA_ART_ROOT + 'world/motion-' + variant + '.json';

export function useStarlight(revision) {
    return revision === HELIA_GOLDEN_PREVIEW
        && globalThis.document?.querySelector?.('meta[name="demian-helia-presentation"]')?.content === HELIA_PRESENTATION;
}

export function starlightFiles(group, profile) {
    const dir = HELIA_ART_ROOT + group + '/';
    if (group === 'world') return [dir + profile + '.json', dir + profile + '.webp',
        dir + 'faces.json', dir + 'faces.webp'];
    return [dir + 'manifest.json', dir + profile + '.json', dir + profile + '-right.webp', dir + profile + '-left.webp'];
}

export async function starlightAsset(path, signal) {
    const integrity = hashes[path.slice(HELIA_ART_ROOT.length)];
    if (!path.startsWith(HELIA_ART_ROOT) || !integrity) throw Error('Unknown Helia presentation asset');
    return pinnedArt(path, integrity, signal);
}

async function pinnedArt(path, integrity, signal) {
    const url = new URL(path, document.baseURI);
    if (path.endsWith('.json') && path.startsWith(HELIA_ART_ROOT + 'world/')) {
        const name = path.split('/').pop().slice(0, -5);
        const packed = await fetchPracticeAtlas(url.href, 'helia-world', name, signal, integrity);
        if (packed) return packed;
    }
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

export function bindFaceArt(atlas, index, image) {
    if (index.revision !== atlas.meta.presentationRevision || image.naturalWidth !== index.image.width
        || image.naturalHeight !== index.image.height || index.scale !== 2.25
        || !index.anchors.every(([x, y, w, h, ax, ay]) => x >= 0 && y >= 0 && w === 128 && h === 104
            && x + w <= image.naturalWidth && y + h <= image.naturalHeight && ax === 64 && ay === 84)) {
        throw Error('Incompatible Helia head art');
    }
    const scale = atlas.meta.frameSize.w / 160;
    for (const [name, frame] of Object.entries(atlas.frames)) {
        const [id, dx, dy, roll, side] = index.frames[name];
        if (!index.anchors[id] || ![dx, dy, roll].every(Number.isFinite) || Math.abs(side) !== 1) {
            throw Error('Invalid Helia head anchor');
        }
        frame.contourName = name;
        frame.face = { image, source: index.anchors[id], scale: scale / index.scale,
            x: dx * scale / 100, y: frame.h + dy * scale / 100, roll: roll / 1000, side };
    }
    return atlas;
}

export const HELIA_CONTOURS = HELIA_ART_ROOT + 'world/contours.json';
export const HELIA_TURNAROUND = HELIA_ART_ROOT + 'world/turnaround.webp';
let detail;
let classic;

export function classicEnabled() {
    return globalThis.document?.querySelector?.('meta[name="demian-helia-classic"]')?.content === HELIA_CLASSIC_PRESENTATION;
}

export function classicTexture() {
    return classic ??= pinnedArt(HELIA_CLASSIC_TURNAROUND, HELIA_CLASSIC_INTEGRITY).then(image => {
        if (image.naturalWidth !== 1920 || image.naturalHeight !== 800) throw Error('Invalid classic turnaround');
        return image;
    }).catch(error => {
        classic = null;
        throw error;
    });
}

function worldTexture() {
    const fallback = () => starlightAsset(HELIA_TURNAROUND).catch(() => null);
    return classicEnabled() ? classicTexture().catch(fallback) : fallback();
}

const detailBottoms = [
    13399, 13424, 13440, 13535, 13555, 13700, 13725, 13881, 13909, 13996, 14040, 14093, 14144, 14151,
    14216, 14371, 14393, 14423, 14540, 14688, 14720, 14799, 14828, 14843, 14874, 14936, 14956, 15040,
];
const canonicalBottom = new Map(detailBottoms.flatMap(y => [-2,-1,0,1,2].map(delta => [y + delta, y])));

function alignClassicAnchor({ trim, face, h }) {
    if (!face || !trim) return;
    const unit = trim.w / 16000;
    const bottom = canonicalBottom.get(Math.round((trim.y + h) / unit));
    if (bottom === undefined) throw Error('Unregistered Classic ground anchor');
    const left = Math.round(trim.x / (40 * unit)) * 40;
    face.x = (left + Math.round(face.x / unit)) * unit - trim.x;
    face.y = (bottom + Math.round((face.y - h) / unit)) * unit - trim.y;
}

export function bindContours(atlas, data, heads, anchors, turnaround) {
    if (turnaround && !((turnaround.naturalWidth === 960 && turnaround.naturalHeight === 400)
        || (turnaround.naturalWidth === 1920 && turnaround.naturalHeight === 800))) {
        throw Error('Invalid Helia turnaround');
    }
    if (data.version !== 1 || !Array.isArray(data.joints) || data.joints.length > 6000
        || !data.joints.every(row => row.length === 41 && ['s', 'se', 'e', 'ne', 'n'].includes(row[0])
            && row.slice(1).every(Number.isSafeInteger))
        || !Object.keys(atlas.frames).every(name => data.joints[data.world[name]])) {
        throw Error('Invalid Helia joint set');
    }
    if (atlas.meta?.slug === 'helia' && turnaround?.naturalWidth === 1920 && atlas.contours?.turnaround?.naturalWidth !== 1920) {
        for (const frame of Object.values(atlas.frames)) alignClassicAnchor(frame);
    }
    atlas.contours = { data, heads, anchors, turnaround };
    if (atlas.meta && turnaround?.naturalWidth === 1920) atlas.meta.classicRevision = HELIA_CLASSIC_PRESENTATION;
}

export function useCompactWorldEntry() {
    return globalThis.navigator?.connection?.saveData === true
        && Boolean(practiceAtlasPin('helia-world', 'contours') && practiceAtlasPin('helia-world', 'entry'));
}

function requestContours(atlas, heads, anchors, compressedOnly) {
    detail ??= Promise.all([
        compressedOnly
            ? fetchPracticeAtlas(new URL(HELIA_CONTOURS, document.baseURI).href, 'helia-world', 'contours',
                undefined, hashes['world/contours.json'])
            : starlightAsset(HELIA_CONTOURS),
        worldTexture(),
    ]).catch(() => {
        detail = null;
        return null;
    });
    detail.then(result => {
        if (result?.[0]) bindContours(atlas, result[0], heads, anchors, result[1]);
        if (!result?.[0] || !result[1] || (classicEnabled() && result[1].naturalWidth !== 1920)) detail = null;
    }).catch(() => { detail = null; });
}

export function fetchEntryArt(signal) {
    return Promise.all(starlightFiles('world', 'entry').map(path => starlightAsset(path, signal))).catch(() => null);
}

export async function loadWorldArt(atlas, signal, entry = false, preload = null) {
    const files = starlightFiles('world', entry ? 'entry' : atlas.meta.variant);
    const [index, image, faces, heads] = (entry && await preload) || await Promise.all(files.map(path => starlightAsset(path, signal)));
    const world = bindFaceArt(bindWorldArt(atlas, index, image), faces, heads);
    if (entry) world.meta.image = 'entry.webp';
    const saving = globalThis.navigator?.connection?.saveData && globalThis.navigator?.onLine !== false;
    if (!saving || entry) requestContours(world, heads, faces.anchors, saving);
    return { atlas: world, image, spriteUrl: files[1], indexUrl: files[0] };
}
