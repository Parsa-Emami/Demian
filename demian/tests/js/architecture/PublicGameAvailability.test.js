import test from 'node:test';
import assert from 'node:assert/strict';
import {GAME_IDS,validateGameAvailability,readPublicGameAvailability,orderPublicCatalog,publicGameAllowed} from '../../../resources/js/game/catalog/PublicGameAvailability.js';
import {GAME_CATALOG} from '../../../resources/js/game/catalog/GameCatalog.js';
import {renderStaticTemplate} from '../../../tools/static_template.mjs';
const profile={schema:1,games:['dino-run','open-world']};
test('canonical availability is closed, ordered, and cannot activate preview or override rules',()=>{
    assert.deepEqual(GAME_IDS,[...GAME_CATALOG.filter(g=>g.status==='available').map(g=>g.id)]);
    assert.deepEqual(validateGameAvailability(profile),profile);
    for(const games of [[],['dino-run'],['open-world','boss-arena'],['open-world','open-world'],['open-world','../x'],['open-world',{id:'dino-run'}]])assert.throws(()=>validateGameAvailability({schema:1,games}));
    assert.throws(()=>validateGameAvailability({...profile,rules:'custom'}));
    const chosen=orderPublicCatalog(GAME_CATALOG,validateGameAvailability(profile));
    assert.deepEqual(chosen.map(g=>g.id),profile.games);
    assert.equal(chosen[0],GAME_CATALOG.find(g=>g.id==='dino-run'));
    assert.equal(publicGameAllowed(profile,'cafe-drift'),false);
    assert.equal(publicGameAllowed(profile,'open-world'),true);
    assert.equal(orderPublicCatalog(GAME_CATALOG,null),GAME_CATALOG);
});
test('public profile is opt-in and safe for missing or invalid runtime config',()=>{
    const doc=raw=>({querySelector:()=>({getAttribute:()=>raw})});
    assert.equal(readPublicGameAvailability(doc('')),null);
    assert.equal(readPublicGameAvailability(doc('{"schema":1,"games":["boss-arena"]}')),null);
    assert.deepEqual(readPublicGameAvailability(doc(JSON.stringify(profile))),profile);
    const tpl='<html><head><meta name="demian-game-availability" content="">@vite([])</head></html>';
    const opts={entry:{file:'app.js'}};
    assert.match(renderStaticTemplate(tpl,opts),/demian-game-availability" content=""/);
    assert.match(renderStaticTemplate(tpl,{...opts,gameAvailability:profile}),/&quot;dino-run&quot;/);
    assert.throws(()=>renderStaticTemplate(tpl,{...opts,gameAvailability:{schema:1,games:['boss-arena']}}));
});
