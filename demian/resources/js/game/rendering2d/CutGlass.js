import { halo, lightTier } from './CityLight.js';
import { rallyOn } from './RallySettings.js';

export function cinematicLighting(surface, quality) {
    const mode = surface?.container?.dataset?.stageFinish;
    return (mode === 'cinema' || mode === 'three') && !lightTier(quality) && rallyOn('grade');
}

export function glint(ctx, x, y, radius, cool, strength) {
    if (strength < .04 || radius <= 0) return;
    ctx.save();
    ctx.globalAlpha *= strength;
    if (rallyOn('scattering')) halo(ctx, x, y, radius * 2.4, radius * 1.4, .58, cool ? 1 : 0);
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    ctx.fillStyle = cool ? '#a4f5ff' : '#ffe094';
    ctx.beginPath();
    ctx.moveTo(-1.35, 0);
    ctx.quadraticCurveTo(-.07, -.06, 0, -.92);
    ctx.quadraticCurveTo(.07, -.06, 1.35, 0);
    ctx.quadraticCurveTo(.07, .06, 0, .92);
    ctx.quadraticCurveTo(-.07, .06, -1.35, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffed';
    ctx.fillRect(-.14, -.14, .28, .28);
    ctx.restore();
}
