import { primeBackdrop } from '../performance/OpeningBackdrop.js';
import { CAFE_FBX } from '../shared/cafe/CafeWalkthroughScene.js';
import cafeArt from '../../../game/cafe-art.json' with { type: 'json' };
const ROOT = 'assets/environments/demian-fbx/';
let floorplan = null, pending = null, revision = 0;
export function fbxCafeAssetUrl(filename, base = globalThis.document?.baseURI) {
    const version = filename.startsWith('polished-v1/') ? cafeArt.version : filename === 'floorplan-detail.webp' ? 'quality-v15-20261026' : CAFE_FBX.assetVersion;
    const path = `${ROOT}${filename}?v=${version}`;
    return base ? new URL(path, base).href : `/${path}`;
}
export const fbxFloorplanImage = () => floorplan;
export const fbxCafeArtRevision = () => revision;
export function preloadFbxCafeArt() { return preloadBaseArt(); }

function preloadBaseArt() {
    if (floorplan) return Promise.resolve(floorplan);
    if (pending) return pending;
    if (typeof globalThis.Image !== 'function') return Promise.resolve(null);
    pending = primeBackdrop('open-world').then(image => {
        if (image) { floorplan = image; revision += 1; }
        pending = null;
        return image;
    });
    return pending;
}
