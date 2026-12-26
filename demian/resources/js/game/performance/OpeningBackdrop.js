import cafe from '../../../game/cafe-art.json' with { type: 'json' };

export const runnerPreview = 'assets/environments/cafe-runner-v1/arcade-preview.webp';
export const cafePreview = 'assets/environments/demian-fbx/polished-v1/preview.webp?v=' + cafe.version;
const floorGames = new Set(['open-world', 'coffee-crash', 'cafe-critters', 'after-hours', 'cafe-rush']);
const textures = new Map();

function decode(url) {
    return new Promise(resolve => {
        const image = new Image();
        const finish = value => {
            clearTimeout(timer);
            image.onload = image.onerror = null;
            resolve(value);
        };
        const timer = setTimeout(() => finish(null), 12000);
        image.decoding = 'async';
        image.fetchPriority = 'high';
        image.onload = async () => {
            try {
                await image.decode?.();
                finish(image.naturalWidth && image.naturalHeight ? image : null);
            } catch { finish(null); }
        };
        image.onerror = () => finish(null);
        image.src = url;
    });
}

export function primeBackdrop(gameId) {
    const path = gameId === 'dino-run' ? runnerPreview : floorGames.has(gameId) ? cafePreview : null;
    if (!path || typeof Image !== 'function') return null;
    const url = globalThis.document?.baseURI ? new URL(path, document.baseURI).href : '/' + path;
    if (!textures.has(url)) {
        const pending = decode(url).catch(() => null).then(image => {
            if (!image) textures.delete(url);
            return image;
        });
        textures.set(url, pending);
    }
    return textures.get(url);
}

export async function awaitBackdrop(pending, remainingMs) {
    if (!pending) return;
    let timer;
    try {
        await Promise.race([pending, new Promise(resolve => { timer = setTimeout(resolve, Math.max(0, remainingMs)); })]);
    } catch {
        return;
    } finally { clearTimeout(timer); }
}
