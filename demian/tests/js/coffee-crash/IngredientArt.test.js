import test from 'node:test';
import assert from 'node:assert/strict';
import { ingredientArt } from '../../../resources/js/game/games/coffee-crash/CoffeeCrashArt.js';
import { INGREDIENTS } from '../../../resources/js/game/games/coffee-crash/CoffeeCrashData.js';

test('each ingredient can repeat across the entire tray without duplicate IDs or extra focus targets', () => {
    const pictures = INGREDIENTS.map(({ id }, index) => {
        const picture = ingredientArt(index);
        assert.match(picture, /aria-hidden="true"/);
        assert.doesNotMatch(picture, /\bid=|tabindex=|<image|<animate|<filter|<script|href=/);
        if (id === 'croissant') assert.match(picture, /<svg viewBox="0 0 80 80".*focusable="false"/);
        else assert.ok(picture.includes('coffee-cup--' + id));
        return picture;
    });
    assert.equal(new Set(pictures).size, INGREDIENTS.length);
});
