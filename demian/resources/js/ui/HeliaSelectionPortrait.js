import { CLASSIC_PRACTICE_CAST } from '../game/characters/ReleaseCast.js';

const art = new Map(CLASSIC_PRACTICE_CAST.map(slug => {
    const root = `assets/classic/${slug}/17.0/`;
    return [slug, Object.freeze({ portrait: root + 'portrait.webp', figure: root + 'nocturne.webp',
        turnaround: root + 'turnaround.webp' })];
}));

art.set('arsal', Object.freeze({
    portrait: 'ensemble/cards/arsal-face.webp',
    figure: 'ensemble/cards/arsal-figure.webp',
    turnaround: 'ensemble/arsal.webp',
}));

export function bindCastImage(image, slug, part, preview) {
    const source = classicArt(slug)?.[part];
    const paths = [...new Set([source, preview].filter(Boolean))];
    const next = () => {
        const path = paths.shift();
        image.onerror = paths.length ? next : null;
        if (image.getAttribute('src') !== path) image.src = path;
    };
    next();
}

export function classicArt(slug) {
    return art.get(slug);
}

export const HELIA_PORTRAIT = classicArt('helia').portrait;
export const HELIA_FIGURE = classicArt('helia').figure;

const portraits = new Map();

export function selectionPortrait(slug) {
    const source = classicArt(slug)?.portrait;
    if (!source) return Promise.resolve(null);
    if (!portraits.has(source)) portraits.set(source, decodePortrait(slug, source));
    return portraits.get(source);
}

async function decodePortrait(slug, source) {
    for (const path of new Set([source, art.get(slug).portrait])) {
        const image = new Image();
        image.src = path;
        try {
            await image.decode();
            return image.src;
        } catch {}
    }
    portraits.delete(source);
    return null;
}
