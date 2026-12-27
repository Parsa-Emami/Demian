/** Mobile-02: deploy-only asset selection. Source art and validation packs stay intact. */
import { basename, relative, sep } from 'node:path';
import zohreV14Inventory from '../docs/release-v16-zohre/legacy-inventory.json' with { type: 'json' };
import heliaV15Inventory from '../docs/dcs-v16/helia/legacy-inventory.json' with { type: 'json' };
import negarV14Inventory from '../docs/dcs-v16/negar/legacy-inventory.json' with { type: 'json' };
import daryaV15Inventory from '../docs/dcs-v16/darya/legacy-inventory.json' with { type: 'json' };
import {
    BUILTIN_CHARACTER_SLUGS, RETIRED_CHARACTER_SLUGS, DARYA_PREVIEW_MANIFEST, DARYA_SELECTION_PORTRAIT, characterPackVersion,
} from '../resources/js/game/characters/CharacterVisualContract.js';
import { orderedSpriteVariants, characterRuntimeVariants } from '../resources/js/game/characters/runtime/CharacterRuntimePolicy.js';
import { PRACTICE_CHARACTERS, practiceCharactersFor } from '../resources/js/game/characters/manifests/PracticeCharacterRoster.js';
import { characterManifestEntry } from '../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { classicArt, HELIA_FIGURE, HELIA_PORTRAIT } from '../resources/js/ui/HeliaSelectionPortrait.js';
import { HELIA_CLASSIC_TURNAROUND, HELIA_RUNNER_HEAD } from '../resources/js/game/characters/HeliaStarlight.js';

export const CLASSIC_LOBBY = Object.freeze([HELIA_PORTRAIT, HELIA_FIGURE]);

export function practiceArt(practiceRoster) {
    return practiceCharactersFor(practiceRoster).flatMap(({ slug }) => Object.values(classicArt(slug) ?? {}));
}

const characters = new Set(BUILTIN_CHARACTER_SLUGS);
const retired = new Set(RETIRED_CHARACTER_SLUGS);

// Every live preferred pack and every fallback must continue to work.
// 'mobile' is also the public character JSON contract; 'desktop' is never requested
// by the live runtime (including on desktop), where high-tier uses 'detail'.
export const RELEASE_SPRITE_VARIANTS = Object.freeze(
    [...new Set([
        ...orderedSpriteVariants('detail'),
        ...orderedSpriteVariants('runtime'),
        ...orderedSpriteVariants('lite'),
        ...Object.values(characterRuntimeVariants({ tier: 'high' })),
        'mobile',
    ])].filter(variant => variant !== 'desktop'),
);

const variantSet = new Set(RELEASE_SPRITE_VARIANTS);

export function practiceReleaseManifest(source) {
    const targets = source.runtime?.atlas_targets;
    const slug = source.character_key;
    const major = source.pack_version;
    const runtime = source.runtime;
    for (const profile of [...variantSet, 'desktop']) {
        const stem = `-v${major}-${profile}`;
        if (targets?.[profile]?.atlas !== `../${slug}-atlas${stem}.json`
            || targets[profile].image !== `../${slug}-spritesheet${stem}.webp`) {
            throw new Error(`${slug}: invalid Practice asset path for ${profile}`);
        }
    }
    if (runtime.runner?.atlas !== `../dino-run-v${major}/atlas.json`
        || runtime.runner.image !== `../dino-run-v${major}/sprites.webp`) {
        throw new Error(`${slug}: invalid Practice runner path`);
    }
    const atlas_targets = Object.fromEntries(Object.entries(targets).filter(([profile]) => variantSet.has(profile)));
    return { ...source, runtime: { ...runtime, atlas_targets } };
}

const packPattern = /^([a-z][a-z0-9-]*)-(spritesheet|atlas)-v(\d+)-([a-z]+)\.(png|webp|json)$/;
const previewPattern = /^([a-z][a-z0-9-]*)-preview-v(\d+)\.png$/;
const oldHeliaRuntime = /^playable\/assets\/characters\/helia\/(?:dino-run-v15\/(?:atlas\.json|sprites\.webp)|helia-atlas-v15-[a-z]+\.json|helia-spritesheet-v15-[a-z]+\.(?:png|webp)|helia-preview-v15\.png|manifests\/character_manifest_v4\.json)$/;
const oldZohreRuntime = /^playable\/assets\/characters\/zohre\/(?:zohre-atlas-v14-[a-z]+\.json|zohre-spritesheet-v14-[a-z]+\.(?:png|webp)|zohre-preview-v14\.png|manifests\/character_manifest_v4\.json)$/;
const oldDaryaRuntime = /^playable\/assets\/characters\/darya\//;

