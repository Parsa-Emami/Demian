import test from 'node:test';
import assert from 'node:assert/strict';
import EventBus from '../../resources/js/game/core/EventBus.js';
import StageFinish, { stagePalette, wantsStage } from '../../resources/js/game/rendering2d/StageFinish.js';
import SettingsStore from '../../resources/js/game/settings/SettingsStore.js';
import { RENDER_PROFILES as profiles } from '../../resources/js/game/performance/RenderQuality.js';

const games = ['open-world','dino-run','after-hours','cafe-rush','cafe-critters','coffee-crash','cafe-drift','boss-arena'];

test('each stage has its own two light colours and light position', () => {
    const lights = games.map(stagePalette);
    assert.equal(new Set(lights.map(p => p.join())).size, games.length);
    assert.ok(lights.every(p => p.length === 8 && p.every(x => x >= 0 && x <= 1)));
    assert.equal(stagePalette('constructor'), null);
});

test('finish preferences persist independently of density and reset safely', () => {
    const data = new Map();
    const storage = { getItem:key => data.get(key), setItem:(key, value) => data.set(key, value) };
    const load = () => new SettingsStore({ storage });
    const store = load();
    assert.equal(store.snapshot().finish, 'cinema');
    data.set(store.storageKey, JSON.stringify({ musicEnabled:false }));
    assert.equal(load().snapshot().finish, 'cinema');
    assert.equal(load().snapshot().musicEnabled, false);
    store.update({finish:'auto'});
    assert.equal(load().snapshot().finish, 'auto');
    store.update({finish:'cinema'});
    assert.equal(load().snapshot().finish, 'cinema');
    assert.equal(load().qualityExplicit, false);
    store.update({finish:'classic'});
    assert.equal(load().snapshot().finish, 'classic');
    store.reset();
    assert.equal(load().snapshot().finish, 'cinema');
    assert.equal(store.update({ finish:'invalid' }).finish, 'cinema');
});

test('limited connections, high contrast, grade toggle and performance settings win', () => {
    const cinema = { finish:'cinema' };
    const auto = { finish:'auto' };
    assert.ok(wantsStage(auto, profiles.high, undefined, true));
    assert.ok(!wantsStage(auto, profiles.balanced, undefined, true));
    assert.ok(!wantsStage(auto, profiles.high, {effectiveType:'3g'}, true));
    assert.ok(wantsStage(cinema, profiles.balanced, undefined, true));
    assert.ok(!wantsStage(cinema, profiles.performance, {}, true));
    assert.ok(!wantsStage(cinema, profiles.high, {}, false));
    assert.ok(!wantsStage({...cinema, hudContrast:'high'}, profiles.high, {}, true));
    for (const net of [{saveData:true}, {effectiveType:'slow-2g'}, {effectiveType:'2g'}]) {
        assert.ok(!wantsStage(cinema, profiles.high, net, true));
    }
});

function fixture(t, adapter='fast', mode='auto') {
    const events = new EventBus();
    const calls = [];
    const gl = {
        isContextLost: () => false,
        getExtension: () => ({ loseContext:() => calls.push('lost') }),
        getParameter: () => adapter,
    };
    const layer = Object.assign(new EventTarget(), {
        setAttribute() {}, dataset:{}, style:{}, getContext:() => gl, remove:() => calls.push('remove'),
    });
    globalThis.document = { createElement:() => layer, hidden:false };
    const style = { setProperty(key, value) { this[key] = value; } };
    const surface = { quality:profiles.high, canvas:{}, container:{ style, dataset:{}, append:() => calls.push('append') } };
    const createStage = () => ({ render:() => calls.push('draw'), dispose:() => calls.push('dispose') });
    const stage = new StageFinish(surface, events, async () => ({ createStage }));
    t.after(() => {
        stage.dispose();
        delete globalThis.document;
    });
    events.emit('settings:applied', { finish:mode });
    if (mode === 'auto') events.emit('game:first-playable-frame', { gameId:'after-hours' });
    return { events, stage, calls };
}

test('returning to menu while Three loads drops the pending frame and its context', async t => {
    const { events, stage, calls } = fixture(t);
    const pending = stage.prepare(stage.generation);
    events.emit('application:menu-shown');
    await pending;
    assert.deepEqual(calls, ['remove','lost']);
    stage.dispose();
    events.emit('game:first-playable-frame', { gameId:'dino-run' });
    assert.equal(stage.id, null);
});

test('automatic mode bypasses software devices before the module is downloaded', async t => {
    const { stage, calls } = fixture(t, 'ANGLE SwiftShader');
    stage.load = () => calls.push('download');
    await stage.prepare(stage.generation);
    assert.deepEqual(calls, ['lost']);
    stage.start('cafe-rush');
    assert.equal(stage.context, null);
});

test('slow automatic presentation releases once while the original surface stays available', async t => {
    const { stage, calls } = fixture(t);
    await stage.prepare(stage.generation);
    for (let i=0; i<36; i++) stage.observe(1 / 30);
    assert.ok(stage.session);
    for (let i=0; i<36; i++) stage.observe(1 / 18);
    stage.draw();
    assert.deepEqual(calls, ['append','draw','remove','dispose','lost']);
    assert.equal(stage.surface.container.dataset.stageFinish, 'classic');
    assert.equal(stage.session, null);
});

