import { followsHelia } from '../motion-family.mjs';
import { actor } from './session.mjs';
import { cityEnabled, lightTier } from '../../../resources/js/game/rendering2d/CityLight.js';
import { runnerSupport, runnerPatch as original } from '../../../resources/js/game/games/dino-run/ArcadeLight.js';

export * from '../../../resources/js/game/games/dino-run/ArcadeLight.js';

const procedural = { slug:'hannaneh' };

export function runnerPatch(ctx, avatar, name, x, ground, size, planted, environment) {
    const fitted = actor && !followsHelia(actor.slug) && avatar.slug==='helia' ? procedural : avatar;
    original(ctx, fitted, name, x, ground, size, planted);
    if (!cityEnabled || !planted || !environment || environment.reducedMotion || lightTier(environment.tier)) return;
    const match = /^side_(land|hard-landing|slide|sprint|run)_([ew])_(?:v169_)?(\d+)$/.exec(name);
    if (!match) return;
    const [, action, side, index] = match;
    const slide = action==='slide';
    const landing = action==='land' || action==='hard-landing';
    const tick = +index % (slide ? 4 : 16);
    if (!slide && tick>5) return;
    const age = tick / (slide ? 4 : 6);
    const heel = runnerSupport(fitted,name);
    const strength = landing ? 1.25 : action==='sprint' ? 1 : .72;
    const fade = (1-age) * strength;
    const sign = side==='w' ? -1 : 1;
    ctx.save();
    ctx.translate(x + heel*size, ground);
    ctx.scale(sign * size/160,size/160);
    ctx.globalAlpha *= .65 * fade;
    ctx.fillStyle = actor?.wings==='ember'||actor?.slug==='sinoo' ? '#ffb054' : '#ffecc6';
    ctx.beginPath();
    ctx.ellipse(-4, -.4, 6 + 13*age, 1.08*(1-age), 0, Math.PI, 2*Math.PI);
    ctx.fill();
    for(let i=0;i<4;i++) {
        const outward = landing && i%2 ? 1 : -1;
        const u = outward*(5+i*2+age*(i%2 ? 23 : 15));
        const v = -(.9+age*(1-age)*(slide ? 9 : 22+i*5));
        ctx.fillRect(u,v,slide?3:1.55,1.1);
    }
    ctx.restore();
}
