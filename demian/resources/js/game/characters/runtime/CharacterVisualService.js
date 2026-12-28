import { compactWorldTransfer, runnerHeadTexture } from './StartupTransfer.js';
import { classicSubjectArt, classicSubjectEnabled, subjectTexture } from '../ClassicSubject.js';
import { bindClassicFrames, hasClassicPainter } from '../ClassicFrames.js';
import CanvasCharacterAvatar from '../CanvasCharacterAvatar.js';
import CanvasAvatarHydrator from './CanvasAvatarHydrator.js';
import { bindContours, bindWorldArt, bindFaceArt, starlightAsset, starlightFiles, classicEnabled, fetchEntryArt, loadWorldArt, startupMotionPath, useStarlight } from '../HeliaStarlight.js';
import { assertHeliaSheet, heliaReference, HELIA_RUNNER_IMAGE_REVISION } from './HeliaReference.js';
import { fetchPracticeAtlas, practiceAtlasPin } from './PracticeAtlas.js';
import {
    BUILTIN_CHARACTER_SLUGS,
    assertPlayableHumanAtlas,
    DEFAULT_ACTIVE_SLUG,
    builtinCharacterAssetPair,
    dinoRunCharacterFiles, isDaryaArtPreview,
    normalizeSpriteVariant,
    characterSpriteRevisionUrl,
    resolveCharacterAssetUrl,
} from '../CharacterVisualContract.js';
import { characterManifestEntry, HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW, heliaProfileRevision } from '../manifests/CharacterManifestRegistry.js';
import { orderedSpriteVariants, characterRuntimeVariants, CHARACTER_ASSET_TIMEOUT_MS } from './CharacterRuntimePolicy.js';
import {
    SpriteLoadGate, spriteCacheBudgetBytes, cachedSpriteBytes, trimSpriteCache,
} from './SpriteMemoryPolicy.js';
import { optionalAssetPolicy, limitedStartupBandwidth, abortedError, isAborted, isTransientAssetError, withTransientRetry } from './MobileNetworkPolicy.js';

const STORAGE_KEY = 'demian.character.slug.v1';
const LOAD_TIMEOUT_MS = CHARACTER_ASSET_TIMEOUT_MS;
function safeStorage() {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
}

function readStoredSlug(storage) {
    try {
        const value = storage?.getItem?.(STORAGE_KEY);
        if (BUILTIN_CHARACTER_SLUGS.includes(value)) return value;
        if (value != null) storage?.removeItem?.(STORAGE_KEY);
        return null;
    } catch {
        return null;
    }
}

export default class CharacterVisualService {
    constructor({ eventBus, performanceProfile = null, storage = safeStorage(), initialSlug, diagnosticsEnabled = false } = {}) {
        this.eventBus = eventBus;
        this.performanceProfile = performanceProfile;
        this.diagnosticsEnabled = diagnosticsEnabled === true;
        this.storage = storage;
        this.activeSlug = readStoredSlug(storage)
            ?? (BUILTIN_CHARACTER_SLUGS.includes(initialSlug) ? initialSlug : DEFAULT_ACTIVE_SLUG);
        this.packPromises = new Map();
        this.pendingLoadMeta = new Map();
        this.packCache = new Map();
        this.failedPairs = new Map();
        this.controllers = new Set();
        this.disposed = false;
        this.cacheBudgetBytes = spriteCacheBudgetBytes(performanceProfile);
        this.loadGate = new SpriteLoadGate(performanceProfile?.tier === 'performance' ? 1 : 2);
        this.counters = { hits: 0, misses: 0, fallbacks: 0, evictions: 0,
            failedPairs: 0, transientRetries: 0, backgroundCancelled: 0 };
        this.unsubscribe = [];
        this.canvasHydrator = new CanvasAvatarHydrator({ service: this, eventBus });
        this.onOnline = () => this.clearTransientFailures();
        globalThis.window?.addEventListener?.('online', this.onOnline);

        if (eventBus?.on) {
            this.unsubscribe.push(eventBus.on('character:selected', ({ record } = {}) => {
                this.setActiveSlug(record?.slug);
            }));
            this.unsubscribe.push(eventBus.on('characters:changed', (characters = []) => {
                const active = characters.find((character) => character?.is_active);
                if (active?.slug) this.setActiveSlug(active.slug);
            }));
            // The previous game has disposed its renderers before this event.
            // Keep only the selected character's hot pack after leaving Open World.
            this.unsubscribe.push(eventBus.on('game:launched', ({ gameId } = {}) => {
                if (gameId && gameId !== 'open-world') this.releaseInactivePacks();
            }));
            // Stop optional network traffic as soon as navigation away begins,
            // rather than waiting until the next game's assets are ready.
            this.unsubscribe.push(eventBus.on('game:loading', ({ gameId } = {}) => {
                if (gameId) this.cancelBackgroundLoads();
            }));
        }
    }

