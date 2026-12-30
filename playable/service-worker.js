/* Mobile-09: opt-in, bounded, scope-safe offline packs.
 * Never cache authenticated API responses, score submissions, or token-bearing
 * requests. Only same-release *complete* core + game packs serve offline.
 * Do not skipWaiting during gameplay; the menu explicitly accepts updates.
 */
const RELEASE_ID = '96b9f74d60d5a930';
const PACK_DIGEST = '0a21f8211b0e7661314a2f28ebf4e33140eb3ce7956a5382e65f81a98a5d8107';
const scope = new URL(self.registration.scope);
const installation = encodeURIComponent(scope.href) + '|';
const PREFIX = 'demian-offline-v2-' + installation;
const CACHE_NAME = PREFIX + RELEASE_ID;
const CORE_PREFIX = 'demian-core-v2-' + installation;
const GAME_PREFIX = 'demian-game-v2-' + installation;
const MAX_INTEGRITY_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 30000;
const CORE_CACHE = CORE_PREFIX + RELEASE_ID;
const offlineURL = new URL('offline.html', scope).href;
const manifestURL = new URL('offline-packs.json', scope).href;
const indexURL = new URL('index.html', scope).href;
const isPublicCast = url => url.search === '?cast=higgsfield'
    && (url.pathname === scope.pathname || url.pathname === new URL(indexURL).pathname);
const roster = ["helia","hannaneh","negar","mojtaba","rez","zohre","sinoo","matin","pezhman","darya","arsal","ainaz","amin","amirreza","dandelox","elaheh","hanna","hossein","iman","kiana","marjan","mobina","mohana","mori","sadro","setayesh","tiam","uzudi","yalda"];
const practice = Array.isArray(roster);
const playPaths = [scope.pathname, new URL(indexURL).pathname];
const galleryPaths = [];
if (practice) {
    playPaths.push(new URL('play.html', scope).pathname);
    for (const page of ['cast.html', 'sheets.html', 'classic.html']) galleryPaths.push(new URL(page, scope).pathname);
}
const publicQuery = url => !url.search || isPublicCast(url) || (practice && playPaths.includes(url.pathname)
    && roster.some(slug => url.search === '?look=' + slug));
const legalURLs = ['privacy/index.html', 'terms/index.html', 'competition-rules/index.html']
    .map(path => new URL(path, scope).href);
const iconURLs = [
    new URL('icons/demian-192.png', scope).href,
    new URL('icons/demian-512.png', scope).href,
    new URL('icons/demian-notification-badge.png', scope).href,
    new URL('icons/demian-notification.png', scope).href,
];
const notificationTargets = new Set(['home', 'leaderboard', 'rewards']);
const marker = key => new URL('__offline_ready/' + key, scope).href;
const gameCache = id => GAME_PREFIX + RELEASE_ID + '-' + id;
let busy = false;
const cacheLockName = 'demian-cache-mutation:' + installation;
// Serialize cache mutation across worker generations when supported. Read-only
// navigation remains available without Web Locks; pack mutation fails closed.
const withCacheMutation = (fn, required = false) => {
    const locks = self.navigator?.locks;
    if (locks?.request) return locks.request(cacheLockName, { mode: 'exclusive' }, fn);
    if (required) throw new Error('Offline pack mutation requires a supported browser.');
    return fn();
};
async function readExistingCache(cacheName, request, options = {}) {
    // Guard named CacheStorage.match against absent/retired cache names.
    if (!await caches.has(cacheName)) return undefined;
    return caches.match(request, { ...options, cacheName });
}

self.addEventListener('push', event => {
    let payload;
    try { payload = event.data?.json(); } catch { return; }
    if (!payload || !/^[0-9a-f-]{36}$/i.test(payload.id ?? '')
        || typeof payload.title !== 'string' || typeof payload.body !== 'string'
        || !notificationTargets.has(payload.target)) return;
    event.waitUntil(self.registration.showNotification(payload.title.slice(0, 60), {
        body: payload.body.slice(0, 180),
        icon: iconURLs[0],
        badge: iconURLs[2],
        image: iconURLs[3],
        tag: 'demian-' + payload.id,
        data: { target: payload.target },
        lang: 'fa',
        dir: 'rtl',
    }));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const candidate = event.notification.data?.target;
    const target = notificationTargets.has(candidate) ? candidate : 'home';
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type: 'window' });
        for (const client of windows) {
            const url = new URL(client.url);
            if (url.origin !== scope.origin
                || ![scope.pathname, new URL('index.html', scope).pathname].includes(url.pathname)) continue;
            try {
                await client.focus();
                client.postMessage({ type: 'DEMIAN_PUSH_OPEN', target });
                return;
            } catch {}
        }
        const landing = new URL('./', scope);
        if (target !== 'home') landing.hash = 'demian-notice=' + target;
        await self.clients.openWindow(landing.href);
    })());
});

