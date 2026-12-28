import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { GAME_CATALOG } from '../../resources/js/game/catalog/GameCatalog.js';
import FeedbackAudioEngine from '../../resources/js/game/services/FeedbackAudioEngine.js';
import GuardianAudio from '../../resources/js/game/games/boss-arena/GuardianAudio.js';
import MenuMusic from '../../resources/js/game/services/MenuMusic.js';
import { scorePath } from '../../resources/js/game/services/LanternScore.js';
import score from '../../docs/lantern/score.json' with { type: 'json' };

const settle = () => new Promise(resolve => setImmediate(resolve));

function setup(t, Engine = FeedbackAudioEngine) {
    const requests = [];
    const sources = [];
    t.mock.method(globalThis, 'fetch', (file, options) => {
        const job = Promise.withResolvers();
        requests.push({ ...job, file, options });
        return job.promise;
    });
    const createNode = () => {
        const param = {
            value: 1, setValueAtTime(v) { this.value = v; }, cancelScheduledValues() {},
            linearRampToValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime() {},
        };
        return {
            gain: param, frequency: param, connect() {}, disconnect() {},
            start(_, offset) { this.offset = offset; }, stop() { this.stopped = true; },
        };
    };
    const context = {
        state: 'running', currentTime: 3, createGain: createNode, createOscillator: createNode,
        createBufferSource() { const n = createNode(); sources.push(n); return n; },
        decodeAudioData: async () => ({ duration: 40 }),
    };
    const engine = new Engine({ createContext: () => context });
    t.after(() => engine.dispose());
    return { engine, context, requests, sources };
}

test('the lobby, seven arcade games and arena have independent bounded release tracks', () => {
    const ids = ['lobby', ...GAME_CATALOG.map(g => g.id), 'boss-arena'];
    assert.deepEqual(new Set(score.tracks.map(t => t.id)), new Set(ids));
    assert.equal(new Set(score.tracks.map(t => t.sha256)).size, ids.length);
    for (const track of score.tracks) {
        const bytes = readFileSync(new URL('../../public/' + scorePath(track.id), import.meta.url));
        assert.equal(createHash('sha256').update(bytes).digest('hex'), track.sha256);
        assert.equal(bytes.length, track.bytes);
        assert.ok(bytes.length < 560000 && track.duration >= 36);
        assert.ok(track.peakDbtp < -1 && Math.abs(track.lufs + 18) < 1);
    }
});

test('one lazy download, late responses ignored, pause and visibility retain offset, scene exit releases PCM', async t => {
    const { engine, context, requests, sources } = setup(t);
    const ok = { ok: true, arrayBuffer: async () => new ArrayBuffer(16) };
    engine.setGame('dino-run');
    assert.equal(requests.length, 0);
    engine.unlock();
    engine.unlock();
    assert.equal(requests.length, 1);
    engine.setGame('cafe-rush');
    assert.ok(requests[0].options.signal.aborted);
    assert.equal(requests[1].file, scorePath('cafe-rush'));
    requests[0].resolve(ok);
    await settle();
    assert.equal(sources.length, 0);
    requests[1].resolve(ok);
    await settle();
    assert.equal(sources.length, 1);
    assert.equal(sources[0].loop, true);
    assert.equal(engine.musicNodes.length, 0);
    context.currentTime += 44;
    engine.setHidden(true);
    assert.ok(sources[0].stopped);
    engine.setHidden(false);
    assert.equal(sources[1].offset, 4);
    engine.setPaused(true);
    engine.setPaused(false);
    assert.equal(sources.length, 3);
    engine.configure({ musicEnabled: false });
    assert.ok(sources[2].stopped);
    assert.equal(requests.length, 2);
    engine.setGame(null);
    assert.equal(engine.score.buffer, null);
});

test('Guardian owns its track, falls back to phase music once if unavailable, and disposes with no revival', async t => {
    const { engine, requests } = setup(t, GuardianAudio);
    engine.unlock();
    engine.start();
    assert.equal(requests[0].file, scorePath('boss-arena'));
    requests[0].resolve({ ok: false });
    await settle();
    assert.equal(engine.musicNodes.length, 2);
    engine.unlock();
    assert.equal(requests.length, 1);
    engine.dispose();
    assert.equal(engine.musicNodes.length, 0);
});

test('the lobby recovers from a missing new recording once and never loads before interaction', () => {
    const music = new MenuMusic(() => ({
        paused: true, pause() {}, play() {}, load() {}, removeAttribute() {},
    }));
    music.sync();
    assert.equal(music.track, null);
    music.sync({ gesture: true });
    assert.equal(music.track.src, scorePath('lobby'));
    music.track.onerror();
    assert.equal(music.track.src, 'assets/lobby/nocturne.mp3');
    music.track.onerror();
    assert.equal(music.track, null);
    music.dispose();
});

test('Save Data and very slow connections stay on the local two-voice arrangement', t => {
    const { engine, requests } = setup(t);
    const original = Object.getOwnPropertyDescriptor(globalThis.navigator, 'connection');
    t.after(() => {
        if (original) Object.defineProperty(globalThis.navigator, 'connection', original);
        else delete globalThis.navigator.connection;
    });
    for (const value of [{saveData:true}, {effectiveType:'2g'}, {effectiveType:'slow-2g'}]) {
        Object.defineProperty(globalThis.navigator, 'connection', { configurable: true, value });
        engine.setGame('dino-run');
        engine.unlock();
        assert.equal(engine.musicNodes.length, 2);
        engine.setGame(null);
    }
    assert.equal(requests.length, 0);
});

test('the mobile web rooms and arena score leave room for the rest of the two MiB combat pack', async () => {
    const { BOSS_ARENA_ART } = await import('../../resources/js/game/combat/CombatPreview.js');
    const read = path => readFileSync(new URL('../../public/' + path, import.meta.url));
    const rooms = read(BOSS_ARENA_ART.rooms);
    assert.equal(rooms.toString('ascii', 8, 16), 'WEBPVP8 ');
    assert.equal(rooms.readUInt16LE(26) & 16383, 1536);
    assert.equal(rooms.readUInt16LE(28) & 16383, 1024);
    assert.ok(rooms.length + read(scorePath('boss-arena')).length < 950000);
});
