import { rallyOn } from '../../rendering2d/RallySettings.js';
import { RUNNER_CONFIG } from './DinoRunModel.js';
import { contactFan } from '../ActionAccent.js';

function active(environment) {
    return environment.cinema && !environment.reducedMotion && rallyOn('motion');
}

export function runnerProjection(game, frame) {
    const { environment, ground, scale, height } = game;
    if (!active(environment)) return { ground, height, offset: 0 };
    const overscan = Math.floor(Math.min(height * .045, scale * 26));
    const phase = frame.y > 18 ? Math.min(1, (frame.y - 18) / 204) : 0;
    const offset = overscan * (phase * phase * (3 - 2 * phase) - 1);
    return { ground: ground + overscan, height: height + overscan, offset };
}

export function drawLanding(ctx, game, frame, ground, alpha) {
    const { environment, model, scale } = game;
    if (!active(environment) || !model.grounded || model.status !== 'running' || !game.landing) return;
    const { tick, distance, hard, surface } = game.landing;
    const age = (model.tick - tick + alpha) / (hard ? 15 : 11);
    if (age >= 1 || age < 0 || surface !== model.body.surface) return;
    const platform = frame.platforms?.find(row => row.anchor === surface);
    if (!platform && surface !== 'ground') return;
    const x = (RUNNER_CONFIG.playerX - Math.max(0, frame.distance - distance)) * scale;
    const y = ground - (platform?.y ?? 0) * scale;
    if (x + 36 * scale < 0) return;
    contactFan(ctx, x, y, (hard ? 32 : 23) * scale, age, hard ? '#ffcb81' : '#ffe9b8');
}
