import { directionFromVector, DIRECTIONS } from '../DirectionResolver.js';
import { HELIA_GOLDEN_PREVIEW, HELIA_TRAVEL_PREVIEW } from '../manifests/CharacterManifestRegistry.js';

export function usesHeliaWorldMotion(atlas, sideView = false) {
    return !sideView && atlas?.meta?.slug === 'helia' && (atlas.meta.artRevision === HELIA_TRAVEL_PREVIEW || atlas.meta.artRevision === HELIA_GOLDEN_PREVIEW);
}

export function travelHeading(previous, intent, dx, dz, dt, moving) {
    const distance = Math.hypot(dx, dz);
    const valid = dt > 0 && distance > .08 * dt && distance <= Math.min(4, 16 * dt);
    const vector = valid ? { x: dx / distance, z: dz / distance } : intent;
    const target = directionFromVector(vector, previous, .09);
    const from = DIRECTIONS.indexOf(previous);
    if (!moving || !valid || from < 0 || target === previous) return target;
    const offset = (DIRECTIONS.indexOf(target) - from + 8) % 8;
    const signed = offset > 4 ? offset - 8 : offset;
    const limit = Math.max(1, Math.floor(dt * 60 + 1e-6));
    const step = Math.sign(signed) * Math.min(Math.abs(signed), limit);
    return DIRECTIONS[(from + step + 8) % 8];
}

export function impulseProgress(state, elapsed, duration) {
    const t = Math.min(1, Math.max(0, elapsed / duration));
    const distance = fraction => Math.expm1(-3.1 * fraction * duration);
    const travel = distance(t) / distance(1);
    if (state === 'dash') return travel;
    if (state === 'slide') return t < .65 ? .62 * distance(t) / distance(.65) : .62 + .38 * (t - .65) / .35;
    return .5 * (travel + t);
}