async function isReady(cacheName, key) {
    if (!(await caches.has(cacheName))) return false;
    return Boolean(await readExistingCache(cacheName, marker(key)));
}
async function installedGames(manifest) {
    const coreReady = await isReady(CORE_CACHE, 'core');
    const games = {};
    for (const game of manifest.games) {
        games[game.id] = coreReady && await isReady(gameCache(game.id), game.id);
    }
    return { release: RELEASE_ID, coreReady, games };
}
async function readManifest({ installing = false } = {}) {
    // Every installation validates a fresh manifest against its own script digest.
    // A cached prior release must never authorize a stale worker installation.
    let response = installing ? undefined : await readExistingCache(CACHE_NAME, manifestURL);
    if (!response) {
        response = await fetch(manifestURL, { cache: 'no-store', credentials: 'omit', redirect: 'error' });
        if (!response.ok) throw new Error('Offline pack manifest is unavailable.');
        try {
            await validatePackManifest(response.clone());
        } catch (error) {
            if (!installing || !practice) throw error;
            response = await fetch(manifestURL + '?release=' + RELEASE_ID, {
                cache: 'no-store', credentials: 'omit', redirect: 'error',
            });
            if (!response.ok) throw error;
            await validatePackManifest(response.clone());
        }
        if (installing) await (await caches.open(CACHE_NAME)).put(manifestURL, response.clone());
    }
    return validatePackManifest(response);
}
async function validatePackManifest(response) {
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > MAX_INTEGRITY_BYTES) throw new Error('Offline pack manifest too large.');
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
    if (digest !== PACK_DIGEST) throw new Error('Offline pack manifest checksum mismatch.');
    const manifest = JSON.parse(new TextDecoder().decode(bytes));
    if (manifest.schema !== 1 || manifest.release !== RELEASE_ID || !Array.isArray(manifest.games)
        || !Array.isArray(manifest.core) || manifest.coreBytes > manifest.maxPackBytes
        || manifest.maxPackBytes > 96 * 1024 * 1024) {
        throw new Error('Offline pack manifest does not match this release.');
    }
    return manifest;
}
function localAsset(record) {
    const path = record?.path;
    if (typeof path !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9/_\-.]*$/.test(path)
        || path.includes('..') || path.startsWith('api/') || path.includes('/api/')) {
        throw new Error('Unsafe offline asset path.');
    }
    const url = new URL(path, scope);
    if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) {
        throw new Error('Offline asset escaped the installation scope.');
    }
    return url.href;
}
async function fetchOfflineResource(url) {
    // A single transient outage must not leave a half-ready game. Never retry
    // missing assets (404), malformed releases, quota errors or auth requests.
    for (let attempt = 0; attempt < 2; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        try {
            const response = await fetch(url, {
                cache: 'no-store', credentials: 'omit', redirect: 'error',
                signal: controller.signal,
            });
            if (response.ok && response.type !== 'opaque') {
                // Lifetime of the fetch must include body consumption. Caller
                // clears the timer after the body is cached and/or checked.
                return { response, cancel: () => clearTimeout(timer) };
            }
            clearTimeout(timer);
            if (![408, 429, 500, 502, 503, 504].includes(response.status) || attempt === 1) {
                throw new Error('Offline asset unavailable (HTTP ' + response.status + ')');
            }
        } catch (error) {
            clearTimeout(timer);
            if (attempt === 1 || (!['AbortError', 'TypeError'].includes(error?.name)
                && ![408, 429, 500, 502, 503, 504].includes(error?.status))) throw error;
        }
        await new Promise(done => setTimeout(done, 200 * (attempt + 1)));
    }
    throw new Error('Offline asset retry exhausted.');
}

