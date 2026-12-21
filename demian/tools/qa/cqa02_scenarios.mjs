import assert from 'node:assert/strict';

export async function runnerCases(page, slug) {
    const results = await page.evaluate(expected => {
        const { model, avatar } = window.demianGameApplication.activeGame;
        if (avatar.slug !== expected) throw Error('Wrong runner selection');
        const tests = {};
        for (const action of ['stand', 'slide', 'tap', 'hold']) {
            const run = new model.constructor(271);
            run.nextEncounter = Infinity;
            run.status = 'running';
            run.course = ['stand', 'slide'].includes(action)
                ? [{ anchor: 6, pickups: [], hazards: [{ x: 36, y: 44, h: 25, w: 40, anchor: 6, appearance: 'pendant', response: 'duck' }] }] : [];
            let peak = 0, landing = null, bounds;
            for (let tick = 0; tick < 60 && run.status !== 'over'; tick++) {
                run.step(1 / 60, {
                    duck: action === 'slide',
                    jump: tick === 0 && (action === 'tap' || action === 'hold'),
                    jumpHeld: action === 'hold',
                });
                bounds ??= run.playerBounds();
                peak = Math.max(peak, run.y);
                if (peak > 0 && run.y === 0) landing ??= run.tick;
            }
            tests[action] = { bounds, peak, landing, status: run.status, tick: run.tick,
                score: run.score, passed: run.passed, end: run.endReason ?? null };
        }
        return tests;
    }, slug);
    assert.deepEqual(results.stand.bounds, { x: 72, y: 3, w: 28, h: 54 });
    assert.deepEqual(results.slide.bounds, { x: 72, y: 3, w: 28, h: 31 });
    assert.equal(results.stand.end, 'collision');
    assert.equal(results.slide.passed, 1);
    assert.deepEqual([results.tap.landing, results.hold.landing], [30, 46]);
    assert.ok(results.hold.peak > results.tap.peak);
    return results;
}

export async function arenaCases(page, slug, dedicated = false) {
    const results = await page.evaluate(({ expected, dedicated }) => {
        const app = window.demianGameApplication;
        const game = app.activeGame;
        if (game.avatar.slug !== expected || Boolean(game.referenceAnimation) !== dedicated) throw Error('Wrong fighter path');
        app.runtime.pause({ notifyGame: false });
        const jumps = [], hits = [];
        const actor = game.model.player;
        const body = { hp: actor.hp, halfWidth: actor.halfWidth, height: actor.bodyHeight };
        try {
            for (const x of [-1, 0, 1]) {
                game.startRound(42, 'story');
                const initial = game.model.player.x;
                const frames = new Set(), phases = new Set(), variants = new Set();
                let peak = 0;
                for (let tick = 0; tick < 32; tick++) {
                    game.fixedUpdate(1 / 60, { x, jump: tick === 0 });
                    game.render(1);
                    const sample = game.referenceAnimation?.sample();
                    const frame = sample ? sample.frame : game.avatar.animator.sample(1).frameName;
                    if (sample ? sample.id !== 'jump' || !sample.image || !sample.rect : !game.avatar.atlas.frames[frame]) {
                        throw Error('Missing air pose');
                    }
                    frames.add(frame);
                    phases.add((sample ?? game.air).phase);
                    variants.add((sample ?? game.air).variant);
                    peak = Math.max(peak, game.model.player.y);
                }
                jumps.push({ x, dx: game.model.player.x - initial, peak, phases: [...phases],
                    variants: [...variants], distinct: frames.size });
            }
            for (const move of ['light', 'heavy']) {
                for (const facing of [-1, 1]) {
                    for (const offset of [-1, 0, 1]) {
                        game.startRound(42, 'story');
                        const { boss, player, rules } = game.model;
                        const spec = rules.moves[move];
                        player.x = boss.x - facing * (spec.reach + boss.halfWidth + spec.windup * spec.move + offset);
                        player.facing = facing;
                        let hp = boss.hp;
                        const changes = [];
                        for (let tick = 0; tick < spec.windup + spec.active + spec.recovery; tick++) {
                            game.fixedUpdate(1 / 60, { [move]: tick === 0 });
                            game.render(1);
                            if (dedicated && tick === spec.windup) {
                                const pose = game.referenceAnimation.sample();
                                if (pose.direction !== (facing === 1 ? 'right' : 'left')
                                    || pose.id !== (move === 'light' ? 'light-1' : move)) throw Error('Wrong combat contact');
                            }
                            if (hp !== boss.hp) changes.push([tick, hp - boss.hp]);
                            hp = boss.hp;
                        }
                        hits.push({ move, facing, offset, changes, stamina: player.stamina, energy: player.energy });
                    }
                }
            }
        } finally {
            app.runtime.resume({ notifyGame: false });
        }
        return { body, jumps, hits };
    }, { expected: slug, dedicated });
    assert.deepEqual(results.body, { hp: 100, halfWidth: 17, height: 60 });
    for (const row of results.jumps) {
        assert.equal(Math.sign(row.dx), row.x);
        assert.deepEqual(row.variants, [['backward', 'vertical', 'forward'][row.x + 1]]);
        assert.equal(row.phases.length, 3);
        assert.ok(row.distinct >= 2 && row.peak > 0);
    }
    for (const hit of results.hits) {
        const tickAndDamage = hit.move === 'light' ? [5, 11] : [13, 28];
        assert.deepEqual(hit.changes, hit.offset < 0 ? [tickAndDamage] : [], JSON.stringify(hit));
    }
    return results;
}
