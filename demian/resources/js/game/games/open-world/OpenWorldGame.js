import { emitHeliaContact } from '../../characters/motion/HeliaContactAudio.js';
import * as THREE from 'three';
import { preloadFbxCafeArt } from '../../rendering2d/FbxCafeAssets.js';
import BaseGame from '../../contracts/BaseGame.js';
import CameraController from '../../core/CameraController.js';
import CharacterRepository from '../../data/CharacterRepository.js';
import CharacterManager from '../../managers/CharacterManager.js';
import ArcadeWorld from '../../world/ArcadeWorld.js';
import { BOSS_ARENA_ID } from '../../combat/CombatPreview.js';
import { findGameCatalogEntry } from '../../catalog/GameCatalog.js';
import InteractionPrompt from '../../shared/interaction/ui/InteractionPrompt.js';
import { COLLISION_LAYERS } from '../../shared/collision/CollisionLayers.js';
import { CAFE_STATIC_COLLIDERS } from '../../shared/cafe/CafeReferenceLayout.js';
import { CAFE_CHARACTER_SPAWNS } from '../../shared/cafe/CafeWalkthroughScene.js';
import { safeCafeTravelPosition, reconcileCafeDiscovery, cafeRestorePlan } from './world/CafeTravelSafety.js';
import DEMIAN_REFERENCE_CAFE_MANIFEST from './data/DemianReferenceCafeManifest.js';
import WorldPartition from './world/WorldPartition.js';
import EnvironmentSystem from './world/EnvironmentSystem.js';
import ChunkLoader from './streaming/ChunkLoader.js';
import ChunkUnloader from './streaming/ChunkUnloader.js';
import ChunkManager from './streaming/ChunkManager.js';
import OpenWorldChunkRenderer from './render/OpenWorldChunkRenderer.js';
import OpenWorldPixelRenderer from './render/OpenWorldPixelRenderer.js';
import AiBudgetScheduler from './entities/AiBudgetScheduler.js';
import GroundCompanion from './entities/GroundCompanion.js';
import PishiCompanion from './entities/PishiCompanion.js';
import UiFrameBudget from '../../performance/UiFrameBudget.js';
import WorldDiscovery from './world/WorldDiscovery.js';
import WorldFindCollection from './world/WorldFindCollection.js';
import { worldChallengeLocked, applySavePoint } from './world/RankedWorldPolicy.js';
import RankedRouteChallenge from '../../leaderboard/RankedRouteChallenge.js';
import OpenWorldSaveStore from './persistence/OpenWorldSaveStore.js';
import SavePointSystem from './persistence/SavePointSystem.js';
import OpenWorldHud from './ui/OpenWorldHud.js';
import CharacterActionHud from '../../characters/CharacterActionHud.js';
import CharacterAbilityHud from '../../characters/abilities/CharacterAbilityHud.js';
import { assertCafeWorldManifest } from '../../shared/cafe/CafeEnvironmentContract.js';


export default class OpenWorldGame extends BaseGame {
    constructor() {
        super();
        this.context = null;
        this.scene = null;
        this.camera = null;
        this.cameraController = null;
        this.world = null;
        this.environment = null;
        this.repository = null;
        this.characterManager = null;
        this.firstFrameRendered = false;
        this.backgroundHydrationPending = false;
        this.renderFailureCount = 0;
        this.manifest = DEMIAN_REFERENCE_CAFE_MANIFEST;
        this.partition = new WorldPartition(this.manifest);
        this.collisionScope = null;
        this.interactionScope = null;
        this.navigationScope = null;
        this.navigationGrid = null;
        this.interactionPrompt = null;
        this.interactionActorId = null;
        this.staticColliders = [];
        this.chunkManager = null;
        this.chunkRenderer = null;
        this.pixelRenderer = null;
        this.aiBudget = new AiBudgetScheduler({ maxUpdatesPerFrame: 6 });
        // Presentation-only cadence; scored movement and fixed ticks stay 60 Hz.
        this.uiFrameBudget = new UiFrameBudget({ refreshHz: globalThis.matchMedia?.('(pointer: coarse)')?.matches ? 10 : 15 });
        this.discovery = new WorldDiscovery();
        this.finds = new WorldFindCollection(this.manifest);
        this.saveStore = new OpenWorldSaveStore();
        this.savePoints = null;
        this.hud = null;
        this.currentChunk = null;
        this.currentDistrict = null;
        this.sessionRestored = false;
        this.mapOpen = false;
        this.lastStreamingUpdate = { x: Infinity, z: Infinity };
        this.unsubscribeCharacterSelected = null;
        this.currentCharacterLabel = 'کاراکتر';
        this.coarsePointer = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
        this.pixelRatio = 1;

        this.onCameraToggle = this.onCameraToggle.bind(this);
        this.onCameraReset = this.onCameraReset.bind(this);
        this.onKeyboardShortcut = this.onKeyboardShortcut.bind(this);
    }

