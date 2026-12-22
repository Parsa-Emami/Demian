import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { characterAssetRelativePath, dinoRunCharacterFiles } from '../resources/js/game/characters/CharacterVisualContract.js';
import { HELIA_ART_ROOT, startupMotionPath } from '../resources/js/game/characters/HeliaStarlight.js';

export function compressPracticeAtlases(root, html, roster, daryaPreview = false, starlight = false) {
    const targets = roster.map(({ slug, minimumGameplayVariant }) => [slug, minimumGameplayVariant ?? 'lite']);
    if (daryaPreview && roster.length) targets.push(['darya', 'lite']);
    if (starlight) {
        for (const { slug, minimumGameplayVariant } of roster) {
            for (const variant of ['lite', 'runtime', 'detail']) {
                if (variant !== (minimumGameplayVariant ?? 'lite')) targets.push([slug, variant]);
            }
            targets.push([slug, 'runner', dinoRunCharacterFiles(slug, daryaPreview, roster).atlas]);
        }
        for (const profile of ['lite', 'detail']) {
            targets.push(['helia', profile, `assets/characters/helia/helia-atlas-v16-${profile}.json`]);
            targets.push(['helia-world', profile, HELIA_ART_ROOT + 'world/' + profile + '.json']);
        }
        targets.push(['helia-world', 'contours', HELIA_ART_ROOT + 'world/contours.json']);
        targets.push(['helia-world', 'faces', HELIA_ART_ROOT + 'world/faces.json']);
        targets.push(['helia-world', 'entry', HELIA_ART_ROOT + 'world/entry.json']);
        targets.push(['helia', 'runner', 'assets/characters/helia/dino-run-v16/atlas.json']);
    }
    for (const [slug, variant, explicit] of targets) {
        if (!variant) continue;
        const path = join(root, explicit ?? characterAssetRelativePath(slug, variant, 'atlas', daryaPreview, roster));
        const bytes = readFileSync(path);
        const packed = gzipSync(bytes, { level: 9 });
        if (packed.length >= bytes.length) continue;
        const digest = createHash('sha256').update(packed).digest('base64');
        const destination = explicit && slug === 'helia' ? join(root, startupMotionPath(variant)) : path;
        writeFileSync(destination + '.gz', packed);
        const meta = `<meta name="demian-gzip-${slug}-${variant}" content="sha256-${digest}">`;
        html = html.replace('</head>', '    ' + meta + '\n</head>');
    }
    return html;
}
