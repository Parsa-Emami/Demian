import { BUILT_IN_ROLE_PLAY_CONTENT } from '../../../resources/js/game/games/role-play/content/RolePlayContentRegistry.js';
import { ROLE_PLAY_CAFE_MAP } from '../../../resources/js/game/games/role-play/maps/RolePlayCafeMap.js';
import QuestSystem from '../../../resources/js/game/games/role-play/quests/QuestSystem.js';
import test from 'node:test';import assert from 'node:assert/strict';import RolePlaySaveStore from '../../../resources/js/game/games/role-play/persistence/RolePlaySaveStore.js';
function storage(){const map=new Map();return{getItem:(k)=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:(k)=>map.delete(k),map};}
test('Role Play save store persists checksummed versioned state',()=>{const mem=storage(),store=new RolePlaySaveStore({storage:mem});store.save({coins:42});assert.deepEqual(store.load(),{coins:42});const raw=JSON.parse(mem.getItem('demian.role-play.save.v2'));assert.equal(raw.version,2);assert.ok(raw.checksum);});
test('Role Play save store rejects tampered content and migrates v1',()=>{const mem=storage(),store=new RolePlaySaveStore({storage:mem});store.save({coins:42});const raw=JSON.parse(mem.getItem('demian.role-play.save.v2'));raw.state.coins=900;mem.setItem('demian.role-play.save.v2',JSON.stringify(raw));assert.equal(store.load(),null);const migrated=store.migrate({version:1,savedAt:'x',state:{inventory:{}}});assert.equal(migrated.version,2);assert.deepEqual(migrated.state.equipment,{});});

test('the three staff roles have matching map, dialogue, schedule and quest references', () => {
    const { dialogues, schedules, quests } = BUILT_IN_ROLE_PLAY_CONTENT;
    const team = quests.find(quest => quest.id === 'meet-the-team');
    const npcs = ROLE_PLAY_CAFE_MAP.npcs;
    assert.deepEqual(npcs.map(actor => actor.name), ['میزبان', 'باریستا', 'تعمیرکار']);
    assert.deepEqual(team.objectives.map(row => row.target), ['host', 'barista', 'technician']);
    for (const npc of npcs) {
        const dialogue = dialogues.find(row => row.id === npc.dialogueId);
        assert.equal(dialogue.speaker, npc.id);
        assert.ok(Object.values(dialogue.nodes).every(node => node.speaker === npc.name));
        assert.ok(schedules.some(row => row.npcId === npc.id));
        assert.ok(team.objectives.some(row => row.target === npc.id && row.title.includes(npc.name)));
    }
});

test('previous staff saves keep NPC history, relationship ranks, unlocked objectives and rewards', async () => {
    const mem = storage();
    const store = new RolePlaySaveStore({ storage: mem });
    const done = { progress: 1, complete: true, unlocked: true };
    store.save({
        inventory: { coins: 137 }, flags: ['accepted-first-shift'],
        relationships: { values: { setayesh: 40, uzudi: 10, amirreza: -1 }, ranks: { setayesh: 'friend' } },
        npcMemory: { amirreza: [{ type: 'conversation', data: { dialogueId: 'amirreza-arcade' } }] },
        dialogue: { completed: ['setayesh-intro'], choices: [{ dialogueId: 'uzudi-shift', choiceId: 'tip' }] },
        quests: { trackers: {
            'meet-the-team': { objectives: { 'talk-setayesh': done, 'talk-uzudi': done } },
            'first-shift': { objectives: { 'talk-uzudi': done } },
        }, rewarded: ['arcade-repair'] },
    });
    const original = mem.getItem(store.key);
    const restored = store.load();
    assert.equal(mem.getItem(store.key), original);
    assert.deepEqual(restored.relationships.values, { host: 40, barista: 10, technician: -1 });
    assert.equal(restored.relationships.ranks.host, 'friend');
    assert.equal(restored.npcMemory.technician[0].data.dialogueId, 'technician-arcade');
    assert.deepEqual(restored.dialogue.completed, ['host-intro']);
    assert.deepEqual(restored.dialogue.choices, [{ dialogueId: 'barista-shift', choiceId: 'tip' }]);
    assert.equal(restored.inventory.coins, 137);
    assert.deepEqual(restored.flags, ['accepted-first-shift']);
    const quests = new QuestSystem({ definitions: BUILT_IN_ROLE_PLAY_CONTENT.quests });
    quests.import(restored.quests);
    assert.equal(quests.export().trackers['first-shift'].objectives['collect-coffee'].unlocked, true);
    assert.deepEqual(await quests.dispatch({ type: 'talk', target: 'technician' }), ['meet-the-team']);
    assert.deepEqual(quests.export().rewarded, ['arcade-repair', 'meet-the-team']);
    assert.deepEqual(await quests.dispatch({ type: 'talk', target: 'technician' }), []);
    store.save(restored);
    assert.deepEqual(store.load(), restored);
});