    preload() {
        void preloadFbxCafeArt();
        return this.manifest;
    }

    async enter(context, params = {}) {
        this.context = context;
        // Begin remote roster discovery while creating collision, navigation
        // and the initial render. On GitHub Pages this is resolved locally.
        this.repository = new CharacterRepository({
            baseUrl: context.options.apiBase,
            csrfToken: context.options.csrfToken,
        });
        const rosterPromise = CharacterManager.preloadRoster(this.repository);
        this.abilityHud = new CharacterAbilityHud(context.root, context.input);
        this.actionHud = new CharacterActionHud(context.root, context.input);
        const { performanceProfile } = context.services;
        context.container.dataset.performanceTier = performanceProfile.tier;

        assertCafeWorldManifest(this.manifest);
        // Three remains only as the character simulation container; visible output is Canvas2D.
        this.scene = new THREE.Scene();
        this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 220);
        this.cameraController = new CameraController(this.camera, context.renderer.canvas);
        this.world = new ArcadeWorld(this.scene, { performanceProfile, streamingMode: true });
        this.pixelRenderer = new OpenWorldPixelRenderer(context, this.manifest);
        this.setupWorldServices();
        this.environment = new EnvironmentSystem({ scene: this.scene, performanceProfile });
        this.setupStreaming();

        // The café must be visible independently from API, sprite and chunk loading.
        // Render one direct frame immediately so GitHub Pages never shows a blank
        // Open World while the heavier character assets are still being prepared.
        this.resize({ reframe: false });
        this.cameraController.overview({ immediate: true });
        this.pixelRenderer.setMode('OVERVIEW', this.manifest.spawn, { immediate: true });
        this.renderScene({ phase: 'bootstrap', strict: false });

        this.discovery.discoverChunk(this.partition.chunkAt(this.manifest.spawn)?.id);
        this.discovery.unlockSavePoint('save-entrance');
        // Do not compete for network/CPU with the essential player sprite:
        // updateStreaming(true) below still starts the exact same bounded LOD
        // streaming after the player is playable.
        this.characterManager = new CharacterManager({
            scene: this.scene,
            repository: this.repository,
            eventBus: context.eventBus,
            performanceProfile,
            visualService: context.services.characterVisuals,
            collisionScope: this.collisionScope,
            navigationGrid: this.navigationGrid,
            worldBounds: this.manifest.bounds,
            spawnPoints: CAFE_CHARACTER_SPAWNS,
            aiBudget: this.aiBudget,
        });
        this.savePoints = new SavePointSystem({
            manifest: this.manifest,
            discovery: this.discovery,
            store: this.saveStore,
            eventBus: context.eventBus,
            stateProvider: () => this.buildSaveState(),
        });

