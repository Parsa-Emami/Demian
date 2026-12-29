import test from 'node:test';
import assert from 'node:assert/strict';
import ArcadeLeaderboardService from '../../../resources/js/game/leaderboard/ArcadeLeaderboardService.js';
import { inactiveCaseLabel } from '../../../resources/js/game/leaderboard/CouponDeliveryActions.js';

const makeService = fetcher => new ArcadeLeaderboardService({
    baseUrl: 'https://arcade.example.test/api/v1/arcade', storage: null, identityStorage: null, fetcher,
});
const first = { token: 'A'.repeat(64), player_id: 'p1' };
const second = { token: 'B'.repeat(64), player_id: 'p2' };

test('inactive wallet history exposes only supported tracking states and never a code', () => {
    const row = { support_enabled: true, status: 'revoked', case_id: 13, case_status: 'resolved', code: 'DMC-' + 'A'.repeat(32) };
    for (const status of ['expired', 'redeemed', 'revoked']) {
        const label = inactiveCaseLabel({ ...row, status });
        assert.match(label, /پیگیری ۱۳.*رسیدگی شد/);
        assert.ok(!label.includes(row.code));
    }
    for (const patch of [{ status: 'issued' }, { status: 'reserved' }, { status: 'other' },
        { support_enabled: false }, { case_id: null }, { case_id: -1 }]) {
        assert.equal(inactiveCaseLabel({ ...row, ...patch }), '');
    }
});

for (const method of ['myWeeklyRanking', 'personalBest', 'myCoupons']) {
    test(method + ' discards old owner data and a late 401 cannot erase a rotated session', async () => {
        for (const ok of [true, false]) {
            const response = Promise.withResolvers();
            const service = makeService(() => response.promise);
            service.identity = first;
            const requested = service[method]().catch(error => ({ status: error.status }));
            service.identity = second;
            response.resolve({ ok, status: ok ? 200 : 401, json: async () => ({ my_rank: 9, data: [{ coupon_id: 7 }] }) });
            const result = await requested;
            assert.equal(service.identity, second);
            assert.deepEqual(result, method === 'myCoupons' ? ok ? [] : { status: 401 } : null);
        }
    });
}

test('a session changed in place during a private read cannot receive old coupons or lose the new token', async () => {
    for (const ok of [true, false]) {
        const response = Promise.withResolvers();
        const service = makeService(() => response.promise);
        service.identity = { ...first };
        const requested = service.myCoupons().catch(error => ({ status: error.status }));
        Object.assign(service.identity, second);
        response.resolve({ ok, status: ok ? 200 : 401, json: async () => ({ data: [{ coupon_id: 7 }] }) });
        assert.deepEqual(await requested, ok ? [] : { status: 401 });
        assert.deepEqual(service.identity, second);
    }
});

test('the current owner is signed out after an unauthorized receipt or support request', async () => {
    for (const submit of [api => api.acknowledgeCoupon(7), api => api.reportCoupon(7, 'redemption')]) {
        const service = makeService(async () => ({ ok: false, status: 401 }));
        service.identity = first;
        await assert.rejects(submit(service), { status: 401 });
        assert.equal(service.identity, null);
    }
});

test('schedule requests are public and never contact the API from Practice-only builds', async () => {
    const calls = [];
    const service = makeService(async (url, opts) => {
        calls.push({ url, opts });
        return { ok: true, json: async () => ({ current: { period_key: 'this-week' }, next: { period_key: 'next' } }) };
    });
    service.identity = first;
    assert.equal((await service.weeklySchedule()).period_key, 'this-week');
    assert.match(calls[0].url, /\/competition\/weekly$/);
    assert.equal(calls[0].opts.headers.Authorization, undefined);
    assert.equal(calls[0].opts.cache, 'no-store');
    service.baseUrl = '';
    assert.equal(await service.weeklySchedule(), null);
    assert.equal(calls.length, 1);
});

test('retrying the same support case keeps the request key and sends no coupon code', async () => {
    const calls = [];
    const service = makeService(async (url, opts) => {
        calls.push(JSON.parse(opts.body));
        if (calls.length === 1) throw Error('lost response');
        return { ok: true, json: async () => ({ data: { case_id: 9, status: 'open', idempotent_replay: true } }) };
    });
    service.identity = first;
    const key = crypto.randomUUID();
    await assert.rejects(service.reportCoupon(7, 'redemption', '', key), /lost response/);
    const response = await service.reportCoupon(7, 'redemption', '', key);
    assert.equal(response.case_id, 9);
    assert.deepEqual(calls, Array(2).fill({ category: 'redemption', description: '', request_key: key }));
    await assert.rejects(service.reportCoupon(7, 'redemption', '', 'not-a-uuid'));
    assert.equal(calls.length, 2);
});
