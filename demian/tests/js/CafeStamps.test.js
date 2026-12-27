import test from 'node:test';
import assert from 'node:assert/strict';
import EventBus from '../../resources/js/game/core/EventBus.js';
import CafeStamps, { stampGoals } from '../../resources/js/game/shell/CafeStamps.js';

const ids = ['open-world', 'dino-run', 'after-hours', 'cafe-rush', 'cafe-critters', 'coffee-crash', 'cafe-drift', 'boss-arena'];
const catalog = ids.map(id => ({ id, available: true }));
const date = (day, hour = 12) => new Date(2026, 11, day, hour);
const memory = () => ({
    getItem() { return this.value; },
    setItem(key, value) { this.value = value; },
});

test('the daily cafe route rotates through the playable catalog without uninstalled games', () => {
    assert.deepEqual(Object.keys(stampGoals).sort(), [...ids].sort());
    for (const count of [7, 8]) {
        const list = [...catalog.slice(0, count), { id: 'archived', available: false }];
        const book = new CafeStamps(list, memory());
        const seen = new Set();
        for (let day = 27; day < 27 + count; day++) {
            const route = book.read(date(day));
            assert.equal(new Set(route.today).size, 3);
            assert.deepEqual(route.today, book.read(date(day, 23)).today);
            route.today.forEach(id => seen.add(id));
            assert(!route.today.some(id => book.read(date(day + 1)).today.includes(id)));
        }
        assert.deepEqual([...seen].sort(), ids.slice(0, count).sort());
    }
});

test('only opted-in actions in the active game collect stamps, once per game per local day', () => {
    const storage = memory();
    const book = new CafeStamps(catalog, storage);
    assert.equal(book.record('dino-run', 'passed', date(27)), false);
    assert.equal(storage.value, undefined);
    book.toggle();
    const [first, next] = book.read(date(27)).today;
    for (const kind of ['loading', 'start', 'miss', 'arrival', 'served-wrong']) assert(!book.record(first, kind, date(27)));
    assert(book.record(first, stampGoals[first].kind, date(27)));
    assert.equal(book.read(date(27)).next, next);
    for (const id of ids) {
        const kind = stampGoals[id].kind;
        book.record(id, kind, date(27));
        assert(!book.record(id, kind, date(27, 23)));
    }
    const saved = new CafeStamps(catalog, storage);
    assert.equal(saved.read(date(27)).next, undefined);
    assert.equal(saved.read(date(27)).owned, 8);
    assert.equal(saved.read(date(28)).complete, 0);
    assert(saved.record('open-world', 'jump', date(29)));
    assert(!saved.record('open-world', 'jump', date(28)));
    assert.equal(saved.read(date(29)).entries['open-world'].count, 2);
    saved.toggle();
    assert(!new CafeStamps(catalog, storage).enabled);
    assert.equal(saved.read(date(40)).owned, 8);
});

test('signals require the selected game and listeners are released', () => {
    const bus = new EventBus();
    const book = new CafeStamps(catalog, memory());
    book.toggle();
    const off = book.listen(bus, () => 'dino-run');
    bus.emit('game:session-started', { gameId: 'dino-run' });
    bus.emit('feedback:cue', { gameId: 'after-hours', kind: 'card' });
    assert.equal(book.read().owned, 0);
    bus.emit('feedback:cue', { gameId: 'dino-run', kind: 'passed' });
    assert.equal(book.read().owned, 1);
    off();
    assert.equal(bus.listeners.get('feedback:cue').size, 0);
    assert.equal(bus.listeners.get('game:milestone').size, 0);
});

test('malformed saves, unavailable storage and hidden combat preserve a usable local album', () => {
    const storage = memory();
    storage.value = '{broken';
    assert.equal(new CafeStamps(catalog, storage).enabled, false);
    storage.value = JSON.stringify({ version: 1, enabled: true, entries: { 'dino-run': { count: -1 }, 'unknown': { count: 4 } } });
    const book = new CafeStamps(catalog, storage);
    assert.equal(book.read().owned, 0);
    assert(book.record('boss-arena', 'hit'));
    const other = new CafeStamps(catalog.slice(0, 7), storage);
    assert(!other.record('boss-arena', 'hit'));
    assert.equal(other.read().owned, 0);
    other.toggle();
    assert.equal(new CafeStamps(catalog, storage).read().owned, 1);
    const temporary = new CafeStamps(catalog, { getItem() { throw Error(); }, setItem() { throw Error(); } });
    temporary.toggle();
    assert(temporary.record('cafe-rush', 'served'));
    assert(temporary.temporary);
    assert.equal(temporary.read().owned, 1);
});
