import test from 'node:test';
import assert from 'node:assert/strict';
import {
    weeklyView, matchWeeklyBoard, entryDeadline, qualificationText, personalStanding, boardSummary,
} from '../../../resources/js/game/leaderboard/WeeklyStandings.js';

const board = {
    mode: 'online', period_key: 'weekly:tehran:2026-11-14', status: 'live_preview', is_current: true,
    server_time: '2026-11-20T20:29:26Z', next_reset_at: '2026-11-20T20:30:00Z',
    qualified_participants: 21, participants: 45, rules: { minimum_cohort: 20, maximum_points: 1000 },
};
const schedule = {
    ...board, status: 'active', ends_at: board.next_reset_at,
    new_starts_close_at: '2026-11-20T20:29:30Z', completion_deadline_at: '2026-11-20T20:45:00Z',
};
const personal = {
    ...board, my_rank: 33, my_best: { competition_points: 421, source_game_id: 'cafe-rush', qualified: false, cohort_size: 16 },
};

test('weekly views reject an archive from another selected Saturday and an expired live response', () => {
    assert.equal(matchWeeklyBoard(board, ''), true);
    assert.equal(matchWeeklyBoard(board, '2026-11-14'), false);
    const archived = { ...board, status: 'finalized', is_current: false };
    assert.equal(matchWeeklyBoard(archived, '2026-11-14'), true);
    assert.equal(matchWeeklyBoard(archived, '2026-11-07'), false);
    assert.equal(matchWeeklyBoard(archived, ''), false);
    assert.equal(matchWeeklyBoard({ ...board, mode: 'device' }, ''), false);
    assert.equal(matchWeeklyBoard({ ...board, server_time: board.next_reset_at }, ''), false);
});

test('server start cutoff closes before reset without relying on the phone date', () => {
    assert.equal(entryDeadline(board, schedule, 7999, 4000), 1);
    assert.equal(entryDeadline(board, schedule, 8000, 4000), 0);
    assert.equal(entryDeadline(board, { ...schedule, server_time: '2026-11-20T20:29:31Z' }, 4000, 4000), 0);
    for (const invalid of [null, { ...schedule, status: 'scheduled' }, { ...schedule, period_key: 'another' },
        { ...schedule, new_starts_close_at: 'bad' }, { ...schedule, ends_at: '2026-11-27T20:30:00Z' }]) {
        assert.equal(entryDeadline(board, invalid, 4000, 4000), null);
    }
});

test('weekly qualification comes from server cohort data, separate from a financial entitlement', () => {
    assert.match(boardSummary(board), /۲۱.*۴۵/);
    assert.match(qualificationText(personal.my_best, board), /۱۶.*۲۰/);
    assert.match(personalStanding(board, personal), /۳۳.*۴۵.*۴۲۱.*۴ نفر/);
    assert.doesNotMatch(personalStanding(board, personal), /جایزه|برنده/);
    const noThreshold = { ...board, rules: {} };
    assert.doesNotMatch(qualificationText(personal.my_best, noThreshold), /۲۰/);
    assert.doesNotMatch(personalStanding(noThreshold, personal), /۴ نفر/);
    const qualified = { ...personal.my_best, qualified: true, cohort_size: 24 };
    assert.doesNotMatch(personalStanding(board, { ...personal, my_best: qualified }), /۴ نفر/);
});

test('private results cannot leak into a different season or turn a failed request into an empty score', () => {
    for (const stale of [null, { ...personal, period_key: 'next' }, { ...personal, status: 'finalized' },
        { ...personal, my_rank: 0 }, { ...personal, my_rank: 55 }]) {
        assert.doesNotMatch(personalStanding(board, stale), /۴۲۱|ثبت نکرده/);
    }
    const final = { ...board, status: 'finalized', snapshot_hash: 'archiveA', is_current: false };
    assert.doesNotMatch(personalStanding(final, { ...personal, ...final, snapshot_hash: 'archiveB' }), /۴۲۱/);
    assert.match(personalStanding(final, { ...personal, ...final }), /۴۲۱/);
    assert.match(personalStanding(board, { ...board, my_rank: null, my_best: null }), /ثبت نکرده/);
});

test('a complete owner snapshot serves both views with one read and no private fields on the shared board', async () => {
    const snapshot = { ...board, data: [{ rank: 1 }], my_best: { competition_points: 12 }, my_rank: 42 };
    let reads = 0;
    const service = {
        async myWeeklyRanking() { reads++; return snapshot; },
        async weeklyRanking() { throw Error('duplicate read'); }
    };
    const view = await weeklyView(service, '');
    assert.equal(view.own, snapshot);
    assert.deepEqual(view.board.data, snapshot.data);
    assert.ok(!('my_best' in view.board || 'my_rank' in view.board));
    assert.equal(reads, 1);
});

test('missing, partial and late owner snapshots fall back to the requested public week', async () => {
    for (const own of [null, { ...board, data: undefined }, { ...board, data: [], is_current: false }]) {
        const view = await weeklyView({
            async myWeeklyRanking() { return own; },
            async weeklyRanking(week) { assert.equal(week, ''); return board; },
        }, '');
        assert.equal(view.board, board);
    }
});
