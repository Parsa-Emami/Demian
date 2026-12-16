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

export async function checkWeightedJumps(page) {
    const rows = await page.evaluate(directions => {
        const live = window.demianGameApplication.characterManager.activeEntity;
        function jump(index, gait, stick, reverse = false) {
            const actor = new live.constructor({
                scene: new live.group.constructor(), character: live.character,
                texture: live.texture.clone(), atlas: live.atlas,
            });
            const angle = index * Math.PI / 4;
            const x = Math.cos(angle), z = Math.sin(angle);
            const input = { x: stick * x, z: stick * z, run: gait === 'run' || gait === 'sprint' };
            const phases = [];
            let peak = 0, ticks = 0, earlySpeed = Infinity;
            try {
                if (stick) for (let i = 0; i < 60; i++) actor.update(1 / 60, input);
                const start = actor.group.position.clone();
                do {
                    const air = reverse && ticks < 5 ? { x: -x, z: -z, run: true } : { x: 0, z: 0 };
                    actor.update(1 / 60, { ...(ticks ? air : input), jump: ticks === 0, jumpHeld: true });
                    if (ticks < 5) earlySpeed = Math.min(earlySpeed, actor.velocity.x * x + actor.velocity.z * z);
                    peak = Math.max(peak, actor.bodyRoot.position.y);
                    if (phases.at(-1) !== actor.state) phases.push(actor.state);
                    ticks++;
                } while (!actor.grounded && ticks < 100);
                const delta = actor.group.position.clone().sub(start);
                return { heading: directions[index], gait, reverse, ticks, peak, phases, earlySpeed,
                    travel: delta.x * x + delta.z * z, drift: delta.x * z - delta.z * x, landed: actor.grounded };
            } finally {
                actor.dispose();
            }
        }
        const samples = [jump(0, 'idle', 0)];
        for (const i of directions.keys()) {
            samples.push(jump(i, 'walk', 1), jump(i, 'run', .8), jump(i, 'sprint', 1), jump(i, 'sprint', 1, true));
        }
        return samples;
    }, DIRECTIONS);
    assert.equal(rows.length, 33);
    assert.equal(rows[0].travel, 0);
    assert.ok(rows[0].peak > 0);
    for (const row of rows) {
        assert.equal(row.landed, true);
        assert.equal(row.ticks, rows[0].ticks);
        assert.equal(row.peak, rows[0].peak);
        assert.deepEqual(row.phases.slice(0, 3), ['takeoff', 'jump', 'fall']);
        assert.ok(['land', 'hard-landing'].includes(row.phases.at(-1)));
        assert.ok(Math.abs(row.drift) < 1e-6);
        const first = rows.find(r => r.gait === row.gait && r.reverse === row.reverse);
        assert.ok(Math.abs(first.travel - row.travel) < 1e-6);
    }
    for (const direction of DIRECTIONS) {
        const [walk, run, sprint, reverse] = rows.filter(r => r.heading === direction && r.gait !== 'idle');
        assert.ok(walk.travel > 0 && walk.travel < run.travel && run.travel < sprint.travel);
        assert.ok(reverse.earlySpeed > 0 && reverse.travel < sprint.travel);
    }
    return rows;
}
