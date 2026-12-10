export const HANNANEH_PRACTICE = Object.freeze({
    slug: 'hannaneh',
    displayName: 'HANNANEH / حنانه',
    productionStatus: 'candidate',
    isDefaultActive: false,
    packVersion: 16,
    artRevision: '16.7',
    animationContract: 'playable-human-animation-v1',
    motionFamily: 'female-base-v1',
    locomotionStyle: 'ground-runner',
    assetManifest: 'assets/characters/hannaneh/manifests/character_manifest_v4-v16.json',
    selectionPortrait: 'assets/characters/hannaneh/hannaneh-selection-v16.png',
    selectionHero: 'assets/characters/hannaneh/hannaneh-selection-hero-v16-7.webp',
    rosterAfter: 'mohana',
});

const PREVIEW_META = 'demian-hannaneh-preview';
export const HANNANEH_ART_PREVIEW = `<meta name="${PREVIEW_META}" content="${HANNANEH_PRACTICE.artRevision}">`;

export function isHannanehPractice() {
    return globalThis.document?.querySelector?.(`meta[name="${PREVIEW_META}"]`)?.content === HANNANEH_PRACTICE.artRevision;
}
