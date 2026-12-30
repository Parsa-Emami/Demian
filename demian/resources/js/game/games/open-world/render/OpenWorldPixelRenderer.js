import { passingShadows, skylightFacets } from './SalonSun.js';
import { cinematicLighting } from '../../../rendering2d/CutGlass.js';
import { animateWayfinding, drawKeepsake, drawWaystone } from './Wayfinder.js';
import { finishRally, rallyRevision } from '../../../rendering2d/RallyLight.js';
import { blurPassingFloor, FootfallSpray } from './SalonMotion.js';
import { shadeTouchZone } from '../../../rendering2d/SubjectLight.js';
import ContactBlend from './ContactBlend.js';
import WorldFocus from './WorldFocus.js';
import PlayerLayer from './PlayerLayer.js';
import { floorDetail } from '../../../rendering2d/SurfaceContact.js';
import { entranceWater } from '../../../shared/cafe/WetFloor.js';
import PlayerReveal from './PlayerReveal.js';
import { compareContacts, frameBounds, queueBakedCover, SpriteSurface } from './WorldDepth.js';
import { drawCafeCast } from '../../../rendering2d/CafeActorLight.js';
import { queueSalon, characterLighting } from './SalonFurnishings.js';
import { drawSalonAtmosphere } from './SalonAtmosphere.js';
import { queueFoyer } from './FoyerPresentation.js';
import CafeGarden, { drawPetals } from './CafeGarden.js';
import { drawHeliaRabbit } from '../../../characters/HeliaRabbit.js';
import CameraController from '../../../core/CameraController.js';
import CafePixelRenderer from '../../../rendering2d/CafePixelRenderer.js';
import { environmentPalette } from '../../../rendering2d/EnvironmentPresentation.js';
import StaticSceneCache from '../../../rendering2d/StaticSceneCache.js';
import PixelRenderQueue from '../../../rendering2d/PixelRenderQueue.js';
import { drawSpriteFrames, setSpriteSampling, drawSpriteCharacter, drawCharacterSpeech, sampleSprite, drawSpriteGround, drawSpriteLabel } from '../../../rendering2d/PixelActorRenderer.js';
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
        this.queue = new PixelRenderQueue(compareContacts);
        this.reveal = new PlayerReveal();
        this.playerLayer = new PlayerLayer();
        this.contacts = new ContactBlend();
        this.seals = new Map();
        this.underlay = new SpriteSurface();
        this.visualElapsed = 0;
        this.spray = new FootfallSpray();
        this.attention = new WorldFocus();
        this.stopFind = context.eventBus?.on?.('world:find-collected', ({ find }) => {
            this.attention.notify(find, this.visualElapsed);
        });
        this.stopSave = context.eventBus?.on?.('world:saved', ({ state }) => {
            if (state.reason === 'save-point') this.attention.notify({
                position: state.savePoint.position, kind: 'save-point',
            }, this.visualElapsed);
        });
        this.releaseSpray = context.eventBus?.on?.('feedback:contact', ({ gameId, kind }) => {
            if (gameId === 'open-world') this.spray.spawn(this.followEntity, kind);
        });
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

    queueWorldFinds(loadedChunks, finds, time = 0) {
        if (!finds || !loadedChunks) return;
        const logical = this.context.renderer.logicalDimensions();
        for (const record of loadedChunks.values()) {
            if (record.tier !== 'active') continue;
            const item = record.handle?.find;
            if (!item || finds.has(item.id)) continue;
            const p = this.camera.worldToScreen(item.position);
            const radius = Math.max(7, Math.min(22, this.camera.pixelsPerUnit * .39));
            const pad = radius * 2.75;
            if (p.x < -pad || p.x > logical.width + pad || p.y < -pad || p.y > logical.height + pad) continue;
            const phase = time ? time * 2.1 + item.position.x : 0;
            this.queue.add({ layer: 20, kind: 'find', id: item.id, y: item.position.z,
                bounds: { left: p.x - radius * 1.25, top: p.y - radius * 1.8,
                    right: p.x + radius * 1.25, bottom: p.y + radius },
                draw: ctx => drawKeepsake(ctx, p.x, p.y, radius, item.kind, phase),
                silhouette: ctx => drawKeepsake(ctx, p.x, p.y, radius, item.kind, phase, true),
            });
        }
    }

    drawSavePoints(ctx, discovery, time, cinema) {
        for (const point of this.manifest.savePoints) {
            const unlocked = Boolean(discovery?.isSavePointUnlocked?.(point.id));
            drawWaystone(ctx, this.camera, point.position, unlocked, this.seals, time, cinema);
        }
    }

    queueCharacter(entity, id, kind, pose, alpha, reducedMotion, cafeLight) {
        const player = kind === 'player';
        const sprite = sampleSprite(this.camera, entity, alpha, pose, reducedMotion);
        const { metrics, frame, image } = sprite;
        const point = metrics?.screen ?? this.camera.worldToScreen(pose);
        const radius = Math.max(8, this.camera.pixelsPerUnit * 1.44);
        const bounds = metrics ? frameBounds(metrics) : {
            left: point.x - radius, right: point.x + radius, top: point.y - radius, bottom: point.y + radius,
        };
        if (bounds.right < -radius || bounds.left > this.camera.viewportWidth + radius
            || bounds.bottom < -radius || bounds.top > this.camera.viewportHeight + radius) return;
        if (player && cafeLight === 'high') sprite.lamp = characterLighting(pose);
        const label = kind === 'actor' ? entity.character?.name ?? entity.character?.slug ?? id : '';
        const options = { sprite, alpha, player, cafeLight, reducedMotion, ground: false, label: metrics ? '' : label };
        const reusable = player && metrics?.lightPose && !metrics.rotation && metrics.frameWidth >= 160;
        let prepared;
        const paint = target => {
            setSpriteSampling(target, entity);
            drawSpriteFrames(target, entity, sprite, null, reducedMotion);
        };
        const prepare = ctx => prepared ??= reusable && this.playerLayer.prepare(ctx, bounds, paint);
        if (metrics) {
            const reach = player ? metrics.frameWidth : metrics.bodyWidth;
            const base = { left: point.x - reach, right: point.x + reach,
                top: point.y - Math.max(4, metrics.frameHeight * .08), bottom: point.y + Math.max(4, metrics.frameHeight * .36) };
            this.queue.add({ layer: 10, kind: 'ground', id, y: pose.z, bounds: base, draw: ctx => {
                ctx.save();
                const stamp = reusable ? target => {
                    if (!prepare(ctx)) return false;
                    this.playerLayer.stamp(target);
                    return true;
                } : null;
                if (player) options.rim = drawCafeCast(ctx, image, frame, metrics, cafeLight, sprite.lamp, stamp);
                if (player) floorDetail(ctx, this.camera, entity, sprite, cafeLight, reducedMotion, entranceWater, target => {
                    if (!prepare(ctx)) return paint(target);
                    target.imageSmoothingEnabled = true;
                    target.imageSmoothingQuality = 'high';
                    this.playerLayer.stamp(target);
                });
                drawSpriteGround(ctx, metrics, player, cafeLight, player && cafeLight, true);
                ctx.restore();
            } });
        }
        let painted = false;
        const body = { layer: 20, kind, id, y: pose.z, bounds, draw: ctx => {
            const region = player && this.reveal.measure(ctx, sprite, body, this.queue.items);
            if (region) prepare(ctx);
            painted = prepared ? this.playerLayer.present(ctx, entity, options)
                : drawSpriteCharacter(ctx, this.camera, entity, options);
            if (region) this.reveal.capture(ctx, sprite, body, this.queue.items, region);
        } };
        if (metrics) body.silhouette = ctx => {
            if (!painted) return;
            if (prepared) this.playerLayer.stamp(ctx);
            else paint(ctx);
        };
        this.queue.add(body);
        if (label && metrics) {
            this.queue.add({ layer: 30, kind: 'label', id, y: pose.z, draw: ctx => drawSpriteLabel(ctx, metrics, label) });
        }
        return metrics;
    }

    queueRabbit(rabbit, owner, alpha, reducedMotion) {
        const position = characterRenderPose(rabbit, alpha);
        const { x, y } = this.camera.worldToScreen(position);
        const size = Math.max(12, Math.round(this.camera.pixelsPerUnit * 1.12));
        const facing = rabbit.moving ? rabbit.forward.x : owner.group.position.x - position.x;
        const draw = (ctx, pass) => drawHeliaRabbit(ctx, x, y, size, facing, owner.presentationTime,
            rabbit.moving, reducedMotion, pass);
        this.queue.add({ layer: 10, kind: 'ground', id: 'rabbit', y: position.z,
            bounds: { left: x - size * .4, top: y - size * .12, right: x + size * .4, bottom: y + size * .12 },
            draw: ctx => draw(ctx, 'ground') });
        this.queue.add({ layer: 20, kind: 'rabbit', id: 'rabbit', y: position.z,
            bounds: { left: x - size * .55, top: y - size * 1.4, right: x + size * .55, bottom: y + size * .12 },
            silhouette: ctx => draw(ctx, 'body'), draw: ctx => draw(ctx, 'body') });
    }

    render({ characterManager, rabbit, loadedChunks, activeChunkIds, discovery, finds, interaction, deltaTime = 0, alpha = 1, environmentPractice = false }) {
        const logical = this.context.renderer.logicalDimensions();
        const layout = this.context.root?.dataset;
        if (logical.width !== this.camera.viewportWidth || logical.height !== this.camera.viewportHeight
            || layout?.hudVisible !== this.layout[0] || layout?.controlLayout !== this.layout[1]
            || layout?.sessionState !== this.layout[2]) this.resize();
        const entity = characterManager?.activeEntity;
        const focus = entity ? characterRenderPose(entity, alpha) : characterManager?.position?.() ?? this.manifest.spawn;
        const reducedMotion = this.context.settings?.resolvedReducedMotion?.() ?? false;
        const quality = this.cafe.stream.profile.quality;
        const cinema = cinematicLighting(this.context.renderer, quality);
        const framed = cinema && this.camera.mode === 'FOLLOW';
        const animated = framed && animateWayfinding(quality, reducedMotion);
        const { position: { x: oldX, z: oldZ }, pixelsPerUnit: oldScale } = this.camera;
        if (this.followEntity !== entity) this.spray.clear();
        const subject = this.attention.frame(focus, interaction, deltaTime, animated && this.followEntity === entity);
        this.camera.advance(subject, deltaTime, { reducedMotion, changedActor: this.followEntity !== entity });
        this.followEntity = entity;

        const ctx = this.context.renderer.beginFrame(P.voidBlue, { direct: true });
        if (!characterManager) {
            this.cafe.draw(ctx, this.camera, { prepared: true, environmentPalette: this.environmentPalette });
            return this.context.renderer.present();
        }
        const salon = this.garden.salonReady;
        if (!salon) {
            const { app, services } = this.context;
            const ready = !app?.firstPlayableFrame?.pending && !services?.characterVisuals?.hasForegroundLoad;
            this.garden.advanceLoading(ready);
            if (ready && !this.garden.pending.size) this.cafe.prepare(this.camera, 96);
        } else if (!this.cafe.stream.disposed) this.cafe.stream.dispose();
        this.environmentPalette = environmentPalette({practice:environmentPractice,quality:this.cafe.stream.profile.quality});
        this.garden.drawExterior(ctx, this.camera, reducedMotion, this.visualElapsed, quality);
        const foyer = salon || this.garden.foyerReady(this.camera);
        this.sceneCache.draw(ctx, this.camera, `day:${quality}:${this.garden.roomKey(this.camera, this.cafe)}:${this.environmentPalette}:${foyer}:${this.camera.pixelsPerUnit >= 8}:${rallyRevision()}`);
        if (oldScale === this.camera.pixelsPerUnit) {
            blurPassingFloor(ctx, this.sceneCache, this.camera, this.camera.position.x - oldX, this.camera.position.z - oldZ,
                deltaTime, quality, reducedMotion);
        }
        this.visualElapsed += Number.isFinite(deltaTime) ? Math.min(.05, Math.max(0, deltaTime)) : 0;
        if (salon) {
            passingShadows(ctx, this.camera, this.visualElapsed, quality, reducedMotion);
            if (cinema) skylightFacets(ctx, this.camera, this.visualElapsed, reducedMotion);
        }
        if (this.context.app?.options?.debug) this.drawChunks(ctx, loadedChunks, activeChunkIds);
        const clock = animateWayfinding(quality, reducedMotion) ? this.visualElapsed : 0;
        this.queueWorldFinds(loadedChunks, finds, clock);
        this.drawSavePoints(ctx, discovery, clock, cinema);
        if (framed) this.attention.draw(ctx, this.camera, interaction, focus, this.visualElapsed, animated);
        const feedback = characterManager?.activeEntity?.feedback;
        feedback?.draw(ctx, this.camera, { reducedMotion });

        this.spray.draw(ctx, this.camera, entity?.presentationTime, quality, reducedMotion);
        let playerMetrics;
        for (const [id, actor] of characterManager?.entities ?? []) {
            if (actor?.group?.visible === false) continue;
            const player = actor === entity;
            const pose = player ? focus : characterRenderPose(actor, alpha);
            const metrics = this.queueCharacter(actor, id, player ? 'player' : 'actor', pose, alpha, reducedMotion, quality);
            if (player) playerMetrics = metrics;
        }
        if (rabbit?.position && entity) this.queueRabbit(rabbit, entity, alpha, reducedMotion);
        queueBakedCover(this.queue, this.camera, this.underlay, foyer, salon);
        if (foyer) {
            const presentation = { time: this.visualElapsed, quality, reducedMotion };
            queueFoyer(this.queue, this.camera, this.garden.images, presentation);
            if (salon) queueSalon(this.queue, this.camera, this.garden.images, presentation);
        }
        this.contacts.prepare(this.queue, this.underlay);
        this.reveal.begin();
        this.queue.add({ layer: 25, kind: 'reveal', draw: ctx => this.reveal.present(ctx) });
        this.queue.add({ layer: 26, kind: 'air', draw: ctx => {
            drawCafeAmbientMotes(ctx, this.camera, { time: this.visualElapsed, quality, reducedMotion });
            drawPetals(ctx, this.camera, this.visualElapsed, quality, reducedMotion, playerMetrics);
            if (salon) drawSalonAtmosphere(ctx, this.camera, this.visualElapsed, quality, reducedMotion);
        } });
        this.queue.flush(ctx);
        finishRally(ctx, logical.width, logical.height, this.visualElapsed, focus.z < -96, reducedMotion, quality);
        if (layout?.controlLayout !== 'keyboard') shadeTouchZone(ctx, logical.width, logical.height);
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

    dispose() {
        this.stopFind?.();
        this.stopSave?.();
        this.attention.reset();
        this.releaseSpray?.();
        this.spray.clear();
        this.garden.dispose();
        this.cafe.dispose();
        this.sceneCache.dispose();
        this.reveal.dispose();
        this.playerLayer.dispose();
        this.contacts.dispose();
        this.underlay.dispose();
        this.seals.clear();
        this.queue.items.length = 0;
    }
}