function retainedAssets(inventory, matching, daryaPreview = false) {
    return characterPackVersion(inventory.character, daryaPreview) > inventory.activeVersion
        ? Object.fromEntries(Object.entries(inventory.playableFiles)
            .filter(([path]) => matching.test(path))
            .map(([path, digest]) => [path.slice('playable/assets/'.length), digest]))
        : {};
}

export const RETAINED_HELIA_ASSETS = Object.freeze(retainedAssets(heliaV15Inventory, oldHeliaRuntime));
export const RETAINED_ZOHRE_ASSETS = Object.freeze(retainedAssets(zohreV14Inventory, oldZohreRuntime));
export const RETAINED_CHARACTER_ASSETS = Object.freeze({ ...RETAINED_HELIA_ASSETS, ...RETAINED_ZOHRE_ASSETS });
const PREVIEW_RETAINED_ASSETS = Object.freeze({
    ...RETAINED_CHARACTER_ASSETS, ...retainedAssets(daryaV15Inventory, oldDaryaRuntime, true),
});

const RETAINED_NEGAR_ASSETS = Object.freeze(Object.fromEntries(
    Object.entries(negarV14Inventory.playableFiles)
        .map(([path, digest]) => [path.slice('playable/assets/'.length), digest])
));

function retainedZohrePracticeAssets(practiceRoster) {
    return practiceCharactersFor(practiceRoster).some(({ slug }) => slug === 'zohre')
        ? zohreV14Inventory.practiceCompatibilityV16 : {};
}

export function retainedCharacterAssets(daryaPreview = false, practiceRoster = false) {
    const shared = daryaPreview ? PREVIEW_RETAINED_ASSETS : RETAINED_CHARACTER_ASSETS;
    return { ...shared, ...RETAINED_NEGAR_ASSETS, ...retainedZohrePracticeAssets(practiceRoster) };
}

