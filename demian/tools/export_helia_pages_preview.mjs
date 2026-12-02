import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { assetDecision } from './release_asset_policy.mjs';

export function exportHeliaPagesPreview(project, output) {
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

    const record = files.find(file => file.name === manifestPath);
    const manifest = JSON.parse(record?.bytes.toString('utf8') ?? 'null');
    if (manifest?.art_revision !== descriptor.artRevision || manifest.activation?.enabled !== false) {
        throw new Error(`Expected the inactive Helia ${descriptor.artRevision} source manifest.`);
    }
    manifest.activation = { ...manifest.activation, enabled: true, scope: 'github-pages-preview',
        basis: 'explicit-release-request' };
    record.bytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');

    for (const { name, bytes } of files) {
        if (assetDecision('characters/helia/' + name).keep) {
            writeFileSync(join(output, 'assets/characters/helia', name), bytes);
        }
    }
    return descriptor.artRevision;
}
