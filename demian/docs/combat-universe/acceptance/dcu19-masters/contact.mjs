import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMBAT_RULES_VERSION, LEGACY_COMBAT_RULES_VERSION } from '../../../../resources/js/game/combat/CombatRules.js';
import { combatSkillRules } from '../../../../resources/js/game/combat/CombatSkillRegistry.js';
import { ATTACK_CLIPS } from '../../../../resources/js/game/combat/CombatReferenceContract.js';
import { COMBAT_REFERENCE_CHARACTERS, combatReferenceFiles, runtimeCombatManifest, ROSTER_FILES }
    from '../../../../resources/js/game/combat/CombatReferenceAssets.js';
import CombatReferenceAnimation, { prepareCombatReference } from '../../../../resources/js/game/combat/CombatReferenceAnimation.js';
import { ROSTER_TIMING, rosterPose } from '../../../../resources/js/game/combat/CombatRosterPose.js';
import { STRIKE_PHASES } from '../../../../resources/js/game/combat/CombatChoreography.js';
import CombatSimulation from '../../../../resources/js/game/combat/CombatSimulation.js';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const asset = path => read('../../../../public/' + path);
const data = asset(ROSTER_FILES.manifest);
const index = read('sheets/index.json');
const roster = [...COMBAT_REFERENCE_CHARACTERS, ...Object.keys(data.actors)];
const sides = ['left', 'right'];
assert.equal(new Set(roster).size, 26);

function atlas(slug) {
    const metadata = asset(runtimeCombatManifest(slug));
    const page = asset(combatReferenceFiles(slug, 'lite').atlas);
    const geometry = Object.fromEntries(sides.map(side => [side, {
        naturalWidth: page.pages[side].width, naturalHeight: page.pages[side].height,
    }]));
    return prepareCombatReference(slug, 'lite', metadata, page, geometry);
}

function layered(slug) {
    const sheet = read('sheets/' + index.actors[slug].file);
    const actor = data.actors[slug];
    assert.equal(sheet.characterId, slug);
    assert.equal(sheet.sourceHash, data.sources[slug].designHash);
    return {
        clips: { left: ROSTER_TIMING, right: ROSTER_TIMING },
        rig: { frame(side, id, frame) {
            const pose = rosterPose(actor, side, id, frame, data.poses[id][frame]);
            const record = sheet.records[side][id][frame];
            const point = pose.sockets.effect.map((n, i) => index.pivot[i] + Math.round(n * index.bodyHeight / 140));
            assert.deepEqual(point, record.slice(5, 7));
            return { sockets: pose.sockets };
        } },
    };
}

function verify(pack, version, move, direction, inside) {
    const sim = new CombatSimulation({ seed: 42, version });
    const animation = new CombatReferenceAnimation(pack);
    const id = move.animation?.clip ?? ATTACK_CLIPS[move.id];
    const side = direction === 1 ? 'right' : 'left';
    const [firstActiveFrame] = STRIKE_PHASES[id];
    sim.player.x = 400;
    sim.player.facing = direction;
    sim.player.y = move.id === 'air' ? 64 : 0;
    sim.player.attack = { move, direction, startedAt: 1, resolved: false };
    const distance = sim.boss.halfWidth + move.reach - Number(inside);
    sim.boss.x = sim.player.x + direction * distance;
    const hp = sim.boss.hp;
    sim.tick = move.windup;
    sim.resolvePlayerStrike();
    assert.equal(sim.events.length, 0);
    assert.equal(sim.boss.hp, hp);
    sim.tick++;
    sim.resolvePlayerStrike();
    animation.sync(sim, sim.events, 0);
    const sample = animation.sample();
    assert.equal(sample.direction, side);
    assert.equal(sample.id, id);
    assert.equal(sample.frame, firstActiveFrame);
    assert.ok(sample.sockets.effect.length === 2 && sample.sockets.effect.every(Number.isFinite));
    assert.equal(sim.events.find(event => event.type === 'slash').reach, move.reach);
    assert.equal(sim.events.some(event => event.type === 'boss-hit'), inside);
    assert.equal(sim.boss.hp < hp, inside);
    sim.resolvePlayerStrike();
    assert.equal(sim.stats.hits, Number(inside));
    return { clip: id, tick: move.windup, frame: firstActiveFrame, distance, damage: hp - sim.boss.hp };
}

const results = {};
const packs = roster.map(slug => data.actors[slug] ? layered(slug) : atlas(slug));
for (const version of [LEGACY_COMBAT_RULES_VERSION, COMBAT_RULES_VERSION]) {
    const rows = {};
    let trials = 0;
    for (const move of Object.values(combatSkillRules(version).moves)) {
        for (const pack of packs) for (const direction of [-1, 1]) {
            const hit = verify(pack, version, move, direction, true);
            const miss = verify(pack, version, move, direction, false);
            const row = { ...hit, firstMiss: miss.distance };
            rows[move.id] ??= row;
            assert.deepEqual(row, rows[move.id]);
            trials += 2;
        }
    }
    results[version] = { trials, moves: rows };
}
console.log(JSON.stringify({ roster, sides, results }, null, 2));
