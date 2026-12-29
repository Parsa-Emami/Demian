import test from 'node:test';
import assert from 'node:assert/strict';
import AfterHoursUi from '../../../resources/js/game/games/after-hours/AfterHoursUi.js';
import CafeRushRenderer from '../../../resources/js/game/games/cafe-rush/CafeRushRenderer.js';
import CafeDriftRenderer from '../../../resources/js/game/games/cafe-drift/CafeDriftRenderer.js';
import BossArenaHud from '../../../resources/js/game/games/boss-arena/BossArenaHud.js';
import CafeArtStream from '../../../resources/js/game/rendering2d/CafeArtStream.js';

test('stationary cafe skips tile preparation until policy, scale, padding or camera changes', () => {
    const policy = { reason: 'save-data', deferBackground: true };
    const stream = new CafeArtStream({ networkPolicy: () => policy });
    const camera = { position: { x: 0, z: -9 }, pixelsPerUnit: 5, viewportWidth: 390, viewportHeight: 844 };
    try {
        stream.prepare(camera);
        const key = stream.viewKey;
        const initial = stream.desired;
        stream.prepare(camera);
        assert.equal(stream.viewKey, key);
        assert.equal(stream.desired, initial);
        for (const update of [() => camera.position.z++, () => camera.position.x++, () => camera.viewportWidth++,
            () => camera.viewportHeight++, () => camera.pixelsPerUnit++, () => policy.reason = 'offline',
            () => policy.deferBackground = false]) {
            const before = stream.desired;
            update();
            stream.prepare(camera);
            assert.notEqual(stream.desired, before);
        }
        const before = stream.desired;
        stream.prepare(camera, 48);
        assert.notEqual(stream.desired, before);
    } finally {
        stream.dispose();
    }
});

test('Rush keeps one measurement per sign and remeasures after text, scale or font changes', () => {
    const renderer = Object.create(CafeRushRenderer.prototype);
    const fonts = { ready: Promise.resolve(), status: 'loaded' };
    let widths = 0;
    const ctx = { canvas: { ownerDocument: { fonts } }, measureText() { widths++; return { width: 54 }; },
        beginPath() {}, stroke() {}, roundRect() {}, fill() {}, save() {}, restore() {}, fillText() {}, moveTo() {}, lineTo() {} };
    const camera = { viewportWidth: 390, viewportHeight: 844, pixelsPerUnit: 16, worldToScreen: p => p };
    const spot = { label: 'میز ۱', kind: 'table', x: 60, y: 240 };
    const draw = (active = '') => {
        renderer.signs = [];
        renderer.drawSign(ctx, camera, spot, active, { player: { position: { x: 165, y: 480 } } }, false);
    };
    draw();
    draw();
    assert.equal(widths, 1);
    camera.pixelsPerUnit = 18;
    draw();
    draw('سفارش');
    draw('سفارش');
    assert.equal(widths, 3);
    fonts.ready = Promise.resolve();
    draw('سفارش');
    assert.equal(widths, 4);
    assert.equal(renderer.signs[0].width, 73);
});

test('the tray reuses local-coordinate metal and cup gradients without sharing stale cup positions', () => {
    let gradients = 0;
    const ctx = { save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, beginPath() {},
        fill() {}, ellipse() {}, roundRect() {}, createLinearGradient() { gradients++; return { addColorStop() {} }; } };
    const renderer = new CafeDriftRenderer({});
    const tray = cups => renderer.trayBody(ctx, { cups, velocity: 1 }, { x: 24, y: 72 }, 2, true, true);
    tray(3);
    tray(3);
    assert.equal(gradients, 4);
    tray(2);
    assert.equal(gradients, 6);
});

test('stationary After Hours HUD does not rewrite attributes and keeps danger and power transitions', () => {
    let writes = 0;
    function node() {
        const watched = { set(obj, key, value) { writes++; obj[key] = value; return true; } };
        return new Proxy({ dataset: new Proxy({}, watched) }, watched);
    }
    const nodes = Object.fromEntries('level time cards zone danger goal radio relic prompt'.split(' ').map(key => [key, node()]));
    const circuit = node(), detail = node();
    circuit.dataset.shiftCircuit = 'exit';
    circuit.querySelector = () => detail;
    const ui = { hud: node(), nodes, circuitNodes: [circuit], dialog: {} };
    const model = { shadow: { mode: 'patrol' }, player: { position: { z: -9 } }, remaining: 70, rules: { level: 3 },
        darkCircuit: 'counter', cardCount: 0, relic: false };
    const update = () => AfterHoursUi.prototype.update.call(ui, model, 'radio');
    update();
    writes = 0;
    update();
    assert.equal(writes, 0);
    model.darkCircuit = 'exit';
    model.remaining = 60;
    model.relic = true;
    update();
    assert.equal(circuit.dataset.powered, 'false');
    assert.equal(ui.hud.dataset.urgent, 'true');
    assert.equal(nodes.relic.hidden, false);
});

test('Boss HUD sets an initial zero bar and only writes changed gauges thereafter', () => {
    let writes = 0;
    const meter = () => new Proxy({ value: 0, max: 100, position: -1 }, { set(obj, key, value) {
        if (key === 'value') obj.position = value / obj.max;
        obj[key] = value; writes++; return true;
    } });
    const hud = { status: { querySelector: () => ({}) }, player: {}, time: {}, phase: {}, cue: {}, skills: {}, objective: {},
        playerHealth: meter(), bossHealth: meter(), energy: meter(), stamina: meter(), bossPosture: meter() };
    const trial = { mode: 0, technique: 0, hero: 0, ally: 0, phase: 1, phases: 2, tick: 1, hp: 99, capacity: 128, life: 128,
        shield: 0, energy: 0, stamina: 0 };
    const update = () => BossArenaHud.prototype.updateTrial.call(hud, trial);
    update();
    assert.equal(hud.energy.position, 0);
    writes = 0;
    update();
    assert.equal(writes, 0);
    trial.life = 98;
    update();
    assert.equal(writes, 1);
    assert.equal(hud.bossHealth.value, 98);
});
