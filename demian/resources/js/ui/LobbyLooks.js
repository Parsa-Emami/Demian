import { actor, arsal, head, metrics, renderer, setLook } from '../game/characters/FeaturedLook.js';

async function decode(path) {
    const image = new Image();
    image.src = path;
    await image.decode();
    return image;
}

const storageKey = 'demian.practice.lobby.look';
let request = 0;
export function lobbyEnabled() {
    return typeof document !== 'undefined' && !!document.querySelector?.('[data-cast-entry]')
        && document.querySelector('meta[name="demian-arcade-api"]')?.content === ''
        && !document.querySelector('meta[name="practice-copy"]');
}

export function lobbyCards(records) {
    if (!records.some(row => row.slug === 'helia')) return records;
    const selected = records.some(row => row.slug === 'helia' && row.is_active) && !!actor;
    return [...records.map(row => selected && row.slug === 'helia' ? { ...row, is_active: false } : row),
        { ...arsal, is_active: selected }];
}

export async function chooseLook(slug, select) {
    const serial = ++request;
    let next, image;
    if (slug === arsal.slug) {
        [next, image] = await Promise.all([
            import('../../../tools/cast/practice/featured.mjs'),
            decode('ensemble/arsal.webp'),
            decode('ensemble/cards/arsal-face.webp'),
            decode('ensemble/cards/arsal-figure.webp'),
        ]);
        if (image.naturalWidth !== 1344 || image.naturalHeight !== 208 || !next.character)
            throw Error('تصاویر ارسل بارگذاری نشدند.');
    }
    if (serial !== request) return;
    const previous = [renderer, head];
    setLook(next, image);
    const rig = actor ? 'helia' : slug;
    try {
        if (await select(rig) === false) {
            if (serial === request) setLook(...previous);
            return;
        }
    } catch (error) {
        if (serial === request) setLook(...previous);
        throw error;
    }
    if (serial !== request) return;
    const root = document.documentElement;
    root.dataset.look = root.dataset.lookReady = slug;
    const link = document.querySelector('[data-cast-entry]');
    if (link) link.href = 'play.html?look=' + slug;
    try {
        if (actor) localStorage.setItem(storageKey, slug);
        else localStorage.removeItem(storageKey);
    } catch {}
    const url = new URL(location.href);
    if (url.searchParams.has('look') && url.searchParams.get('look') !== slug) {
        url.searchParams.set('look', slug);
        history.replaceState(history.state, '', url);
    }
    if (url.searchParams.get('measure') === '1') window.demianPreview = { look: slug, rig, metrics };
}

export async function restoreLook(visuals) {
    if (!lobbyEnabled()) return;
    const query = new URLSearchParams(location.search).get('look');
    let saved;
    try { saved = localStorage.getItem(storageKey); } catch {}
    const slug = [arsal.slug, 'helia', 'hannaneh'].includes(query) ? query
        : saved === arsal.slug ? saved : visuals.activeSlug;
    try {
        await chooseLook(slug, rig => visuals.setActiveSlug(rig));
    } catch {
        document.documentElement.dataset.lookReady = visuals.activeSlug;
    }
}