test('cinema colours each first frame before the optional renderer is scheduled', t => {
    const { stage, calls, events } = fixture(t, 'fast', 'cinema');
    const { dataset, style } = stage.surface.container;
    for (const id of games) {
        stage.prime(id);
        stage.draw();
        assert.equal(dataset.stageFinish, 'cinema');
        assert.equal(stage.upgrade, false);
        assert.equal(style['--stage-lamp'], stagePalette(id).slice(6).map(v => Math.round(v*100) + '%').join(' '));
        assert.match(style['--stage-key'], /^\d+ \d+ \d+$/);
        assert.notEqual(style['--stage-key'], style['--stage-shade']);
    }
    assert.equal(stage.timer, undefined);
    assert.deepEqual(calls, []);
    events.emit('game:first-playable-frame', { gameId:games.at(-1) });
    assert.ok(stage.upgrade);
    events.emit('game:completed');
    assert.equal(dataset.stageFinish, 'classic');
});

test('loss, a slow renderer and a failed import keep the cinematic canvas lit', async t => {
    const { stage, events } = fixture(t, 'fast', 'cinema');
    const { dataset } = stage.surface.container;
    for (const reason of ['loss','slow','missing']) {
        stage.prime('dino-run');
        stage.start('dino-run');
        if (reason === 'missing') stage.load = async () => { throw Error('offline'); };
        await stage.prepare(stage.generation);
        if (reason !== 'missing') assert.equal(dataset.stageFinish, 'three');
        if (reason === 'loss') stage.layer.dispatchEvent(new Event('webglcontextlost'));
        if (reason === 'slow') for (let i=0; i<36; i++) stage.observe(1 / 18);
        stage.draw();
        assert.equal(stage.session, null);
        assert.equal(dataset.stageFinish, 'cinema');
    }
    events.emit('settings:applied', { finish:'cinema', hudContrast:'high' });
    assert.equal(dataset.stageFinish, 'classic');
    events.emit('settings:applied', { finish:'cinema' });
    assert.equal(dataset.stageFinish, 'cinema');
    events.emit('settings:applied', { finish:'classic' });
    assert.equal(dataset.stageFinish, 'classic');
});

test('software rendering keeps cinematic colour and skips the module across restarts', async t => {
    const { stage, calls } = fixture(t, 'SwiftShader', 'cinema');
    stage.start('open-world');
    await stage.prepare(stage.generation);
    stage.prime('open-world');
    stage.start('open-world');
    assert.deepEqual(calls, ['lost']);
    assert.equal(stage.surface.container.dataset.stageFinish, 'cinema');
    assert.equal(stage.software, true);
});

test('a late shader cannot replace the colours of the next session', async t => {
    const { stage, calls } = fixture(t, 'fast', 'cinema');
    stage.start('coffee-crash');
    const pending = stage.prepare(stage.generation);
    stage.prime('cafe-rush');
    await pending;
    assert.equal(stage.id, 'cafe-rush');
    assert.equal(stage.surface.container.style['--stage-lamp'], '71% 14%');
    assert.equal(stage.surface.container.dataset.stageFinish, 'cinema');
    assert.deepEqual(calls, ['remove','lost']);
});

test('hiding the window cancels a pending context until the stage becomes visible', async t => {
    const { stage, calls } = fixture(t, 'fast', 'cinema');
    stage.start('cafe-drift');
    const ticket = stage.generation;
    document.hidden = true;
    stage.refresh();
    await stage.prepare(ticket);
    assert.deepEqual(calls, []);
    assert.equal(stage.surface.container.dataset.stageFinish, 'cinema');
    document.hidden = false;
    stage.refresh();
    await stage.prepare(stage.generation);
    assert.equal(stage.surface.container.dataset.stageFinish, 'three');
    assert.deepEqual(calls, ['append','draw']);
});

test('backgrounding frees an active GPU pass and a paused session does not rebuild it until resume', async t => {
    const { stage, calls, events } = fixture(t, 'fast', 'cinema');
    stage.start('after-hours');
    await stage.prepare(stage.generation);
    document.hidden = true;
    stage.refresh();
    assert.deepEqual(calls, ['append','draw','remove','dispose','lost']);
    assert.equal(stage.surface.container.dataset.stageFinish, 'cinema');
    assert.equal(stage.context, null);
    events.emit('game:session-paused');
    document.hidden = false;
    stage.refresh();
    assert.equal(stage.upgrade, false);
    events.emit('game:session-resumed');
    assert.equal(stage.upgrade, true);
    await stage.prepare(stage.generation);
    assert.equal(stage.surface.container.dataset.stageFinish, 'three');
    assert.deepEqual(calls.slice(5), ['append','draw']);
});

test('a stage already demoted by sustained load stays on canvas across background changes', async t => {
    const { stage } = fixture(t, 'fast', 'cinema');
    stage.start('dino-run');
    await stage.prepare(stage.generation);
    for (let i = 0; i < 36; i++) stage.observe(1 / 18);
    document.hidden = true;
    stage.refresh();
    document.hidden = false;
    stage.refresh();
    assert.equal(stage.upgrade, false);
    assert.equal(stage.surface.container.dataset.stageFinish, 'cinema');
    stage.prime('cafe-rush');
    stage.start('cafe-rush');
    assert.equal(stage.upgrade, true);
});
