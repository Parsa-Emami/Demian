import { classicEnabled, classicTexture, HELIA_CLASSIC_INTEGRITY, HELIA_CONTOURS, starlightAsset, useStarlight } from './HeliaStarlight.js';
import { characterManifestEntry } from './manifests/CharacterManifestRegistry.js';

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
    if (geometry) return geometry;
    if (signal) return starlightAsset(HELIA_CONTOURS, signal).then(data => {
        signal.throwIfAborted();
        geometry ??= Promise.resolve(data);
        return data;
    });
    return geometry ??= starlightAsset(HELIA_CONTOURS).catch(error => {
        geometry = null;
        throw error;
    });
}

export async function subjectTexture(slug) {
    const subject = subjects.get(slug);
    if (!subject) throw Error('Unregistered classic subject');
    return { turnaround: await subject.texture(), integrity: subject.integrity, path: subject.path };
}

export async function classicSubjectArt(slug, { runner = false, signal } = {}) {
    const [data, texture] = await Promise.all([runner ? null : joints(signal), subjectTexture(slug)]);
    signal?.throwIfAborted();
    return { slug, data, ...texture };
}