export function assetDecision(relativeAssetPath, {
    directory = false, retained = false, starlight = false, combatPreview = false, daryaPreview = false, practiceRoster = false,
} = {}) {
    const path = String(relativeAssetPath).replaceAll('\\', '/').replace(/^\/+|\/+$/g, '');
    if (!path) return { keep: true, reason: 'root' };
    const segments = path.split('/');
    if (segments.some(segment => !segment || segment === '.' || segment === '..')) {
        return { keep: false, reason: 'unsafe-path' };
    }
    if (segments.some(segment => segment.startsWith('.'))) return { keep: false, reason: 'hidden' };
    if (segments.some(segment => /\.work\.|\.tmp$/i.test(segment))) return { keep: false, reason: 'temporary' };
    if (/^environments\/demian-fbx\/cafe\.glb$/i.test(path)) return { keep: false, reason: 'unused-raw-3d' };
    if (retained && Object.hasOwn(retainedCharacterAssets(daryaPreview, practiceRoster), path)) {
        return { keep: true, reason: 'compatible-character-assets' };
    }
    if (path.endsWith('.png') && Object.hasOwn(retainedZohrePracticeAssets(practiceRoster), path.replace(/\.png$/, '.webp'))) {
        return { keep: false, reason: 'compatible-character-webp-replacement' };
    }

    if (segments[0] === 'classic') {
        const paths = starlight ? [...CLASSIC_LOBBY, HELIA_CLASSIC_TURNAROUND, HELIA_RUNNER_HEAD, ...practiceArt(practiceRoster)] : CLASSIC_LOBBY;
        const key = 'assets/' + path;
        const keep = paths.some(file => file === key || file.startsWith(key + '/'));
        return { keep, reason: keep ? 'classic-presentation' : 'inactive-classic-art' };
    }
    if (segments[0] === 'starlight') {
        if (!starlight) return { keep: false, reason: 'inactive-character-presentation' };
        if (['jump', 'combat'].includes(segments[3]) && !combatPreview) {
            return { keep: false, reason: 'inactive-combat-preview' };
        }
    }
    if (segments[0] === 'combat' && !combatPreview) return { keep: false, reason: 'inactive-combat-preview' };
    if (segments[0] === 'companions' && segments[1] === 'pishi-v16' && !daryaPreview) {
        return { keep: false, reason: 'inactive-companion-preview' };
    }
    if (segments[0] !== 'characters') return { keep: true, reason: 'other-runtime-asset' };
    if (segments[1] === '_legacy_archive') return { keep: false, reason: 'legacy-archive' };
    if (retired.has(segments[1])) return { keep: false, reason: 'retired-character' };
    const candidate = PRACTICE_CHARACTERS.find(({ slug }) => slug === segments[1]);
    const isCandidate = candidate && (!candidate.packDirectory || candidate.packDirectory === segments[2]);
    if (isCandidate && !practiceCharactersFor(practiceRoster).some(({ slug }) => slug === candidate.slug)) {
        return { keep: false, reason: 'inactive-character-candidate' };
    }
    if (!isCandidate && !characters.has(segments[1])) return { keep: true, reason: 'shared-character-metadata' };
    if (segments.length >= 3 && /^source-v\d+$/i.test(segments[2])) {
        return { keep: false, reason: 'character-source-art' };
    }
    const isNegar = segments[1] === 'negar';
    const usesWebpPack = characterManifestEntry(segments[1], practiceRoster)?.spriteFormat === 'webp';
    const version = characterPackVersion(segments[1], daryaPreview, practiceRoster);
    const runner = /^dino-run-v(\d+)$/.exec(segments[2] ?? '');
    if (runner && Number(runner[1]) !== version) {
        return { keep: false, reason: 'inactive-runner-pack' };
    }
    if (segments[1] === 'zohre' && segments[2] === 'candidate-v16') {
        return { keep: false, reason: 'inactive-character-candidate' };
    }
    if (directory) return { keep: true, reason: 'runtime-directory' };
    const filename = basename(path);
    if (path === 'characters/darya/manifests/character_manifest_v4-v16.json') {
        return { keep: false, reason: 'archived-combat-reference' };
    }
    if (/^characters\/darya\/manifests\/character_manifest_v4-v16\.\d+\.json$/.test(path)
        && (!daryaPreview || path !== 'characters/' + DARYA_PREVIEW_MANIFEST)) {
        return { keep: false, reason: 'inactive-character-candidate' };
    }
    if (path === DARYA_SELECTION_PORTRAIT.slice('assets/'.length)) {
        return daryaPreview ? { keep: true, reason: 'selection-portrait' } : { keep: false, reason: 'inactive-character-candidate' };
    }
    const manifestVersion = segments[2] === 'manifests' ? /[-_]v(\d+)\.json$/.exec(filename) : null;
    if (manifestVersion && Number(manifestVersion[1]) > version) {
        return { keep: false, reason: 'candidate-manifest' };
    }
    const pack = packPattern.exec(filename);
    if (pack && pack[1] === segments[1]) {
        if ((pack[2] === 'spritesheet' && !['png', 'webp'].includes(pack[5])) ||
            (pack[2] === 'atlas' && pack[5] !== 'json')) return { keep: false, reason: 'invalid-pack-extension' };
        if (pack[5] === 'webp' && !usesWebpPack && !['lite', 'runtime', 'detail'].includes(pack[4])) {
            return { keep: false, reason: 'unsupported-webp-variant' };
        }
        if (Number(pack[3]) !== version) {
            return { keep: false, reason: 'historical-pack' };
        }
        if (!variantSet.has(pack[4]) && !(isNegar && pack[4] === 'desktop')) return { keep: false, reason: 'unused-pack-variant' };
        return { keep: true, reason: 'runtime-pack' };
    }
    const preview = previewPattern.exec(filename);
    if (preview && preview[1] === segments[1]) {
        return Number(preview[2]) === version
            ? { keep: true, reason: 'character-preview' }
            : { keep: false, reason: 'historical-preview' };
    }
    // Preserve independently versioned profile/ability/animation manifests, and unknown
    // metadata, rather than misclassifying assets as unused from file naming alone.
    return { keep: true, reason: 'character-metadata' };
}

export function shouldExportAsset(sourceRoot, path, options = {}) {
    const relativePath = relative(sourceRoot, path).split(sep).join('/');
    if (relativePath === '..' || relativePath.startsWith('../')) {
        throw new Error('Asset copy escaped source root: ' + path);
    }
    // Called for source root, directories and leaf files by fs.cpSync.
    return assetDecision(relativePath, options).keep;
}
