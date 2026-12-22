import { LEAD, releaseCastForMarkup, releasedAsset } from '../resources/js/game/characters/ReleaseCast.js';
/** Mobile-02: fail the release when pruning drops any declared runtime dependency. */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { DARYA_ART_PREVIEW, DARYA_SELECTION_PORTRAIT, characterAssetDirectory, characterPackVersion, dinoRunCharacterFiles, pishiAssetPath } from '../resources/js/game/characters/CharacterVisualContract.js';
import { characterManifestEntry } from '../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { practiceRosterFromMarkup } from '../resources/js/game/characters/manifests/PracticeCharacterRoster.js';
import { BOSS_ARENA_ART, BOSS_ARENA_MODULE } from '../resources/js/game/combat/CombatPreview.js';
import { COMBAT_REFERENCE_CHARACTERS, COMBAT_REFERENCE_PROFILES, combatReferencePaths } from '../resources/js/game/combat/CombatReferenceAssets.js';
import {
    HELIA_ART_ROOT, HELIA_CLASSIC_INTEGRITY, HELIA_CLASSIC_PRESENTATION, HELIA_CLASSIC_TURNAROUND, HELIA_PRESENTATION,
} from '../resources/js/game/characters/HeliaStarlight.js';
import starlightHashes from '../resources/js/game/characters/HeliaStarlightHashes.json' with { type: 'json' };
import { inventoryRelease } from './mobile_benchmark_metrics.mjs';
import { assetDecision, CLASSIC_LOBBY, RELEASE_SPRITE_VARIANTS, retainedCharacterAssets } from './release_asset_policy.mjs';

function walkFiles(directory) {
    const files = [];
    function visit(path) {
        for (const entry of readdirSync(path, { withFileTypes: true })) {
            const target = join(path, entry.name);
            if (entry.isSymbolicLink()) continue;
            if (entry.isDirectory()) visit(target);
            else if (entry.isFile()) files.push(target);
        }
    }
    visit(directory);
    return files;
}
function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }

