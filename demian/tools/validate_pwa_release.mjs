/** Mobile-07: fail production builds with broken PWA or root-relative font URLs. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { validatePublicRelease } from './release_version.mjs';
import { offlineGameIds } from './offline_pack_manifest.mjs';
import { CLASSIC_LOBBY } from './release_asset_policy.mjs';
import {
    HELIA_CLASSIC_PRESENTATION, HELIA_CLASSIC_TURNAROUND, HELIA_PRESENTATION, HELIA_TURNAROUND,
} from '../resources/js/game/characters/HeliaStarlight.js';

export function validatePwaRelease(release) {
    const root = resolve(release);
    const failures = [];
    const read = path => {
        if (!existsSync(join(root, path))) {
            failures.push('Missing deployment file: ' + path);
            return '';
        }
        return readFileSync(join(root, path), 'utf8');
    };
    const html = read('index.html');
    const atlas = /<meta name="demian-helia-presentation" content="([\d.]+)">/.exec(html)?.[1];
    const classic = /<meta name="demian-helia-classic" content="([\d.]+)">/.exec(html)?.[1];
    const sw = read('service-worker.js');
    const offline = read('offline.html');
    const manifest = read('manifest.webmanifest');
    const packJson = read('offline-packs.json');
    const packDigest = /const PACK_DIGEST = '([a-f0-9]{64})'/.exec(sw)?.[1];
    if (packDigest !== createHash('sha256').update(packJson).digest('hex')) failures.push('Worker offline manifest digest mismatch');
    read('.htaccess');
    try {
        const releaseId = /const RELEASE_ID = '([a-f0-9]{16})'/.exec(sw)?.[1];
        const publicRelease = JSON.parse(read('release-version.json'));
        validatePublicRelease(publicRelease, { html, releaseId });
        if (publicRelease.characterRenderer !== 'classic-2d'
            || publicRelease.characterPresentationRevisions?.helia !== classic
            || publicRelease.characterAtlasRevisions?.helia !== atlas
            || ((classic || atlas) && (classic !== HELIA_CLASSIC_PRESENTATION || atlas !== HELIA_PRESENTATION))) {
            failures.push('Classic renderer or art revision differs from release HTML');
        }
        const helia = /<meta name="demian-helia-preview" content="([\d.]+)">/.exec(html)?.[1];
        if (helia && publicRelease.characterRevisions?.helia !== helia) {
            failures.push('Helia preview metadata differs from release HTML');
        }
    } catch (error) {
        failures.push(error.message);
    }
    if (!html.includes('name="demian-static-release" content="true"')) {
        failures.push('Static export PWA marker missing');
    }
    if (!html.includes('href="manifest.webmanifest"')) failures.push('Relative web manifest URL missing');
    if (!sw.includes('demian-offline-v2-') || sw.includes('__DEMIAN_RELEASE_ID__')) {
        failures.push('Service worker version missing or not rendered');
    }
    if (!sw.includes("event.request") || !sw.includes("request.mode === 'navigate'")) {
        failures.push('Missing navigation offline fallback strategy');
    }
    if (!offline.includes('دمیان فعلاً آفلاین است')) failures.push('Offline explanation missing');
    try {
        const packs = JSON.parse(packJson);
        const gameIds = offlineGameIds(JSON.parse(read('build/manifest.json')));
        const version = /const RELEASE_ID = '([a-f0-9]{16})'/.exec(sw)?.[1];
        if (!version || packs.release !== version || packs.schema !== 1 ||
            !Array.isArray(packs.core) || !Array.isArray(packs.games) ||
            packs.games.length !== gameIds.length ||
            new Set(packs.games.map(game => game?.id)).size !== gameIds.length ||
            packs.maxPackBytes > 96 * 1048576) {
            failures.push('Offline packs do not match the current bounded PWA release');
        } else {
            const images = classic ? [...CLASSIC_LOBBY, HELIA_CLASSIC_TURNAROUND] : CLASSIC_LOBBY;
            for (const path of images) {
                const records = packs.core.filter(row => row.path === path);
                if (records.length !== 1 || !records[0].sha256) failures.push('Missing verified offline artwork: ' + path);
            }
            if (classic && !packs.core.some(row => row.path === HELIA_TURNAROUND)) failures.push('Missing offline turnaround fallback');
            const all = [...packs.core, ...packs.games.flatMap(game => game.files ?? [])];
            for (const item of all) {
                if (!/^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(item.path ?? '') ||
                    item.path.includes('..') || /(^|\/)api(\/|$)/.test(item.path) ||
                    !existsSync(join(root, item.path)) ||
                    !Number.isSafeInteger(item.bytes) || item.bytes < 0
                    || (item.sha256 && (!/^[a-f0-9]{64}$/.test(item.sha256)
                        || item.bytes > 2 * 1048576
                        || createHash('sha256').update(readFileSync(join(root, item.path))).digest('hex') !== item.sha256))
                    || (((/\.(?:js|css|json|html|webmanifest)$/.test(item.path) || /^icons\//.test(item.path))
                        && item.bytes <= 2 * 1048576) && !item.sha256)) {
                    failures.push('Unsafe or missing offline pack asset: ' + String(item.path));
                    continue;
                }
            }
            for (const game of packs.games) {
                if (!gameIds.includes(game.id) ||
                    game.totalBytes !== packs.coreBytes + game.bytes ||
                    game.totalBytes > packs.maxPackBytes) {
                    failures.push('Invalid offline game budget: ' + game.id);
                }
            }
        }
    } catch { failures.push('Invalid offline pack manifest JSON'); }

    try {
        const parsed = JSON.parse(manifest);
        if (parsed.start_url !== './' || parsed.scope !== './' || parsed.display !== 'standalone') {
            failures.push('PWA manifest is not portable to a nested origin path');
        }
        for (const icon of parsed.icons ?? []) {
            const path = String(icon.src);
            if (path.startsWith('/') || path.includes('..') || !existsSync(join(root, path))) {
                failures.push('PWA icon missing or nonportable: ' + path);
            }
        }
    } catch { failures.push('Invalid web manifest JSON'); }
    const cssFiles = existsSync(join(root, 'build/assets'))
        ? readdirSync(join(root, 'build/assets')).filter(name => name.endsWith('.css')) : [];
    let fontUrls = 0;
    for (const name of cssFiles) {
        const css = read('build/assets/' + name);
        for (const match of css.matchAll(/url\(\s*['"]?([^'")]+\.woff2(?:\?[^'")]+)?)['"]?\s*\)/g)) {
            const value = match[1];
            fontUrls++;
            if (value.startsWith('/')) {
                failures.push('Root-absolute CSS font URL (breaks subpaths): ' + value);
                continue;
            }
            const url = new URL(value, 'https://example.test/subpath/build/assets/' + name);
            if (!url.pathname.startsWith('/subpath/build/')) {
                failures.push('Escaping CSS font URL: ' + value);
                continue;
            }
            const resolvedFont = url.pathname.slice('/subpath/'.length);
            if (!existsSync(join(root, resolvedFont))) failures.push('Missing CSS font: ' + resolvedFont);
        }
    }
    if (fontUrls < 6) failures.push('Expected 6 locally bundled Vazirmatn WOFF2 references; found ' + fontUrls);
    if (failures.length) throw new Error('PWA hosting validation failed:\n' + failures.join('\n'));
    return { status: 'passed', fontUrls, cssFiles: cssFiles.length };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
    const root = resolve(process.env.DEMIAN_STATIC_RELEASE_DIR ?? resolve(import.meta.dirname, '..', '_site'));
    console.log('Mobile-07 PWA release validation', validatePwaRelease(root));
}
