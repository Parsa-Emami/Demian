import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, reaction } from '../../resources/js/game/rendering2d/HeliaExpression.js';
import { decodeContour } from '../../resources/js/game/rendering2d/HeliaContours.js';
import { projectArenaPose } from '../../resources/js/game/rendering2d/HeliaWorldPose.js';

const data = JSON.parse(readFileSync(new URL('../../public/assets/starlight/helia/16.19/world/contours.json', import.meta.url)));

test('outcomes differ from blinks, including interpolated damage and runner reactions', () => {
    for (const [mood, keys] of Object.entries({
        win: ['win', 'victory_0~', 'celebrate', 'record-break'],
        hurt: ['heavy-hit-reaction_2', 'hit-reaction_1~', 'knockback_1', 'obstacle-hit'],
        loss: ['defeat_12', 'knockdown_0'],
    })) for (const key of keys) assert.equal(reaction(key), mood);
    for (const key of ['blink', 'combat-idle_0', 'light-1_1', 'get-up_0', undefined]) assert.equal(reaction(key), null);
});

test('acting preserves both hands, watch, hip and all contacts, including mirrored arena midpoints', () => {
    const seen = new Set();
    for (const group of Object.values(data.combat)) for (const [expression, [index]] of Object.entries(group)) {
        const pose = projectArenaPose(decodeContour(data.joints[index]));
        pose.expression = expression;
        const result = act(pose);
        if (!reaction(expression)) {
            assert.equal(result, pose);
            continue;
        }
        if (expression.endsWith('_0')) seen.add(result.nod);
        assert.ok(Number.isFinite(result.nod));
        assert.equal(result.legs, pose.legs);
        assert.equal(result.hip, pose.hip);
        for (const [i, arm] of result.arms.entries()) {
            assert.deepEqual(arm.slice(4), pose.arms[i].slice(4));
            assert.notDeepEqual(arm[2], pose.arms[i][2]);
        }
    }
    assert.equal(seen.size, 3);
});
