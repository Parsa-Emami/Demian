import test from 'node:test';
import assert from 'node:assert/strict';
import CharacterActionHud from '../../../resources/js/game/characters/CharacterActionHud.js';
import CharacterAbilityHud from '../../../resources/js/game/characters/abilities/CharacterAbilityHud.js';

function trackedNode(writes) {
    function set(target, key, value) {
        writes.push(key);
        target[key] = value;
        return true;
    }
    return new Proxy({
        setAttribute(key, value) { this[key] = value; },
        removeAttribute(key) { delete this[key]; },
        style: new Proxy({ setProperty(key, value) { this[key] = value; } }, { set }),
        dataset: new Proxy({}, { set }),
    }, { set });
}

test('action tray makes no repeated idle writes and preserves precise cooldown progress and thresholds', t => {
    const previous = globalThis.document;
    globalThis.document = new EventTarget();
    t.after(() => {
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
    });
    const writes = [];
    const [button, crawl, status] = Array.from({ length: 3 }, () => trackedNode(writes));
    const hud = new CharacterActionHud({
        querySelector: key => key.includes('crawl') ? crawl : status,
        querySelectorAll: key => key.includes('dash') ? [button] : [],
    });
    const idle = { state: 'idle' };
    hud.update(idle);
    assert.equal(button['aria-disabled'], 'false');
    assert.equal(crawl.hidden, true);
    assert.equal(status.dataset.busy, 'false');
    writes.length = 0;
    for (let frame = 0; frame < 600; frame++) hud.update(idle);
    assert.deepEqual(writes, []);
    const actor = { state: 'slide', actionCooldown: .14, actionDuration: .4, animator: { animations: { crawl: {} } } };
    hud.update(actor);
    assert.equal(crawl.hidden, false);
    assert.equal(button.disabled, true);
    assert.equal(status.dataset.busy, 'true');
    assert.match(status.textContent, /اسلاید/);
    writes.length = 0;
    actor.actionCooldown = .13;
    hud.update(actor);
    assert.deepEqual(writes, ['--action-ready']);
    assert.equal(Number(button.style['--action-ready']), 1 - .13 / (.4 + .16));
    actor.actionCooldown = .12;
    hud.update(actor);
    assert.equal(button.disabled, false);
    assert.equal(button['aria-disabled'], 'false');
    hud.update(idle);
    assert.equal(button.style['--action-ready'], '1');
    assert.equal(status.dataset.busy, 'false');
    hud.dispose();
});

test('ability HUD skips unchanged ticks while responding to controller, actor, lock and input changes', () => {
    const writes = [];
    const [button, hint, label] = Array.from({ length: 3 }, () => trackedNode(writes));
    hint.querySelector = () => label;
    const input = { device: 'keyboard', bindings: { bindings: { ability: 'q' } } };
    const hud = new CharacterAbilityHud({ querySelector: key => key.includes('-hint') ? hint : button }, input);
    hud.update({});
    assert.equal(button.hidden, true);
    writes.length = 0;
    hud.update({});
    assert.deepEqual(writes, []);
    let remaining = 1.8;
    const actor = { grounded: true, abilityController: { primary: { label: 'نور' }, remaining: () => remaining } };
    hud.update(actor);
    assert.equal(hint.hidden, false);
    assert.equal(button.disabled, true);
    assert.match(button['aria-label'], /Q.*2/);
    writes.length = 0;
    remaining = 1.2;
    hud.update(actor);
    assert.deepEqual(writes, []);
    remaining = 0;
    input.bindings.bindings.ability = 'x';
    hud.update(actor);
    assert.equal(button.disabled, false);
    assert.equal(button['aria-disabled'], 'false');
    assert.match(button['aria-label'], /X$/);
    actor.stateLock = .5;
    input.device = 'gamepad';
    hud.update(actor);
    assert.equal(button.disabled, true);
    assert.match(button['aria-label'], /LB$/);
    actor.abilityController.primary.label = 'ماه';
    hud.update(actor);
    assert.equal(label.textContent, 'ماه');
    hud.update({});
    hud.update(actor);
    assert.equal(hint.hidden, false);
    assert.equal(button.hidden, false);
    hud.dispose();
});
