import { CLASSIC_PRACTICE_CAST } from '../ReleaseCast.js';
import { directionFromVector, DIRECTIONS } from '../DirectionResolver.js';
import { HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_TRAVEL_PREVIEW } from '../manifests/CharacterManifestRegistry.js';

export function followsClassicMotion(atlas, slug = atlas?.meta?.slug) {
    if (!slug || slug !== atlas?.meta?.slug) return false;
    if (slug === 'helia') return true;
    return (CLASSIC_PRACTICE_CAST.includes(slug) || slug === 'mojtaba') && atlas.meta.artRevision === HELIA_GOLDEN_PREVIEW
        && atlas.meta.motionSourceRevision === '16.9'
        && atlas.meta.motionReference?.artRevision === (atlas.meta.variant === 'runner' ? '16.9' : HELIA_GOLDEN_PREVIEW);
}

export function usesMojtabaMotion(atlas) {
    return followsClassicMotion(atlas, 'mojtaba');
}

export function usesHeliaWorldMotion(atlas, sideView = false) {
    return !sideView && followsClassicMotion(atlas) && atlas.meta.variant !== 'runner' &&
        [HELIA_TRAVEL_PREVIEW, HELIA_SHEET_PREVIEW, HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(atlas.meta.artRevision);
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

export function usesWeightedTravel(atlas) {
    return followsClassicMotion(atlas) && [HELIA_WEIGHTED_PREVIEW, HELIA_ARENA_PREVIEW, HELIA_1615_PREVIEW, HELIA_1616_PREVIEW, HELIA_1617_PREVIEW, HELIA_GOLDEN_PREVIEW].includes(atlas.meta.artRevision)
        && atlas.meta.variant !== 'runner';
}

export function approachRate(speed, target, turnDot, sprinting) {
    if (turnDot < -.25) return 22;
    const drive = Math.min(1, speed / Math.max(.001, target));
    return (sprinting ? 11 : 13) + 5 * drive;
}

export function carriedJumpSpeed(speed, input, walk, sprint) {
    const push = input > .06 ? Math.min(1, input) * walk : 0;
    return Math.min(sprint, Math.max(speed, push));
}

export function steeringRate(verticalSpeed, jumpForce, airControl, turnDot) {
    const ascent = Math.max(0, Math.min(1, verticalSpeed / jumpForce));
    const turn = Math.max(0, Math.min(1, (turnDot + 1) / 2));
    return airControl * (1.4 + 3.2 * (1 - ascent) + 3 * turn);
}
