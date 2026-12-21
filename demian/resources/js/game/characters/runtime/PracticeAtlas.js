export function practiceAtlasPin(slug, variant) {
    if (typeof DecompressionStream !== 'function' || globalThis.navigator?.onLine === false) return null;
    const integrity = globalThis.document?.querySelector?.(`meta[name="demian-gzip-${slug}-${variant}"]`)?.content;
    return /^sha256-[A-Za-z0-9+/]{43}=$/.test(integrity ?? '') ? integrity : null;
}

export async function fetchPracticeAtlas(url, slug, variant, signal, sourceIntegrity) {
    const integrity = practiceAtlasPin(slug, variant);
    if (!integrity) return null;
    try {
        const response = await fetch(url + '.gz', { cache: 'no-cache', credentials: 'same-origin', integrity, signal });
        if (!response.ok || !response.body) return null;
        const bytes = response.body.pipeThrough(new DecompressionStream('gzip'), { signal });
        const unpacked = new Response(bytes);
        if (!sourceIntegrity) return await unpacked.json();
        const body = await unpacked.arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
        if ('sha256-' + btoa(String.fromCharCode(...digest)) !== sourceIntegrity) return null;
        return JSON.parse(new TextDecoder().decode(body));
    } catch (error) {
        if (signal?.aborted) throw error;
        return null;
    }
}
