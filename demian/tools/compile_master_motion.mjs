import { installedMotion as MOTION_CHARACTERS } from './installed_motion.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import playableHumanAnimation from '../resources/game/playable-human-animation-v1.json' with { type: 'json' };
import { MASTER_MOTION, motionFamily } from '../resources/js/game/characters/motion/MasterMotionLibrary.js';

const root = resolve(import.meta.dirname, '..');
const write = (path, value) => writeFileSync(resolve(root, path), JSON.stringify(value, null, 2) + '\n');
assert.equal(new Set(MOTION_CHARACTERS.map(entry => entry.slug)).size, MOTION_CHARACTERS.length);
assert(MOTION_CHARACTERS.every(entry => motionFamily(entry.family)));
const source = readFileSync(resolve(root, 'resources/game/character-motion.json'));
const hash = createHash('sha256').update(source).digest('hex');
const registrations = readFileSync(resolve(root, 'resources/game/character-art-registrations.json'));
const artRegistrationsSha256 = createHash('sha256').update(registrations).digest('hex');
write('public/assets/characters/master-motion-v1.json', { ...MASTER_MOTION, characters: MOTION_CHARACTERS, sourceSha256: hash, artRegistrationsSha256 });
const rosterPath = 'public/assets/characters/character-manifest-v4.json';
const roster = JSON.parse(readFileSync(resolve(root, rosterPath), 'utf8'));
assert.deepEqual(roster.characters.map(entry => entry.slug), MOTION_CHARACTERS.map(entry => entry.slug));
roster.master_motion = { version: MASTER_MOTION.version, source_sha256: hash, url: 'assets/characters/master-motion-v1.json' };
for (const definition of MOTION_CHARACTERS) {
    const entry = roster.characters.find(item => item.slug === definition.slug);
    assert(entry, `Missing roster entry: ${definition.slug}`);
    entry.pack_version = definition.packVersion;
    entry.motion_family = definition.family;
    entry.motion_accessories = definition.accessories;
    if (definition.assetManifest) entry.manifest = definition.assetManifest.slice('assets/characters/'.length);
    if (definition.spriteFormat) entry.sprite_format = definition.spriteFormat;
    if (definition.animationContract !== undefined) {
        assert.equal(definition.animationContract, playableHumanAnimation.id);
        assert.match(definition.artRevision, /^[0-9]+(?:\.[0-9]+)*(?:-[a-z0-9]+(?:[.-][a-z0-9]+)*)?$/);
        entry.animation_contract = definition.animationContract;
        entry.art_revision = definition.artRevision;
    } else if (entry.animation_contract !== undefined) {
        delete entry.animation_contract;
        delete entry.art_revision;
    }
    if (definition.slug === 'helia') continue;
    const path = `public/assets/characters/${definition.slug}/manifests/${definition.slug}_motion_profile.json`;
    const profile = JSON.parse(readFileSync(resolve(root, path), 'utf8'));
    profile.master_motion = { version: MASTER_MOTION.version, rig_version: MASTER_MOTION.rigVersion,
        family: definition.family, source_sha256: hash, art_status: MASTER_MOTION.rollout.art,
        accessories: definition.accessories };
    write(path, profile);
}
write(rosterPath, roster);
console.log(`Master motion compiled: ${MOTION_CHARACTERS.length} characters, 1 family, ${hash.slice(0, 12)}`);