async function verifyOfflineResource(response, record) {
    if (!record.sha256) return;
    if (!/^[a-f0-9]{64}$/.test(record.sha256) || !Number.isSafeInteger(record.bytes)
        || record.bytes < 0 || record.bytes > MAX_INTEGRITY_BYTES) {
        throw new Error('Invalid release integrity metadata.');
    }
    // The clone's decoded bytes are capped at 2 MiB. Large textures remain
    // on the normal sequential CacheStorage path, not duplicated in JS heap.
    const bytes = await response.clone().arrayBuffer();
    if (bytes.byteLength !== record.bytes) throw new Error('Offline asset size mismatch: ' + record.path);
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
        byte => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== record.sha256) throw new Error('Offline asset checksum mismatch: ' + record.path);
}

async function downloadFiles(cacheName, key, files, notify, initial = 0, total = files.length) {
    const existing = await isReady(cacheName, key);
    if (existing) return initial + files.length;
    // Incomplete downloads are never regarded as ready. A failed transaction
    // deletes its own cache but never touches a previously completed core.
    await caches.delete(cacheName);
    const cache = await caches.open(cacheName);
    let done = initial;
    try {
        for (const record of files) {
            const url = localAsset(record);
            const { response, cancel } = await fetchOfflineResource(url);
            try {
                await verifyOfflineResource(response, record);
                await cache.put(url, response);
            } finally {
                cancel();
            }
            done++;
            notify({ type: 'PROGRESS', done, total, path: record.path });
        }
        await cache.put(marker(key), new Response('ready:' + RELEASE_ID, {
            headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
        }));
        return done;
    } catch (error) {
        await caches.delete(cacheName);
        throw error;
    }
}
async function downloadGame(id, notify) {
    if (busy) throw new Error('Another offline download is running.');
    busy = true;
    try {
        if (!await caches.has(CACHE_NAME)) throw new Error('Retired offline release.');
        const manifest = await readManifest();
        const game = manifest.games.find(row => row.id === id);
        if (!game || !Array.isArray(game.files) || game.totalBytes > manifest.maxPackBytes) {
            throw new Error('Unsupported or oversized offline game.');
        }
        const total = manifest.core.length + game.files.length;
        const done = await downloadFiles(CORE_CACHE, 'core', manifest.core, notify, 0, total);
        await downloadFiles(gameCache(id), id, game.files, notify, done, total);
        return { id, ...await installedGames(manifest) };
    } finally { busy = false; }
}
async function removeGame(id) {
    if (busy) throw new Error('Wait for the active download to finish.');
    if (!await caches.has(CACHE_NAME)) throw new Error('Retired offline release.');
    const manifest = await readManifest();
    if (!manifest.games.some(game => game.id === id)) throw new Error('Unknown offline game.');
    await caches.delete(gameCache(id));
    const state = await installedGames(manifest);
    if (!Object.values(state.games).some(Boolean)) {
        await caches.delete(CORE_CACHE);
        state.coreReady = false;
    }
    return state;
}

