import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { threeObjectIds } from '../../tools/three_object_ids.mjs';

test('both Three.js entry paths use Web Crypto for v4 UUIDs without changing visual randomness', async () => {
    const plugin = threeObjectIds();
    for (const file of ['build/three.core.js', 'src/math/MathUtils.js']) {
        const path = new URL('../../node_modules/three/' + file, import.meta.url);
        const source = readFileSync(path, 'utf8');
        const code = plugin.transform(source, path.pathname);
        assert.equal(code.split('Math.random()').length, source.split('Math.random()').length - 4);
        assert.ok(code.includes('globalThis.crypto.getRandomValues(new Uint32Array(4))'));
        if (file.startsWith('src/')) {
            const engine = await import('data:text/javascript;base64,' + Buffer.from(code.replace('../utils.js', new URL('../utils.js', path).href)).toString('base64'));
            const ids = new Set(Array.from({ length: 64 }, () => engine.generateUUID()));
            assert.equal(ids.size, 64);
            for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        }
    }
    assert.equal(plugin.transform('Math.random()', '/game/scoring.js'), undefined);
    assert.throws(() => plugin.transform('', '/three/build/three.core.js'));
});