        this.bindCameraControls();
        const preferredSlug = context.services.characterVisuals.activeSlug;
        await this.characterManager.boot({
            preferredSlug, rosterPromise, initialVariant: 'lite',
        });
        this.characterManager.setPosition(this.manifest.spawn);
        if (params.source === 'combat-return') await this.restoreSession({ keepCharacter: true });
        this.registerWorldInteractions();
        this.mountUi();
        this.routeChallenge = new RankedRouteChallenge({
            context, gameId: 'open-world',
            position: () => this.characterManager.position(),
            onStart: async () => {
                // Ranked world state is never restored from persisted progress.
                // Close the map before the fixed-tick challenge clock starts.
                this.hud.closeMap();
                this.setMapOpen(false);
                await this.chunkManager.ensureAround(this.manifest.spawn);
                this.characterManager.setPosition(this.manifest.spawn);
                this.focusCharacter({ close: true, follow: true });
            },
        });
        this.routeChallenge.mount();
        this.resize();
        this.updateStreaming(true);

        context.eventBus.emit('studio:quality', {
            pixelRatio: this.pixelRatio,
            label: performanceProfile.tier.toUpperCase(),
        });

        this.focusCharacter({ close: true, follow: true });

        // Draw once after the final camera pose as well. The runtime will own all
        // subsequent frames, but the scene is already visible before the loading
        // screen is removed.
        this.renderScene({ phase: 'ready', strict: false });
        // Upgrade the active avatar and load NPC art only after the first
        // renderable lite avatar, full collisions and input are ready.
        this.backgroundHydrationPending = true;
    }

    setupWorldServices() {
        const { collision, interaction, navigation } = this.context.services;
        this.collisionScope = collision.createScope('open-world');
        this.interactionScope = interaction.createScope('open-world');
        this.navigationScope = navigation.createScope('open-world');
        this.interactionActorId = `${this.interactionScope.owner}:player`;

        this.staticColliders = CAFE_STATIC_COLLIDERS.map((definition) => this.collisionScope.addStaticAabb(
            definition.id,
            definition.position,
            definition.halfExtents,
            {
                layer: COLLISION_LAYERS.WORLD,
                mask: COLLISION_LAYERS.CHARACTER,
                userData: { kind: definition.kind },
            }
        ));

        const bounds = this.manifest.bounds;
        const thickness = 0.8;
        const boundaryDefinitions = [
            { id: 'cafe-north', position: { x: (bounds.minX + bounds.maxX) / 2, z: bounds.minZ - thickness / 2 }, halfExtents: { x: (bounds.maxX - bounds.minX) / 2 + 1, z: thickness / 2 } },
            { id: 'cafe-south', position: { x: (bounds.minX + bounds.maxX) / 2, z: bounds.maxZ + thickness / 2 }, halfExtents: { x: (bounds.maxX - bounds.minX) / 2 + 1, z: thickness / 2 } },
            { id: 'cafe-west', position: { x: bounds.minX - thickness / 2, z: (bounds.minZ + bounds.maxZ) / 2 }, halfExtents: { x: thickness / 2, z: (bounds.maxZ - bounds.minZ) / 2 + 1 } },
            { id: 'cafe-east', position: { x: bounds.maxX + thickness / 2, z: (bounds.minZ + bounds.maxZ) / 2 }, halfExtents: { x: thickness / 2, z: (bounds.maxZ - bounds.minZ) / 2 + 1 } },
        ];
        boundaryDefinitions.forEach((definition) => {
            this.staticColliders.push(this.collisionScope.addStaticAabb(
                definition.id,
                definition.position,
                definition.halfExtents,
                { layer: COLLISION_LAYERS.WORLD, mask: COLLISION_LAYERS.CHARACTER, userData: { kind: 'world-boundary' } }
            ));
        });

        this.navigationGrid = this.navigationScope.createGrid('demian-reference-cafe', {
            ...bounds,
            cellSize: .72,
            allowDiagonal: true,
        });
        this.navigationGrid.rasterizeColliders(this.staticColliders, { padding: 0.68 });
        this.context.eventBus.emit('world:spatial-services-ready', {
            collision: this.context.services.collision.stats(),
            navigation: this.navigationGrid.stats(),
        });
    }

    setupStreaming() {
        this.chunkRenderer = new OpenWorldChunkRenderer({
            scene: this.scene,
            collisionScope: this.collisionScope,
            navigationGrid: this.navigationGrid,
            environment: this.environment,
            manifest: this.manifest,
            eventBus: this.context.eventBus,
        });
        const loader = new ChunkLoader({ factory: this.chunkRenderer, eventBus: this.context.eventBus });
        const unloader = new ChunkUnloader({ eventBus: this.context.eventBus });
        const metadata = this.manifest.serialize().metadata;
        this.chunkManager = new ChunkManager({
            manifest: this.manifest,
            partition: this.partition,
            loader,
            unloader,
            eventBus: this.context.eventBus,
            activeRadius: metadata.activeRadius,
            preloadRadius: metadata.preloadRadius,
            maxLoadedChunks: metadata.maxLoadedChunks,
            concurrency: this.context.services.performanceProfile.tier === 'performance' ? 1 : 2,
        });
    }

    registerWorldInteractions() {
        this.world.cabinets.forEach((cabinet) => {
            const game = findGameCatalogEntry(cabinet.gameId);
            if (!game?.available) return;
            const collider = this.collisionScope.get(cabinet.id);
            this.interactionScope.register({
                id: cabinet.id,
                position: cabinet.interaction,
                radius: cabinet.interaction.radius,
                minimumFacing: cabinet.minimumFacing,
                label: game?.available ? `اجرای ${game.title}` : game?.title ?? 'دستگاه آرکید',
                hint: game?.available ? 'ENTER · شروع بازی' : `در فاز ${game?.phase ?? 'بعدی'} فعال می‌شود`,
                priority: game?.id === 'tetris' ? 2 : 1,
                occluderId: collider?.id ?? null,
                metadata: { cabinet, game },
                action: async () => {
                    if (!game) return false;
                    if (!game.available) {
                        this.context.app.shell.toast(`${game.title} هنوز فعال نیست.`, 'info');
                        return false;
                    }
                    if (game.id === 'open-world') {
                        this.context.app.shell.toast('هم‌اکنون در Open World هستی.', 'success');
                        return true;
                    }
                    if (game.id === BOSS_ARENA_ID) {
                        if (this.worldChallengeLocked()) return false;
                        this.savePoints.save({ reason: 'combat-entrance' });
                        await this.context.app.launchGame(game.id, { source: 'combat-entrance', cabinetId: cabinet.id });
                        return true;
                    }
                    await this.context.app.launchGame(game.id, { source: 'arcade-cabinet', cabinetId: cabinet.id });
                    return true;
                },
            });
        });

        this.manifest.savePoints.forEach((point) => {
            this.interactionScope.register({
                id: `world-${point.id}`,
                position: point.position,
                radius: 2.6,
                label: `ذخیره در ${point.label}`,
                hint: 'ENTER · ذخیره و فعال‌سازی سفر سریع',
                priority: 3,
                metadata: { kind: 'save-point', point },
                action: () => {
                    const outcome = applySavePoint({
                        challenge: this.routeChallenge, pointId: point.id,
                        save: id => this.savePoints.activate(id),
                    });
                    if (outcome.ranked) {
                        this.context.app.shell.toast(outcome.accepted
                            ? `مقصد «${point.label}» ثبت شد.`
                            : 'این نقطه مقصد فعلی چالش نیست.',
                        outcome.accepted ? 'success' : 'info');
                    } else {
                        this.context.app.shell.toast(`${point.label} فعال و بازی ذخیره شد.`, 'success');
                    }
                    return outcome.accepted;
                },
            });
        });
    }

    mountUi() {
        const host = this.context.root?.querySelector('[data-game-hud-host]');
        const promptHost = this.context.root?.querySelector('[data-game-prompt-host]') ?? host;
        const overlayHost = this.context.root?.querySelector('[data-game-overlay-host]') ?? host;
        this.interactionPrompt = new InteractionPrompt({
            host: promptHost,
            eventBus: this.context.eventBus,
            animation: this.context.animation,
        });
        this.interactionPrompt.mount();
        this.hud = new OpenWorldHud({
            host,
            overlayHost,
            manifest: this.manifest,
            discovery: this.discovery,
            onFastTravel: (point) => this.fastTravel(point),
            onMapClosed: () => this.setMapOpen(false),
        });
        this.hud.mount();
    }

    /** No persisted progression, teleport, quick-save, or map access during a ranked run. */
    worldChallengeLocked() {
        return worldChallengeLocked(this.routeChallenge);
    }

    async fastTravel(point) {
        if (this.worldChallengeLocked()) {
            this.context.app.shell.toast('سفر سریع در چالش رقابتی مجاز نیست.', 'info');
            return false;
        }
        if (!this.discovery.isSavePointUnlocked(point.id)) return false;
        const target = safeCafeTravelPosition(point.position, this.navigationGrid, this.manifest.spawn);
        await this.chunkManager.ensureAround(target);
        this.characterManager.setPosition(target);
        this.updateStreaming(true);
        this.focusCharacter({ close: true, follow: true });
        this.savePoints.lastSavePointId = point.id;
        this.savePoints.save({ reason: 'fast-travel' });
        this.context.app.shell.toast(`سفر سریع به ${point.label}`, 'success');
        return true;
    }

    buildSaveState() {
        const position = this.characterManager?.position?.() ?? this.manifest.spawn;
        return {
            worldId: this.manifest.id,
            worldVersion: this.manifest.version,
            characterId: this.characterManager?.activeRecord?.id ?? null,
            position: { x: position.x, y: position.y ?? 0, z: position.z },
            currentChunkId: this.currentChunk?.id ?? null,
            currentDistrictId: this.currentDistrict?.id ?? null,
            discovery: this.discovery.export(),
            finds: this.finds.snapshot(),
        };
    }

    async restoreSession({ keepCharacter = false } = {}) {
        if (this.sessionRestored) return;
        this.sessionRestored = true;
        const state = this.savePoints.restore();
        if (state) this.finds.restore(state.finds);
        if (!state) {
            this.characterManager.setPosition(this.manifest.spawn);
            return;
        }
        if (!keepCharacter && state.characterId && this.characterManager.characters.some((record) => String(record.id) === String(state.characterId))) {
            await this.characterManager.select(state.characterId).catch(() => undefined);
        }
        const { legacyLayout, requested } = cafeRestorePlan(state, this.manifest);
        reconcileCafeDiscovery(this.discovery, this.manifest, { legacyLayout });
        const target = safeCafeTravelPosition(requested, this.navigationGrid, this.manifest.spawn);
        await this.chunkManager.ensureAround(target);
        this.characterManager.setPosition(target);
        this.updateStreaming(true);
    }

    updateInteraction(input) {
        const sessionIsPlaying = this.context?.app?.sessionState === 'playing' && !this.mapOpen;
        if (!sessionIsPlaying) {
            this.context?.services.interaction.clearActor(this.interactionActorId);
            return;
        }
        this.context.services.interaction.updateActor({
            actorId: this.interactionActorId,
            position: this.characterManager.position(),
            forward: this.characterManager.forward(),
        });
        if (input.interact) {
            this.context.services.interaction
                .interact(this.interactionActorId, { game: this })
                .catch((error) => this.context.app.shell.toast(error.message, 'error'));
        }
    }

    updateStreaming(force = false) {
        if (!this.characterManager || !this.chunkManager) return;
        const position = this.characterManager.position();
        const moved = Math.hypot(position.x - this.lastStreamingUpdate.x, position.z - this.lastStreamingUpdate.z);
        if (!force && moved < 2.5) return;
        this.lastStreamingUpdate = { x: position.x, z: position.z };
        this.chunkManager.update(position);
        const chunk = this.partition.chunkAt(position);
        if (chunk?.id !== this.currentChunk?.id) {
            const previousDistrict = this.currentDistrict?.id;
            this.currentChunk = chunk;
            this.currentDistrict = chunk ? this.manifest.district(chunk.districtId) : null;
            if (chunk) {
                const newlyDiscovered = this.discovery.discoverChunk(chunk.id);
                if (newlyDiscovered) this.context.eventBus.emit('world:chunk-discovered', { chunk });
                if (this.context.app.sessionState === 'playing' && previousDistrict && previousDistrict !== this.currentDistrict?.id) {
                    this.context.app.shell.toast(`ورود به ${this.currentDistrict.label}`, 'info');
                }
            }
        }
    }

    bindCameraControls() {
        this.cameraToggleButton = document.querySelector('[data-camera-toggle]');
        this.cameraResetButton = document.querySelector('[data-camera-reset]');
        this.cameraToggleButton?.addEventListener('click', this.onCameraToggle);
        this.cameraResetButton?.addEventListener('click', this.onCameraReset);
        globalThis.addEventListener('keydown', this.onKeyboardShortcut);
        this.unsubscribeCharacterSelected = this.context.eventBus.on('character:selected', ({ record }) => {
            this.currentCharacterLabel = this.shortCharacterName(record);
            this.updateCameraButtons(this.cameraController.mode);
            requestAnimationFrame(() => {
                if (this.cameraController?.mode === 'FOLLOW') this.focusCharacter({ close: true });
            });
        });
    }

    onCameraToggle() { this.toggleCamera(); }
    onCameraReset() { this.focusCharacter({ close: true }); }

    onKeyboardShortcut(event) {
        if (this.context?.app?.sessionState !== 'playing') return;
        const target = event.target;
        const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target?.isContentEditable;
        if (isTyping || event.repeat) return;
        const key = event.key.toLowerCase();
        if (key === 'f') this.toggleCamera();
        if (key === 'r') this.focusCharacter({ close: true });
    }

    toggleCamera() {
        const mode = this.cameraController.toggle(this.characterManager.focusPoint());
        this.pixelRenderer?.setMode(mode, this.characterManager.position(), { immediate: false });
        this.updateCameraButtons(mode);
        this.context.eventBus.emit('camera:mode', mode);
    }

    focusCharacter({ close = true, follow = true } = {}) {
        const mode = this.cameraController.focus(this.characterManager.focusPoint(), { close, follow });
        this.pixelRenderer?.setMode(mode, this.characterManager.position(), { immediate: close });
        this.updateCameraButtons(mode);
        this.context.eventBus.emit('camera:mode', mode);
    }

    shortCharacterName(record) {
        const parts = String(record?.name ?? record?.slug ?? 'کاراکتر').split('/').map((part) => part.trim()).filter(Boolean);
        return parts[1] ?? parts[0] ?? 'کاراکتر';
    }

    updateCameraButtons(mode) {
        if (!this.cameraToggleButton) return;
        this.cameraToggleButton.textContent = mode === 'FOLLOW' ? 'نمای کامل · F' : `دنبال‌کردن ${this.currentCharacterLabel} · F`;
    }

    setMapOpen(open) {
        if (open && this.worldChallengeLocked()) {
            this.hud?.closeMap();
            return;
        }
        if (this.mapOpen === open) return;
        this.mapOpen = open;
        this.context.root.dataset.touchMapOpen = String(open);
        this.context.input.clearTouch();
    }

    fixedUpdate(deltaTime, input) {
        if (input.toggleMap && !this.worldChallengeLocked()) this.hud.toggleMap();
        this.setMapOpen(this.hud?.isMapOpen() ?? this.mapOpen);
        if (input.quickSave && !this.worldChallengeLocked()
            && this.context?.app?.sessionState === 'playing') {
            this.savePoints.save({ reason: 'quick-save' });
            this.context.app.shell.toast('پیشرفت Open World ذخیره شد.', 'success');
        }
        const basis = this.cameraController.movementBasis();
        const gameplayInput = this.context?.app?.sessionState === 'playing' && this.context.root.dataset.sidebarState !== 'expanded' && !this.mapOpen ? input : {};
        this.characterManager.update(deltaTime, gameplayInput, basis);
        emitHeliaContact(this.context, 'open-world', this.characterManager.activeEntity,
            this.characterManager.activeEntity?.grounded, gameplayInput === input);
        if (this.pishi && this.context.app.sessionState === 'playing' && !this.mapOpen) {
            const active = this.characterManager.activeEntity;
            if (active?.character.slug === 'helia') {
                const position = active.group.position;
                this.rabbit ??= new GroundCompanion(this.navigationGrid, this.manifest.spawn, position);
                this.rabbit.previousRenderPose = this.rabbit.position;
                this.rabbit.step(deltaTime, position, active.lastMoveDirection);
            } else {
                this.rabbit = null;
            }
            const darya = this.daryaEntity();
            this.pishi.step(deltaTime, darya?.group.position, darya?.lastMoveDirection);
        }
        if (gameplayInput !== input || this.mapOpen) {
            // Paused/map interactions do not accrue ranked movement time.
        } else {
            this.routeChallenge?.tick(deltaTime);
        }
        this.abilityHud?.update(this.characterManager.activeEntity);
        this.actionHud?.update(this.characterManager.activeEntity);
        this.updateInteraction(gameplayInput);
        this.updateStreaming();
        if (this.context.app.sessionState === 'playing' && !this.worldChallengeLocked()) {
            const collected = this.finds.collect(this.characterManager.position(), this.chunkManager.loaded);
            if (collected.length) {
                this.savePoints.save({ reason: 'exploration-find' });
                for (const find of collected) this.context.eventBus.emit('world:find-collected', {
                    find, total: this.finds.count(), localOnly: true,
                });
                this.context.app.shell.toast('یافتهٔ اکتشافی ثبت شد؛ فقط در همین دستگاه.', 'success');
            }
        }
        this.world.update(deltaTime);
        this.environment.update(deltaTime, this.characterManager.position());
        this.chunkManager.loaded.forEach((record) => record.handle?.update?.(deltaTime));
    }

    update(deltaTime) {
        this.cameraController.update(this.characterManager.focusPoint(), deltaTime);
        this.world.updateCameraVisibility(this.camera);
        // HUD DOM, minimap and studio summaries are presentation only.
        // Do not throttle fixedUpdate(), collision, scoring or renderScene().
        if (!this.uiFrameBudget.shouldRefresh(deltaTime)) return;
        const position = this.characterManager.position();
        const chunkStats = this.chunkManager.stats();
        const activeChunkIds = this.chunkManager.activeChunkIds();
        this.hud.update({
            position,
            forward: this.characterManager.forward(),
            chunkStats,
            aiStats: this.aiBudget.stats(),
            district: this.currentDistrict,
            target: this.context.services.interaction.active(this.interactionActorId),
            activeChunkIds,
            findsCount: this.finds.count(),
        });
        this.context.eventBus.emit('studio:frame', {
            state: this.characterManager.state(),
            speed: this.characterManager.speed(),
            position,
            cameraMode: this.cameraController?.mode ?? 'OVERVIEW',
            chunkStats,
            aiStats: this.aiBudget.stats(),
            pixelRatio: this.pixelRatio,
        });
    }

    daryaEntity() {
        const manager = this.characterManager;
        if (manager.activeEntity?.character.slug === 'darya') return manager.activeEntity;
        for (const entity of manager.entities.values()) {
            if (entity.character.slug === 'darya') return entity;
        }
        return undefined;
    }

    render(alpha = 1, deltaTime = 0) {
        const rendered = this.renderScene({ phase: 'frame', strict: true, alpha, deltaTime });
        if (rendered && this.backgroundHydrationPending && this.context.app.sessionState === 'playing') {
            this.backgroundHydrationPending = false;
            this.characterManager.startBackgroundHydration();
            this.pishiLoad = new AbortController();
            const { signal } = this.pishiLoad;
            this.pishi = new PishiCompanion(this.navigationGrid, this.manifest.spawn, this.daryaEntity()?.group.position);
            void this.pishi.load(signal).catch(error => {
                if (!signal.aborted) console.warn('[Open World] Pishi art unavailable.', error);
            });
        }
        return rendered;
    }

    renderScene({ phase = 'frame', strict = true, alpha = 1, deltaTime = 0 } = {}) {
        if (!this.context?.renderer || !this.pixelRenderer) return false;
        try {
            const activeChunkIds = this.chunkManager?.activeChunkIds() ?? [];
            const rendered = this.pixelRenderer.render({
                characterManager: this.characterManager,
                pishi: this.pishi?.avatar,
                rabbit: this.characterManager.activeEntity?.character.slug === 'helia' ? this.rabbit : null,
                loadedChunks: this.chunkManager?.loaded ?? new Map(),
                activeChunkIds,
                discovery: this.discovery,
                finds: this.finds,
                environmentPractice: !this.worldChallengeLocked(),
                deltaTime,
                alpha,
            });
            if (!rendered) return false;
            this.renderFailureCount = 0;
            this.context.container.dataset.openWorldRenderState = 'ready';
            if (!this.firstFrameRendered) {
                this.firstFrameRendered = true;
                this.context.eventBus.emit('world:first-frame-rendered', {
                    phase,
                    scene: this.world?.renderStats?.() ?? { backend: 'canvas2d-pixel' },
                    renderer: this.context.renderer.dimensions(),
                });
            }
            return true;
        } catch (error) {
            this.renderFailureCount += 1;
            this.context.container.dataset.openWorldRenderState = 'error';
            this.context.eventBus.emit('world:render-failed', { phase, count: this.renderFailureCount, error });
            if (strict) throw error;
            console.warn(`[Open World] ${phase} pixel frame could not be rendered yet.`, error);
            return false;
        }
    }

    resize({ reframe = true } = {}) {
        if (!this.context?.renderer || !this.cameraController) return { width: 1, height: 1 };
        const profile = this.context.renderer.quality;
        this.pixelRenderer?.cafe.setQuality(profile?.quality);
        const { width, height, logicalWidth } = this.context.renderer.resizeSmooth();
        const nextRatio = logicalWidth / width;
        if (nextRatio !== this.pixelRatio) {
            this.pixelRatio = nextRatio;
            this.context.eventBus.emit('studio:quality', { pixelRatio: this.pixelRatio, label: profile?.quality.toUpperCase() });
        }
        this.cameraController.resize(width, height);
        this.pixelRenderer?.resize();
        this.hud?.worldMap.setQuality(profile);

        if (reframe) {
            const mode = this.cameraController?.mode ?? 'OVERVIEW';
            if (mode === 'FOLLOW' && this.characterManager) this.focusCharacter({ close: true });
            else {
                this.cameraController.overview({ immediate: true });
                this.pixelRenderer?.setMode('OVERVIEW', this.manifest.spawn, { immediate: true });
            }
        }

        return { width, height };
    }

    async exit() {
        this.uiFrameBudget.reset();
        this.pishiLoad?.abort();
        this.pishi = null;
        this.rabbit = null;
        this.routeChallenge?.stop();
        this.setMapOpen(false);
        this.abilityHud?.dispose();
        this.actionHud?.dispose();
        this.savePoints?.save({ reason: 'exit' });
        this.unsubscribeCharacterSelected?.();
        this.cameraToggleButton?.removeEventListener('click', this.onCameraToggle);
        this.cameraResetButton?.removeEventListener('click', this.onCameraReset);
        globalThis.removeEventListener('keydown', this.onKeyboardShortcut);
        this.interactionPrompt?.dispose();
        this.hud?.dispose();
        await this.chunkManager?.dispose();
        this.chunkRenderer?.dispose();
        this.aiBudget.clear();
        this.cameraController?.dispose();
        this.pixelRenderer?.dispose();
        this.characterManager?.dispose();
        this.environment?.dispose();
        this.world?.dispose();
        this.interactionScope?.dispose();
        this.collisionScope?.dispose();
        this.navigationScope?.dispose();
        this.scene?.clear();
    }
}
