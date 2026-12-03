import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BOSS_ARENA_MODULE } from '../../resources/js/game/combat/CombatPreview.js';

if (process.env.VITE_DEMIAN_COMBAT_PREVIEW !== '1') {
    const build = resolve(import.meta.dirname, '../../public/build');
    const manifestPath = resolve(build, 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const excluded = new Set([BOSS_ARENA_MODULE, 'resources/css/boss-arena.css']);
    const files = [];
    for (const key of excluded) {
        const path = manifest[key]?.file;
        if (!path) continue;
        if (!/^assets\/(?:BossArenaGame|boss-arena)-[a-zA-Z0-9_-]+\.(?:js|css)$/.test(path)) {
            throw new Error('Unexpected combat build filename: ' + path);
        }
        files.push(path);
        delete manifest[key];
    }
    for (const row of Object.values(manifest)) {
        if (row.imports?.some(key => excluded.has(key))) throw new Error('Combat preview is statically linked');
        if (row.dynamicImports) row.dynamicImports = row.dynamicImports.filter(key => !excluded.has(key));
    }
    for (const path of files) rmSync(resolve(build, path));
    if (files.length) writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
