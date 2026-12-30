import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pair } from '../../tools/cast/lock.mjs';
import { subjects } from '../../tools/cast/subjects.mjs';
import { profiles } from '../../tools/cast/sheets/profiles.mjs';
import { prompt } from '../../tools/cast/sheets/prompts.mjs';

test('every sheet brief binds its own identity, title, palette and the pinned Helia standard',()=>{
    const cast=[...pair,...subjects];
    assert.equal(cast.length,29);
    assert.deepEqual(Object.keys(profiles).sort(),cast.map(row=>row.slug).sort());
    for (const actor of cast) {
        const text=prompt(actor.slug);
        assert.match(profiles[actor.slug][5],/^[0-9a-f]{6}$/);
        for (const term of [actor.name,actor.reference,actor.sheetSha256,pair[0].sheetSha256,'۱۴۴۸','۱۰۸۶','۳٫۲۳','۳٫۴۲']) {
            assert.ok(text.includes(term),actor.slug+' '+term);
        }
    }
    assert.throws(()=>prompt('missing'),/Missing sheet reference/);
});
