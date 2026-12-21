import assert from 'node:assert/strict';
import { capture } from './capture-frames.mjs';

const routes = {
    'dino-run': [[7, 'Space'], [21], [12, 'ArrowDown'], [5], [11, 'Space'], [29]],
    'after-hours': [[18, 'ArrowLeft'], [12, 'ArrowDown'], [18, 'ArrowRight'], [20, 'ArrowUp', 'ArrowRight'], [20, 'ArrowUp'], [6]],
};
const games = Object.keys(routes).map(game => ({ game, name: game, width: 1280, height: 720, slug: 'helia', mobile: false, reduced: false }));

await capture('arcade', games, async ({ page, profile: { game }, frame, press, epoch }) => {
    await press('[data-shell-action="play"]');
    await press(`[data-game-launch="${game}"]`);
    await page.waitForFunction(id => {
        const app = window.demianGameApplication;
        return app.sessionState === 'playing' && app.activeGameId === id && app.activeGame.model.status === 'ready';
    }, game);
    const identity = await page.evaluate(() => {
        const g = window.demianGameApplication.activeGame;
        const { artRevision, imageRevision, variant } = g.avatar.atlas.meta;
        return { slug: g.avatar.slug, variant, artRevision, imageRevision,
            mode: g.run?.mode ?? 'practice', challengeState: g.gameplayChallenge?.state,
            seed: g.model.seed, profile: g.model.profile?.version, contentWeek: g.model.contentWeek };
    });
    const runner = game === 'dino-run';
    assert.equal(identity.slug, 'helia');
    assert.equal(identity.artRevision, runner ? '16.9' : '16.18');
    if (runner) {
        assert.equal(identity.mode, 'ultimate');
        assert.equal(identity.seed, epoch >>> 0);
        assert.equal(identity.variant, 'runner');
    } else {
        assert.equal(identity.challengeState, 'idle');
        await press('[data-shift-choice="standard"]');
    }
    await page.clock.pauseAt(new Date(epoch + 1000));
    if (!runner) await press('[data-shift-action="confirm"]');
    const samples = [];
    const still = game + '.png';
    for (const [count, ...keys] of routes[game]) {
        for (const key of keys) await page.keyboard.down(key);
        for (let i = 0; i < count; i++) {
            await frame(1, samples.length === (runner ? 49 : 52) ? still : undefined);
            samples.push(await page.evaluate(() => {
                const { avatar, model, gameplayChallenge, run } = window.demianGameApplication.activeGame;
                if (model.status !== 'running' || (run ? run.mode !== 'ultimate' : gameplayChallenge.state !== 'idle')) {
                    throw Error('Expected active local gameplay');
                }
                const pose = { frame: avatar.animator.currentFrameName(), state: avatar.state, direction: avatar.direction };
                return run ? { ...pose, tick: model.tick, height: model.y, duck: model.duck, passed: model.passed }
                    : { ...pose, elapsed: model.elapsed, ...model.player.position };
            }));
        }
        for (const key of keys) await page.keyboard.up(key);
    }
    assert.ok(new Set(samples.map(sample => sample.frame)).size >= 8, 'Missing Helia motion');
    if (runner) {
        for (const state of ['jump', 'fall', 'run', 'slide']) assert(samples.some(sample => sample.state === state), state);
        assert(samples.some(sample => sample.duck));
        assert(samples.at(-1).passed >= 1);
    } else {
        const start = samples[0];
        assert(samples.some(p => Math.hypot(p.x - start.x, p.z - start.z) > 3));
    }
    return { identity, route: routes[game], still, samples };
});
