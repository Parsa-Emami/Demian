export async function fetchCharacterAtlas(url, slug, variant, signal) {
    const options = { cache: 'no-cache', credentials: 'same-origin', signal };
    if (variant === 'runtime' && globalThis.navigator?.onLine !== false
        && typeof DecompressionStream === 'function') {
        const integrity = globalThis.document?.querySelector?.(`meta[name="demian-${slug}-runtime-gzip"]`)?.content;
        if (/^sha256-[A-Za-z0-9+/]{43}=$/.test(integrity)) {
            try {
                const packed = await fetch(url + '.gz', { ...options, integrity });
                if (packed.ok && packed.body) {
                    return await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).json();
                }
            } catch (error) {
                if (signal?.aborted || error?.name === 'AbortError') throw error;
            }
        }
    }
    const response = await fetch(url, { ...options, headers: { Accept: 'application/json' } });
    if (!response.ok) {
        const error = new Error(`Atlas load failed (${response.status}) for ${slug}/${variant}.`);
        error.status = response.status;
        throw error;
    }
    return response.json();
}
