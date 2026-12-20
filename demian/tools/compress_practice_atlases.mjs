import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { characterAssetRelativePath } from '../resources/js/game/characters/CharacterVisualContract.js';

export function compressPracticeAtlases(root, html, roster, daryaPreview = false) {
    const targets = roster.map(({ slug, minimumGameplayVariant }) => [slug, minimumGameplayVariant]);
    if (daryaPreview && roster.length) targets.push(['darya', 'lite']);
    for (const [slug, variant] of targets) {
        if (!variant) continue;
        const path = join(root, characterAssetRelativePath(slug, variant, 'atlas', daryaPreview, roster));
        const bytes = readFileSync(path);
        const packed = gzipSync(bytes, { level: 9 });
        if (packed.length >= bytes.length) continue;
        const digest = createHash('sha256').update(packed).digest('base64');
        writeFileSync(path + '.gz', packed);
        const meta = `<meta name="demian-gzip-${slug}-${variant}" content="sha256-${digest}">`;
        html = html.replace('</head>', '    ' + meta + '\n</head>');
    }
    return html;
}
