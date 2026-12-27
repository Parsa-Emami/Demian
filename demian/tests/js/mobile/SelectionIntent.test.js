import test from 'node:test';
import assert from 'node:assert/strict';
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