    setActiveSlug(slug) {
        const normalized = String(slug ?? '').trim().toLowerCase();
        if (!BUILTIN_CHARACTER_SLUGS.includes(normalized)) return this.activeSlug;
        this.activeSlug = normalized;
        try {
            this.storage?.setItem?.(STORAGE_KEY, normalized);
        } catch {}
        return this.activeSlug;
    }

    rosterSlugs() {
        return [
            this.activeSlug,
            ...BUILTIN_CHARACTER_SLUGS.filter((slug) => slug !== this.activeSlug),
        ];
    }

    resolveSlug(actorId, { player = false, index = 0 } = {}) {
        const normalizedId = String(actorId ?? '').trim().toLowerCase();
        if (BUILTIN_CHARACTER_SLUGS.includes(normalizedId)) return normalizedId;
        if (player) return this.activeSlug;
        const roster = this.rosterSlugs().slice(1);
        return roster[Math.abs(Number(index) || 0) % Math.max(roster.length, 1)] ?? this.activeSlug;
    }

    prefersDetail(slug) {
        return (slug === 'helia' || Boolean(characterManifestEntry(slug)?.animationContract)) && this.quality === 'high'
            && this.performanceProfile?.tier !== 'performance'
            && this.performanceProfile?.maxTextureSize >= 4096
            && optionalAssetPolicy().reason === 'normal';
    }

    openingVariant(slug = this.activeSlug) {
        if (this.prefersDetail(slug)) {
            if (!this.packCache.has(slug + ':detail') && (slug !== 'helia' || useStarlight(characterManifestEntry(slug).artRevision))
                && limitedStartupBandwidth()) return 'lite';
            return 'detail';
        }
        return characterManifestEntry(slug)?.minimumGameplayVariant ?? 'lite';
    }

