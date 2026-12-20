export async function fetchPracticeAtlas(url, slug, variant, signal) {
    if (typeof DecompressionStream !== 'function' || globalThis.navigator?.onLine === false) return null;
    const integrity = globalThis.document?.querySelector?.(`meta[name="demian-gzip-${slug}-${variant}"]`)?.content;
    if (!/^sha256-[A-Za-z0-9+/]{43}=$/.test(integrity ?? '')) return null;
    try {
        const response = await fetch(url + '.gz', { cache: 'no-cache', credentials: 'same-origin', integrity, signal });
        if (!response.ok || !response.body) return null;
        const bytes = response.body.pipeThrough(new DecompressionStream('gzip'), { signal });
        return await new Response(bytes).json();
    } catch (error) {
        if (signal.aborted) throw error;
        return null;
    }
}
