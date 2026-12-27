import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_CATALOG, coverPreview } from '../../../resources/js/game/catalog/GameCatalog.js';
import GameSelectionScreen from '../../../resources/js/game/shell/screens/GameSelectionScreen.js';

function setup() {
    const loads = [];
    const screen = new GameSelectionScreen({
        id:'game-selection', element:{ dataset:{}, querySelector:()=>null },
        registry:{ load:async id=>{ loads.push(id); } },
        catalog:['cafe-critters','open-world','coffee-crash'].map(id=>({ id,available:true })),
    });
    const target = (id,focus=false)=>({
        closest:()=>({dataset:{gameCard:id,gameLaunch:id}}),
        matches:selector=>focus && selector===':focus-visible',
    });
    return { screen, loads, target };
}

test('a card appearing under a stationary cursor or receiving touch focus never starts a download', () => {
    const { screen, loads, target } = setup();
    const card = target('cafe-critters');
    for (const move of [{movementX:0,movementY:0},{movementX:2,pointerType:'touch'},{movementX:2,buttons:1}]) {
        screen.onPrefetchIntent({type:'pointermove',target:card,...move});
        assert.equal(screen.prefetchTimer,null);
    }
    screen.onPrefetchIntent({type:'focusin',target:card});
    assert.equal(screen.prefetchTimer,null);
    assert.deepEqual(loads,[]);
});

test('pressing a game cancels the previous hover timer and keyboard intent remains available', () => {
    const { screen, loads, target } = setup();
    screen.onPrefetchIntent({type:'pointermove',movementY:1,target:target('cafe-critters')});
    assert.ok(screen.prefetchTimer);
    const press = {button:0,isPrimary:true,target:target('open-world')};
    screen.onPressIntent(press);
    assert.equal(screen.prefetchTimer,null);
    screen.onPressIntent(press);
    assert.deepEqual(loads,['open-world']);
    screen.onPrefetchIntent({type:'focusin',target:target('coffee-crash',true)});
    assert.ok(screen.prefetchTimer);
    screen.onPrefetchExit();
    assert.equal(screen.prefetchTimer,null);
});

test('all card previews together fit one cover budget and retain the original aspect ratio', () => {
    let bytes = 0;
    for (const game of GAME_CATALOG) {
        const preview = readFileSync(new URL('../../../public/' + coverPreview(game), import.meta.url));
        assert.equal(preview.toString('ascii', 8, 16), 'WEBPVP8 ');
        assert.equal(preview.readUInt16LE(26) & 16383, 120);
        assert.equal(preview.readUInt16LE(28) & 16383, 160);
        bytes += preview.length;
    }
    assert.ok(bytes < 64 * 1024);
    assert.equal(coverPreview({ id:'custom', cover:'art/custom.webp' }), null);
});

test('a quick launch cancels full covers, returning to the library upgrades once and recovers on error', async t => {
    const { screen } = setup();
    let upgrade, fallback;
    t.mock.method(globalThis, 'setTimeout', fn => { upgrade = fn; return 42; });
    t.mock.method(globalThis, 'clearTimeout', id => { if (id === 42) upgrade = null; });
    const image = { src:'small.webp', dataset:{ cover:'large.webp' },
        addEventListener(event, fn) { assert.equal(event, 'error'); fallback = fn; } };
    screen.grid = { querySelector:() => image.dataset.cover && image, querySelectorAll:() => [image] };
    screen.active = true;
    await screen.afterOpen();
    assert.equal(image.src, 'small.webp');
    await screen.beforeClose();
    assert.equal(upgrade, null);
    await screen.afterOpen();
    upgrade();
    assert.equal(image.src, 'large.webp');
    await screen.afterOpen();
    assert.equal(screen.coverTimer, null);
    fallback();
    assert.equal(image.src, 'small.webp');
});

test('a full cover is swapped only after successful decoding without invalidating the preview', async t => {
    const { screen } = setup();
    let upgrade;
    t.mock.method(globalThis, 'setTimeout', fn => { upgrade = fn; return 42; });
    screen.active = true;
    const preview = {
        src: 'preview.webp', dataset: { cover: 'full.webp' }, isConnected: true,
        decode() { throw Error('must not invalidate the active preview'); },
        cloneNode() { return { decode: () => pending.promise }; },
        replaceWith(node) { current = node; },
    };
    let pending = Promise.withResolvers();
    let current = preview;
    screen.grid = { querySelector: () => current, querySelectorAll: () => [current] };
    await screen.afterOpen();
    upgrade();
    assert.equal(preview.src, 'preview.webp');
    pending.reject(Error('offline'));
    await Promise.resolve();
    assert.equal(current, preview);
    assert.equal(preview.dataset.cover, 'full.webp');
    pending = Promise.withResolvers();
    await screen.afterOpen();
    upgrade();
    assert.equal(current, preview);
    pending.resolve();
    await Promise.resolve();
    assert.equal(current.src, 'full.webp');
    assert.equal(preview.src, 'preview.webp');
});
