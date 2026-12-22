import { CLASSIC_PRACTICE_CAST } from '../game/characters/ReleaseCast.js';

const art = new Map(CLASSIC_PRACTICE_CAST.map(slug => {
    const root = `assets/classic/${slug}/17.0/`;
    return [slug, Object.freeze({ portrait: root + 'portrait.webp', figure: root + 'nocturne.webp',
        turnaround: root + 'turnaround.webp' })];
}));

export function classicArt(slug) {
    return art.get(slug);
}

export const HELIA_PORTRAIT = classicArt('helia').portrait;
export const HELIA_FIGURE = classicArt('helia').figure;

const portraits = new Map();

export function selectionPortrait(slug) {
    const source = classicArt(slug)?.portrait;
    if (!source) return Promise.resolve(null);
    if (!portraits.has(source)) {
        const image = new Image();
        image.src = source;
        portraits.set(source, image.decode().then(() => image.src).catch(() => {
            portraits.delete(source);
            return null;
        }));
    }
    return portraits.get(source);
}
