import { LEAD, RELEASE_CAST, CLASSIC_PRACTICE_CAST, publishedCharacter, releasedAsset } from '../resources/js/game/characters/ReleaseCast.js';
import { publishPractice } from '../../engines/Caspian/Preview/pack.mjs';
import { publishRoster } from './publish_cast.mjs';
/** MIT. Build a portable static release without PHP or a database. */
import { mkdirSync, readFileSync, writeFileSync, cpSync, rmSync, existsSync } from 'node:fs';
import { resolve, join, basename, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { BUILTIN_CHARACTER_SLUGS, DARYA_ART_PREVIEW, DARYA_ART_REVISION, DARYA_PREVIEW_MANIFEST, RETIRED_CHARACTER_SLUGS, characterAssetRelativePath, characterPackVersion } from '../resources/js/game/characters/CharacterVisualContract.js';
import { characterManifestEntry, HELIA_FINAL_PREVIEW } from '../resources/js/game/characters/manifests/CharacterManifestRegistry.js';
import { PRACTICE_CHARACTERS, practiceCharacterMeta } from '../resources/js/game/characters/manifests/PracticeCharacterRoster.js';
import { renderStaticTemplate } from './static_template.mjs';
import { readPublicBrandMedia } from './public_brand_media.mjs';
import { buildTenantPwa } from './tenant_pwa.mjs';
import { buildLegalPages } from './build_legal_pages.mjs';
import { retainedCharacterAssets, shouldExportAsset, practiceReleaseManifest } from './release_asset_policy.mjs';
import { validateReleaseAssets } from './validate_release_assets.mjs';
import { HELIA_CLASSIC_PRESENTATION, HELIA_PRESENTATION } from '../resources/js/game/characters/HeliaStarlight.js';
import { BOSS_ARENA_MODULE } from '../resources/js/game/combat/CombatPreview.js';
import { buildOfflinePackManifest } from './offline_pack_manifest.mjs';
import { compressPracticeAtlases } from './compress_practice_atlases.mjs';
import { mergeCompatibleAssets } from './compatible_build_assets.mjs';
import { exportHeliaPagesPreview } from './export_helia_pages_preview.mjs';
import { releaseCredit, resolvePublicRelease, validatePublicRelease } from './release_version.mjs';
const root = resolve(import.meta.dirname, '..');
const version = resolvePublicRelease(root);
if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_SHA !== version.sourceCommit) {
    throw new Error('Static export must use the exact checked-out Actions SHA.');
}
const out = resolve(root, process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? '_site');
const arcadeApi = process.env.DEMIAN_ARCADE_API_URL?.trim() ?? '';
const heliaRefinements = ['16.4', '16.5', '16.6', '16.7', '16.8', '16.9', '16.10', '16.11', '16.12', '16.13', '16.14', '16.15', '16.16', '16.17', '16.18'].filter(revision =>
    process.argv.includes(`--helia-v${revision.replace('.', '-')}-preview`));
if (process.argv.includes('--helia-v16-19-preview')) heliaRefinements.push('16.18');
if (process.argv.includes('--helia-v16-6-final-preview')) heliaRefinements.push(HELIA_FINAL_PREVIEW);
if (heliaRefinements.length > 1) throw new Error('Select one Helia practice revision.');
const [heliaRefinement] = heliaRefinements;
if (heliaRefinement && arcadeApi) throw new Error(`Helia ${heliaRefinement} requires a practice build without a ranked API.`);
const heliaPreview = !arcadeApi && (Boolean(heliaRefinement) || process.argv.includes('--helia-preview'));
const daryaPreview = publishedCharacter('darya') && !arcadeApi && !process.argv.includes('--no-darya-preview')
    && (heliaPreview || process.argv.includes('--darya-preview'));
