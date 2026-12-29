import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const root = resolve(import.meta.dirname, '../..');
const profiles = [50, 100, 200];
const workers = 8;

export function summarizeBatch(times, clients, peak) {
    assert.ok(profiles.includes(clients) && times.length === clients && peak === clients);
    assert.ok(times.every(ms => Number.isFinite(ms) && ms > 0));
    const ordered = [...times].sort((a, b) => a - b);
    const percentile = p => Math.ceil(ordered[Math.ceil(p * ordered.length) - 1]);
    return { clients, peak, p50Ms: percentile(.5), p95Ms: percentile(.95), p99Ms: percentile(.99), maxMs: percentile(1) };
}

export function verifyRead(kind, data, cache, index, period) {
    if (kind !== 'public') assert.match(cache, /\bno-store\b/);
    if (kind === 'wallet') {
        assert.deepEqual(data, { data: [] });
        return;
    }
    assert.ok(kind === 'public' || kind === 'personal');
    assert.equal(data.period_key, period);
    assert.equal(data.status, 'live_preview');
    assert.equal(data.snapshot_hash, null);
    assert.equal(data.participants, 200);
    assert.equal(data.qualified_participants, 200);
    assert.equal(data.data.length, 20);
    assert.equal(data.my_rank, kind === 'public' ? null : index + 1);
    const best = (i, row) => {
        assert.ok(typeof row.achieved_at === 'string' && Number.isFinite(Date.parse(row.achieved_at)));
        return {
            source_game_id: 'dino-run', competition_points: Math.floor(1000 * (199 - i) / 199),
            cohort_size: 200, qualified: true, achieved_at: row.achieved_at
        };
    };
    if (kind === 'personal') assert.deepEqual(data.my_best, best(index, data.my_best));
    else assert.equal(data.my_best, null);
    assert.equal(new Set(data.data.map(row => row.player_id)).size, 20);
    for (const [i, row] of data.data.entries()) {
        assert.match(row.player_id, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
        assert.deepEqual(row, {
            rank: i + 1, position: i + 1, player_id: row.player_id,
            display_name: 'Lab ' + (i + 1), ...best(i, row)
        });
    }
}

async function run() {
    assert.equal(process.argv.length, 2, 'The lab accepts no remote target or credentials.');
    assert.notEqual(process.platform, 'win32', 'Use a Unix PHP CLI with worker support.');
    const storage = mkdtempSync(join(tmpdir(), 'demian-weekly-'));
    const db = join(storage, 'weekly.sqlite');
    const env = {
        PATH: process.env.PATH, LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH, PHPRC: process.env.PHPRC,
        PHP_INI_SCAN_DIR: process.env.PHP_INI_SCAN_DIR, TMPDIR: tmpdir(), APP_ENV: 'testing',
        APP_KEY: 'base64:' + randomBytes(32).toString('base64'), APP_DEBUG: 'false',
        DB_CONNECTION: 'sqlite', DB_URL: '', DB_DATABASE: db, LARAVEL_STORAGE_PATH: storage,
        CACHE_STORE: 'file', CACHE_PREFIX: 'weekly-lab', SESSION_DRIVER: 'array', MAIL_MAILER: 'array',
        QUEUE_CONNECTION: 'sync', BROADCAST_CONNECTION: 'null', LOG_CHANNEL: 'single',
        APP_CONFIG_CACHE: join(storage, 'config.php'), APP_ROUTES_CACHE: join(storage, 'routes.php')
    };
    let server;
    try {
        for (const dir of ['framework/cache/data', 'framework/views', 'framework/sessions', 'logs']) {
            mkdirSync(join(storage, dir), { recursive: true });
        }
        writeFileSync(db, '', { flag: 'wx', mode: 0o600 });
        const { period, tokens } = JSON.parse(execFileSync('php', ['tools/load/weekly_read_fixture.php'], {
            cwd: root, env, encoding: 'utf8', timeout: 90000
        }));
        assert.equal(new Set(tokens).size, 200);
        const socket = createServer();
        socket.listen(0, '127.0.0.1');
        await once(socket, 'listening');
        const host = '127.0.0.1:' + socket.address().port;
        await new Promise(resolve => socket.close(resolve));
        const base = 'http://' + host + '/api/v1/arcade';
        server = spawn('php', ['-d', 'opcache.enable_cli=1', '-S', host,
            join(root, 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')], {
            cwd: join(root, 'public'), detached: true, stdio: 'ignore',
            env: { ...env, APP_URL: 'http://' + host, PHP_CLI_SERVER_WORKERS: String(workers) }
        });
        await once(server, 'spawn');
        let ready = false;
        for (let i = 0; i < 50 && !ready; i++) {
            await sleep(100);
            assert.equal(server.exitCode, null, 'The isolated server stopped.');
            const response = await fetch(base + '/competition/weekly', {
                redirect: 'error', signal: AbortSignal.timeout(10000)
            }).catch(() => null);
            if (response) {
                assert.equal(response.status, 200);
                assert.equal((await response.json()).current.period_key, period);
                ready = true;
            }
        }
        assert.ok(ready);
        const batches = [];
        for (const clients of profiles) {
            for (const [kind, path] of [['public', '/competition/leaderboard'],
                ['personal', '/player/competition/leaderboard'], ['wallet', '/player/coupons']]) {
                let active = 0, peak = 0;
                const times = await Promise.all(tokens.slice(0, clients).map(async (token, index) => {
                    const start = performance.now();
                    peak = Math.max(peak, ++active);
                    const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(30000),
                        headers: { Accept: 'application/json', ...kind === 'public' ? {} : { Authorization: 'Bearer ' + token } }
                    });
                    assert.equal(response.status, 200, kind + ' HTTP ' + response.status);
                    const data = await response.json();
                    active--;
                    verifyRead(kind, data, response.headers.get('cache-control') ?? '', index, period);
                    return performance.now() - start;
                }));
                batches.push({ kind, ...summarizeBatch(times, clients, peak) });
            }
        }
        console.log(JSON.stringify({ environment: 'loopback PHP CLI, disposable SQLite and simulated standings',
            workers, productionCapacityCertified: false, realPrizesIssued: false, batches }, null, 2));
    } finally {
        if (server?.pid && server.exitCode === null) {
            try { process.kill(-server.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
            await Promise.race([once(server, 'exit'), sleep(2000, null, { ref: false })]);
        }
        rmSync(storage, { force: true, recursive: true });
    }
}
if (import.meta.main) await run();
