import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publishRoster } from '../../tools/publish_cast.mjs';
import { assetDecision } from '../../tools/release_asset_policy.mjs';
import { classicArt, selectionPortrait } from '../../resources/js/ui/HeliaSelectionPortrait.js';
import { PRACTICE_CHARACTERS, practiceCharacterMeta, practiceRosterFromMarkup } from '../../resources/js/game/characters/manifests/PracticeCharacterRoster.js';
import { CLASSIC_PRACTICE_CAST, releaseCastForMarkup, RELEASE_CAST, releaseCatalog, releasedAsset, publishedCharacter } from '../../resources/js/game/characters/ReleaseCast.js';
import { FlightPose } from '../../resources/js/game/helia3d/HeliaTravel.js';
import CafeDriftRenderer from '../../resources/js/game/games/cafe-drift/CafeDriftRenderer.js';
import { DRIFT } from '../../resources/js/game/games/cafe-drift/CafeDriftModel.js';

test('release exposes exactly one default while retaining the editable source catalog', () => {
    const source = { production_character: 'retired', samples: ['retired'], characters: [
        { slug: 'retired', is_default_active: true }, { slug: 'helia', is_default_active: false },
    ] };
    const released = releaseCatalog(source);
    assert.deepEqual(RELEASE_CAST, ['helia']);
    assert.deepEqual(released.characters, [{ slug: 'helia', is_default_active: true }]);
    assert.equal(released.production_character, 'helia');
    assert.deepEqual(released.samples, ['helia']);
    assert.equal(source.characters.length, 2);
    assert.equal(source.characters[1].is_default_active, false);
    assert.throws(() => releaseCatalog({ characters: [] }));
    assert.throws(() => releaseCatalog({ characters: [...source.characters, source.characters[1]] }));
    assert.equal(publishedCharacter('retired'), false);
});

test('retired portraits, specials, pets and motion packs never enter release assets', () => {
    for (const path of ['characters/retired/art.png', 'companions/retired/idle.png',
        'combat/references/v1/retired/atlas.json', 'combat/directional-jump-v1/retired/jump.png']) {
        assert.equal(releasedAsset(path), false, path);
    }
    for (const path of ['characters/helia/portrait.webp', 'characters/master-motion-v1.json',
        'combat/references/v1/helia/atlas.json', 'combat/directional-jump-v1/helia/jump.png']) {
        assert.equal(releasedAsset(path), true, path);
    }
});

test('grounded 3D keeps the 2D foot phase through gait changes and quiets secondary motion', () => {
    const pose = new FlightPose();
    pose.grounded = true;
    for (const [state, locomotionPhase] of [['walk', .28], ['run', .63], ['sprint', .98], ['walk', .02]]) {
        pose.advance({ state, animator: { locomotionPhase } }, 0, 1 / 60, false);
        assert.ok(Math.abs(pose.stride - locomotionPhase * 2 * Math.PI) < 1e-9);
        assert.equal(pose.altitude(128, false), 0);
    }
    const phase = pose.phase;
    pose.advance({ state: 'idle' }, .75, 1 / 60, true);
    assert.equal(pose.stride, 0);
    assert.equal(pose.phase, phase);
    assert.equal(pose.bank, 0);
});

test('the painted track and input agree on every lane at the player line after rotation', () => {
    for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
        const renderer = new CafeDriftRenderer({ resizeSmooth() {}, logicalDimensions: () => ({ width, height }) });
        renderer.resize();
        for (let i = -DRIFT.targetMax; i <= DRIFT.targetMax; i++) {
            const point = renderer.project(i * DRIFT.targetUnit, 1);
            assert.ok(point.x >= 0 && point.x <= width && point.y < height);
            assert.equal(renderer.target(point.x / width) + 0, i);
        }
    }
});

test('classic Practice registers the two matching catalogs, while other exports keep only the production cast', t => {
    const candidate = PRACTICE_CHARACTERS.find(row => row.slug === 'hannaneh');
    const html = '<meta name="demian-helia-classic" content="17.0">' + practiceCharacterMeta(candidate);
    const practice = practiceRosterFromMarkup(html);
    assert.deepEqual(practice, [candidate]);
    assert.deepEqual(releaseCastForMarkup(html), ['helia', 'hannaneh']);
    assert.deepEqual(releaseCastForMarkup(''), ['helia']);
    const dir = mkdtempSync(join(tmpdir(), 'demian-cast-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    mkdirSync(join(dir, 'characters'));
    const roster = join(dir, 'characters', 'character-manifest-v4.json');
    const motion = join(dir, 'characters', 'master-motion-v1.json');
    writeFileSync(roster, JSON.stringify({ characters: ['retired', 'hannaneh', 'helia'].map(slug => ({ slug, is_default_active: true })) }));
    writeFileSync(motion, readFileSync(new URL('../../public/assets/characters/master-motion-v1.json', import.meta.url)));
    publishRoster(dir, CLASSIC_PRACTICE_CAST);
    const rows = JSON.parse(readFileSync(roster)).characters;
    const library = JSON.parse(readFileSync(motion));
    assert.deepEqual(rows.map(row => [row.slug, row.is_default_active]), [['helia', true], ['hannaneh', false]]);
    assert.deepEqual(library.samples, CLASSIC_PRACTICE_CAST);
    assert.deepEqual(library.characters.map(row => [row.slug, row.defaultActive]), [['helia', true], ['hannaneh', false]]);
    assert.equal(library.characters[1].assetManifest, candidate.assetManifest);
    assert.equal(library.characters[1].identityContract, 'assets/characters/hannaneh/manifests/hannaneh_identity_contract_v16.json');
});

test('each classic subject loads its own art without exposing any other character or caching a failed portrait', async t => {
    const hannaneh = PRACTICE_CHARACTERS.find(row => row.slug === 'hannaneh');
    for (const full of Object.values(classicArt('hannaneh'))) {
        const path = full.slice('assets/'.length);
        assert.equal(releasedAsset(path), false);
        assert.equal(releasedAsset(path, CLASSIC_PRACTICE_CAST), true);
        assert.equal(assetDecision(path, { starlight: true }).keep, false);
        assert.equal(assetDecision(path, { starlight: true, practiceRoster: [hannaneh] }).keep, true);
    }
    assert.equal(releasedAsset('classic/retired/17.0/portrait.webp', CLASSIC_PRACTICE_CAST), false);
    assert.equal(classicArt('retired'), undefined);
    const previous = globalThis.Image;
    t.after(() => {
        if (previous === undefined) delete globalThis.Image;
        else globalThis.Image = previous;
    });
    let count = 0;
    globalThis.Image = class {
        async decode() {
            if (++count === 1) throw Error('retry');
        }
    };
    assert.equal(await selectionPortrait('hannaneh'), null);
    const records = await Promise.all(['hannaneh', 'helia', 'hannaneh'].map(selectionPortrait));
    assert.deepEqual(records, [classicArt('hannaneh').portrait, classicArt('helia').portrait, classicArt('hannaneh').portrait]);
    assert.equal(count, 3);
});
