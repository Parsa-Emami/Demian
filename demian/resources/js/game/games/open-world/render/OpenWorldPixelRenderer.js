import CafeGarden, { drawPetals } from './CafeGarden.js';
import { drawHeliaRabbit } from '../../../characters/HeliaRabbit.js';
import CharacterFollowRig from '../../../rendering2d/CharacterFollowRig.js';
import PixelCamera2D from '../../../rendering2d/PixelCamera2D.js';
import CafePixelRenderer from '../../../rendering2d/CafePixelRenderer.js';
import { environmentPalette } from '../../../rendering2d/EnvironmentPresentation.js';
import StaticSceneCache from '../../../rendering2d/StaticSceneCache.js';
import PixelRenderQueue from '../../../rendering2d/PixelRenderQueue.js';
import { drawSpriteCharacter, drawCharacterSpeech } from '../../../rendering2d/PixelActorRenderer.js';
import { PIXEL_PALETTE as P } from '../../../rendering2d/PixelPalette.js';
import { drawPixelSceneEffects } from '../../../rendering2d/PixelSceneEffects.js';
import { drawCafeAmbientMotes } from '../../../rendering2d/CafeAtmosphere2D.js';
import { CAFE_STATIC_COLLIDERS } from '../../../shared/cafe/CafeReferenceLayout.js';
import { CAFE_RENDER_BOUNDS } from '../../../shared/cafe/CafeWalkthroughScene.js';
import { characterRenderPose } from '../../../characters/CharacterRenderState.js';

export default class OpenWorldPixelRenderer {
    constructor(context, manifest) {
        this.context = context;
        this.manifest = manifest;
        const logical = context.renderer.logicalDimensions();
        this.camera = new PixelCamera2D({
            bounds: manifest.bounds,
            viewportWidth: logical.width,
            viewportHeight: logical.height,
            pixelsPerUnit: 9,
            smoothing: 8,
            pixelSnap: false,
        });
        this.cafe = new CafePixelRenderer({ bounds: manifest.bounds, colliders: CAFE_STATIC_COLLIDERS,
            quality: context.settings?.snapshot?.().quality, detected: context.services?.performanceProfile?.tier });
        // Cap optional overscan according to mobile tier. Static scenery is
        // repainted on cache misses; actor animation is never baked into it.
        const tier = context.services?.performanceProfile?.tier ?? 'balanced';
        this.environmentPalette = 'reference';
        this.garden = new CafeGarden();
        this.sceneCache = new StaticSceneCache((ctx, camera) => this.garden.drawRoom(ctx, camera, this.cafe, this.environmentPalette),
            { maxPixels: tier === 'high' ? 2200000 : tier === 'performance' ? 950000 : 1600000 });
        this.queue = new PixelRenderQueue();
        this.visualElapsed = 0;
        this.followRig = new CharacterFollowRig();
        this.followEntity = null;
        this.mode = 'OVERVIEW';
        this.camera.fitBounds(CAFE_RENDER_BOUNDS, 10);
    }

    setMode(mode, target, { immediate = false } = {}) {
        immediate ||= this.context.settings?.resolvedReducedMotion?.() ?? false;
        this.mode = mode === 'FOLLOW' ? 'FOLLOW' : 'OVERVIEW';
        this.followRig.reset(target);
        if (this.mode === 'FOLLOW') {
            this.camera.setZoom(this.followZoom(), { immediate, maximum: 48 });
            this.camera.follow(target, { immediate });
        } else {
            const logical = this.context.renderer.logicalDimensions();
            this.camera.resize(logical.width, logical.height).fitBounds(CAFE_RENDER_BOUNDS, 10);
        }
        return this.mode;
    }

    resize() {
        const logical = this.context.renderer.logicalDimensions();
        this.camera.resize(logical.width, logical.height);
        if (this.mode === 'OVERVIEW') this.camera.fitBounds(CAFE_RENDER_BOUNDS, 10);
        else this.camera.setZoom(this.followZoom(), { immediate: true, maximum: 48 });
    }

