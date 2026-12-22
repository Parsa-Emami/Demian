import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW } from '../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { assetDecision } from './release_asset_policy.mjs';

const refinementTools = {
    '16.4': 'build_helia_v164.py', '16.5': 'build_helia_v165.py', '16.6': 'build_helia_v166.py',
    [HELIA_FINAL_PREVIEW]: 'build_helia_v166_final.py', [HELIA_RIG_PREVIEW]: 'build_helia_v167.py',
    [HELIA_RESTORED_PREVIEW]: 'build_helia_v168.py', [HELIA_DIRECTIONAL_PREVIEW]: 'build_helia_v169.py',
    [HELIA_STRIDE_PREVIEW]: 'build_helia_v1610.py',
    [HELIA_TRAVEL_PREVIEW]: 'build_helia_v1611.py',
    [HELIA_SHEET_PREVIEW]: 'build_helia_v1612.py',
    [HELIA_WEIGHTED_PREVIEW]: 'build_helia_v1613.py',
    [HELIA_ARENA_PREVIEW]: 'build_helia_v1614.py',
    [HELIA_1615_PREVIEW]: 'build_helia_v1615.py',
    [HELIA_1616_PREVIEW]: 'build_helia_v1616.py',
    [HELIA_1617_PREVIEW]: 'build_helia_v1617.py',
    [HELIA_GOLDEN_PREVIEW]: 'build_helia_v1618.py',
};

export function exportHeliaPagesPreview(project, output, refinement) {
    const source = join(project, 'sources/helia-v16-rebuild');
    const descriptor = JSON.parse(readFileSync(join(source, 'candidate.json'), 'utf8'));
    if (descriptor.character !== 'helia' || descriptor.version !== 16
        || descriptor.artRevision !== '16.3' || descriptor.active !== false) {
        throw new Error('Expected the sealed Helia 16.3 preview descriptor.');
    }

    const layout = readFileSync(join(source, 'layout.json'));
    if (createHash('sha256').update(layout).digest('hex') !== descriptor.layoutSha256) {
        throw new Error('Helia preview source layout differs from the sealed candidate.');
    }

    const manifestPath = 'manifests/character_manifest_v4-v16.json';
    const files = Object.entries(descriptor.files).map(([name, hash]) => {
        if (!/^[a-zA-Z0-9._/-]+$/.test(name) || name.split('/').some(part => !part || part.startsWith('.'))) {
            throw new Error('Invalid Helia preview asset path: ' + name);
        }
        const bytes = readFileSync(join(source, 'runtime', name));
        if (createHash('sha256').update(bytes).digest('hex') !== hash) {
            throw new Error('Helia preview asset differs from the sealed candidate: ' + name);
        }
        return { name, bytes };
    });

    let artRevision = descriptor.artRevision;
    if (refinement) {
        if (!Object.hasOwn(refinementTools, refinement)) throw new Error('Unsupported Helia preview revision.');
        const candidate = mkdtempSync(join(tmpdir(), 'demian-helia-'));
        try {
            const pack = refinement === HELIA_GOLDEN_PREVIEW && process.env.DEMIAN_HELIA_1618_PACK;
            if (pack) {
                const seal = JSON.parse(readFileSync(join(project, 'docs/character-standards/cqa-01/helia-v1618.json'), 'utf8'));
                if (seal.artRevision !== refinement || Object.keys(seal.pack).length !== files.length) throw new Error('Invalid motion seal');
                for (const { name } of files) {
                    const bytes = readFileSync(join(pack, name));
                    if (createHash('sha256').update(bytes).digest('hex') !== seal.pack[name]) {
                        throw new Error('Helia motion pack differs from sealed file: ' + name);
                    }
                    mkdirSync(dirname(join(candidate, name)), { recursive: true });
                    writeFileSync(join(candidate, name), bytes);
                }
            } else {
                execFileSync('python3', [join(project, 'tools', refinementTools[refinement]), '--out', candidate],
                    { cwd: project, stdio: 'inherit' });
            }
            // The actual public export intentionally omits unused desktop art.
            // In review CI only, retain the complete generated pack separately
            // for all-seven-profile measurements, without shipping extra assets.
            if ([HELIA_FINAL_PREVIEW, HELIA_RIG_PREVIEW, HELIA_RESTORED_PREVIEW, HELIA_DIRECTIONAL_PREVIEW, HELIA_STRIDE_PREVIEW, HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(refinement) && process.env.DEMIAN_HELIA_REVIEW_PACK_DIR) {
                const destination = process.env.DEMIAN_HELIA_REVIEW_PACK_DIR;
                mkdirSync(destination, { recursive: true });
                cpSync(candidate, destination, { recursive: true });
            }
            for (const file of files) file.bytes = readFileSync(join(candidate, file.name));
            artRevision = refinement;
        } finally {
            rmSync(candidate, { recursive: true, force: true });
        }
    }

    const record = files.find(file => file.name === manifestPath);
    const manifest = JSON.parse(record?.bytes.toString('utf8') ?? 'null');
    if (manifest?.art_revision !== artRevision || manifest.activation?.enabled !== false) {
        throw new Error(`Expected the inactive Helia ${artRevision} source manifest.`);
    }
    manifest.activation = { ...manifest.activation, enabled: true,
        scope: artRevision === HELIA_FINAL_PREVIEW ? 'unranked-art-review' : 'github-pages-preview',
        basis: 'explicit-release-request' };
    record.bytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');

    for (const { name, bytes } of files) {
        if (assetDecision('characters/helia/' + name).keep) {
            writeFileSync(join(output, 'assets/characters/helia', name), bytes);
        }
    }
    return artRevision;
}
