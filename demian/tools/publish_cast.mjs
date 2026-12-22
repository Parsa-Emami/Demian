import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { releaseCatalog, publishedCharacter, RELEASE_CAST } from '../resources/js/game/characters/ReleaseCast.js';

export function publishRoster(directory, cast = RELEASE_CAST, practice = []) {
    for (const file of ['character-manifest-v4.json', 'master-motion-v1.json']) {
        const path = join(directory,'characters',file);
        const source = JSON.parse(readFileSync(path, 'utf8'));
        if (file === 'master-motion-v1.json') {
            for (const candidate of practice) {
                const { slug, displayName, family, packVersion, accessories, assetManifest } = candidate;
                const identityContract = assetManifest.replace(/[^/]+$/, `${slug}_identity_contract_v${packVersion}.json`);
                source.characters.push({ slug, displayName, family, packVersion, accessories,
                    defaultActive: false, skin: slug, identityContract, assetManifest });
            }
        }
        const data = releaseCatalog(source, cast);
        writeFileSync(path,JSON.stringify(data,null,2)+'\n');
    }
}

export function releaseCharacters() {
    return {
        name: 'demian-release-cast',
        enforce: 'pre',
        load(id) {
            const path = id.split('?')[0].replaceAll('\\','/');
            if (path.endsWith('/game/character-motion.json')) {
                return JSON.stringify(releaseCatalog(JSON.parse(readFileSync(path,'utf8'))));
            }
            if (path.endsWith('/game/character-art-registrations.json')) {
                const entries = Object.entries(JSON.parse(readFileSync(path,'utf8')));
                return JSON.stringify(Object.fromEntries(entries.filter(([slug]) => publishedCharacter(slug))));
            }
            if (RELEASE_CAST.length === 1 && path.endsWith('/game/helia3d/WorldDesigns.js')) {
                return 'export const designs = Object.freeze({}); export async function loadWorldFaces(){return null}';
            }
        },
    };
}
