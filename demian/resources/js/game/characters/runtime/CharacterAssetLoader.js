import CharacterImage, { browserImages } from './CharacterImage.js';
import { CHARACTER_ASSET_TIMEOUT_MS, orderedSpriteVariants } from './CharacterRuntimePolicy.js';
import { BUILTIN_CHARACTER_SLUGS, builtinCharacterAssetPair, characterSpriteRevisionUrl } from '../CharacterVisualContract.js';

const BUILTIN_SLUGS = new Set(BUILTIN_CHARACTER_SLUGS);

export default class CharacterAssetLoader {
    constructor({ visualService = null, activeVariant = 'lite', textureLoader = browserImages,
        fetcher = globalThis.fetch?.bind(globalThis), timeoutMs = CHARACTER_ASSET_TIMEOUT_MS } = {}) {
        this.visualService = visualService;
        this.runtimeVariants = { active: activeVariant };
        this.textureLoader = textureLoader;
        this.assetPromises = new Map();
        this.fetcher = fetcher;
        this.timeoutMs = timeoutMs;
    }
    characterAssetPairs(record, preferredVariant = this.runtimeVariants.active) {
        if (!BUILTIN_SLUGS.has(record?.slug)) return [];
        return orderedSpriteVariants(preferredVariant).map(variant => builtinCharacterAssetPair(record.slug, variant));
    }

    createFallbackCharacterAssets(record) {
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 64;
        const context = canvas.getContext('2d');
        const accent = '#a78bfa';

        context.imageSmoothingEnabled = false;
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = 'rgba(0, 0, 0, 0.28)';
        context.fillRect(10, 59, 28, 3);
        context.fillStyle = accent;
        context.fillRect(14, 31, 20, 22);
        context.fillStyle = '#202020';
        context.fillRect(15, 50, 8, 10);
        context.fillRect(27, 50, 8, 10);
        context.fillStyle = '#d89b6e';
        context.fillRect(14, 15, 20, 18);
        context.fillStyle = '#191716';
        context.fillRect(12, 11, 24, 9);
        context.fillRect(13, 8, 20, 6);

        context.fillStyle = '#f8fafc';
        context.fillRect(28, 21, 3, 3);
        context.fillStyle = accent;
        context.fillRect(11, 35, 4, 12);
        context.fillRect(34, 35, 4, 12);

        const texture = new CharacterImage(canvas);
        const frame = Object.freeze({ x: 0, y: 0, w: 48, h: 64 });
        const animation = Object.freeze({ frames: Object.freeze(['fallback']), fps: 1, loop: true });
        const atlas = Object.freeze({
            meta: Object.freeze({ size: Object.freeze({ w: 48, h: 64 }), generatedFallback: true }),
            pivot: Object.freeze({ x: 0.5, y: 0.95 }),
            display: Object.freeze({ worldWidth: 3.75, worldHeight: 3.75 }),
            render: Object.freeze({ referenceBodyWidthRatio: 0.68, referenceBodyHeightRatio: 0.86 }),
            frames: Object.freeze({ fallback: frame }),
            animations: Object.freeze({
                idle: animation,
                walk: animation,
                run: animation,
                jump: animation,
                win: animation,
            }),
            fallbacks: Object.freeze({
                breathe: 'idle', blink: 'idle', ready: 'idle', tiptoe: 'walk',
                sprint: 'run', skid: 'run', turn: 'walk', takeoff: 'jump',
                hop: 'jump', fall: 'jump', land: 'jump', slide: 'run',
                celebrate: 'win', salute: 'win', hover: 'jump', guitar: 'win',
                guitar_loop: 'win', dance: 'win', wave: 'win', pose: 'win',
                sleep: 'idle', taunt: 'win', dodge: 'run', crouch: 'idle',
                laugh: 'win', spin: 'win', dash: 'run',
            }),
        });

        return { texture, atlas, spriteUrl: null, atlasUrl: null, fallback: true };
    }

    async loadCharacterAssets(record, {
        preferredVariant = this.runtimeVariants.active, background = false,
    } = {}) {
        if (this.visualService && BUILTIN_SLUGS.has(record.slug)) {
            const pack = await this.visualService.loadPack(record.slug, preferredVariant, { background });
            const texture = new CharacterImage(pack.image);
            return { texture, atlas: pack.atlas, spriteUrl: pack.spriteUrl,
                atlasUrl: pack.atlasUrl, variant: pack.variant };
        }
        const failures = [];

        for (const pair of this.characterAssetPairs(record, preferredVariant)) {
            try {
                const key = `${pair.atlasUrl}::${pair.spriteUrl}`;
                let pending = this.assetPromises.get(key);
                if (!pending) {
                    pending = this.loadAssetPair(pair);
                    this.assetPromises.set(key, pending);
                }
                try {
                    const assets = await pending;
                    return { ...assets, texture: new CharacterImage(assets.texture.image) };
                } finally {
                    if (this.assetPromises.get(key) === pending) {
                        this.assetPromises.delete(key);
                    }
                }
            } catch (error) {
                failures.push(error);
                console.warn('Character asset pair failed; trying fallback.', {
                    slug: record.slug,
                    spriteUrl: pair.spriteUrl,
                    atlasUrl: pair.atlasUrl,
                    error,
                });
            }
        }

        const reason = failures.at(-1)?.message ?? 'unknown asset error';
        throw new Error(`Character assets could not be loaded for ${record.slug}: ${reason}`);
    }

    async loadAssetPair(pair) {
        const atlas = await this.loadJson(pair.atlasUrl);
        if (atlas?.meta?.artIntegrity === 'invalid') {
            throw new Error(`Character art failed integrity validation (${pair.atlasUrl})`);
        }
        const atlasImage = atlas?.meta?.image;
        const imageUrl = atlasImage
            ? new URL(atlasImage, pair.atlasUrl).toString()
            : pair.spriteUrl;
        const spriteUrl = characterSpriteRevisionUrl(imageUrl, atlas);
        const texture = await this.loadTexture(spriteUrl);
        return { texture, atlas, spriteUrl, atlasUrl: pair.atlasUrl, variant: pair.variant };
    }

    async loadJson(url) {
        const controller = new AbortController();
        const timeout = globalThis.setTimeout(() => controller.abort(), this.timeoutMs);
        try {
            const response = await this.fetcher(url, {
                cache: 'no-cache',
                headers: { Accept: 'application/json' },
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new Error(`Atlas load failed: ${response.status} (${url})`);
            }

            return await response.json();
        } catch (error) {
            if (error?.name === 'AbortError') {
                throw new Error(`Atlas load timed out (${url})`);
            }
            throw error;
        } finally {
            globalThis.clearTimeout(timeout);
        }
    }

    loadTexture(url) {
        return new Promise((resolve, reject) => {
            let settled = false;
            const finish = (callback, value) => {
                if (settled) return;
                settled = true;
                globalThis.clearTimeout(timeout);
                callback(value);
            };
            const timeout = globalThis.setTimeout(
                () => finish(reject, new Error(`Sprite Sheet load timed out (${url})`)),
                this.timeoutMs
            );

            this.textureLoader.load(
                url,
                (texture) => {
                    if (settled) {
                        texture.dispose();
                        return;
                    }
                    finish(resolve, texture);
                },
                undefined,
                () => finish(reject, new Error(`Sprite Sheet load failed (${url})`))
            );
        });
    }

    dispose() {
        this.assetPromises.clear();
    }
}
