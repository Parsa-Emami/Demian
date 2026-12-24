const candidates = new Map();

export function supportsCaspianCast() {
    const network = globalThis.navigator?.connection;
    return Boolean(globalThis.document?.querySelector?.('meta[name="demian-cast"]'))
        && !network?.saveData && !['2g', 'slow-2g'].includes(network?.effectiveType);
}

export function wantsCaspianCast() {
    return supportsCaspianCast() && new URLSearchParams(globalThis.location?.search).get('cast') === 'higgsfield';
}

export function castIllustration(slug) {
    if (!wantsCaspianCast() || !/^[a-z][a-z0-9-]*$/.test(slug)) return null;
    if (!candidates.has(slug)) {
        const element = document.querySelector('meta[name="demian-cast"][data-character="' + slug + '"]');
        if (!element) return null;
        const { portrait, figure, views, integrity } = element.dataset;
        const valid = [portrait, figure, views].every((url, i) => {
            const prefix = 'caspian/' + slug + '/' + ['portrait-', 'figure-', 'views-'][i];
            return url?.startsWith(prefix) && /^[a-f0-9]{16}\.webp$/.test(url.slice(prefix.length));
        });
        if (!valid || !/^sha256-[a-zA-Z0-9+/]{43}=$/.test(integrity)) return null;
        candidates.set(slug, Object.freeze({ portrait, figure, turnaround: views, integrity }));
    }
    return candidates.get(slug);
}

export function addCastChoice(button) {
    if (!button || !supportsCaspianCast() || button.parentElement.querySelector('[data-cast-choice]')) return;
    const link = document.createElement('a');
    const active = wantsCaspianCast();
    const target = new URL(location.href);
    if (active) target.searchParams.delete('cast');
    else target.searchParams.set('cast', 'higgsfield');
    link.href = target.href;
    link.className = 'helia-view';
    link.dataset.castChoice = active ? 'classic' : 'higgsfield';
    link.textContent = active ? 'طرح کلاسیک' : 'طرح جدید در بازی‌ها';
    button.after(link);
}
