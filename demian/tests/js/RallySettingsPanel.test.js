import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { RALLY_KEYS, rallyOn, setAllRallyEffects } from '../../resources/js/game/rendering2d/RallySettings.js';
import RallySettingsPanel from '../../resources/js/game/settings/RallySettingsPanel.js';
import SettingsStore from '../../resources/js/game/settings/SettingsStore.js';

const view = readFileSync(new URL('../../resources/views/demian.blade.php', import.meta.url), 'utf8');
const markup = view.match(/<details [^>]*data-rally-settings[^>]*>[^]*?<\/details>/)[0];
const labels = [...markup.matchAll(/<label><input type="checkbox" data-rally-effect="([^"]+)">\s*([^<]+)<\/label>/g)];

test('all effects have separate Persian controls outside the settings form data', () => {
    assert.deepEqual(labels.map(([, key]) => key).sort(), [...RALLY_KEYS].sort());
    assert.ok(labels.every(([, , label]) => /\p{Script=Arabic}/u.test(label)));
    assert.match(markup, /<summary>[^]*?data-rally-count[^]*?aria-live="polite"/);
    assert.match(markup, /<input type="checkbox" data-rally-all>/);
    assert.doesNotMatch(markup, /\bname=/);
});

test('individual and master switches update immediately, follow reset and detach cleanly', () => {
    const fields = labels.map(([, rallyEffect]) => ({ dataset: { rallyEffect } }));
    const master = {}, counter = {};
    const settings = new SettingsStore({ storage: null, mediaQuery: null });
    const element = {
        querySelector: name => ({ '[data-rally-all]': master, '[data-rally-count]': counter })[name],
        querySelectorAll: () => fields,
        addEventListener(type, cb) { this[type] = cb; },
        removeEventListener(type, cb) { if (this[type] === cb) delete this[type]; },
    };
    const panel = new RallySettingsPanel(element, settings);
    const change = (target, checked) => {
        target.checked = checked;
        element.change({ target });
    };
    setAllRallyEffects(true);
    panel.refresh();
    assert.ok(master.checked && !master.indeterminate);
    assert.ok(fields.every(field => field.checked));
    for (const field of fields) {
        change(field, false);
        assert.equal(rallyOn(field.dataset.rallyEffect), false);
        assert.ok(!master.checked && master.indeterminate);
        assert.equal(fields.filter(f => f.checked).length, 11);
        assert.equal(counter.textContent, '۱۱ از ۱۲ فعال');
        change(field, true);
    }
    change(master, false);
    assert.ok(!master.checked && !master.indeterminate);
    assert.ok(fields.every(field => !field.checked && !rallyOn(field.dataset.rallyEffect)));
    settings.update({ motion: 'reduced', quality: 'performance' });
    assert.equal(master.checked, false);
    settings.reset();
    assert.ok(master.checked && fields.every(field => field.checked));
    panel.dispose();
    assert.equal(element.change, undefined);
    setAllRallyEffects(false);
    settings.reset();
    assert.ok(RALLY_KEYS.every(key => !rallyOn(key)));
    setAllRallyEffects(true);
    settings.dispose();
});
