import test from 'node:test';
import assert from 'node:assert/strict';
import DeviceQaController from '../../../resources/js/game/performance/DeviceQaController.js';

function mount(t) {
    const nodes = new Map();
    const field = name => nodes.get(`[data-qa-${name}]`);
    const events = { addEventListener() {}, removeEventListener() {} };
    const panel = {
        dataset: {}, open: false, remove() {},
        set innerHTML(value) {
            for (const key of value.match(/data-qa-[a-z-]+/g)) {
                nodes.set(`[${key}]`, { dataset: {}, checked: false, value: '', textContent: '' });
            }
        },
        querySelector: selector => nodes.get(selector),
    };
    let tick;
    const globals = {
        innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
        document: { ...events, body: { append() {} }, createElement: () => panel, querySelector: () => null },
        window: { ...events, setInterval(fn) { tick = fn; return 1; }, clearInterval() { tick = null; } },
    };
    for (const [key, value] of Object.entries(globals)) {
        const previous = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { value, configurable: true });
        t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
    }
    const app = { root: { dataset: { runtimeVersion: 'test', renderFps: '60', renderQuality: 'high' } },
        eventBus: { on() {} }, settings: { subscribe() {}, snapshot: () => ({}) },
        activeGameId: 'open-world', sessionState: 'playing' };
    const qa = new DeviceQaController(app);
    qa.mount();
    const start = (trusted = true) => field('start').onclick({ isTrusted: trusted });
    return { field, qa, start, tick: () => tick?.() };
}

test('field run stops at 900 active seconds only with explicit user consent, then resets', t => {
    const { field, qa, start, tick } = mount(t);
    assert.equal(field('auto-stop').checked, false);
    field('auto-stop').checked = true;
    start();
    assert.equal(field('auto-stop').disabled, true);
    const report = t.mock.method(qa.session, 'report');
    qa.rendered(0);
    qa.session.boundary('background');
    for (let i = 0; i < 54000; i++) qa.session.frame(10000 + i * 1000 / 60, 60, 'open-world:high');
    qa.frameWork(5);
    tick();
    assert.equal(report.mock.callCount(), 0);
    assert.equal(qa.session.running, true);
    qa.rendered(910000);
    qa.frameWork(6);
    assert.equal(qa.session.running, false);
    assert.equal(qa.session.report().frameCpuWorkMs.count, 2);
    assert.equal(field('verdict').dataset.state, 'within-target');
    assert.equal(field('meter').value, 900000);
    assert.equal(field('download').disabled, false);
    assert.equal(field('stop').disabled, true);
    assert.match(field('status').textContent, /خودکار/);
    start();
    assert.equal(field('verdict').dataset.state, 'insufficient-data');
    assert.equal(field('meter').value, 0);
    assert.doesNotMatch(field('metrics').textContent, /60\.00/);
    assert.equal(qa.session.activeMs, 0);
    field('stop').onclick();
    assert.equal(field('auto-stop').disabled, false);
});

test('native iPhone recorder and default starts retain manual stop, 30 Hz cannot pass 60 Hz', t => {
    const { field, qa, start, tick } = mount(t);
    for (const native of [false, true]) {
        field('auto-stop').checked = native;
        start(!native);
        qa.panel.open = true;
        for (let i = 0; i <= 27000; i++) qa.session.frame(i * 1000 / 30, 30);
        qa.frameWork(2);
        tick();
        assert.equal(qa.session.running, true);
        assert.equal(field('verdict').dataset.state, 'insufficient-data');
        assert.match(field('metrics').textContent, /30\.00/);
        field('stop').onclick();
        assert.doesNotMatch(field('status').textContent, /خودکار/);
    }
});

test('the display never converts a near miss to a passing result', t => {
    const { qa, field, start } = mount(t);
    start();
    for (let i = 0; i <= 52200; i++) qa.session.frame(i * 1000 / 57.9999);
    field('stop').onclick();
    assert.equal(field('verdict').dataset.state, 'outside-target');
    assert.match(field('metrics').textContent, /P95/);
    assert.match(field('metrics').textContent, /P99/);
    assert.equal(qa.session.report().physicalPhoneVerified, false);
});
