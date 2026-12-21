import { queueSalon } from './SalonFurnishings.js';
import { drawSalonAtmosphere } from './SalonAtmosphere.js';
import { queueFoyer } from './FoyerPresentation.js';
import CafeGarden, { drawPetals } from './CafeGarden.js';
import { drawHeliaRabbit } from '../../../characters/HeliaRabbit.js';
import CameraController from '../../../core/CameraController.js';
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
        this.camera = new CameraController(manifest.bounds, CAFE_RENDER_BOUNDS, manifest.spawn);
        this.followEntity = null;
        this.resize();
        this.cafe = new CafePixelRenderer({ bounds: manifest.bounds, colliders: CAFE_STATIC_COLLIDERS,
            quality: context.settings?.snapshot?.().quality, detected: context.services?.performanceProfile?.tier });
        // Cap optional overscan according to mobile tier. Static scenery is
        // repainted on cache misses; actor animation is never baked into it.
        const tier = context.services?.performanceProfile?.tier ?? 'balanced';
        this.environmentPalette = 'reference';
        this.garden = new CafeGarden(globalThis.Image, undefined, { paced: true });
        this.sceneCache = new StaticSceneCache((ctx, camera) => this.garden.drawRoom(ctx, camera, this.cafe, this.environmentPalette),
            { maxPixels: tier === 'high' ? 2200000 : tier === 'performance' ? 950000 : 1600000 });
        this.queue = new PixelRenderQueue();
        this.visualElapsed = 0;
    }

    get mode() { return this.camera.mode; }

    setMode(mode, target, options = {}) {
        return this.camera.setMode(mode, target, {
            ...options,
            immediate: options.immediate || Boolean(this.context.settings?.resolvedReducedMotion?.()),
        });
    }

    resize() {
        const { renderer, root } = this.context;
        const logical = renderer.logicalDimensions();
        const css = renderer.dimensions();
        const canvas = renderer.canvas?.getBoundingClientRect?.();
        const visible = root?.dataset?.hudVisible !== 'false';
        const top = visible && root?.querySelector?.('.world-objective')?.getBoundingClientRect();
        const stick = visible && root?.querySelector?.('[data-virtual-stick]')?.getBoundingClientRect();
        const portrait = css.height > css.width;
        const touch = root?.dataset?.controlLayout && root.dataset.controlLayout !== 'none';
        const upper = top?.height && canvas ? top.bottom - canvas.top + 8 : visible ? 52 : 0;
        const lower = stick?.height && canvas && portrait
            ? canvas.bottom - stick.top + 66 : visible && touch ? (portrait ? 160 : 52) : 28;
        this.camera.configureView(logical, css, { top: upper, bottom: lower });
        this.cssScale = logical.width / Math.max(1, css.width);
        this.layout = [root?.dataset?.hudVisible, root?.dataset?.controlLayout, root?.dataset?.sessionState];
    }

    followZoom() { return this.camera.followZoom(); }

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
        const layout = this.context.root?.dataset;
        if (logical.width !== this.camera.viewportWidth || logical.height !== this.camera.viewportHeight
            || layout?.hudVisible !== this.layout[0] || layout?.controlLayout !== this.layout[1]
            || layout?.sessionState !== this.layout[2]) this.resize();
        const entity = characterManager?.activeEntity;
        const focus = entity ? characterRenderPose(entity, alpha) : characterManager?.position?.() ?? this.manifest.spawn;
        const reducedMotion = this.context.settings?.resolvedReducedMotion?.() ?? false;
        this.camera.advance(focus, deltaTime, { reducedMotion, changedActor: this.followEntity !== entity });
        this.followEntity = entity;

        const ctx = this.context.renderer.beginFrame(P.voidBlue);
        const salon = this.garden.salonReady;
        if (!salon) {
            const { app, services } = this.context;
            const ready = !app?.firstPlayableFrame?.pending && !services?.characterVisuals?.hasForegroundLoad;
            this.garden.advanceLoading(ready);
            if (ready && !this.garden.pending.size) this.cafe.prepare(this.camera, 96);
        } else if (!this.cafe.stream.disposed) this.cafe.stream.dispose();
        this.environmentPalette = environmentPalette({practice:environmentPractice,quality:this.cafe.stream.profile.quality});
        const quality = this.cafe.stream.profile.quality;
        this.garden.drawExterior(ctx, this.camera, reducedMotion);
        const foyer = salon || this.garden.foyerReady(this.camera);
        this.sceneCache.draw(ctx, this.camera, `day:${this.cafe.revision}:${this.environmentPalette}:${this.garden.revision}:${foyer}`);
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
        if (foyer) {
            const presentation = { focus, time: this.visualElapsed, quality, reducedMotion };
            queueFoyer(this.queue, this.camera, this.garden.images, presentation);
            if (salon) queueSalon(this.queue, this.camera, this.garden.images, presentation);
        }
        this.queue.flush(ctx);
        if (salon) drawSalonAtmosphere(ctx, this.camera, this.visualElapsed, quality, reducedMotion);
        const cssScale = this.cssScale;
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
