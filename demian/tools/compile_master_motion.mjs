import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { MASTER_MOTION, MOTION_CHARACTERS, motionFamily } from '../resources/js/game/characters/motion/MasterMotionLibrary.js';

const root = resolve(import.meta.dirname, '..');
execFileSync(process.env.DEMIAN_PYTHON_BIN || 'python3', ['tools/character_v16.py', 'release', '--before-compile'], {
    cwd: root, stdio: 'inherit',
});
const write = (path, value) => writeFileSync(resolve(root, path), JSON.stringify(value, null, 2) + '\n');
assert.equal(new Set(MOTION_CHARACTERS.map(entry => entry.slug)).size, MOTION_CHARACTERS.length);
assert(MOTION_CHARACTERS.every(entry => motionFamily(entry.family)));
const source = readFileSync(resolve(root, 'resources/game/character-motion.json'));
const hash = createHash('sha256').update(source).digest('hex');
write('public/assets/characters/master-motion-v1.json', { ...MASTER_MOTION, sourceSha256: hash });
const rosterPath = 'public/assets/characters/character-manifest-v4.json';
const roster = JSON.parse(readFileSync(resolve(root, rosterPath), 'utf8'));
const previous = new Map(roster.characters.map(entry => [entry.slug, entry]));
roster.characters = MOTION_CHARACTERS.map(definition => previous.get(definition.slug) ?? {
    slug: definition.slug,
    display_name: definition.displayName,
    production_status: 'gold_standard_production',
    is_default_active: definition.defaultActive,
    locomotion_style: definition.accessories.some(item => item.kind === 'wings') ? 'wing-assisted' : 'ground-runner',
    has_shipped_assets: true,
});
assert.equal(new Set(roster.characters.map(entry => entry.slug)).size, roster.characters.length);
roster.master_motion = { version: MASTER_MOTION.version, source_sha256: hash, url: 'assets/characters/master-motion-v1.json' };
for (const definition of MOTION_CHARACTERS) {
    const entry = roster.characters.find(item => item.slug === definition.slug);
    assert(entry, `Missing roster entry: ${definition.slug}`);
    entry.pack_version = definition.packVersion;
    entry.manifest = definition.assetManifest?.replace(/^assets\/characters\//, '')
        ?? `${definition.slug}/manifests/character_manifest_v4.json`;
    if (definition.v16Revision) entry.v16_revision = definition.v16Revision;
    else delete entry.v16_revision;
    entry.motion_family = definition.family;
    entry.motion_accessories = definition.accessories;
    const path = `public/assets/characters/${definition.slug}/manifests/${definition.slug}_motion_profile.json`;
    const profile = JSON.parse(readFileSync(resolve(root, path), 'utf8'));
    profile.master_motion = { version: MASTER_MOTION.version, rig_version: MASTER_MOTION.rigVersion,
        family: definition.family, source_sha256: hash, art_status: MASTER_MOTION.rollout.art,
        accessories: definition.accessories };
    write(path, profile);
}
write(rosterPath, roster);
write('resources/game/character-slugs.json', MOTION_CHARACTERS.map(({ slug }) => slug));
console.log(`Master motion compiled: ${MOTION_CHARACTERS.length} characters, 2 families, ${hash.slice(0, 12)}`);