const starlight = heliaPreview && heliaRefinement === '16.18';
const releaseRoster = starlight ? CLASSIC_PRACTICE_CAST : RELEASE_CAST;
const practiceRoster = starlight ? PRACTICE_CHARACTERS.filter(row => releaseRoster.includes(row.slug)) : [];
const publicOrigin = process.env.DEMIAN_PUBLIC_ORIGIN?.trim() ?? '';
const pagesCustomDomain = process.env.DEMIAN_PAGES_CUSTOM_DOMAIN?.trim() ?? '';
if (pagesCustomDomain && (pagesCustomDomain !== 'demiancafe.ir' || publicOrigin !== 'https://demiancafe.ir')) {
    throw new Error('Pages CNAME requires the exact verified demiancafe.ir public origin.');
}
if (arcadeApi && !/^https:\/\/[^\s<>"']+\/api\/v1\/arcade\/?$/.test(arcadeApi)) throw new Error('DEMIAN_ARCADE_API_URL must be an HTTPS arcade API URL.');
if (out === root || out === join(root, 'public')) throw new Error('Output must be a separate release folder.');
const viteManifest = JSON.parse(readFileSync(join(root, 'public/build/manifest.json'), 'utf8'));
const entry = viteManifest['resources/js/app.js'];
if (!entry?.file) throw new Error('Run npm run build first.');
const retainedCharacters = Object.entries(retainedCharacterAssets(daryaPreview, practiceRoster)).filter(([path]) => releasedAsset(path, releaseRoster)).map(([path, expected]) => {
    const bytes = readFileSync(join(root, '../playable/assets', path));
    if (createHash('sha256').update(bytes).digest('hex') !== expected) {
        throw new Error('Compatible character asset differs from its published revision: ' + path);
    }
    return [path, bytes];
});
mkdirSync(out, { recursive: true });
rmSync(join(out, 'assets'), { recursive: true, force: true });
// Keep source art and historical sprite packs in Git, never in the deploy artifact.
const sourceAssets = join(root, 'public/assets');
cpSync(sourceAssets, join(out, 'assets'), { recursive: true,
    filter: source => releasedAsset(source.slice(sourceAssets.length + 1).replaceAll('\\','/'), releaseRoster) && shouldExportAsset(sourceAssets, source, {
        combatPreview: Boolean(viteManifest[BOSS_ARENA_MODULE]), daryaPreview, practiceRoster, starlight,
    }) });
for (const slug of RETIRED_CHARACTER_SLUGS) {
    rmSync(join(out, 'assets/characters', slug), { recursive: true, force: true });
    rmSync(join(out, 'assets/characters/_legacy_archive', slug), { recursive: true, force: true });
}
for (const slug of BUILTIN_CHARACTER_SLUGS) {
    rmSync(join(out, 'assets/characters/_legacy_archive', slug), { recursive: true, force: true });
}
const heliaPreviewRevision = heliaPreview ? exportHeliaPagesPreview(root, out, heliaRefinement) : null;
for (const candidate of practiceRoster) {
    const manifest = candidate.assetManifest.slice('assets/characters/'.length);
    const source = JSON.parse(readFileSync(join(out, candidate.assetManifest), 'utf8'));
    if (source.character_key !== candidate.slug || source.pack_version !== candidate.packVersion
        || source.art_revision !== candidate.artRevision || source.animation_contract !== candidate.animationContract
        || source.activation?.enabled !== false) {
        throw new Error(`${candidate.slug}: source manifest does not match the Practice candidate.`);
    }
    writeFileSync(join(out, candidate.assetManifest), JSON.stringify(practiceReleaseManifest(source), null, 2) + '\n');
    const rosterPath = join(out, 'assets/characters/character-manifest-v4.json');
    const roster = JSON.parse(readFileSync(rosterPath, 'utf8'));
    const existing = roster.characters.findIndex(row => row.slug === candidate.slug);
    const after = roster.characters.findIndex(row => row.slug === candidate.after);
    if (candidate.after ? existing >= 0 || after < 0 : existing < 0) {
        throw new Error(`${candidate.slug}: invalid Practice roster position.`);
    }
    roster.characters.splice(candidate.after ? after + 1 : existing, Number(existing >= 0), {
        slug: candidate.slug, display_name: candidate.displayName, production_status: candidate.productionStatus,
        is_default_active: false, pack_version: candidate.packVersion, locomotion_style: candidate.locomotionStyle,
        manifest, has_shipped_assets: true, motion_family: candidate.motionFamily, motion_accessories: candidate.accessories,
        animation_contract: candidate.animationContract, art_revision: candidate.artRevision,
    });
    writeFileSync(rosterPath, JSON.stringify(roster, null, 2) + '\n');
}
if (daryaPreview) {
    const characters = join(out, 'assets/characters');
    const rosterPath = join(characters, 'character-manifest-v4.json');
    const roster = JSON.parse(readFileSync(rosterPath, 'utf8'));
    const row = roster.characters.find(character => character.slug === 'darya');
    row.pack_version = characterPackVersion('darya', true);
    row.manifest = DARYA_PREVIEW_MANIFEST;
    const manifestPath = join(characters, row.manifest);
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (manifest.character_key !== row.slug || manifest.pack_version !== row.pack_version
        || manifest.art_revision !== DARYA_ART_REVISION || manifest.activation?.enabled !== false) {
        throw new Error('Darya V16 source manifest does not match the candidate.');
    }
    manifest.activation = { ...manifest.activation, enabled: true, scope: 'unranked-static-art-preview' };
    writeFileSync(rosterPath, JSON.stringify(roster, null, 2) + '\n');
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
publishRoster(join(out, 'assets'), releaseRoster, practiceRoster);
// Only this build owns the bundle directory. Do not remove unrelated user files.
rmSync(join(out, 'build'), { recursive: true, force: true });
cpSync(join(root, 'public/build'), join(out, 'build'), { recursive: true });
rmSync(join(out, 'about.html'), { force: true });
for (const file of ['manifest.webmanifest', 'favicon.ico', 'robots.txt', 'game-info.json', 'llms.txt']) {
    if (existsSync(join(root, 'public', file))) cpSync(join(root, 'public', file), join(out, file));
}
cpSync(join(root, 'public/icons'), join(out, 'icons'), { recursive: true });
const gameAvailabilityConfig=readFileSync(join(root,'config/static-game-availability.json'));
if(gameAvailabilityConfig.length>1024)throw Error('Game availability profile too large.');
const gameAvailability=JSON.parse(gameAvailabilityConfig);
const showcaseConfig=readFileSync(join(root,'config/static-character-showcase.json'));
if(showcaseConfig.length>1024)throw Error('Character showcase too large.');
const characterShowcase=RELEASE_CAST.length === 1 ? null : JSON.parse(showcaseConfig);
const environmentConfig=readFileSync(join(root,'config/static-environment-profile.json'));
if(environmentConfig.length>512)throw Error('Environment profile too large.');
const environmentProfile=JSON.parse(environmentConfig);
const brandMedia=readPublicBrandMedia(root);
const brandProfile=JSON.parse(readFileSync(join(root,'config/static-brand-profile.json'),'utf8'));
const pwa = buildTenantPwa(root, out, brandProfile);
let html = renderStaticTemplate(readFileSync(join(root, 'resources/views/demian.blade.php'), 'utf8'), { entry, manifest: viteManifest, arcadeApi, publicOrigin, brandProfile, brandMedia, environmentProfile, characterShowcase, gameAvailability });
// Anonymous performance telemetry remains OFF unless explicitly opted in
// on a provisioned API. No player identifiers are collected by this flag.
if (process.env.DEMIAN_OPS_CLIENT_TELEMETRY === 'true' && arcadeApi) {
    html = html.replace('name="demian-ops-client" content="off"',
        'name="demian-ops-client" content="on"');
}
if (heliaPreviewRevision) {
    html = html.replace('</head>', `    <meta name="demian-helia-preview" content="${heliaPreviewRevision}">\n</head>`);
}
if (starlight) {
    publishPractice(out);
    html = html.replace('<section class="arcade-panel character-selection">',
        '<a data-cast-entry href="play.html" class="helia-view">بازی با ۲۹ شخصیت</a><section class="arcade-panel character-selection">');
    html = html.replace('</head>', `    <meta name="demian-caspian" content="caspian/index.html">\n    <meta name="demian-helia-presentation" content="${HELIA_PRESENTATION}">\n    <meta name="demian-helia-classic" content="${HELIA_CLASSIC_PRESENTATION}">\n</head>`);
}
for (const candidate of practiceRoster) html = html.replace('</head>', `    ${practiceCharacterMeta(candidate)}\n</head>`);
if (daryaPreview) {
    html = html.replace('</head>', `    ${DARYA_ART_PREVIEW}\n</head>`)
        .replaceAll('assets/characters/darya/darya-preview-v15.png',
            `assets/characters/darya/darya-preview-v16.png?art_rev=${DARYA_ART_REVISION}`);
}
if (brandProfile !== null) html = html.replace('name="theme-color" content="#111b19"',
    'name="theme-color" content="' + pwa.theme_color + '"');
html = releaseCredit(html, version.version).replace('</head>',
    `    <meta name="demian-source-commit" content="${version.sourceCommit}">\n</head>`);
// Three self-contained Persian legal pages share the release fingerprint.
buildLegalPages(out);
// Do not claim the custom domain or change old Pages routing before DNS is verified.
rmSync(join(out, 'CNAME'), { force: true });
if (pagesCustomDomain) writeFileSync(join(out, 'CNAME'), pagesCustomDomain + '\n');
if (publicOrigin) {
    writeFileSync(join(out, 'sitemap.xml'),
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        '<url><loc>' + publicOrigin + '/</loc></url></urlset>\n');
    writeFileSync(join(out, 'robots.txt'),
        'User-agent: *\nAllow: /\nSitemap: ' + publicOrigin + '/sitemap.xml\n');
} else rmSync(join(out, 'sitemap.xml'), { force: true });
// A content-derived service-worker version makes installs deterministic and
// avoids activating an incompatible cached shell during a live ranked run.
writeFileSync(join(out, 'characters.json'), JSON.stringify({ data: releaseRoster.map((slug) => ({
    id: `builtin-${slug}`, name: characterManifestEntry(slug, practiceRoster).displayName, slug, is_builtin: true, is_active: slug === LEAD,
    sprite_url: characterAssetRelativePath(slug, 'mobile', 'sprite', daryaPreview, practiceRoster),
    atlas_url: characterAssetRelativePath(slug, 'mobile', 'atlas', daryaPreview, practiceRoster),
    settings: { scale: 1, walk_speed: 3.55, run_speed: 6.9, jump_force: 6.8 },
})) }, null, 2));
// Transform ONLY release copies of active runtime/detail PNGs. The Python
// gate verifies exact decoded pixels and discards every non-saving WebP.
// Missing Pillow, conversion errors and malformed atlases fail the build.
const optimized = JSON.parse(execFileSync(process.env.DEMIAN_PYTHON_BIN || 'python3', [
    'tools/optimize_sprite_release.py', '--release', out,
], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 1024 * 1024 }));
console.log('Phase 4 Step 18 pixel-exact sprites: ' + optimized.converted +
    '/' + optimized.candidates + ' WebP, ' + optimized.savedBytes + ' bytes saved.');
for (const [path, bytes] of retainedCharacters) {
    const destination = join(out, 'assets', path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, bytes);
}
html = compressPracticeAtlases(out, html, practiceRoster, daryaPreview, starlight);
writeFileSync(join(out, 'index.html'), html);
const provisional = buildOfflinePackManifest({ release: out, entry, viteManifest,
    releaseId: '0000000000000000', daryaPreview, practiceRoster, releaseRoster });
// Hash the actual offline-critical assets as well as the atomic app bundle.
// Art-only changes now force a new offline release instead of mixing packs.
const resourcePaths = [...new Set([
    ...provisional.core.map(row => row.path),
    ...provisional.games.flatMap(game => game.files.map(row => row.path)),
])].sort();
const fingerprint = createHash('sha256');
const workerTemplate = readFileSync(join(root, 'tools/templates/service-worker.js'), 'utf8');
fingerprint.update(workerTemplate);
fingerprint.update(version.sourceCommit);
for (const path of resourcePaths) {
    fingerprint.update(path);
    fingerprint.update(createHash('sha256').update(readFileSync(join(out, path))).digest());
}
const releaseId = fingerprint.digest('hex').slice(0, 16);
const offlinePacks = { ...provisional, release: releaseId };
const shippedRoster = JSON.parse(readFileSync(join(out, 'assets/characters/character-manifest-v4.json'), 'utf8'));
const releaseMetadata = {
    ...version, releaseId, releaseStatus: 'built',
    deploymentChannel: process.env.GITHUB_EVENT_NAME === 'pull_request' ? 'pull-request'
        : heliaRefinement === HELIA_FINAL_PREVIEW ? 'final-review'
            : heliaPreview ? 'practice' : arcadeApi ? 'ranked-pages' : 'portable',
    characterRenderer: 'classic-2d',
    ...(starlight ? {
        characterPresentationRevisions: Object.fromEntries(releaseRoster.map(slug => [slug, HELIA_CLASSIC_PRESENTATION])),
        characterAtlasRevisions: Object.fromEntries(releaseRoster.map(slug => [slug, HELIA_PRESENTATION])),
    } : {}),
    characterRevisions: Object.fromEntries(shippedRoster.characters.flatMap(({ slug, manifest }) => {
        const path = join(out, 'assets/characters', manifest);
        const revision = existsSync(path) && JSON.parse(readFileSync(path, 'utf8')).art_revision;
        return revision == null || revision === false ? [] : [[slug, String(revision)]];
    })),
    buildTimestamp: execFileSync('git', ['show', '-s', '--format=%cI', version.sourceCommit],
        { cwd: root, encoding: 'utf8' }).trim(),
};
validatePublicRelease(releaseMetadata, { html, releaseId, sourceCommit: version.sourceCommit });
writeFileSync(join(out, 'release-version.json'), JSON.stringify(releaseMetadata, null, 2) + '\n');
const heliaReviewFile = join(out, 'helia-final-review.json');
if (heliaRefinement === HELIA_FINAL_PREVIEW) {
    const assets = join(out, 'assets/characters/helia');
    const { atlases, nativeMasters, sourceStudies } = JSON.parse(readFileSync(
        join(assets, 'manifests/helia_qa_status_v16.json'), 'utf8'));
    const shippedAtlases = Object.fromEntries(Object.entries(atlases).flatMap(([profile, report]) => {
        const path = profile === 'runner' ? 'dino-run-v16/atlas.json' : `helia-atlas-v16-${profile}.json`;
        if (!existsSync(join(assets, path))) return [];
        const bytes = readFileSync(join(assets, path));
        const atlas = JSON.parse(bytes);
        const sha256 = data => createHash('sha256').update(data).digest('hex');
        const image = join(dirname(path), atlas.meta.image);
        if (atlas.meta.artRevision !== HELIA_FINAL_PREVIEW || sha256(bytes) !== report.atlasSha256
            || sha256(readFileSync(join(assets, image))) !== report.imageSha256) {
            throw new Error(`Helia Final export differs from the packed candidate: ${profile}`);
        }
        return [[profile, { path, image, atlasSha256: report.atlasSha256, imageSha256: report.imageSha256 }]];
    }));
    writeFileSync(heliaReviewFile, JSON.stringify({
        sourceCommit: version.sourceCommit, releaseId, artRevision: HELIA_FINAL_PREVIEW,
        status: 'preview', nativeMasters, sourceStudies, shippedAtlases,
    }, null, 2) + '\n');
} else {
    rmSync(heliaReviewFile, { force: true });
}
const compat = mergeCompatibleAssets({
    release: out, releaseId, epoch: 4,
    archive: join(root, '.release-asset-archive'),
    requireArchive: process.env.DEMIAN_REQUIRE_COMPAT_ARCHIVE === 'true',
});
console.log('Versioned build compatibility: ' + compat.generations + ' generations, ' +
    compat.retainedAssets + ' retained assets.');
const packBytes = JSON.stringify(offlinePacks, null, 2) + '\n';
writeFileSync(join(out, 'offline-packs.json'), packBytes);
if (!workerTemplate.includes('__DEMIAN_RELEASE_ID__')) throw new Error('PWA worker version placeholder missing.');
writeFileSync(join(out, 'service-worker.js'),
    workerTemplate.replace("'__DEMIAN_LOOKS__'",'null').replaceAll('__DEMIAN_RELEASE_ID__', releaseId)
        .replaceAll('__DEMIAN_PACK_DIGEST__', createHash('sha256').update(packBytes).digest('hex')));
cpSync(join(root, 'tools/templates/offline.html'), join(out, 'offline.html'));
cpSync(join(root, 'tools/templates/static-host.htaccess'), join(out, '.htaccess'));
writeFileSync(join(out, '.nojekyll'), '');

const report = validateReleaseAssets({
    root: out,
    sourceAssets,
    reportPath: join(root, 'docs/mobile-02/release-asset-report.json'),
});
console.log('Mobile-02 release: ' + report.output.fileCount + ' files, ' +
    report.output.totalBytes + ' bytes (' + report.removedAssetBytes + ' asset bytes pruned).');
console.log(`Static release: ${out}`);
const staging = process.argv.includes('--stage-pages');
const pages = staging ? join(root, '_pages') : out;
if (staging) {
    if (out !== join(root, '_site')) throw Error('Stage Pages from the default export only');
    rmSync(pages, { recursive:true, force:true });
    cpSync(out, pages, { recursive:true });
}
if (starlight && !process.argv.includes('--pair-reference')) {
    const { publishEnsemble } = await import('./cast/publish.mjs');
    await publishEnsemble({site:pages, entry, viteManifest, practiceRoster, releaseRoster, daryaPreview, workerTemplate});
}
