import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyRead, summarizeBatch } from '../../../tools/load/weekly_read_lab.mjs';

const key = 'weekly:tehran:2026-12-26';
const best = i => ({
    source_game_id: 'dino-run', competition_points: Math.floor(1000 * (199 - i) / 199),
    qualified: true, cohort_size: 200, achieved_at: '2026-12-27T15:00:00Z'
});
const board = () => ({
    period_key: key, status: 'live_preview', snapshot_hash: null,
    participants: 200, qualified_participants: 200, my_rank: null, my_best: null,
    data: Array.from({ length: 20 }, (_, i) => ({
        rank: i + 1, position: i + 1, display_name: 'Lab ' + (i + 1),
        player_id: '2b069f58-9332-422a-bbde-' + String(i).padStart(12, '0'), ...best(i)
    }))
});

test('the weekly load report requires complete overlapping batches and nearest-rank percentiles', () => {
    for (const n of [50, 100, 200]) {
        const times = Array.from({ length: n }, (_, i) => n - i);
        const row = summarizeBatch(times, n, n);
        assert.equal(row.p95Ms, Math.ceil(n * .95));
        assert.equal(row.p99Ms, Math.ceil(n * .99));
        assert.equal(row.maxMs, n);
        assert.throws(() => summarizeBatch(times, n, n - 1));
        assert.throws(() => summarizeBatch(times.slice(1), n, n));
        assert.throws(() => summarizeBatch(times.with(0, NaN), n, n));
    }
});

test('weekly lab rejects mismatched periods, provisional leakage and incorrect personal standings', () => {
    const row = board();
    verifyRead('public', row, 'public', 0, key);
    assert.throws(() => verifyRead('public', row, 'public', 0, 'old'));
    for (const change of [{ code: 'fixture' }, { token_hash: 'fixture' }, { competition_points: -99 },
        { qualified: false }, { source_game_id: 'other' }, { player_id: row.data[1].player_id },
        { cohort_size: 1 }, { position: 0 }, { achieved_at: 'bad' }]) {
        const bad = board();
        Object.assign(bad.data[0], change);
        assert.throws(() => verifyRead('public', bad, 'public', 0, key));
    }
    const own = { ...board(), my_rank: 200, my_best: best(199) };
    verifyRead('personal', own, 'private, no-store', 199, key);
    assert.throws(() => verifyRead('personal', own, 'private, no-store', 198, key));
    assert.throws(() => verifyRead('public', own, 'public', 0, key));
    assert.throws(() => verifyRead('personal', own, 'private', 199, key));
});

test('the simulated standings cannot create prizes or allow caching private wallets', () => {
    verifyRead('wallet', { data: [] }, 'no-store', 0, key);
    assert.throws(() => verifyRead('wallet', { data: [{}] }, 'no-store', 0, key));
    assert.throws(() => verifyRead('wallet', { data: [] }, 'public', 0, key));
});