self.addEventListener('install', event => {
    event.waitUntil(withCacheMutation(async () => {
        try {
            await readManifest({ installing: true });
            const cache = await caches.open(CACHE_NAME);
            await cache.addAll([offlineURL, ...iconURLs, ...legalURLs].map(url => new Request(url, { cache: 'no-store', credentials: 'omit', redirect: 'error' })));
        } catch (error) { await caches.delete(CACHE_NAME); throw error; }
    }));
    // A waiting worker never activates in the middle of a game.
});
self.addEventListener('activate', event => {
    event.waitUntil(withCacheMutation(async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(key => (
            key.startsWith(PREFIX) || key.startsWith(CORE_PREFIX) || key.startsWith(GAME_PREFIX)
        ) && key !== CACHE_NAME && key !== CORE_CACHE &&
            !key.startsWith(GAME_PREFIX + RELEASE_ID + '-')).map(key => caches.delete(key)));
        await self.clients.claim();
    }));
});
self.addEventListener('message', event => {
    if (!event.source?.url) return;
    const caller = new URL(event.source.url);
    if (caller.origin !== scope.origin || !publicQuery(caller) || (!playPaths.includes(caller.pathname)
        && !(practice && caller.pathname === new URL('classic.html', scope).pathname))) return;
    const type = event.data?.type;
    if (type === 'DEMIAN_ACTIVATE_UPDATE') {
        // A caller may bind an activation acknowledgement to this exact
        // waiting worker. Older clients without a port remain supported.
        const port = event.ports?.[0];
        event.waitUntil((async () => {
            if (event.data.release && event.data.release !== RELEASE_ID) {
                port?.postMessage({ type: 'ERROR', release: RELEASE_ID });
                return;
            }
            await self.skipWaiting();
            port?.postMessage({ type: 'ACTIVATION_REQUESTED', release: RELEASE_ID });
        })());
        return;
    }
    if (!['DEMIAN_PACK_STATUS', 'DEMIAN_PACK_DOWNLOAD', 'DEMIAN_PACK_REMOVE'].includes(type)) return;
    const port = event.ports?.[0];
    if (!port) return;
    const notify = payload => port.postMessage(payload);
    event.waitUntil((async () => {
        try {
            let result;
            if (type === 'DEMIAN_PACK_DOWNLOAD') result = await withCacheMutation(() => downloadGame(event.data.id, notify), true);
            else if (type === 'DEMIAN_PACK_REMOVE') result = await withCacheMutation(() => removeGame(event.data.id), true);
            else result = await withCacheMutation(async () => installedGames(await readManifest()));
            notify({ type: 'DONE', ...result });
        } catch (error) {
            notify({ type: 'ERROR', message: String(error?.message ?? 'Offline pack failed.') });
        }
    })());
});
async function fromOfflineCaches(url) {
    // Never serve incomplete caches or unlisted assets. Only current-release
    // resources are used; ignoreSearch supports sprite_rev/cache-busting URLs.
    if (!await isReady(CORE_CACHE, 'core')) return null;
    const manifest = await readManifest();
    const resourcePath = url.pathname.slice(scope.pathname.length);
    const coreAllowed = manifest.core.some(row => row.path === resourcePath);
    if (coreAllowed) {
        const result = await readExistingCache(CORE_CACHE, url.href, { ignoreSearch: true });
        if (result) return result;
    }
    for (const game of manifest.games) {
        if (!game.files.some(row => row.path === resourcePath)) continue;
        if (!await isReady(gameCache(game.id), game.id)) continue;
        const result = await readExistingCache(gameCache(game.id), url.href, { ignoreSearch: true });
        if (result) return result;
    }
    return null;
}
self.addEventListener('fetch', event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== scope.origin ||
        !url.pathname.startsWith(scope.pathname)) return;
    // Browsers often use credentials:'include' even for ordinary <img> and
    // font requests. Public, allowlisted static assets may be served offline,
    // but private JSON/fetch GETs and all authenticated/API calls are bypassed.
    // Native tenant pages and modules are network-only, even for navigation.
    // Never substitute the legacy offline shell for a private tenant surface.
    if (/(^|\/)_(?:dea-native|dea-closure02(?:b)?)(\/|$)/.test(url.pathname)) return;
    const publicStatic = ['image', 'font', 'style', 'script'].includes(request.destination);
    if (/(^|\/)api(\/|$)/.test(url.pathname) ||
        request.headers.has('Authorization') ||
        (request.mode !== 'navigate' && request.credentials === 'include' && !publicStatic)) return;
    if (request.mode === 'navigate') {
        if (!publicQuery(url) || ![...playPaths, ...galleryPaths,
            ...legalURLs.map(value => new URL(value).pathname),
            ...legalURLs.map(value => new URL('./', value).pathname)].includes(url.pathname)) return;
        event.respondWith((async () => {
            try {
                const network = await fetch(new Request(request, { cache: 'no-store' }));
                return network;
            } catch {
                return withCacheMutation(async () => {
                const legalPath = url.pathname.slice(scope.pathname.length);
                const legalIndex = ['privacy/', 'terms/', 'competition-rules/'].includes(legalPath)
                    ? new URL(legalPath + 'index.html', scope).href : null;
                return (legalIndex ? await readExistingCache(CACHE_NAME, legalIndex) : null) ||
                    await readExistingCache(CACHE_NAME, request) ||
                    (playPaths.includes(url.pathname) ? await fromOfflineCaches(new URL(indexURL)) : null) ||
                    (galleryPaths.includes(url.pathname) ? await fromOfflineCaches(url) : null) ||
                    await readExistingCache(CACHE_NAME, offlineURL) || Response.error();
                });
            }
        })());
        return;
    }
    if (iconURLs.includes(url.href)) {
        event.respondWith((async () => {
            // Serialize the has/match pair with activation; network fallback
            // happens after the lock is released, never while holding it.
            const cached = await withCacheMutation(() => readExistingCache(CACHE_NAME, request));
            return cached || fetch(request);
        })());
        return;
    }
    event.respondWith((async () => {
        try { return await fetch(request); }
        catch { return await withCacheMutation(() => fromOfflineCaches(url)) || Response.error(); }
    })());
});
