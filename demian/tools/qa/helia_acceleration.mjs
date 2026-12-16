import assert from 'node:assert/strict';
import { DIRECTIONS } from '../../resources/js/game/characters/DirectionResolver.js';

export async function checkAcceleration(page) {
    const rows = await page.evaluate(directions => {
        const live = window.demianGameApplication.characterManager.activeEntity;
        const samples = [];
        function replay(gait, stick, limit, index, hz) {
            const actor = new live.constructor({
                scene: new live.group.constructor(), character: live.character,
                texture: live.texture.clone(), atlas: live.atlas,
            });
            const angle = index * Math.PI / 4;
            const input = { x: stick * Math.cos(angle), z: stick * Math.sin(angle), run: gait !== 'walk' };
            let speed = 0, travel = 0, ticks = 0, budget = 0, monotone = true;
            try {
                for (let frame = 0; frame < hz; frame++) {
                    budget += 60;
                    while (budget >= hz) {
                        budget -= hz;
                        ticks++;
                        const before = actor.group.position.clone();
                        actor.update(1 / 60, input);
                        const next = actor.speed();
                        if (next + 1e-9 < speed || next > limit + 1e-9) monotone = false;
                        speed = next;
                        travel += actor.group.position.distanceTo(before);
                    }
                }
                return {
                    gait, heading: directions[index], hz, limit, ticks, monotone, speed, travel,
                    observedGait: actor.state, observedDirection: actor.direction, frame: actor.animator.currentFrameName(),
                };
            } finally {
                actor.dispose();
            }
        }
        for (const [gait, stick, limit] of [['walk', 1, 3.55], ['run', .8, 6.9 * .8], ['sprint', 1, 7.6]]) {
            for (const index of directions.keys()) {
                for (const hz of [30, 60, 120]) samples.push(replay(gait, stick, limit, index, hz));
            }
        }
        return samples;
    }, DIRECTIONS);
    assert.equal(rows.length, 72);
    for (const row of rows) {
        assert.equal(row.ticks, 60);
        assert.equal(row.monotone, true);
        assert.equal(row.gait, row.observedGait);
        assert.equal(row.heading, row.observedDirection);
        assert.ok(Math.abs(row.speed - row.limit) < .00001);
        const baseline = rows.find(r => r.gait === row.gait && r.heading === row.heading && r.hz === 60);
        assert.equal(row.frame, baseline.frame);
        assert.equal(row.travel, baseline.travel);
    }
    return rows;
}