    followZoom() {
        const logical = this.context.renderer.logicalDimensions();
        const css = this.context.renderer.dimensions();
        // Keep a 90 CSS-pixel body at every canvas density and orientation.
        return 24 * logical.width / Math.max(1, css.width);
    }

    drawChunks(ctx, loadedChunks = new Map(), activeChunkIds = []) {
        const active = new Set(activeChunkIds);
        for (const [chunkId, record] of loadedChunks) {
            const chunk = this.manifest.chunk(chunkId);
            if (!chunk) continue;
            const center = this.camera.worldToScreen(chunk.center);
            const size = Math.round(this.manifest.chunkSize * this.camera.pixelsPerUnit);
            ctx.strokeStyle = active.has(chunkId) ? P.cyan : '#8b735f';
            ctx.globalAlpha = active.has(chunkId) ? 0.42 : record.tier === 'preload' ? 0.18 : 0.1;
            ctx.lineWidth = active.has(chunkId) ? 2 : 1;
            ctx.strokeRect(center.x - size / 2 + 0.5, center.y - size / 2 + 0.5, size - 1, size - 1);
            ctx.globalAlpha = 1;
        }
    }

    drawWorldFinds(ctx, loadedChunks, finds) {
        if (!finds) return;
        const logical = this.context.renderer.logicalDimensions();
        for (const record of loadedChunks.values()) {
            if (record.tier !== 'active') continue;
            const item = record.handle?.find;
            if (!item || finds.has(item.id)) continue;
            const p = this.camera.worldToScreen(item.position);
            if (p.x < -16 || p.x > logical.width + 16 || p.y < -16 || p.y > logical.height + 16) continue;
            ctx.save();
            ctx.translate(Math.round(p.x), Math.round(p.y));
            ctx.fillStyle = item.kind === 'coffee-bean' ? '#8a5937' : '#f5c77e';
            ctx.strokeStyle = '#f8eccc';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(0, 0, 5, 8, .35, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = '#482b22';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(-2, -4);
            ctx.quadraticCurveTo(3, 0, 1, 5);
            ctx.stroke();
            ctx.restore();
        }
    }

    drawSavePoints(ctx, discovery) {
        for (const point of this.manifest.savePoints) {
            const p = this.camera.worldToScreen(point.position);
            const unlocked = discovery?.isSavePointUnlocked?.(point.id);
            const scale = Math.max(.58, Math.min(1.6, this.camera.pixelsPerUnit / 24));
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.scale(scale, scale * .54);
            ctx.fillStyle = unlocked ? '#195655' : '#363342';
            ctx.strokeStyle = unlocked ? '#ffe1a2' : '#c2b7ac';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(0, 0, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.rotate(Math.PI / 4);
            if (unlocked) {
                ctx.fillStyle = '#fff0c4';
                ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
            } else {
                ctx.strokeRect(-3.6, -3.6, 7.2, 7.2);
            }
            ctx.restore();
        }
    }

    render({ characterManager, pishi, rabbit, loadedChunks, activeChunkIds, discovery, finds, deltaTime = 0, alpha = 1, environmentPractice = false }) {
        const logical = this.context.renderer.logicalDimensions();
        const scale = this.camera.targetPixelsPerUnit;
        const padX = this.mode === 'FOLLOW' ? logical.width * .15 / scale : 0;
        const padZ = this.mode === 'FOLLOW' ? logical.height * .30 / scale : 0;
        const b = this.mode === 'OVERVIEW' ? CAFE_RENDER_BOUNDS : this.manifest.bounds;
        this.camera.bounds = { minX: b.minX - padX, maxX: b.maxX + padX, minZ: b.minZ - padZ, maxZ: b.maxZ + padZ };
        this.camera.resize(logical.width, logical.height);
        const focus = characterManager?.activeEntity
            ? characterRenderPose(characterManager.activeEntity, alpha)
            : characterManager?.position?.() ?? this.manifest.spawn;
        if (this.mode === 'FOLLOW') {
            if (this.followEntity !== characterManager?.activeEntity) {
                this.followRig.reset(focus); this.followEntity = characterManager?.activeEntity;
                this.camera.follow(focus, { immediate: true });
            }
            const target = this.followRig.sample(focus, deltaTime, { reducedMotion: this.context.settings?.resolvedReducedMotion?.() ?? false });
            this.camera.follow(target, { immediate: target.immediate });
        }
        this.camera.update(deltaTime);

        const ctx = this.context.renderer.beginFrame(P.voidBlue);
        this.cafe.prepare(this.camera, 96);
        this.environmentPalette = environmentPalette({practice:environmentPractice,quality:this.cafe.stream.profile.quality});
        const quality = this.cafe.stream.profile.quality;
        const reducedMotion = this.context.settings?.resolvedReducedMotion?.() ?? false;
        this.garden.drawExterior(ctx, this.camera, reducedMotion);
        this.sceneCache.draw(ctx, this.camera, `day:${this.cafe.revision}:${this.environmentPalette}:${this.garden.revision}`);
        this.visualElapsed += Number.isFinite(deltaTime) ? Math.min(.05, Math.max(0, deltaTime)) : 0;
        drawCafeAmbientMotes(ctx, this.camera, { time: this.visualElapsed, quality, reducedMotion });
        drawPetals(ctx, this.camera, this.visualElapsed, quality, reducedMotion);
        if (this.context.app?.options?.debug) this.drawChunks(ctx, loadedChunks, activeChunkIds);
        this.drawWorldFinds(ctx, loadedChunks, finds);
        this.drawSavePoints(ctx, discovery);
        const feedback = characterManager?.activeEntity?.feedback;
        feedback?.draw(ctx, this.camera, { reducedMotion });

        for (const [id, entity] of characterManager?.entities ?? []) {
            if (entity?.group?.visible === false) continue;
            const position = characterRenderPose(entity, alpha);
            this.queue.add({
                layer: 20,
                y: position?.z ?? 0,
                draw: () => drawSpriteCharacter(ctx, this.camera, entity, {
                    player: entity === characterManager.activeEntity,
                    cafeLight: quality,
                    alpha,
                    reducedMotion,
                    label: entity === characterManager.activeEntity ? '' : (entity.character?.name ?? entity.character?.slug ?? id),
                }),
            });
        }
        if (rabbit?.position) {
            const position = characterRenderPose(rabbit, alpha);
            const point = this.camera.worldToScreen(position);
            const owner = characterManager.activeEntity;
            const facing = rabbit.moving ? rabbit.forward.x : owner.group.position.x - position.x;
            this.queue.add({
                layer: 20,
                y: position.z,
                draw: () => drawHeliaRabbit(ctx, point.x, point.y, this.camera.pixelsPerUnit * 1.12,
                    facing, owner.presentationTime, rabbit.moving, reducedMotion),
            });
        }
        if (pishi) this.queue.add({
            layer: 20,
            y: characterRenderPose(pishi, alpha).z,
            draw: () => drawSpriteCharacter(ctx, this.camera, pishi, { alpha, reducedMotion }),
        });
        this.queue.flush(ctx);
        const cssScale = logical.width / Math.max(1, this.context.renderer.dimensions().width);
        for (const entity of characterManager?.entities?.values?.() ?? []) {
            if (entity?.group?.visible !== false) drawCharacterSpeech(ctx, this.camera, entity, { alpha, cssScale });
        }
        feedback?.draw(ctx, this.camera, { foreground: true, reducedMotion });
        drawPixelSceneEffects(ctx, logical.width, logical.height, {
            scanlines: false,
            frame: false,
            vignette: false,
        });
        return this.context.renderer.present();
    }

    dispose() { this.garden.dispose(); this.cafe.dispose(); this.sceneCache.dispose(); this.queue.items.length = 0; }
}
