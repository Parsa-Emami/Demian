import FurnitureStamps from '../games/open-world/render/FurnitureStamps.js';
import { rallyRevision } from './RallySettings.js';
import CafeGarden from '../games/open-world/render/CafeGarden.js';
import { queueSalon, characterLighting } from '../games/open-world/render/SalonFurnishings.js';
import { queueFoyer } from '../games/open-world/render/FoyerPresentation.js';
import StaticSceneCache from './StaticSceneCache.js';
import PixelCamera2D from './PixelCamera2D.js';
import CafePixelRenderer from './CafePixelRenderer.js';
import PixelRenderQueue from './PixelRenderQueue.js';
import { drawCafeAmbientMotes } from './CafeAtmosphere2D.js';

export default class CafeGameRenderer2D {
    constructor(context, map, { follow = true, atmosphere = 'day', zoom = 10, furnished = false } = {}) {
        this.context = context;
        this.map = map;
        this.followEnabled = follow;
        this.atmosphere = atmosphere;
        this.zoom = zoom;
        const dimensions = context.renderer.logicalDimensions();
        this.camera = new PixelCamera2D({
            bounds: map?.bounds,
            viewportWidth: dimensions.width,
            viewportHeight: dimensions.height,
            pixelsPerUnit: zoom,
            pixelSnap: context.renderer.presentationMode !== 'smooth',
        });
        this.cafe = new CafePixelRenderer({ bounds: map?.bounds, colliders: map?.staticColliders,
            quality: context.settings?.snapshot?.().quality, detected: context.services?.performanceProfile?.tier });
        this.queue = new PixelRenderQueue();
        this.visualElapsed = 0;
        if (furnished) {
            if (!follow) this.stamps = new FurnitureStamps();
            this.garden = new CafeGarden(globalThis.Image, undefined, { paced: true });
            const budget = context.services?.performanceProfile?.tier === 'performance' ? 900000 : 1800000;
            this.room = new StaticSceneCache((ctx,camera) => {
                this.garden.drawRoom(ctx,camera,this.cafe,'reference',false);
                if (this.staticPresentation) this.furnish(ctx,camera,this.staticPresentation);
            }, { maxPixels: follow ? budget : 1600000, maxPad: follow ? 96 : 48 });
        }
        if (!follow) this.camera.fitBounds(map?.bounds);
    }

    furnish(ctx,camera,presentation) {
        const { garden, queue } = this;
        if (!garden.salonReady && !garden.foyerReady(camera)) return;
        queueFoyer(queue,camera,garden.images,presentation);
        if (garden.salonReady) queueSalon(queue,camera,garden.images,presentation);
        if (this.stamps && !this.staticPresentation && camera.pixelsPerUnit >= 28) this.stamps.flush(ctx,camera,queue);
        else queue.flush(ctx);
    }

    begin({ clear = '#17130f', target = null, deltaTime = 0, atmosphere = this.atmosphere } = {}) {
        const { width, height } = this.context.renderer.logicalDimensions();
        this.camera.resize(width, height);
        this.camera.pixelSnap = this.context.renderer.presentationMode !== 'smooth';
        const reducedMotion = this.context.settings?.resolvedReducedMotion?.() ?? false;
        if (target && this.followEnabled) this.camera.followCharacter(target, deltaTime, { reducedMotion });
        else this.camera.update(deltaTime);
        const ctx = this.context.renderer.beginFrame(clear, { direct: true });
        const garden = this.garden;
        if (garden) {
            garden.advanceLoading(!this.context.app?.firstPlayableFrame?.pending);
            const quality = this.cafe.stream.profile.quality;
            const presentation = { time: this.visualElapsed, quality, reducedMotion };
            garden.drawExterior(ctx,this.camera,reducedMotion,this.visualElapsed,quality);
            if (!garden.salonReady) this.cafe.prepare(this.camera,48);
            const bake = !this.followEnabled && (quality === 'performance' || reducedMotion);
            this.staticPresentation = bake ? presentation : null;
            this.room.draw(ctx,this.camera,`${garden.roomKey(this.camera, this.cafe)}:${quality}:${this.camera.pixelsPerUnit >= 8}:${bake}:${rallyRevision()}`, this.followEnabled);
            if (!bake) this.furnish(ctx,this.camera,presentation);
        } else {
            this.cafe.draw(ctx, this.camera, { atmosphere });
        }
        // Decorative-only light motes; no physics, collisions, player RNG or scores.
        this.visualElapsed += Number.isFinite(deltaTime) ? Math.min(.05, Math.max(0, deltaTime)) : 0;
        drawCafeAmbientMotes(ctx, this.camera, { time: this.visualElapsed, atmosphere,
            quality: this.cafe.stream.profile.quality,
            reducedMotion });
        return ctx;
    }

    actorLamp(position) {
        if (!this.garden || this.cafe.stream.profile.quality === 'performance') return null;
        return characterLighting(position);
    }

    end(ctx) {
        this.queue.flush(ctx);
        return this.context.renderer.present();
    }

    resize() {
        this.stamps?.dispose();
        this.cafe.setQuality(this.context.renderer.quality?.quality);
        const dimensions = this.context.renderer.resizeSmooth();
        this.camera.resize(dimensions.logicalWidth, dimensions.logicalHeight);
        if (!this.followEnabled) this.camera.fitBounds(this.map?.bounds);
        return dimensions;
    }

    dispose() { this.stamps?.dispose(); this.garden?.dispose(); this.room?.dispose?.(); this.cafe.dispose(); this.queue.items.length = 0; }
}