export function validateReleaseAssets({ root, sourceAssets = null, reportPath = null } = {}) {
    const release = resolve(root);
    const assetsRoot = join(release, 'assets');
    const src = sourceAssets ? resolve(sourceAssets) : null;
    const errors = [];
    const required = new Set();
    const transformedPngs = new Set();
    function check(path) {
        const normalized = String(path).replaceAll('\\', '/');
        if (normalized.startsWith('/') || normalized.split('/').includes('..')) {
            errors.push('Unsafe required path: ' + normalized);
            return;
        }
        required.add(normalized);
        if (!existsSync(join(release, normalized))) errors.push('Missing runtime asset: ' + normalized);
    }
    check('index.html'); check('characters.json'); check('manifest.webmanifest');
    check('assets/characters/character-manifest-v4.json');
    check('assets/characters/master-motion-v1.json');
    check('assets/environments/demian-fbx/polished-v1/preview.webp');
    check('build/manifest.json');
    const html = join(release, 'index.html');
    const markup = existsSync(html) ? readFileSync(html, 'utf8') : '';
    const daryaPreview = markup.includes(DARYA_ART_PREVIEW);
    const practiceRoster = practiceRosterFromMarkup(markup);
    const rosterSlugs = releaseCastForMarkup(markup);
    if (JSON.stringify(practiceRoster.map(row => row.slug)) !== JSON.stringify(rosterSlugs.filter(slug => slug !== LEAD))) {
        errors.push('Practice activation metadata does not match the classic cast.');
    }
    if (practiceRoster.length && !markup.includes('name="demian-arcade-api" content=""')) {
        errors.push('Practice candidate in a ranked release.');
    }
    if (daryaPreview) {
        check(DARYA_SELECTION_PORTRAIT);
        for (const asset of Object.values(dinoRunCharacterFiles('darya', true))) check(asset);
        for (const asset of ['atlas.json', 'pishi.webp', 'portrait.webp']) check(pishiAssetPath(asset, true));
    }
    const buildManifest = join(release, 'build/manifest.json');
    const combatPreview = existsSync(buildManifest) && Boolean(readJson(buildManifest)[BOSS_ARENA_MODULE]);
    const starlight = markup.includes(`name="demian-helia-presentation" content="${HELIA_PRESENTATION}"`);
    for (const file of CLASSIC_LOBBY) check(file);
    if (starlight) {
        if (!markup.includes(`name="demian-helia-classic" content="${HELIA_CLASSIC_PRESENTATION}"`)) {
            errors.push('Classic presentation metadata missing or incompatible');
        }
        const hannaneh = {
            'portrait.webp': 'eb47ae2d55ae9cb49d3af1429603950ce76b8c5f6452ecad6fbf17bd8afd5ad8',
            'nocturne.webp': '5b85f64ad886569e33a497e859fb55f0ab714e7aa56993c64540371128f23ff4',
            'turnaround.webp': 'b807c49d8cd8fb339e3073c3c53223a9bbd31fd0718d481daf1ddd9634f41852',
        };
        for (const [file, pin] of Object.entries(hannaneh)) {
            const path = 'assets/classic/hannaneh/17.0/' + file;
            check(path);
            if (existsSync(join(release, path)) && createHash('sha256').update(readFileSync(join(release, path))).digest('hex') !== pin) {
                errors.push('Hannaneh classic checksum mismatch: ' + path);
            }
        }
        check(HELIA_CLASSIC_TURNAROUND);
        const sheet = join(release, HELIA_CLASSIC_TURNAROUND);
        if (existsSync(sheet) && 'sha256-' + createHash('sha256').update(readFileSync(sheet)).digest('base64') !== HELIA_CLASSIC_INTEGRITY) {
            errors.push('Classic turnaround checksum mismatch');
        }
        for (const [file, pin] of Object.entries(starlightHashes)) {
            if (!combatPreview && !file.startsWith('world/')) continue;
            const path = HELIA_ART_ROOT + file;
            check(path);
            if (existsSync(join(release, path))
                && 'sha256-' + createHash('sha256').update(readFileSync(join(release, path))).digest('base64') !== pin) {
                errors.push('Helia presentation checksum mismatch: ' + path);
            }
        }
    }
    if (combatPreview) {
        for (const path of [...Object.values(BOSS_ARENA_ART), ...combatReferencePaths(COMBAT_REFERENCE_PROFILES, rosterSlugs.filter(slug => COMBAT_REFERENCE_CHARACTERS.includes(slug)))]) check(path);
    }

    const charactersJson = readJson(join(release, 'characters.json'));
    const rows = charactersJson?.data ?? [];
    if (JSON.stringify(rows.map(row => row.slug)) !== JSON.stringify(rosterSlugs)) {
        errors.push('Exported character roster diverged from live runtime contract.');
    }
    if (rows.filter(row=>row.is_active).length !== 1 || !rows.some(row=>row.is_active && row.slug===LEAD)) errors.push('Incorrect lead');
    const motionRoster = readJson(join(assetsRoot, 'characters/master-motion-v1.json')).characters;
    if (JSON.stringify(motionRoster.map(row=>row.slug)) !== JSON.stringify(rosterSlugs)) errors.push('Motion cast mismatch');
    const registry = readJson(join(assetsRoot, 'characters/character-manifest-v4.json'));
    if (JSON.stringify(registry.characters.map(x => x.slug)) !== JSON.stringify(rosterSlugs)) {
        errors.push('Public character registry diverged from runtime roster.');
    }
    for (const row of registry.characters) {
        const slug = row.slug;
        const version = characterPackVersion(slug, daryaPreview, practiceRoster);
        const rootPath = characterAssetDirectory(slug, practiceRoster);
        check(rootPath + slug + '-preview-v' + version + '.png');
        const manifestPath = 'assets/characters/' + row.manifest;
        check(manifestPath);
        const manifestFile = join(release, manifestPath);
        const runtime = existsSync(manifestFile) ? readJson(manifestFile).runtime : null;
        const targets = runtime?.atlas_targets;
        if (practiceRoster.some(candidate => candidate.slug === slug)) {
            const declared = Object.keys(targets ?? {});
            if (declared.length !== RELEASE_SPRITE_VARIANTS.length
                || declared.some(variant => !RELEASE_SPRITE_VARIANTS.includes(variant))) {
                errors.push('Practice manifest must list only shipped world profiles: ' + slug);
            }
            if (runtime?.runner?.atlas !== `../dino-run-v${version}/atlas.json`
                || runtime.runner.image !== `../dino-run-v${version}/sprites.webp`) {
                errors.push('Practice runner manifest target mismatch: ' + slug);
            }
        }
        const registration = characterManifestEntry(slug, practiceRoster);
        if (registration.selectionPortrait) {
            check(registration.selectionPortrait);
            for (const asset of Object.values(dinoRunCharacterFiles(slug, daryaPreview, practiceRoster))) check(asset);
            if (row.pack_version !== version || row.art_revision !== registration.artRevision
                || manifestPath !== registration.assetManifest) {
                errors.push('Character pack registration diverged from the runtime: ' + slug);
            }
        }
        const variants = slug === 'negar' ? [...RELEASE_SPRITE_VARIANTS, 'desktop'] : RELEASE_SPRITE_VARIANTS;
        for (const variant of variants) {
            const prefix = rootPath + slug + '-';
            const atlasName = slug + '-atlas-v' + version + '-' + variant + '.json';
            const atlas = rootPath + atlasName;
            const sprite = prefix + 'spritesheet-v' + version + '-' + variant + '.png';
            check(atlas);
            if (existsSync(join(release, atlas))) {
                const data = readJson(join(release, atlas));
                const expectedPng = slug + '-spritesheet-v' + version + '-' + variant + '.png';
                const expectedWebp = expectedPng.replace(/\.png$/, '.webp');
                const declared = data.meta?.image;
                const webp = (registration.spriteFormat === 'webp' || ['lite', 'runtime', 'detail'].includes(variant))
                    && declared === expectedWebp;
                if (declared !== expectedPng && !webp) {
                    errors.push('Invalid atlas image reference: ' + atlas);
                } else {
                    check(rootPath + declared);
                    const unused = rootPath + (webp ? expectedPng : expectedWebp);
                    if (existsSync(join(release, unused))) {
                        errors.push('Duplicate PNG/WebP atlas variant in release: ' + unused);
                    }
                    const sealed = row.animation_contract && data.meta.animationContract === row.animation_contract
                        && data.meta.artRevision === row.art_revision;
                    if (sealed && (webp || practiceRoster.some(candidate => candidate.slug === slug))) {
                        const exported = join(release, rootPath + declared);
                        const original = src && join(src, rootPath.slice('assets/'.length), declared);
                        const digest = path => existsSync(path)
                            && createHash('sha256').update(readFileSync(path)).digest('hex');
                        if (!/^[a-f0-9]{64}$/.test(data.meta.imageRevision ?? '')
                            || digest(exported) !== data.meta.imageRevision
                            || (original && digest(original) !== data.meta.imageRevision)) {
                            errors.push('Sealed sprite differs from its atlas or source: ' + rootPath + declared);
                        }
                    } else if (webp) {
                        transformedPngs.add('characters/' + slug + '/' + expectedPng);
                    }
                    const target = targets?.[variant];
                    if (target?.atlas !== '../' + atlasName || target.image !== '../' + declared) {
                        errors.push('Character manifest/atlas target mismatch: ' + atlas);
                    }
                }
                // The atlas geometry, decoded dimensions and animation metadata
                // are unmodified; conversion verifies exact RGBA pixels in Python.
                if (data.meta?.size?.w <= 0 || data.meta?.size?.h <= 0) {
                    errors.push('Invalid atlas dimensions: ' + atlas);
                }
            } else check(sprite);
        }
    }
    for (const row of rows) {
        check(row.sprite_url); check(row.atlas_url);
    }

    const manifest = readJson(join(release, 'build/manifest.json'));
    const entry = manifest['resources/js/app.js'];
    if (!entry?.isEntry) errors.push('Missing JavaScript entry in Vite manifest.');
    for (const item of Object.values(manifest)) {
        if (item.file) check('build/' + item.file);
        for (const path of [...(item.css ?? []), ...(item.assets ?? [])]) check('build/' + path);
    }
    // Keep tile resolution correct at all adaptive quality tiers.
    const artPath = join(release, 'assets/environments/demian-fbx/polished-v1');
    if (existsSync(artPath)) {
        const cafeArtPath = join(resolve(import.meta.dirname, '..'), 'resources/game/cafe-art.json');
        const art = readJson(cafeArtPath);
        for (const level of art.levels) {
            for (let r = 0; r < level.rows; r++) for (let c = 0; c < level.columns; c++) {
                check('assets/environments/demian-fbx/polished-v1/lod-' +
                    level.width + '/' + r + '-' + c + '.webp');
            }
        }
    }

    for (const [path, expected] of Object.entries(retainedCharacterAssets(daryaPreview, practiceRoster))) {
        if (!releasedAsset(path, rosterSlugs)) continue;
        check('assets/' + path);
        const file = join(assetsRoot, path);
        if (existsSync(file) && createHash('sha256').update(readFileSync(file)).digest('hex') !== expected) {
            errors.push('Compatible character asset differs from its published revision: ' + path);
        }
    }
    for (const filename of walkFiles(assetsRoot)) {
        const file = relative(assetsRoot, filename).split(sep).join('/');
        if (!releasedAsset(file, rosterSlugs)) errors.push('Non-release character art: '+file);
        const decision = assetDecision(file, { retained: true, combatPreview, daryaPreview, practiceRoster, starlight });
        if (!decision.keep) errors.push('Forbidden build-only file shipped: ' + file + ' (' + decision.reason + ')');
    }
    const released = inventoryRelease(release);
    const source = src ? inventoryRelease(src) : null;
    const omissions = {};
    if (src) {
        for (const filename of walkFiles(src)) {
            const name = relative(src, filename).split(sep).join('/');
            const decision = !releasedAsset(name, rosterSlugs) ? {keep:false, reason:'unpublished-cast'} : assetDecision(name, { combatPreview, daryaPreview, practiceRoster, starlight });
            if (decision.keep && !existsSync(join(assetsRoot, name))
                && !transformedPngs.has(name)) {
                errors.push('Unexpected missing source asset: ' + name);
            }
            if (!decision.keep) {
                const row = omissions[decision.reason] ?? { files: 0, bytes: 0 };
                row.files += 1;
                row.bytes += statSync(filename).size;
                omissions[decision.reason] = row;
            }
        }
    }
    const spriteReportPath = join(release, 'sprite-optimization-report.json');
    const spriteOptimization = existsSync(spriteReportPath)
        ? readJson(spriteReportPath) : null;
    if (spriteOptimization) {
        if (spriteOptimization.strategy !== 'lossless-webp-pixel-exact'
            || spriteOptimization.converted !== transformedPngs.size
            || spriteOptimization.savedBytes < 0
            || spriteOptimization.outputBytes + spriteOptimization.savedBytes !== spriteOptimization.inputBytes) {
            errors.push('Sprite release optimization report is inconsistent.');
        }
    }
    const report = {
        schemaVersion: 1, status: errors.length ? 'failed' : 'passed',
        spriteOptimization: spriteOptimization
            ? { candidates: spriteOptimization.candidates,
                converted: spriteOptimization.converted,
                inputBytes: spriteOptimization.inputBytes,
                outputBytes: spriteOptimization.outputBytes,
                savedBytes: spriteOptimization.savedBytes }
            : null,
        policy: { variants: RELEASE_SPRITE_VARIANTS, runtimeCharacters: rosterSlugs },
        requiredRuntimeFiles: required.size, sourceAssetBytes: source?.totalBytes ?? null,
        exportedAssetBytes: inventoryRelease(assetsRoot).totalBytes,
        removedAssetBytes: source ? source.totalBytes - inventoryRelease(assetsRoot).totalBytes : null,
        omissions, output: { fileCount: released.fileCount, totalBytes: released.totalBytes },
        errors,
    };
    if (reportPath) {
        mkdirSync(resolve(reportPath, '..'), { recursive: true });
        writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
    }
    if (errors.length) throw new Error('Static asset validation failed (' + errors.length + '): ' + errors.slice(0, 12).join('; '));
    return report;
}
