import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publishLobbyArt, lobbyArt } from '../../tools/cast/lobby-art.mjs';
import { actor, displayedLook, setLook } from '../../resources/js/game/characters/FeaturedLook.js';
import { leadName, label } from '../../resources/js/game/characters/PracticeNames.js';
import { lobbyCards, chooseLook } from '../../resources/js/ui/LobbyLooks.js';

test('Practice carries the original sheets and Arsal lobby masters unchanged into the offline set', () => {
    const dir = mkdtempSync(join(tmpdir(), 'demian-lobby-'));
    const expected = {
        'helia-sheet': 'a0a0055590c81cf24ec3b3faa0eba02c673f1a2fe7079c575f72c28667875a8e',
        'hannaneh-sheet': 'd90355b05536363e2e9ce6f11ed71ab05bf3835d10e9a7bd8a072f5cc7d72717',
        'arsal-sheet': '4ac194e229c1bc99c1b56000e1f8b049bc4911faa9710cf02508cc39b9c29245',
        'cards/arsal-face': 'b9234e4a66331ee956773a378c273e2fad1e7f1c72ab433403d5842d9c788f51',
        'cards/arsal-figure': 'fd216b04175b14727cd829dfc889e0ff874e8105e511f077f578ace0a0d61239',
        'cards/arsal-tile': 'ae9bc6303a23c82e5a47ece5f00cc280e80c22122a7bf07ee5dca2b16268ac79',
    };
    try {
        publishLobbyArt(dir);
        for (const [name, hash] of Object.entries(expected)) {
            const path = 'ensemble/' + name + '.webp';
            assert(lobbyArt.includes(path));
            assert.equal(createHash('sha256').update(readFileSync(join(dir, path))).digest('hex'), hash);
        }
        assert(lobbyArt.includes('ensemble/arsal.webp'));
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('one active card, matching Lantern names, unchanged rig and correct rollback on a locked round', async () => {
    const records = [{ slug: 'helia', is_active: true }, { slug: 'hannaneh', is_active: false }];
    const active = () => lobbyCards(records).filter(row => row.is_active).map(row => row.slug);
    const character = { slug: 'arsal', name: 'ارسل' };
    assert.deepEqual(active(), ['helia']);
    setLook({ character, clearHeliaMaterials() {} });
    try {
        assert.deepEqual(active(), ['arsal']);
        assert.equal(displayedLook('helia'), 'arsal');
        assert.equal(displayedLook('hannaneh'), 'hannaneh');
        assert.equal(leadName, character.name);
        assert.match(label, /ARSAL/);
        await chooseLook('helia', () => false);
        assert.equal(actor, character);
        await assert.rejects(chooseLook('hannaneh', async () => { throw Error('busy'); }), /busy/);
        assert.equal(actor, character);
        assert.equal(records.length, 2);
        assert.equal(records[0].is_active, true);
    } finally {
        setLook();
    }
    assert.equal(leadName, 'هلیا');
    assert.equal(label, null);
    assert.deepEqual(active(), ['helia']);
});
