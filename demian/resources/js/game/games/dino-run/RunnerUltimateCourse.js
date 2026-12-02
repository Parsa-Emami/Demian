import { RUNNER_TICK, ULTIMATE_RULES as rules, ultimateDistance } from './RunnerUltimateRules.js';
import { advanceRunnerBody, newRunnerBody, sweptOverlap, ultimateBodyBounds } from './RunnerUltimatePhysics.js';

const GROUND = Object.freeze({ id: 'ground', y: 0, previousY: 0 });
const EMPTY_INPUT = Object.freeze({});
const SWEEP_OFFSETS = [0, -4, 4, -8, 8];
const TIMING_MARGIN = [-2, -1, 0, 1, 2];
const EARLY_PATTERNS = ['crate', 'overhead', 'pit'];
const LATE_PATTERNS = ['crate', 'overhead', 'pit', 'lift', 'cart', 'swing', 'drop', 'pair'];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const triangle = (tick, period) => 1 - Math.abs(2 * ((((tick % period) + period) % period) / period) - 1);

export function platformHeight(platform, tick) {
    return platform.y + platform.travel * triangle(tick - platform.anchor, 64);
}

export function runnerSurfaces(encounters, distance, tick) {
    const surfaces = [];
    let floor = true;
    for (const { gap, platform } of encounters) {
        if (gap && distance >= gap.x && distance < gap.x + gap.w) floor = false;
        if (platform && distance >= platform.x && distance < platform.x + platform.w) {
            surfaces.push({ id: platform.anchor, y: platformHeight(platform, tick), previousY: platformHeight(platform, tick - 1) });
        }
    }
    if (floor) surfaces.push(GROUND);
    return surfaces;
}

export function hazardPose(hazard, tick) {
    const relative = tick - hazard.anchor;
    let { x, y } = hazard;
    if (hazard.appearance === 'cart') x += 26 - clamp(relative + 26, 0, 54);
    if (hazard.appearance === 'swing') y += 8 * triangle(relative, 38);
    if (hazard.appearance === 'drop') y += Math.max(0, 68 - clamp(relative + 42, 0, 42) * 2);
    return { x, y, w: hazard.w, h: hazard.h };
}

export function hazardBounds(hazard, tick) {
    const pose = hazardPose(hazard, tick);
    return { x: pose.x + 3, y: pose.y + 2, w: pose.w - 6, h: pose.h - 4 };
}

function createEncounter(anchor, kind, random) {
    const x = ultimateDistance(anchor);
    const width = 34 + Math.floor(random() * 10);
    const height = 31 + Math.floor(random() * 13);
    const hazard = (appearance, at, w, h, y, response) =>
        ({ appearance, anchor: at, x: ultimateDistance(at), w, h, y, response });
    const encounter = { anchor, x, kind, hazards: [], pickups: [], gap: null, platform: null };
    const duck = kind === 'overhead' || kind === 'swing';
    if (kind === 'pit' || kind === 'lift') {
        const gapWidth = 102 + Math.floor(random() * 36);
        encounter.gap = { x, w: gapWidth };
        if (kind === 'lift') encounter.platform = { x: x + 18, w: gapWidth - 31, y: 32, travel: 24, anchor };
    } else if (duck) {
        encounter.hazards.push(hazard(kind === 'swing' ? 'swing' : 'pendant', anchor, 54, 24, 41, 'duck'));
    } else {
        const appearance = kind === 'cart' || kind === 'drop' ? kind : 'coffee-crate';
        encounter.hazards.push(hazard(appearance, anchor, width, height, 0, 'jump'));
        if (kind === 'pair') encounter.hazards.push(hazard('traffic-cone', anchor + 18, 31, 38, 0, 'jump'));
    }
    const golden = random() < .16;
    const spacing = 25;
    for (let i = 0; i < 3; i++) {
        const airborneY = i === 1 ? 114 : 96;
        encounter.pickups.push({ x: x + 13 + i * spacing, y: duck ? 15 : airborneY, w: 12, h: 16,
            value: golden && i === 1 ? 50 : 25, collected: false });
    }
    return encounter;
}

export function encounterInput(encounter, tick, offset = 0) {
    const time = tick - encounter.anchor - offset;
    if (encounter.kind === 'overhead' || encounter.kind === 'swing') return { duck: time >= -12 && time <= 25 };
    if (time < -14 || time > 39) return EMPTY_INPUT;
    return { jump: time === -14, jumpHeld: true };
}

export function canTraverse(encounter, offset = 0) {
    const body = newRunnerBody();
    const course = [encounter];
    for (let tick = encounter.anchor - 30; tick <= encounter.anchor + rules.exitTicks; tick++) {
        const distance = ultimateDistance(tick);
        const previousDistance = ultimateDistance(tick - 1);
        const previousY = body.y;
        advanceRunnerBody(body, runnerSurfaces(course, distance, tick), encounterInput(encounter, tick, offset));
        if (body.y < rules.fallLimit) return false;
        const player = ultimateBodyBounds(previousDistance, previousY, body.duck);
        const next = ultimateBodyBounds(distance, body.y, body.duck);
        if (encounter.hazards.some(hazard => sweptOverlap(player, next, hazardBounds(hazard, tick - 1), hazardBounds(hazard, tick)))) return false;
    }
    return body.surface === 'ground';
}

export function nextRunnerEncounter(anchor, random, previousKind) {
    const choices = anchor * RUNNER_TICK < 22 ? EARLY_PATTERNS : LATE_PATTERNS;
    let index = Math.floor(random() * choices.length);
    if (choices[index] === previousKind) index = (index + 1) % choices.length;
    const candidate = createEncounter(anchor, choices[index], random);
    for (const offset of SWEEP_OFFSETS) {
        if (TIMING_MARGIN.every(delta => canTraverse(candidate, offset + delta))) return { ...candidate, witnessOffset: offset };
    }
    const fallback = createEncounter(anchor, 'overhead', random);
    if (TIMING_MARGIN.every(offset => canTraverse(fallback, offset))) return { ...fallback, witnessOffset: 0 };
    throw new Error('Runner course fallback must be traversable.');
}

export function nextEncounterTick(anchor, random) {
    const pressure = Math.min(1, anchor / (rules.tickRate * 75));
    return anchor + 155 + Math.floor((1 - pressure) * 23 + random() * 29);
}
