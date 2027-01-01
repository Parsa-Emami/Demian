import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import CafeDriftModel, { DRIFT } from '../../../resources/js/game/games/cafe-drift/CafeDriftModel.js';
import { portraitPose } from '../../../resources/js/ui/PlayerPortrait.js';

const hooks = registerHooks({ resolve(id, context, next) {
    if (id.endsWith('/cafe-drift.css')) return { shortCircuit: true, url: 'data:text/javascript,export {}' };
    if (id.endsWith('/PlayerPortrait.js') && context.parentURL?.endsWith('/CafeDriftGame.js')) {
        const capture = 'export function bindPlayerPortrait(){} export function renderPlayerPortrait(hud,dt,reduced,steering){hud.steering=steering}';
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(capture) };
    }
    return next(id, context);
} });
const { default: CafeDriftGame } = await import('../../../resources/js/game/games/cafe-drift/CafeDriftGame.js');
hooks.deregister();

test('Drift portrait follows the remaining tray travel and rests at either rail', () => {
    for (const sign of [-1, 1]) {
        const model = new CafeDriftModel(4096);
        const target = sign * DRIFT.targetMax;
        const game = { model, target, active: true, hud: {}, renderer: { render() {} } };
        const pose = { clock: 0, turn: 0, cue: 0 };
        let frame;
        for (let tick = 0; tick < 80; tick++) {
            model.step(target);
            CafeDriftGame.prototype.render.call(game, 1, 1 / 60);
            const remainder = target * DRIFT.targetUnit - model.x;
            assert.equal(Math.sign(game.hud.steering), Math.abs(remainder) <= 8 ? 0 : sign);
            frame = portraitPose(pose, 1 / 60, game.hud.steering) ?? frame;
            if (tick === 16) assert.ok(frame.name.startsWith(sign < 0 ? 'world_sw_run' : 'world_se_run'));
        }
        assert.equal(model.x, target * DRIFT.targetUnit);
        assert.match(frame.name, /^world_s_idle/);
        game.target = -target;
        CafeDriftGame.prototype.render.call(game, 1, 1 / 60);
        assert.equal(Math.sign(game.hud.steering), -sign);
        game.active = false;
        CafeDriftGame.prototype.render.call(game, 1, 1 / 60);
        assert.equal(game.hud.steering, null);
    }
});
