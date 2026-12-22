export const LEAD = 'helia';
export const RELEASE_CAST = Object.freeze([LEAD]);

export function publishedCharacter(slug) {
    return RELEASE_CAST.includes(slug);
}

export function releaseCatalog(catalog) {
    const characters = RELEASE_CAST.map(slug => {
        const matches = catalog.characters.filter(row => row.slug === slug);
        if (matches.length !== 1) throw new Error('Missing or ambiguous release character ' + slug);
        const row = matches[0];
        const flag = 'is_default_active' in row ? 'is_default_active' : 'defaultActive';
        return { ...row, [flag]: slug === LEAD };
    });
    return { ...catalog, characters, ...(catalog.samples ? { samples: [...RELEASE_CAST] } : {}), ...('production_character' in catalog ? { production_character: LEAD } : {}) };
}

export function releasedAsset(path) {
    const parts = path.split('/');
    if (parts[0] === 'characters' && parts[1]) {
        return publishedCharacter(parts[1]) || ['character-manifest-v4.json','master-motion-v1.json'].includes(parts[1]);
    }
    if (parts[0] === 'companions') return false;
    if (parts[0] !== 'combat') return true;
    const slug = parts[1] === 'references' ? parts[3] : parts[1] === 'directional-jump-v1' ? parts[2] : null;
    return !slug || publishedCharacter(slug);
}
