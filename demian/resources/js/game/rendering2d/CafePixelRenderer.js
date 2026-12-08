import { CAFE_BOUNDS, CAFE_STATIC_COLLIDERS } from '../shared/cafe/CafeReferenceLayout.js';
import { CAFE_ROOMS } from '../shared/cafe/CafeWalkthroughScene.js';
import { fbxFloorplanImage, fbxCafeArtRevision, preloadFbxCafeArt } from './FbxCafeAssets.js';
import CafeArtStream from './CafeArtStream.js';
import { drawEnvironmentWash } from './EnvironmentPresentation.js';
import { cafeObjectScreenRect, drawCafeLightfield } from './CafeAtmosphere2D.js';

/** Orthographic bake of the complete FBX, shared by gameplay and both maps.
 * Canvas keeps the existing character controls and sprites deterministic and fast.
 */
export default class CafePixelRenderer {
    constructor({ bounds = CAFE_BOUNDS, colliders = CAFE_STATIC_COLLIDERS, detail = false, quality = 'auto', detected = detail ? 'high' : 'balanced', onTileReady = null } = {}) {
        this.bounds = bounds; this.colliders = colliders;
        this.detail = detail;
        this.stream = new CafeArtStream({ quality, detected, onTileReady });
        void preloadFbxCafeArt();
    }
    get revision() { return `${fbxCafeArtRevision()}:${this.stream.revision}`; }
    prepare(camera, padding = 0) { this.stream.prepare(camera, padding); }
    setQuality(quality) { return this.stream.setQuality(quality); }
    draw(ctx, camera, { atmosphere = 'day', prepared = false, environmentPalette = 'reference' } = {}) {
        if (!prepared) this.prepare(camera);
        ctx.save();
        const image = fbxFloorplanImage(this.detail);
        const b = CAFE_BOUNDS;
        const rect = camera.worldRect({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 },
            { x: (b.maxX - b.minX) / 2, z: (b.maxZ - b.minZ) / 2 });
        if (image) {
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
        } else {
            // Network failure still shows the actual FBX collision footprint.
            for (const room of CAFE_ROOMS) {
                const b = room.bounds, r = camera.worldRect({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 },
                    { x: (b.maxX - b.minX) / 2, z: (b.maxZ - b.minZ) / 2 });
                ctx.fillStyle = '#d6cfc0'; ctx.fillRect(r.x,r.y,r.width,r.height);
            }
            for (const collider of this.colliders) {
                const r = cafeObjectScreenRect(camera, collider);
                if (!r) continue;
                ctx.fillStyle = '#565e55'; ctx.fillRect(r.x,r.y,r.width,r.height);
            }
        }
        ctx.save(); ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.width, rect.height); ctx.clip();
        this.stream.draw(ctx, camera); ctx.restore();
        drawCafeLightfield(ctx, camera, { atmosphere, quality: this.stream.profile.quality });
        drawEnvironmentWash(ctx, rect, environmentPalette);
        ctx.restore();
    }
    dispose() { this.stream.dispose(); }
}