    runtimeVariant({ player = false, slug = this.activeSlug } = {}) {
        const variants = characterRuntimeVariants(this.performanceProfile);
        if (player && this.prefersDetail(slug)) return 'detail';
        const minimum = characterManifestEntry(slug)?.minimumGameplayVariant;
        if (minimum && (!player || variants.active === 'lite')) return minimum;
        if (player && (this.quality === 'performance' || optionalAssetPolicy().deferBackground)) return minimum ?? 'lite';
        if (player && variants.active === 'detail' && (this.quality === 'balanced'
            || this.performanceProfile?.maxTextureSize < 4096 || optionalAssetPolicy().reason === 'limited-3g')) return 'runtime';
        const preview = globalThis.document?.querySelector?.('meta[name="demian-helia-preview"]')?.content;
        if (player && slug === 'helia' && variants.active === 'lite' && ['16.2', '16.3', '16.4', '16.5', '16.6', HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(preview)) {
            return 'runtime';
        }
        if (player && slug === 'darya' && variants.active === 'lite' && isDaryaArtPreview()) return 'runtime';
        return player ? variants.active : variants.npc;
    }

    async loadPack(slug, preferredVariant = this.runtimeVariant({ player: true, slug }),
        { background = false, speculative = false, sideView = false } = {}) {
        if (this.disposed) throw new Error('Sprite service disposed');
        const normalizedSlug = BUILTIN_CHARACTER_SLUGS.includes(slug) ? slug : this.activeSlug;
        const registration = characterManifestEntry(normalizedSlug);
        const minimum = registration?.minimumGameplayVariant;
        // A downloaded offline pack deliberately contains the small lite art.
        // Prefer it immediately when disconnected instead of retrying uncached
        // high-resolution PNGs and delaying an offline gameplay launch.
        const connection = globalThis.navigator?.connection;
        const economicalNetwork = globalThis.navigator?.onLine === false
            || connection?.saveData === true
            || ['2g', 'slow-2g'].includes(connection?.effectiveType);
        // An explicit Save-Data / 2G preference should never fetch the large
        // player detail atlas before the lightweight fully playable variant.
        // Menu speculation must never cascade through multiple large artwork
        // variants: the explicit game launch retains the normal fallback chain.
        const requested = normalizeSpriteVariant(preferredVariant);
        const first = economicalNetwork || (minimum && ['lite', 'compact'].includes(requested))
            ? minimum ?? 'lite' : requested;
        const candidates = orderedSpriteVariants(first)
            .filter(variant => !minimum || !['lite', 'compact'].includes(variant));
        const dedicatedRunner = sideView && dinoRunCharacterFiles(normalizedSlug);
        if (dedicatedRunner) candidates.unshift('runner');
        const requiresRunner = sideView && registration?.animationContract;
        const variants = speculative || requiresRunner ? candidates.slice(0, 1) : candidates;
        let lastError = null;

        for (const variant of variants) {
            const entry = normalizedSlug === 'helia' && variant === 'lite' && !sideView
                && useStarlight(registration.artRevision)
                && compactWorldTransfer({
                    background,
                    slowStart: this.quality === 'high' && optionalAssetPolicy().reason === 'normal' && limitedStartupBandwidth(),
                });
            const key = `${normalizedSlug}:${entry ? 'entry' : variant}`;
            const failure = this.failedPairs.get(key);
            if (failure && failure.retryAfter > Date.now()) { lastError = failure.error; continue; }
            if (this.packCache.has(key)) {
                const pack = this.packCache.get(key);
                this.packCache.delete(key);
                this.packCache.set(key, pack);
                this.counters.hits++;
                this.failedPairs.delete(key);
                return pack;
            }

            let pending = this.packPromises.get(key);
            let meta = this.pendingLoadMeta.get(key);
            // A foreground request joining an optional preload must make the
            // shared download critical, preventing a scene-change abort.
            if (pending && !background && meta) {
                meta.background = false;
                meta.speculative = false;
            }
            // Never attach a new foreground request to an already cancelled task.
            if (pending && meta?.controller.signal.aborted) pending = null;
            if (!pending) {
                this.counters.misses++;
                const controller = new AbortController();
                meta = { controller, background, speculative: background && speculative };
                pending = this.loadGate.run(() => withTransientRetry(
                    () => this.loadPair(normalizedSlug, variant, {
                        signal: controller.signal, background: meta.background, startup: entry,
                    }),
                    {
                        signal: controller.signal,
                        attempts: meta.speculative ? 1 : 2,
                        onRetry: () => { this.counters.transientRetries++; },
                    },
                ), { priority: () => meta.background ? 0 : 1 });
                this.packPromises.set(key, pending);
                this.pendingLoadMeta.set(key, meta);
            }
            try {
                const pack = await pending;
                if (this.disposed) throw new Error('Sprite service disposed');
                // The cancelled optional request may have finished before its
                // browser decode was interrupted: never cache that stale result.
                if (meta?.controller.signal.aborted) throw abortedError();
                this.packCache.delete(key);
                this.packCache.set(key, pack);
                this.trimPackCache();
                this.failedPairs.delete(key);
                if (variant !== variants[0]) this.counters.fallbacks++;
                return pack;
            } catch (error) {
                if (this.disposed) throw new Error('Sprite service disposed');
                if (isAborted(error, meta?.controller.signal)) throw abortedError();
                lastError = error;
                this.counters.failedPairs++;
                // A failed hint must not suppress the real launch for 30s.
                // A foreground request may promote the shared hint to critical,
                // in which case normal failure accounting still applies.
                if (!meta?.speculative) {
                    this.failedPairs.set(key, { error, retryAfter: Date.now() + 30000 });
                }
            } finally {
                if (this.packPromises.get(key) === pending) {
                    this.packPromises.delete(key);
                    this.pendingLoadMeta.delete(key);
                }
            }
        }
        throw lastError ?? new Error(`Character sprite pack could not be loaded for ${normalizedSlug}.`);
    }

    clearTransientFailures() {
        for (const [key, failure] of this.failedPairs) {
            if (isTransientAssetError(failure.error)) this.failedPairs.delete(key);
        }
    }

    get hasForegroundLoad() {
        for (const meta of this.pendingLoadMeta.values()) {
            if (!meta.background && !meta.controller.signal.aborted) return true;
        }
        return false;
    }

    cancelBackgroundLoads() {
        let cancelled = 0;
        for (const meta of this.pendingLoadMeta.values()) {
            if (!meta.background || meta.controller.signal.aborted) continue;
            meta.controller.abort();
            cancelled++;
        }
        this.counters.backgroundCancelled += cancelled;
        return cancelled;
    }

    trimPackCache() {
        const result = trimSpriteCache(this.packCache, this.cacheBudgetBytes);
        this.counters.evictions += result.evicted;
        return result;
    }

    releaseInactivePacks() {
        for (const key of [...this.packCache.keys()]) {
            if (key.startsWith(`${this.activeSlug}:`)) continue;
            this.packCache.delete(key);
            this.counters.evictions++;
        }
        this.trimPackCache();
    }

    memorySnapshot() {
        return {
            cacheBytesEstimated: cachedSpriteBytes(this.packCache),
            cacheBudgetBytes: this.cacheBudgetBytes,
            cacheEntries: this.packCache.size,
            overBudget: cachedSpriteBytes(this.packCache) > this.cacheBudgetBytes,
            inFlightPairs: this.packPromises.size,
            optionalInFlight: [...this.pendingLoadMeta.values()].filter(meta => meta.background).length,
            pendingControllers: this.controllers.size,
            loader: this.loadGate.snapshot(),
            ...this.counters,
            // Cached decoded pixels are an estimate, NOT process/GPU memory.
            evidenceType: 'decoded-image-strong-reference-estimate',
        };
    }

    async loadPair(slug, variant, { signal = null, background = false, startup = false } = {}) {
        if (this.disposed || signal?.aborted) throw abortedError();
        const runner = variant === 'runner' ? dinoRunCharacterFiles(slug) : null;
        const pair = runner ? {
            atlasUrl: resolveCharacterAssetUrl(runner.atlas),
            spriteUrl: resolveCharacterAssetUrl(runner.sprite),
        } : builtinCharacterAssetPair(slug, variant);
        const controller = new AbortController();
        const onAbort = () => controller.abort();
        signal?.addEventListener('abort', onAbort, { once: true });
        if (signal?.aborted) controller.abort();
        this.controllers.add(controller);
        let timedOut = false;
        const timeout = globalThis.setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, LOAD_TIMEOUT_MS);
        let earlyImage;
        try {
            const entry = characterManifestEntry(slug);
            // A menu warmup can be promoted by a press. Until then its world
            // contours must be interruptible without aborting a shared runner.
            const options = { runner: Boolean(runner), signal: background && !runner ? controller.signal : undefined };
            const subject = hasClassicPainter(slug) && classicSubjectEnabled(slug)
                ? classicSubjectArt(slug, options).catch(() => null) : null;
            const helia = slug === 'helia' && classicSubjectEnabled(slug)
                ? (variant === 'runner' && limitedStartupBandwidth() && optionalAssetPolicy().reason === 'normal'
                    ? runnerHeadTexture().then(turnaround => ({ turnaround }))
                    : classicSubjectArt(slug, options)).catch(() => null) : null;
            const integrity = slug === 'helia' ? heliaReference(entry.artRevision, variant) : undefined;
            // Only the pinned practice release can predict this exact sheet.
            // Never bind its pixels until the pinned motion and path checks pass.
            if (runner && integrity && practiceAtlasPin(slug, variant)
                && optionalAssetPolicy().reason === 'normal') {
                const transfer = new AbortController();
                controller.signal.addEventListener('abort', () => transfer.abort(), { once: true });
                const url = characterSpriteRevisionUrl(pair.spriteUrl, { meta: { imageRevision: HELIA_RUNNER_IMAGE_REVISION } });
                const ready = this.loadImage(url, transfer.signal, { background, variant });
                ready.catch(() => undefined);
                earlyImage = { url, ready, transfer };
            }
            const preload = startup && slug === 'helia' && variant === 'lite' && useStarlight(entry.artRevision)
                ? fetchEntryArt(controller.signal) : null;
            const transfer = integrity ? resolveCharacterAssetUrl(startupMotionPath(variant)) : pair.atlasUrl;
            let atlas = await fetchPracticeAtlas(transfer, slug, variant, controller.signal, integrity);
            if (!atlas) {
                const response = await fetch(pair.atlasUrl, {
                    integrity,
                    cache: 'no-cache',
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                });
                if (!response.ok) {
                    const error = new Error(`Atlas load failed (${response.status}) for ${slug}/${variant}.`);
                    error.status = response.status;
                    throw error;
                }
                atlas = await response.json();
            }
            if (controller.signal.aborted || this.disposed) throw abortedError();
            const registration = slug === 'helia'
                ? { ...entry, artRevision: heliaProfileRevision(entry.artRevision, variant) } : entry;
            if (slug === 'helia' && [HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(atlas?.meta?.artRevision)
                && registration.artRevision !== atlas.meta.artRevision) {
                const error = new Error('Helia Final atlas received outside its review build.');
                error.code = 'ASSET_INTEGRITY';
                throw error;
            }
            assertPlayableHumanAtlas(atlas, slug, variant, registration);
            if (atlas?.meta?.artIntegrity === 'invalid') {
                throw new Error(`Character art integrity rejected for ${slug}/${variant}.`);
            }
            // Atomic static releases may replace lite/runtime/detail PNG with
            // verified pixel-exact WebP. Accept ONLY the same expected basename and
            // this one format change; never trust arbitrary atlas URL paths.
            const expected = pair.spriteUrl.split(/[?#]/, 1)[0].split('/').pop();
            const declared = atlas?.meta?.image;
            const optimized = expected.endsWith('.png') && declared === expected.replace(/\.png$/, '.webp');
            if (declared !== expected && !optimized) {
                const error = new Error('Atlas sprite path mismatch for ' + slug + '/' + variant);
                error.code = 'ASSET_INTEGRITY';
                throw error;
            }
            if (subject) {
                const art = await subject;
                if (controller.signal.aborted || this.disposed) throw abortedError();
                if (art) {
                    try {
                        return Object.freeze({ slug, variant, ...pair, ...bindClassicFrames(atlas, art) });
                    } catch (error) {
                        console.warn('Using the baked subject atlas.', error);
                    }
                }
            }
            if (slug === 'helia' && variant !== 'runner' && useStarlight(atlas.meta.artRevision)) {
                try {
                    const presentation = await loadClassicWorld(atlas, controller.signal, startup, preload, helia).catch(error => {
                        if (!startup || controller.signal.aborted) throw error;
                        return loadWorldArt(atlas, controller.signal);
                    });
                    if (controller.signal.aborted || this.disposed) throw abortedError();
                    return Object.freeze({ slug, variant, ...pair, ...presentation });
                } catch (error) {
                    if (controller.signal.aborted || this.disposed) throw error;
                }
            }
            const spriteSource = optimized
                ? pair.spriteUrl.replace(/\.png(?=[?#]|$)/, '.webp') : pair.spriteUrl;
            const spriteUrl = characterSpriteRevisionUrl(spriteSource, atlas);
            if (earlyImage && earlyImage.url !== spriteUrl) earlyImage.transfer.abort();
            const image = await (earlyImage?.url === spriteUrl
                ? earlyImage.ready : this.loadImage(spriteUrl, controller.signal, { background, variant }));
            if (controller.signal.aborted || this.disposed) throw abortedError();
            if (integrity) assertHeliaSheet(atlas, image);
            if (slug === 'helia' && variant === 'runner' && atlas.meta.artRevision === HELIA_DIRECTIONAL_PREVIEW && classicEnabled()) {
                const art = await (helia ?? subjectTexture(slug).catch(() => null));
                if (controller.signal.aborted || this.disposed) throw abortedError();
                if (art) atlas.classicRunner = art.turnaround;
            }
            return Object.freeze({ slug, variant, atlas, image, ...pair, spriteUrl });
        } catch (error) {
            if (signal?.aborted || this.disposed) throw abortedError();
            if (timedOut) {
                const timeoutError = new Error(`Sprite download timed out for ${slug}/${variant}.`);
                timeoutError.code = 'TIMEOUT';
                throw timeoutError;
            }
            throw error;
        } finally {
            earlyImage?.transfer.abort();
            globalThis.clearTimeout(timeout);
            signal?.removeEventListener('abort', onAbort);
            this.controllers.delete(controller);
        }
    }

    loadImage(url, signal, { background = false, variant = null } = {}) {
        // Only the explicit on-device diagnosis mode measures image decoding.
        const loadingStarted = this.diagnosticsEnabled ? performance.now() : null;
        return new Promise((resolve, reject) => {
            if (typeof Image === 'undefined') {
                reject(new Error('Image loading is unavailable in this runtime.'));
                return;
            }
            const image = new Image();
            let done = false;
            const finish = (callback, value) => {
                if (done) return;
                done = true;
                signal?.removeEventListener?.('abort', onAbort);
                image.onload = null;
                image.onerror = null;
                callback(value);
            };
            const onAbort = () => {
                finish(reject, new Error(`Sprite load aborted (${url})`));
                image.src = '';
            };
            image.decoding = 'async';
            // Progressive enhancement; ignored on engines without fetchPriority.
            image.fetchPriority = background ? 'low' : 'high';
            image.onload = () => {
                const loadFinished = loadingStarted === null ? null : performance.now();
                const record = decodeMs => {
                    if (loadingStarted === null || done) return;
                    // No URL or character identity is included in the report.
                    this.eventBus?.emit('character:image-timing', {
                        variant, background, loadingMs: loadFinished - loadingStarted,
                        decodeMs, width: image.naturalWidth, height: image.naturalHeight,
                    });
                };
                if (typeof image.decode !== 'function') {
                    record(null);
                    finish(resolve, image);
                    return;
                }
                image.decode().then(() => {
                    record(loadingStarted === null ? null : performance.now() - loadFinished);
                    finish(resolve, image);
                }, () => finish(reject, new Error(`Sprite decode failed (${url})`)));
            };
            image.onerror = () => {
                const error = new Error(`Sprite load failed (${url})`);
                error.code = 'NETWORK_ERROR';
                finish(reject, error);
            };
            if (signal?.aborted) { onAbort(); return; }
            signal?.addEventListener?.('abort', onAbort, { once: true });
            image.src = url;
        });
    }

    async createCanvasAvatar(actorId, { player = false, index = 0, variant = null, background = false, sideView = false } = {}) {
        const slug = this.resolveSlug(actorId, { player, index });
        const target = variant ?? this.runtimeVariant({ player, slug });
        const options = { background };
        if (sideView) options.sideView = true;
        const boot = player && !sideView ? this.openingVariant(slug) : player ? 'lite' : target;
        const pack = await this.loadPack(slug, variant ?? boot, options);
        const avatar = new CanvasCharacterAvatar({
            slug,
            image: pack.image,
            atlas: pack.atlas,
            player,
            sideView,
        });
        if (player) avatar.followGroundTravel();
        if (player && variant === null && pack.variant !== 'runner' && target !== pack.variant) {
            this.canvasHydrator.stage(avatar, target);
        }
        return avatar;
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.canvasHydrator.dispose();
        this.loadGate.dispose();
        for (const meta of this.pendingLoadMeta.values()) meta.controller.abort();
        this.pendingLoadMeta.clear();
        for (const controller of this.controllers) controller.abort();
        this.controllers.clear();
        globalThis.window?.removeEventListener?.('online', this.onOnline);
        this.unsubscribe.forEach((callback) => callback?.());
        this.unsubscribe = [];
        this.packPromises.clear();
        this.packCache.clear();
        this.failedPairs.clear();
    }
}

async function loadClassicWorld(atlas, signal, entry, preload, subject) {
    if (!subject) return loadWorldArt(atlas, signal, entry, preload);
    const files = starlightFiles('world', entry ? 'entry' : atlas.meta.variant);
    const [paint, art] = await Promise.all([
        entry && preload ? preload : Promise.all(files.map(path => starlightAsset(path, signal))),
        subject,
    ]);
    signal.throwIfAborted();
    if (!paint || !art) return loadWorldArt(atlas, signal, entry, preload);
    const [index, image, faces, heads] = paint;
    const world = bindFaceArt(bindWorldArt(atlas, index, image), faces, heads);
    if (entry) world.meta.image = 'entry.webp';
    bindContours(world, art.data, heads, faces.anchors, art.turnaround);
    return { atlas: world, image, spriteUrl: files[1], indexUrl: files[0] };
}
