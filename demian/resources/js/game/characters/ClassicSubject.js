import { classicEnabled, classicTexture, HELIA_CLASSIC_INTEGRITY, HELIA_CONTOURS, starlightAsset, useStarlight } from './HeliaStarlight.js';
import { characterManifestEntry } from './manifests/CharacterManifestRegistry.js';
import { castIllustration } from './CaspianCast.js';

const path = 'assets/classic/hannaneh/17.0/turnaround.webp';
const integrity = 'sha256-uAfEnYzY+zOeMHPDxTIjqbvTH9BxjUgdrx3dljT0GFI=';
let texture;
let geometry;

async function decodeTexture(url, pin) {
    const response = await fetch(new URL(url, document.baseURI), { integrity: pin, credentials: 'same-origin' });
    if (!response.ok) throw Error('Classic texture unavailable');
    const source = URL.createObjectURL(await response.blob());
    try {
        const image = new Image();
        image.src = source;
        await image.decode();
        if (image.naturalWidth !== 1920 || image.naturalHeight !== 800) throw Error('Invalid classic subject texture');
        return image;
    } finally {
        URL.revokeObjectURL(source);
    }
}

function hannanehTexture() {
    return texture ??= decodeTexture(path, integrity).catch(error => {
        texture = null;
        throw error;
    });
}

const subjects = new Map([
    ['helia', { texture: classicTexture, integrity: HELIA_CLASSIC_INTEGRITY }],
    ['hannaneh', { texture: hannanehTexture, integrity, path }],
]);

export function hasClassicSubject(slug) {
    return subjects.has(slug);
}

export function classicSubjectEnabled(slug) {
    return hasClassicSubject(slug) && typeof Path2D === 'function' && classicEnabled()
        && useStarlight(characterManifestEntry(slug)?.artRevision);
}

function joints(signal) {
    if (signal) return starlightAsset(HELIA_CONTOURS, signal);
    return geometry ??= starlightAsset(HELIA_CONTOURS).catch(error => {
        geometry = null;
        throw error;
    });
}

const directional = new Map();

export async function subjectTexture(slug) {
    const subject = subjects.get(slug);
    if (!subject) throw Error('Unregistered classic subject');
    const candidate = castIllustration(slug);
    if (candidate) {
        const { turnaround: path, integrity } = candidate;
        if (!directional.has(path)) directional.set(path, decodeTexture(path, integrity).catch(() => {
            directional.delete(path);
            return null;
        }));
        const turnaround = await directional.get(path);
        if (turnaround) return { turnaround, integrity, path };
    }
    return { turnaround: await subject.texture(), integrity: subject.integrity, path: subject.path };
}

export async function classicSubjectArt(slug, { runner = false, signal } = {}) {
    const [data, texture] = await Promise.all([runner ? null : joints(signal), subjectTexture(slug)]);
    signal?.throwIfAborted();
    return { slug, data, ...texture };
}
